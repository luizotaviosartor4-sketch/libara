-- =============================================================================
-- LIBARA OS — Lojista ou fornecedor: achar quem está do lado errado e mudar de lado
-- sem perder o histórico de contatos.
-- =============================================================================
alter table public.leads add column side_checked_at timestamptz;
alter table public.supplier_leads add column side_checked_at timestamptz;
comment on column public.leads.side_checked_at is 'A equipe conferiu: é lojista mesmo. Some do aviso de lado errado';
comment on column public.supplier_leads.side_checked_at is 'A equipe conferiu: é fornecedor mesmo. Some do aviso de lado errado';

-- "Comercial RM Papéis Ltda." e "COMERCIAL RM PAPEIS" são a mesma empresa.
create or replace function public.company_key(p_name text) returns text language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(lower(public.f_unaccent(coalesce(p_name, ''))), '\m(ltda|eireli|epp|me|mei|s/?a)\M', '', 'g'), '[^a-z0-9]', '', 'g')
$$;
-- Só um palpite pelo nome. Quem decide é a equipe. As mesmas palavras estão em src/lib/acquisition.ts.
create or replace function public.company_side(p_name text) returns text language sql immutable set search_path = public as $$
  select case when n ~ '(distribuid|atacad|industria|fabrica|importador)' then 'supplier' when n ~ '(papelaria|livraria|bazar|boutique|\mlojas?\M|mercado|mercearia|magazine)' then 'buyer' end
  from (select lower(public.f_unaccent(coalesce(p_name, ''))) as n) x
$$;

-- -----------------------------------------------------------------------------
-- A mesma empresa dos dois lados: CNPJ, telefone, ou nome igual no mesmo lugar.
-- CNPJs diferentes nunca são a mesma empresa.
-- -----------------------------------------------------------------------------
create or replace view public.v_both_sides with (security_invoker = true) as
  with pairs as (
    select l.id as lead_id, s.id as supplier_lead_id from public.leads l join public.supplier_leads s on s.document = l.document
    union
    select l.id, s.id from (select id, unnest(array[phone, whatsapp]) as n from public.leads) l join (select id, unnest(array[phone, whatsapp]) as n from public.supplier_leads) s on s.n = l.n where l.n <> ''
    union
    select l.id, s.id from public.leads l join public.supplier_leads s on public.company_key(s.company_name) = public.company_key(l.company_name)
    where public.company_key(l.company_name) <> '' and (l.city is null or s.city is null or lower(public.f_unaccent(l.city)) = lower(public.f_unaccent(s.city)))
  )
  select p.lead_id, p.supplier_lead_id, l.company_name as lead_name, s.company_name as supplier_name, l.side_checked_at is not null or s.side_checked_at is not null as checked
  from pairs p join public.leads l on l.id = p.lead_id join public.supplier_leads s on s.id = p.supplier_lead_id
  where l.document is null or s.document is null or l.document = s.document;
revoke all on public.v_both_sides from public, anon, authenticated;
grant select on public.v_both_sides to authenticated, service_role;

-- Quem parece estar do lado errado. p_side é a lista que está na tela.
create or replace function public.side_suspects(p_side text)
returns table (id uuid, name text, city text, state text, other_id uuid, other_name text) language sql stable set search_path = public as $$
  select l.id, l.company_name, l.city, l.state::text, b.supplier_lead_id, b.supplier_name
  from public.leads l left join lateral (select v.supplier_lead_id, v.supplier_name from public.v_both_sides v where v.lead_id = l.id and not v.checked order by 1 limit 1) b on true
  where p_side = 'buyer' and l.status = 'open' and l.side_checked_at is null and (b.supplier_lead_id is not null or public.company_side(l.company_name) = 'supplier')
  union all
  select s.id, s.company_name, s.city, s.state::text, b.lead_id, b.lead_name
  from public.supplier_leads s left join lateral (select v.lead_id, v.lead_name from public.v_both_sides v where v.supplier_lead_id = s.id and not v.checked order by 1 limit 1) b on true
  where p_side = 'supplier' and s.stage not in ('won', 'lost') and s.side_checked_at is null and (b.lead_id is not null or public.company_side(s.company_name) = 'buyer')
  order by 5 nulls last, 2
$$;

-- -----------------------------------------------------------------------------
-- Muda de lado. Se a empresa já existe do outro lado, os dois cadastros viram um só.
-- Contatos, tarefas, autorizações e origem vão junto; o que só existe de um lado vira anotação.
-- -----------------------------------------------------------------------------
create or replace function public.switch_side(p_entity text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.leads; s public.supplier_leads; b public.buyer_profiles; v_to uuid; v_merged boolean; v_note text; v_stage text; v_owner uuid;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para mudar este cadastro' using errcode = '42501'; end if;
  if p_entity not in ('lead', 'supplier_lead') then raise exception 'Tipo de cadastro inválido'; end if;

  if p_entity = 'lead' then
    select * into l from public.leads where id = p_id for update;
    if not found then raise exception 'Cadastro não encontrado'; end if;
    if l.status = 'converted' then raise exception 'Este lojista já é cliente e não pode mudar de lado'; end if;
    if exists (select 1 from public.opportunities where lead_id = p_id and closing and closed_at is null) then raise exception 'Esta loja está com o closer. Devolva para o SDR antes de mudar de lado'; end if;
    if exists (select 1 from public.proposals p left join public.opportunities o on o.id = p.opportunity_id where p.lead_id = p_id or o.lead_id = p_id)
       or exists (select 1 from public.orders r join public.opportunities o on o.id = r.opportunity_id where o.lead_id = p_id) then
      raise exception 'Esta loja já tem proposta ou pedido e não pode mudar de lado';
    end if;
    select g.name into v_stage from public.opportunities o join public.pipeline_stages g on g.id = o.stage_id where o.lead_id = p_id order by o.created_at desc, o.id desc limit 1;
    select * into b from public.buyer_profiles where lead_id = p_id;
    v_note := concat_ws(E'\n', 'Veio de Lojistas.', 'Etapa em que estava: ' || v_stage, 'Motivo da perda: ' || l.discard_reason, 'Segmento: ' || (select name from public.segments where id = l.segment_id),
      'Classificação: ' || l.rating::text, 'Potencial de compra por mês: ' || public.format_brl(l.purchase_potential), 'O que buscava comprar: ' || nullif(b.notes, ''), 'Verba para compra: ' || public.format_brl(b.budget),
      case when length(l.products_sold) > 500 then 'Produtos: ' || l.products_sold end, case when length(l.notes) > 2000 then 'Observações: ' || l.notes end);
    select supplier_lead_id into v_to from public.v_both_sides where lead_id = p_id order by checked, supplier_lead_id limit 1;
    v_merged := v_to is not null;
    select id into v_owner from public.profiles where id = l.owner_id and kind = 'staff' and is_active;
    if v_merged then
      update public.supplier_leads t set contact_name = coalesce(t.contact_name, left(l.contact_name, 120)), document = coalesce(t.document, l.document), email = coalesce(t.email, l.email), phone = coalesce(t.phone, l.phone),
        whatsapp = coalesce(t.whatsapp, l.whatsapp), city = coalesce(t.city, l.city), state = coalesce(t.state, l.state), products = coalesce(t.products, left(l.products_sold, 500)), owner_id = coalesce(t.owner_id, v_owner),
        notes = case when l.notes is null or position(l.notes in coalesce(t.notes, '')) > 0 or length(concat_ws(E'\n', t.notes, l.notes)) > 2000 then t.notes else concat_ws(E'\n', t.notes, l.notes) end,
        tags = (select coalesce(array_agg(x), '{}') from (select distinct x from unnest(t.tags || l.tags) x order by x limit 15) u), last_contact_at = greatest(t.last_contact_at, l.last_contact_at),
        next_contact_at = least(t.next_contact_at, l.next_contact_at), blocked_at = coalesce(t.blocked_at, l.blocked_at), blocked_reason = case when t.blocked_at is null then l.blocked_reason else t.blocked_reason end, side_checked_at = now()
      where t.id = v_to returning * into s;
      if l.notes is not null and position(l.notes in coalesce(s.notes, '')) = 0 and length(l.notes) <= 2000 then v_note := v_note || E'\nObservações: ' || l.notes; end if;
    else
      insert into public.supplier_leads (company_name, contact_name, document, email, phone, whatsapp, city, state, products, tags, source, owner_id, notes, last_contact_at, next_contact_at, legal_basis, contact_kind, obtained_on, blocked_at, blocked_reason, created_at, side_checked_at)
      values (left(trim(l.company_name), 160), left(l.contact_name, 120), l.document, l.email, l.phone, l.whatsapp, l.city, l.state, left(l.products_sold, 500), l.tags, left(l.source, 80), v_owner, left(l.notes, 2000), l.last_contact_at, l.next_contact_at,
        l.legal_basis, l.contact_kind, l.obtained_on, l.blocked_at, l.blocked_reason, l.created_at, now()) returning id into v_to;
    end if;
    update public.crm_activities set lead_id = null, opportunity_id = null, supplier_lead_id = v_to where lead_id = p_id or opportunity_id in (select id from public.opportunities where lead_id = p_id);
    update public.contact_consents set lead_id = null, supplier_lead_id = v_to where lead_id = p_id;
    update public.captures set lead_id = null, supplier_lead_id = v_to where lead_id = p_id;
    update public.tasks set related_type = 'supplier_lead', related_id = v_to where (related_type = 'lead' and related_id = p_id) or (related_type = 'opportunity' and related_id in (select id from public.opportunities where lead_id = p_id));
    insert into public.crm_activities (type, supplier_lead_id, description) values ('note', v_to, v_note);
    delete from public.opportunities where lead_id = p_id;
    delete from public.leads where id = p_id;
  else
    select * into s from public.supplier_leads where id = p_id for update;
    if not found then raise exception 'Cadastro não encontrado'; end if;
    if s.supplier_id is not null or s.stage = 'won' then raise exception 'Esta empresa já virou fornecedor e não pode mudar de lado'; end if;
    v_stage := case s.stage when 'new' then 'Novo' when 'qualified' then 'Qualificado' when 'contacted' then 'Contato feito' when 'diagnosis' then 'Diagnóstico' when 'proposal' then 'Proposta' when 'negotiation' then 'Negociação' else 'Perdido' end;
    v_note := concat_ws(E'\n', 'Veio de Fornecedores.', 'Etapa em que estava: ' || v_stage, 'Motivo da perda: ' || s.lost_reason, 'Categoria: ' || (select name from public.categories where id = s.category_id),
      'Quantidade oferecida: ' || public.format_qty(s.quantity) || ' ' || s.unit, 'Valor desejado: ' || public.format_brl(s.asked_value), 'Como o estoque foi conferido: ' || s.evidence_note);
    select lead_id into v_to from public.v_both_sides where supplier_lead_id = p_id order by checked, lead_id limit 1;
    v_merged := v_to is not null;
    select id into v_owner from public.profiles where id = s.owner_id and kind = 'staff' and is_active;
    if v_merged then
      update public.leads t set contact_name = coalesce(t.contact_name, s.contact_name), document = coalesce(t.document, s.document), email = coalesce(t.email, s.email), phone = coalesce(t.phone, s.phone), whatsapp = coalesce(t.whatsapp, s.whatsapp),
        city = coalesce(t.city, s.city), state = coalesce(t.state, s.state), products_sold = coalesce(t.products_sold, s.products), notes = case when s.notes is null or position(s.notes in coalesce(t.notes, '')) > 0 then t.notes else concat_ws(E'\n', t.notes, s.notes) end,
        tags = (select coalesce(array_agg(x), '{}') from (select distinct x from unnest(t.tags || s.tags) x order by x limit 15) u), last_contact_at = greatest(t.last_contact_at, s.last_contact_at),
        next_contact_at = case when t.status = 'open' then least(t.next_contact_at, s.next_contact_at) end, blocked_at = coalesce(t.blocked_at, s.blocked_at), blocked_reason = case when t.blocked_at is null then s.blocked_reason else t.blocked_reason end, side_checked_at = now()
      where t.id = v_to;
    else
      insert into public.leads (company_name, contact_name, document, email, phone, whatsapp, city, state, products_sold, tags, source, owner_id, notes, last_contact_at, next_contact_at, legal_basis, contact_kind, obtained_on, blocked_at, blocked_reason, created_at, side_checked_at)
      values (s.company_name, s.contact_name, s.document, s.email, s.phone, s.whatsapp, s.city, s.state, s.products, s.tags, s.source, v_owner, s.notes, s.last_contact_at, s.next_contact_at,
        s.legal_basis, s.contact_kind, s.obtained_on, s.blocked_at, s.blocked_reason, s.created_at, now()) returning id into v_to;
    end if;
    update public.crm_activities set supplier_lead_id = null, lead_id = v_to where supplier_lead_id = p_id;
    update public.contact_consents set supplier_lead_id = null, lead_id = v_to where supplier_lead_id = p_id;
    update public.captures set supplier_lead_id = null, lead_id = v_to where supplier_lead_id = p_id;
    update public.tasks set related_type = 'lead', related_id = v_to where related_type = 'supplier_lead' and related_id = p_id;
    insert into public.crm_activities (type, lead_id, description) values ('note', v_to, v_note);
    delete from public.supplier_leads where id = p_id;
  end if;
  perform public.log_action('contact.switched_side', case p_entity when 'lead' then 'leads' else 'supplier_leads' end, p_id::text, jsonb_build_object('to', v_to, 'merged', v_merged));
  return jsonb_build_object('id', v_to, 'merged', v_merged);
end $$;

revoke execute on function public.company_key(text), public.company_side(text), public.side_suspects(text), public.switch_side(text, uuid) from public, anon;
grant execute on function public.company_key(text), public.company_side(text), public.side_suspects(text), public.switch_side(text, uuid) to authenticated, service_role;
