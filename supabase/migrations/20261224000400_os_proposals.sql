-- =============================================================================
-- LIBARA OS — 0023 NEGOCIAÇÕES (Fase 3, parte 4)
-- Propostas: rascunho → (aprovação do desconto, se houver limite) → enviada → aceita ou recusada.
-- Proposta aceita NÃO é venda: o pedido e a venda nascem na Fase 4.
-- =============================================================================
insert into public.settings (key, value, description, is_public) values
  ('proposals', '{"max_discount": null, "valid_days": 7}', 'Propostas: desconto máximo sem aprovação (%) e validade padrão em dias', false)
on conflict (key) do nothing;

alter table public.proposals
  add column payment_terms text,
  add column delivery_terms text,
  add column shipping_amount numeric(12,2) not null default 0 check (shipping_amount >= 0),
  add column approval text check (approval in ('pending', 'approved', 'refused')),
  add column approval_note text,
  add column approval_by uuid references public.profiles (id),
  add column approval_at timestamptz,
  add column closed_at timestamptz,
  add column closed_reason text,
  add column replaces_id uuid references public.proposals (id) on delete set null;
alter table public.proposal_items
  add column list_price numeric(12,2) not null default 0,  -- preço do cliente quando a proposta foi salva
  add column position int not null default 0,
  add constraint proposal_items_product_key unique (proposal_id, product_id);
create index proposals_opportunity_idx on public.proposals (opportunity_id);
create index proposals_customer_idx on public.proposals (customer_id);
create index proposals_lead_idx on public.proposals (lead_id);
create index proposals_status_idx on public.proposals (status, valid_until);
create index proposals_replaces_idx on public.proposals (replaces_id) where replaces_id is not null;
create index proposal_items_product_idx on public.proposal_items (product_id);
create trigger proposals_audit after insert or update or delete on public.proposals
  for each row execute function public.audit_trigger();

-- A equipe grava só pelas funções abaixo.
drop policy proposals_write on public.proposals;
drop policy proposal_items_write on public.proposal_items;
revoke insert, update, delete on public.proposals, public.proposal_items from anon, authenticated;

create or replace function public.today_br() returns date language sql stable set search_path = public as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function public.format_brl(p numeric) returns text language sql immutable set search_path = public as
$$ select 'R$ ' || translate(to_char(p, 'FM999,999,999,990.00'), ',.', '.,') $$;
create or replace function public.proposal_discount_limit() returns numeric language sql stable security definer set search_path = public as
$$ select (public.setting('proposals') ->> 'max_discount')::numeric $$;

create view public.v_proposals with (security_invoker = true) as
select p.id, p.number, p.opportunity_id, o.title as opportunity_title,
  coalesce(p.customer_id, o.customer_id) as customer_id, coalesce(p.lead_id, o.lead_id) as lead_id,
  coalesce(c.trade_name, c.legal_name, l.company_name) as party_name, coalesce(c.contact_name, l.contact_name) as contact_name,
  coalesce(c.phone, l.whatsapp, l.phone) as phone, c.document,
  p.status, p.approval, p.approval_note, p.approval_by, p.approval_at,
  case when p.status = 'draft' and p.approval = 'pending' then 'pending'
       when p.status = 'sent' and p.valid_until < public.today_br() then 'expired'
       else p.status::text end as situation,
  p.valid_until, p.payment_terms, p.delivery_terms, p.conditions, p.shipping_amount, p.total,
  i.list_total, i.items_total, i.items_count, i.max_discount,
  case when i.list_total > 0 then round((1 - i.items_total / i.list_total) * 100, 2) else 0 end as discount,
  p.status = 'draft' and p.approval is distinct from 'approved' and coalesce(i.max_discount > public.proposal_discount_limit(), false) as needs_approval,
  p.created_by, p.created_at, p.updated_at, p.sent_at, p.closed_at, p.closed_reason, p.replaces_id,
  lower(public.f_unaccent(concat_ws(' ', p.number, c.trade_name, c.legal_name, l.company_name, o.title))) as search
from public.proposals p
left join public.opportunities o on o.id = p.opportunity_id
left join public.customers c on c.id = coalesce(p.customer_id, o.customer_id)
left join public.leads l on l.id = coalesce(p.lead_id, o.lead_id)
cross join lateral (
  select coalesce(sum(round(x.list_price * x.quantity, 2)), 0) as list_total, coalesce(sum(round(x.unit_price * x.quantity, 2)), 0) as items_total,
    count(*)::int as items_count,
    coalesce(max(case when x.list_price > x.unit_price then round((1 - x.unit_price / x.list_price) * 100, 2) else 0 end), 0) as max_discount
  from public.proposal_items x where x.proposal_id = p.id
) i;
revoke all on public.v_proposals from anon, authenticated;
grant select on public.v_proposals to authenticated, service_role;

-- Preço que cada produto tem para este cliente nesta quantidade (nível, regras e faixas).
create or replace function public.quote_items(p_opportunity uuid, p_customer uuid, p_items jsonb)
returns table (product_id uuid, price numeric) language plpgsql stable security definer set search_path = public as $$
declare v_customer uuid := p_customer;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para montar propostas' using errcode = '42501'; end if;
  if p_opportunity is not null then select o.customer_id into v_customer from public.opportunities o where o.id = p_opportunity; end if;
  return query select (e ->> 'product_id')::uuid, q.unit_price from jsonb_array_elements(p_items) e
    cross join lateral public.compute_price(v_customer, (e ->> 'product_id')::uuid, (e ->> 'quantity')::numeric) q
    where q.unit_price is not null;
end $$;

create or replace function public.recalc_proposal(p_id uuid) returns void language sql security definer set search_path = public as $$
  update public.proposals set total = shipping_amount + coalesce((select sum(round(unit_price * quantity, 2)) from public.proposal_items where proposal_id = p_id), 0) where id = p_id
$$;

create or replace function public.log_proposal(p public.proposals, p_text text) returns void language sql security definer set search_path = public as $$
  insert into public.crm_activities (type, lead_id, customer_id, opportunity_id, description, user_id)
  select 'note', v.lead_id, v.customer_id, v.opportunity_id, p_text, auth.uid() from public.v_proposals v
  where v.id = p.id and (v.lead_id is not null or v.customer_id is not null)
$$;

-- Cria ou altera um RASCUNHO, com os itens, de uma vez só.
create or replace function public.save_proposal(p_id uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  p public.proposals; v_opp public.opportunities; v_customer public.customers; e jsonb; v_pos int := 0; v_price numeric; v_qty numeric;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para montar propostas' using errcode = '42501'; end if;
  if p_id is not null then
    select * into p from public.proposals where id = p_id for update;
    if not found then raise exception 'Proposta não encontrada'; end if;
    if p.status <> 'draft' then raise exception 'Esta proposta já foi enviada. Crie uma nova versão para mudar.'; end if;
  else
    if nullif(p_data ->> 'opportunity_id', '') is not null then
      select * into v_opp from public.opportunities where id = (p_data ->> 'opportunity_id')::uuid;
      if not found then raise exception 'Negociação não encontrada'; end if;
      if v_opp.lost then raise exception 'Esta negociação está perdida. Retome-a no funil antes.'; end if;
    else
      -- Cliente sem negociação aberta: ela nasce junto com a proposta.
      select * into v_customer from public.customers where id = nullif(p_data ->> 'customer_id', '')::uuid;
      if not found then raise exception 'Escolha para quem é a proposta'; end if;
      if v_customer.status in ('blocked', 'rejected') then raise exception 'Este cliente está bloqueado ou reprovado'; end if;
      insert into public.opportunities (title, customer_id, owner_id, stage_id)
      values (coalesce(v_customer.trade_name, v_customer.legal_name), v_customer.id, auth.uid(), (select id from public.pipeline_stages where code = 'negotiating'))
      returning * into v_opp;
    end if;
    insert into public.proposals (opportunity_id, customer_id, lead_id, created_by) values (v_opp.id, v_opp.customer_id, v_opp.lead_id, auth.uid()) returning * into p;
  end if;

  if jsonb_array_length(coalesce(p_data -> 'items', '[]')) = 0 then raise exception 'Coloque pelo menos um produto'; end if;
  if jsonb_array_length(p_data -> 'items') > 200 then raise exception 'Máximo de 200 produtos por proposta'; end if;
  select customer_id into p.customer_id from public.v_proposals where id = p.id;

  delete from public.proposal_items where proposal_id = p.id;
  for e in select * from jsonb_array_elements(p_data -> 'items') loop
    v_qty := (e ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Informe a quantidade de cada produto'; end if;
    select unit_price into v_price from public.compute_price(p.customer_id, (e ->> 'product_id')::uuid, v_qty);
    if v_price is null then raise exception 'Um dos produtos não está mais ativo. Retire-o da proposta.'; end if;
    if exists (select 1 from public.proposal_items where proposal_id = p.id and product_id = (e ->> 'product_id')::uuid) then
      raise exception 'O mesmo produto aparece duas vezes';
    end if;
    insert into public.proposal_items (proposal_id, product_id, quantity, unit_price, list_price, position)
    values (p.id, (e ->> 'product_id')::uuid, v_qty, coalesce((e ->> 'unit_price')::numeric, v_price), v_price, v_pos);
    v_pos := v_pos + 1;
  end loop;

  update public.proposals set customer_id = p.customer_id, valid_until = (p_data ->> 'valid_until')::date,
    payment_terms = nullif(trim(p_data ->> 'payment_terms'), ''), delivery_terms = nullif(trim(p_data ->> 'delivery_terms'), ''),
    conditions = nullif(trim(p_data ->> 'conditions'), ''), shipping_amount = coalesce((p_data ->> 'shipping_amount')::numeric, 0),
    approval = null, approval_note = null, approval_by = null, approval_at = null  -- mudou: a aprovação anterior não vale mais
  where id = p.id;
  perform public.recalc_proposal(p.id);
  return p.id;
end $$;

-- Marca como enviada (quem envia a mensagem é a pessoa) ou, com desconto acima do limite, pede aprovação.
create or replace function public.send_proposal(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare p public.proposals; v_max numeric; v_name text; v_stage public.pipeline_stages;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para enviar propostas' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p.status = 'sent' then return 'sent'; end if;  -- toque repetido
  if p.status <> 'draft' then raise exception 'Esta proposta já foi encerrada'; end if;
  if not exists (select 1 from public.proposal_items where proposal_id = p_id) then raise exception 'Coloque pelo menos um produto'; end if;
  if p.valid_until is null or p.valid_until < public.today_br() then raise exception 'A validade já passou. Edite a proposta e escolha outra data.'; end if;
  if exists (select 1 from public.proposal_items i join public.products x on x.id = i.product_id where i.proposal_id = p_id and not x.active) then
    raise exception 'Um dos produtos não está mais ativo. Edite a proposta.';
  end if;
  select max_discount, party_name into v_max, v_name from public.v_proposals where id = p_id;

  if p.approval is distinct from 'approved' and v_max > public.proposal_discount_limit() then
    if not public.has_permission('pricing.write') then
      if p.approval is distinct from 'pending' then
        update public.proposals set approval = 'pending', approval_note = null, approval_by = null, approval_at = null where id = p_id;
        perform public.notify_staff('pricing.write', 'proposal.approval', 'Desconto para aprovar: ' || p.number,
          v_name || ' — desconto de até ' || replace(trim_scale(v_max)::text, '.', ',') || '%', '/admin/negociacoes/' || p_id);
      end if;
      return 'pending';
    end if;
    update public.proposals set approval = 'approved', approval_by = auth.uid(), approval_at = now() where id = p_id;
  end if;

  update public.proposals set status = 'sent', sent_at = now() where id = p_id;
  update public.proposals set status = 'rejected', closed_at = now(), closed_reason = 'Substituída pela ' || p.number
  where id = p.replaces_id and status = 'sent';
  select * into v_stage from public.pipeline_stages where code = 'proposal';
  update public.opportunities o set stage_id = v_stage.id from public.pipeline_stages s
  where o.id = p.opportunity_id and s.id = o.stage_id and s.sort_order < v_stage.sort_order and not s.is_won and not s.is_lost;
  perform public.log_proposal(p, 'Proposta ' || p.number || ' enviada: ' || public.format_brl(p.total));
  return 'sent';
end $$;

create or replace function public.review_proposal(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.proposals;
begin
  if not public.has_permission('pricing.write') then raise exception 'Você não tem permissão para aprovar descontos' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p.status <> 'draft' or p.approval is distinct from 'pending' then raise exception 'Esta proposta não está aguardando aprovação'; end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then raise exception 'Diga o que precisa mudar'; end if;
  update public.proposals set approval = case when p_approve then 'approved' else 'refused' end, approval_note = nullif(trim(p_note), ''),
    approval_by = auth.uid(), approval_at = now() where id = p_id;
  if p.created_by is not null and p.created_by <> auth.uid() then
    insert into public.notifications (user_id, type, title, body, link)
    values (p.created_by, 'proposal.reviewed', case when p_approve then 'Desconto aprovado: ' else 'Desconto recusado: ' end || p.number,
      coalesce(nullif(trim(p_note), ''), 'Já pode enviar ao cliente.'), '/admin/negociacoes/' || p_id);
  end if;
end $$;

create or replace function public.close_proposal(p_id uuid, p_accepted boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.proposals;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para encerrar propostas' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p.status <> 'sent' then raise exception 'Só uma proposta enviada pode ser aceita ou recusada'; end if;
  if not p_accepted and coalesce(trim(p_reason), '') = '' then raise exception 'Informe o motivo da recusa'; end if;
  update public.proposals set status = case when p_accepted then 'accepted' else 'rejected' end::public.proposal_status, closed_at = now(),
    closed_reason = case when p_accepted then null else trim(p_reason) end where id = p_id;
  if p_accepted then  -- as outras propostas em aberto da mesma negociação deixam de valer
    update public.proposals set status = 'rejected', closed_at = now(), closed_reason = 'O cliente aceitou a ' || p.number
    where opportunity_id = p.opportunity_id and id <> p_id and status = 'sent';
  end if;
  perform public.log_proposal(p, 'Proposta ' || p.number || case when p_accepted then ' aceita: ' || public.format_brl(p.total) else ' recusada: ' || trim(p_reason) end);
end $$;

-- Desfaz um "aceita" ou "recusada" marcado por engano.
create or replace function public.reopen_proposal(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.proposals;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para alterar propostas' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p.status not in ('accepted', 'rejected') then raise exception 'Esta proposta não está encerrada'; end if;
  if exists (select 1 from public.proposals r where r.replaces_id = p_id and r.status <> 'draft')
     or exists (select 1 from public.proposals a where a.opportunity_id = p.opportunity_id and a.id <> p_id and a.status = 'accepted') then
    raise exception 'Outra proposta já tomou o lugar desta';
  end if;
  update public.proposals set status = 'sent', closed_at = null, closed_reason = null where id = p_id;
  perform public.log_proposal(p, 'Proposta ' || p.number || ' voltou a aguardar resposta');
end $$;

-- Nova versão de uma proposta já enviada: rascunho com os mesmos produtos e preços.
create or replace function public.revise_proposal(p_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.proposals; v_id uuid; v_customer uuid;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para montar propostas' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p.status not in ('sent', 'rejected') then raise exception 'Só uma proposta enviada ou recusada ganha nova versão'; end if;
  select id into v_id from public.proposals where replaces_id = p_id and status = 'draft' limit 1;
  if found then return v_id; end if;
  select customer_id into v_customer from public.v_proposals where id = p_id;
  insert into public.proposals (opportunity_id, customer_id, lead_id, created_by, valid_until, payment_terms, delivery_terms, conditions, shipping_amount, replaces_id)
  values (p.opportunity_id, v_customer, p.lead_id, auth.uid(), public.today_br() + coalesce((public.setting('proposals') ->> 'valid_days')::int, 7),
    p.payment_terms, p.delivery_terms, p.conditions, p.shipping_amount, p_id) returning id into v_id;
  insert into public.proposal_items (proposal_id, product_id, quantity, unit_price, list_price, position)
  select v_id, i.product_id, i.quantity, i.unit_price, q.unit_price, i.position from public.proposal_items i
  cross join lateral public.compute_price(v_customer, i.product_id, i.quantity) q where i.proposal_id = p_id and q.unit_price is not null;
  perform public.recalc_proposal(v_id);
  return v_id;
end $$;

create or replace function public.delete_proposal(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para excluir propostas' using errcode = '42501'; end if;
  delete from public.proposals where id = p_id and status = 'draft';
  if not found then raise exception 'Só rascunhos podem ser excluídos'; end if;
end $$;

create or replace function public.proposals_summary()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('total', count(*), 'drafts', count(*) filter (where situation = 'draft'),
    'open', count(*) filter (where situation = 'sent'), 'open_value', coalesce(sum(total) filter (where situation = 'sent'), 0),
    'pending', count(*) filter (where situation = 'pending'), 'expired', count(*) filter (where situation = 'expired'),
    'expiring', count(*) filter (where situation = 'sent' and valid_until <= public.today_br() + 2),
    'accepted_month', count(*) filter (where status = 'accepted' and date_trunc('month', closed_at at time zone 'America/Sao_Paulo') = date_trunc('month', public.today_br())),
    'accepted_value', coalesce(sum(total) filter (where status = 'accepted' and date_trunc('month', closed_at at time zone 'America/Sao_Paulo') = date_trunc('month', public.today_br())), 0))
  from public.v_proposals
$$;

revoke execute on function public.recalc_proposal(uuid), public.log_proposal(public.proposals, text) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['today_br()', 'format_brl(numeric)', 'proposal_discount_limit()', 'quote_items(uuid, uuid, jsonb)', 'save_proposal(uuid, jsonb)', 'send_proposal(uuid)',
    'review_proposal(uuid, boolean, text)', 'close_proposal(uuid, boolean, text)', 'reopen_proposal(uuid)', 'revise_proposal(uuid)', 'delete_proposal(uuid)', 'proposals_summary()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
