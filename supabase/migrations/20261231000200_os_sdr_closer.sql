-- =============================================================================
-- LIBARA OS — SDR E CLOSER
-- O funil tem duas partes: prospecção (etapas 1 a 3, do SDR) e fechamento (etapas 4 a 6,
-- do closer). A loja muda de parte com "Passar para o closer" e volta com "Devolver para
-- o SDR". Quem fecha vendas (sales.write) pode tocar o funil inteiro com as próprias lojas.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Permissão de vender, separada da de prospectar
-- -----------------------------------------------------------------------------
insert into public.permissions (code, module, description) values
  ('sales.write', 'crm', 'Negociar: propostas, pedidos e fechamento de vendas');
update public.permissions set description = 'Prospectar: gerenciar leads, contatos e etapas da prospecção' where code = 'crm.write';

-- Quem já vendia continua vendendo, inclusive nas exceções individuais.
insert into public.role_permissions (role, permission_code)
  select role, 'sales.write' from public.role_permissions where permission_code = 'crm.write';
insert into public.user_permissions (user_id, permission_code, granted)
  select user_id, 'sales.write', granted from public.user_permissions where permission_code = 'crm.write';
insert into public.role_permissions (role, permission_code)
  select 'sdr'::public.staff_role, unnest(array['ai.use', 'crm.read', 'crm.write', 'customers.read', 'dashboard.view', 'products.read'])
  union all
  select 'closer'::public.staff_role, permission_code from public.role_permissions where role = 'sales';

-- Esta pessoa fecha vendas? Só responde à equipe (e às rotinas do sistema).
create or replace function public.sells(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or public.is_staff()) and public.has_permission_for(p_user, 'sales.write')
$$;

-- -----------------------------------------------------------------------------
-- Em que parte do funil a loja está e quem passou
-- -----------------------------------------------------------------------------
alter table public.pipeline_stages add column closing boolean not null default false;
update public.pipeline_stages set closing = true where code in ('negotiating', 'proposal', 'won');

alter table public.opportunities
  add column closing      boolean not null default false,
  add column sdr_id       uuid references public.profiles (id),
  add column handed_at    timestamptz,
  add column handoff_note text,
  add constraint opportunities_handoff_chk check ((sdr_id is null) = (handed_at is null));
comment on column public.opportunities.owner_id     is 'Quem cuida agora: o SDR na prospecção, o closer no fechamento';
comment on column public.opportunities.closing      is 'Está no fechamento. "Perdido" guarda a parte em que a loja estava';
comment on column public.opportunities.sdr_id       is 'SDR que passou a loja (nulo quando não houve passagem)';
comment on column public.opportunities.handoff_note is 'Resumo da última passagem ou motivo da última devolução';
comment on column public.leads.owner_id             is 'Quem cuida agora: o SDR na prospecção, o closer no fechamento';

alter table public.opportunities disable trigger user;
update public.opportunities o set closing = true where exists (
  select 1 from public.pipeline_stages s where s.id = coalesce(
    (select h.from_stage_id from public.opportunity_stage_history h where o.lost and h.opportunity_id = o.id and h.to_stage_id = o.stage_id
     order by h.created_at desc, h.id desc limit 1), o.stage_id) and s.closing);
alter table public.opportunities enable trigger user;
create index if not exists opportunities_lead_idx on public.opportunities (lead_id);
create index if not exists opportunities_customer_idx on public.opportunities (customer_id);

create table public.opportunity_handoffs (
  id             bigint generated always as identity primary key,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  kind           text not null check (kind in ('passed', 'returned')),
  sdr_id         uuid references public.profiles (id),
  closer_id      uuid references public.profiles (id),
  note           text not null,
  created_by     uuid references public.profiles (id),
  created_at     timestamptz not null default now()
);
create index opportunity_handoffs_opportunity_idx on public.opportunity_handoffs (opportunity_id, id);
create index opportunity_handoffs_created_idx on public.opportunity_handoffs (created_at);
alter table public.opportunity_handoffs enable row level security;
revoke all on public.opportunity_handoffs from anon, authenticated;
grant select on public.opportunity_handoffs to authenticated;  -- escrita só pelo gatilho
grant all on public.opportunity_handoffs to service_role;
create policy opportunity_handoffs_select on public.opportunity_handoffs for select to authenticated
  using ((select public.has_permission('crm.read')));

-- Passagens que valeram: a loja devolvida não conta para ninguém.
create view public.v_handoffs with (security_invoker = true) as
select h.* from public.opportunity_handoffs h where h.kind = 'passed'
  and not exists (select 1 from public.opportunity_handoffs r where r.opportunity_id = h.opportunity_id and r.id > h.id and r.kind = 'returned');
revoke all on public.v_handoffs from anon, authenticated;
grant select on public.v_handoffs to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Travas. "security invoker" de propósito: current_user diz se a mudança veio direto de
-- alguém da equipe ou de uma função do sistema (proposta enviada, venda confirmada, passagem).
-- -----------------------------------------------------------------------------
create or replace function public.opportunities_handoff_guard()
returns trigger language plpgsql set search_path = public as $$
declare v_to public.pipeline_stages; v_direct boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'DELETE' then
    if v_direct and old.closing and not public.has_permission('sales.write') then
      raise exception 'Esta loja já está com o closer' using errcode = '42501';
    end if;
    return old;
  end if;

  select * into v_to from public.pipeline_stages where id = new.stage_id;
  if tg_op = 'INSERT' then
    if v_direct then
      new.sdr_id := null; new.handed_at := null; new.handoff_note := null;
      if v_to.closing and not public.has_permission('sales.write') then
        raise exception 'As etapas a partir de “Em negociação” são do closer' using errcode = '42501';
      end if;
    end if;
    new.closing := coalesce(v_to.closing, false);
    return new;
  end if;

  if v_direct then
    new.sdr_id := old.sdr_id; new.handed_at := old.handed_at; new.handoff_note := old.handoff_note; new.closing := old.closing;
    if old.closing and not public.has_permission('sales.write') then
      raise exception 'Esta loja já está com o closer' using errcode = '42501';
    end if;
  end if;
  if new.stage_id is not distinct from old.stage_id or v_to.is_lost then return new; end if;

  if v_to.closing and not old.closing then
    if v_direct and not public.has_permission('sales.write') then
      raise exception 'Use “Passar para o closer” para avançar esta loja' using errcode = '42501';
    end if;
    if new.owner_id is not null and not public.sells(new.owner_id) then
      if v_direct then raise exception 'Quem cuida desta loja não fecha vendas. Use “Passar para o closer”'; end if;
      -- Proposta enviada ou pedido confirmado por um closer antes da passagem: ele assume, e o SDR fica registrado.
      if public.sells(auth.uid()) then
        new.sdr_id := new.owner_id; new.handed_at := now(); new.owner_id := auth.uid();
        new.handoff_note := 'O closer assumiu ao avançar a negociação.';
      end if;
    end if;
  elsif not v_to.closing and old.closing and old.handed_at is not null and v_direct then
    raise exception 'Use “Devolver para o SDR” para voltar esta loja à prospecção';
  end if;
  new.closing := v_to.closing;
  return new;
end $$;
create trigger opportunities_handoff_guard before insert or update or delete on public.opportunities
  for each row execute function public.opportunities_handoff_guard();

-- Histórico da passagem; o responsável pelo lead acompanha.
create or replace function public.opportunities_handoff_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.opportunity_handoffs (opportunity_id, kind, sdr_id, closer_id, note, created_by) values (new.id,
    case when new.handed_at is null then 'returned' else 'passed' end, coalesce(new.sdr_id, old.sdr_id),
    case when new.handed_at is null then old.owner_id else new.owner_id end, coalesce(new.handoff_note, ''), auth.uid());
  update public.leads set owner_id = new.owner_id where id = new.lead_id and owner_id is distinct from new.owner_id;
  return null;
end $$;
create trigger opportunities_handoff_log after update on public.opportunities
  for each row when (new.handed_at is distinct from old.handed_at) execute function public.opportunities_handoff_log();

-- Trocar o responsável na ficha do lead respeita a mesma divisão.
create or replace function public.leads_closing_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or not exists (
    select 1 from public.opportunities o where o.lead_id = new.id and o.closing and o.closed_at is null) then return new; end if;
  if not public.has_permission('sales.write') then
    raise exception 'Esta loja já está com o closer. O responsável não muda por aqui' using errcode = '42501';
  end if;
  if new.owner_id is not null and not public.sells(new.owner_id) then
    raise exception 'Esta loja está em negociação: escolha alguém que fecha vendas, ou use “Devolver para o SDR”';
  end if;
  return new;
end $$;
create trigger leads_closing_guard before update of owner_id on public.leads
  for each row when (new.owner_id is distinct from old.owner_id) execute function public.leads_closing_guard();

-- -----------------------------------------------------------------------------
-- Passar e devolver
-- -----------------------------------------------------------------------------
create or replace function public.pass_to_closer(p_opportunity uuid, p_closer uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.opportunities; v_name text; v_note text := trim(coalesce(p_note, ''));
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para passar lojas' using errcode = '42501'; end if;
  select * into o from public.opportunities where id = p_opportunity for update;
  if not found then raise exception 'Loja não encontrada no funil'; end if;
  if o.closing then raise exception 'Esta loja já está no fechamento'; end if;
  if o.lost then raise exception 'Esta loja está perdida. Retome-a no funil antes de passar'; end if;
  if length(v_note) < 5 then raise exception 'Escreva um resumo para o closer'; end if;
  if length(v_note) > 1000 then raise exception 'O resumo pode ter até 1.000 letras'; end if;
  if p_closer is null or not public.sells(p_closer) then raise exception 'Escolha uma pessoa ativa que fecha vendas'; end if;
  if p_closer = o.owner_id then raise exception 'Esta loja já é dessa pessoa. Escolha outra'; end if;

  update public.opportunities set owner_id = p_closer, sdr_id = coalesce(o.owner_id, auth.uid()), handed_at = clock_timestamp(), handoff_note = v_note,
    stage_id = (select id from public.pipeline_stages where code = 'negotiating') where id = o.id;
  select coalesce(nullif(full_name, ''), email::text) into v_name from public.profiles where id = auth.uid();
  if p_closer is distinct from auth.uid() then
    perform public.notify_user(p_closer, 'lead.passed', 'Loja pronta para fechar: ' || o.title, v_name || ' passou para você: ' || v_note,
      case when o.lead_id is not null then '/admin/aquisicao/' || o.lead_id else '/admin/clientes/' || o.customer_id end);
  end if;
end $$;

create or replace function public.return_to_sdr(p_opportunity uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.opportunities; v_name text; v_sdr uuid; v_note text := trim(coalesce(p_reason, '')); v_link text;
begin
  if not public.has_permission('sales.write') then raise exception 'Você não tem permissão para devolver lojas' using errcode = '42501'; end if;
  select * into o from public.opportunities where id = p_opportunity for update;
  if not found then raise exception 'Loja não encontrada no funil'; end if;
  if o.handed_at is null then raise exception 'Esta loja não veio de um SDR'; end if;
  if o.closed_at is not null then raise exception 'Esta negociação já foi encerrada'; end if;
  if exists (select 1 from public.orders where opportunity_id = o.id and status <> 'cancelled') then raise exception 'Esta loja tem um pedido. Cancele o pedido antes de devolver'; end if;
  if length(v_note) < 5 then raise exception 'Escreva o motivo da devolução'; end if;
  if length(v_note) > 1000 then raise exception 'O motivo pode ter até 1.000 letras'; end if;
  -- SDR que saiu da equipe: a loja volta sem responsável, e quem coordena é avisado.
  select id into v_sdr from public.profiles where id = o.sdr_id and is_active and public.has_permission_for(id, 'crm.write');

  update public.opportunities set owner_id = v_sdr, sdr_id = null, handed_at = null, handoff_note = v_note, closing = false,
    stage_id = (select id from public.pipeline_stages where code = 'contacted') where id = o.id;
  select coalesce(nullif(full_name, ''), email::text) into v_name from public.profiles where id = auth.uid();
  v_link := case when o.lead_id is not null then '/admin/aquisicao/' || o.lead_id else '/admin/clientes/' || o.customer_id end;
  if v_sdr is null then
    perform public.notify_staff('customers.approve', 'lead.returned', 'Loja devolvida sem responsável: ' || o.title, v_name || ' devolveu: ' || v_note, v_link);
  elsif v_sdr is distinct from auth.uid() then
    perform public.notify_user(v_sdr, 'lead.returned', 'Loja devolvida: ' || o.title, v_name || ' devolveu para você: ' || v_note, v_link);
  end if;
end $$;

-- Quem pode receber uma loja para fechar.
create or replace function public.closers()
returns table (id uuid, name text, role public.staff_role) language sql stable security definer set search_path = public as $$
  select p.id, coalesce(nullif(p.full_name, ''), p.email::text), p.staff_role from public.profiles p
  where public.has_permission('crm.read') and p.kind = 'staff' and p.is_active and public.has_permission_for(p.id, 'sales.write')
  order by p.staff_role <> 'closer', 2
$$;

-- -----------------------------------------------------------------------------
-- Quadro do funil e ficha do lead: parte do funil, SDR e se o responsável fecha vendas
-- -----------------------------------------------------------------------------
drop function public.pipeline_board(uuid, uuid, text, int);
create function public.pipeline_board(
  p_owner uuid default null, p_segment uuid default null, p_search text default null, p_limit int default 30
) returns table (
  id uuid, stage_id uuid, title text, estimated_value numeric, stage_changed_at timestamptz, lost_reason text,
  lead_id uuid, customer_id uuid, company_name text, contact_name text, city text, state text, rating public.lead_rating,
  segment_name text, owner_id uuid, owner_name text, next_contact_at timestamptz, stage_count bigint, stage_value numeric,
  closing boolean, sdr_name text, handoff_note text, owner_sells boolean
) language sql stable set search_path = public as $$
  with found as (
    select o.id, o.stage_id, o.title, o.estimated_value, o.stage_changed_at, o.lost_reason, o.lead_id, o.customer_id,
      coalesce(c.trade_name, c.legal_name, l.company_name, o.title) as company_name,
      coalesce(c.contact_name, l.contact_name) as contact_name,
      l.city, l.state::text as state, l.rating, sg.name::text as segment_name,
      o.owner_id, p.full_name as owner_name, l.next_contact_at, o.closing, d.full_name as sdr_name, o.handoff_note,
      count(*) over w as stage_count, coalesce(sum(o.estimated_value) over w, 0) as stage_value,
      -- Em aberto: quem tem contato mais próximo primeiro. Encerradas: as mais recentes primeiro.
      row_number() over (partition by o.stage_id, o.closing order by
        case when o.closed_at is null then l.next_contact_at end nulls last, o.stage_changed_at desc, o.id) as position
    from public.opportunities o
    left join public.leads l on l.id = o.lead_id
    left join public.customers c on c.id = o.customer_id
    left join public.segments sg on sg.id = coalesce(l.segment_id, c.segment_id)
    left join public.profiles p on p.id = o.owner_id
    left join public.profiles d on d.id = o.sdr_id
    -- Filtrar pelo SDR também mostra as lojas que ele passou.
    where (p_owner is null or p_owner in (o.owner_id, o.sdr_id))
      and (p_segment is null or coalesce(l.segment_id, c.segment_id) = p_segment)
      and (coalesce(trim(p_search), '') = '' or strpos(
        lower(public.f_unaccent(concat_ws(' ', o.title, l.company_name, l.contact_name, l.city, l.phone, l.whatsapp, c.trade_name, c.legal_name))),
        lower(public.f_unaccent(trim(p_search)))) > 0)
    -- "Perdido" aparece nas duas partes, cada uma com as suas.
    window w as (partition by o.stage_id, o.closing)
  ),
  owners as (select x.owner_id, public.sells(x.owner_id) as sells from (select distinct f.owner_id from found f) x)
  select f.id, f.stage_id, f.title, f.estimated_value, f.stage_changed_at, f.lost_reason, f.lead_id, f.customer_id,
    f.company_name, f.contact_name, f.city, f.state, f.rating, f.segment_name, f.owner_id, f.owner_name,
    f.next_contact_at, f.stage_count, f.stage_value, f.closing, f.sdr_name, f.handoff_note, w.sells
  from found f left join owners w on w.owner_id is not distinct from f.owner_id where f.position <= greatest(1, least(coalesce(p_limit, 30), 100))
  order by f.stage_id, f.closing, f.position
$$;

create or replace view public.v_leads with (security_invoker = true) as
select
  l.id, l.company_name, l.contact_name, l.email::text as email, l.phone, l.whatsapp, l.city, l.state,
  l.segment_id, sg.name::text as segment_name, l.products_sold, l.purchase_potential, l.rating, l.source,
  l.owner_id, p.full_name as owner_name, l.status, l.discard_reason, l.notes,
  l.last_contact_at, l.next_contact_at, l.converted_customer_id, l.created_at, l.updated_at,
  o.id as opportunity_id, o.stage_changed_at, s.code as stage_code, s.name as stage_name, s.sort_order as stage_order,
  lower(public.f_unaccent(concat_ws(' ', l.company_name, l.contact_name, l.email::text, l.phone, l.whatsapp, l.city, l.products_sold))) as search,
  o.closing, o.sdr_id, d.full_name as sdr_name, o.handed_at, o.handoff_note
from public.leads l
left join public.segments sg on sg.id = l.segment_id
left join public.profiles p on p.id = l.owner_id
left join lateral (
  select o.id, o.stage_id, o.stage_changed_at, o.closing, o.sdr_id, o.handed_at, o.handoff_note from public.opportunities o
  where o.lead_id = l.id order by o.created_at desc, o.id desc limit 1
) o on true
left join public.pipeline_stages s on s.id = o.stage_id
left join public.profiles d on d.id = o.sdr_id;

-- -----------------------------------------------------------------------------
-- Funções que já existiam: troca só o trecho indicado e para se ele não estiver lá.
-- -----------------------------------------------------------------------------
create function pg_temp.patch(p_name text, variadic p_pairs text[]) returns void language plpgsql as $$
declare v_def text;
begin
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_name;
  for i in 1 .. array_length(p_pairs, 1) by 2 loop
    if strpos(v_def, p_pairs[i]) = 0 then raise exception 'Trecho não encontrado em %: %', p_name, p_pairs[i]; end if;
    v_def := replace(v_def, p_pairs[i], p_pairs[i + 1]);
  end loop;
  execute v_def;
end $$;

-- Proposta, pedido, frete e metas de venda passam a pedir a permissão de vender.
select pg_temp.patch(f, '''crm.write''', '''sales.write''') from unnest(array[
  'quote_items', 'save_proposal', 'send_proposal', 'close_proposal', 'reopen_proposal', 'revise_proposal', 'delete_proposal',
  'create_order', 'cancel_order', 'confirm_order', 'reserve_order', 'set_order_delivery', 'add_order_note', 'set_order_shipping',
  'place_order', 'cancel_my_order', 'goals_overview']) f;

-- O cliente fica com quem vende, mesmo quando o lead ainda está com o SDR.
select pg_temp.patch('convert_lead', 'v_lead.segment_id, v_lead.owner_id)',
  'v_lead.segment_id, case when public.sells(v_lead.owner_id) or not public.sells(auth.uid()) then v_lead.owner_id else auth.uid() end)');

-- Números separados. Lead novo conta para quem encontrou, mesmo depois da passagem.
select pg_temp.patch('dashboard_commercial',
  'select l.*, (l.created_at', 'select l.*, x.finder, (l.created_at',
  'as day from public.leads l
    where (p_owner is null or l.owner_id = p_owner)', 'as day from public.leads l
    cross join lateral (select coalesce((select q.sdr_id from public.opportunities q where q.lead_id = l.id and q.sdr_id is not null limit 1), l.owner_id) as finder) x
    where (p_owner is null or x.finder = p_owner)',
  '  closed as (select o.*,', '  h as (
    select h.sdr_id, h.closer_id, h.opportunity_id from public.v_handoffs h join public.opportunities q on q.id = h.opportunity_id
    left join public.leads l on l.id = q.lead_id left join public.customers c on c.id = q.customer_id
    where h.created_at >= ((select first from b)::timestamp at time zone ''America/Sao_Paulo'') and (p_segment is null or coalesce(l.segment_id, c.segment_id) = p_segment)
  ),
  closed as (select o.*,',
  '''contacts'', x.contacts, ''won'', x.won)', '''contacts'', x.contacts, ''passed'', x.passed, ''received'', x.received, ''won'', x.won, ''lost'', x.lost)',
  'where l.owner_id = pr.id and l.day >= b.first) as leads', 'where l.finder = pr.id and l.day >= b.first) as leads',
  'and is_won and owner_id = pr.id) as won', 'and is_won and owner_id = pr.id) as won,
          (select count(*) from closed where current and is_lost and owner_id = pr.id) as lost,
          (select count(distinct opportunity_id) from h where h.sdr_id = pr.id) as passed,
          (select count(distinct opportunity_id) from h where h.closer_id = pr.id) as received',
  'x.leads + x.contacts + x.won > 0', 'x.leads + x.contacts + x.won + x.lost + x.passed + x.received > 0');

select pg_temp.patch('report_team',
  'select owner_id as id, count(*)::int as n from public.leads where', 'select coalesce((select q.sdr_id from public.opportunities q where q.lead_id = g.id and q.sdr_id is not null limit 1), g.owner_id) as id, count(*)::int as n from public.leads g where',
  '  k as (select id from l', '  hs as (select sdr_id as id, count(distinct opportunity_id)::int as n from public.v_handoffs where created_at >= v_a and created_at < v_b group by 1),
  hc as (select closer_id as id, count(distinct opportunity_id)::int as n from public.v_handoffs where created_at >= v_a and created_at < v_b group by 1),
  k as (select id from hs union select id from hc union select id from l',
  'coalesce(a.n, 0) as contacts,', 'coalesce(a.n, 0) as contacts, coalesce(hs.n, 0) as passed, coalesce(hc.n, 0) as received,',
  'left join o on o.id is not distinct from k.id', 'left join o on o.id is not distinct from k.id left join hs on hs.id is not distinct from k.id left join hc on hc.id is not distinct from k.id',
  '''contacts'', coalesce(sum(contacts), 0),', '''contacts'', coalesce(sum(contacts), 0), ''passed'', coalesce(sum(passed), 0), ''received'', coalesce(sum(received), 0),');

revoke execute on function public.opportunities_handoff_guard(), public.opportunities_handoff_log(), public.leads_closing_guard() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['sells(uuid)', 'pass_to_closer(uuid, uuid, text)', 'return_to_sdr(uuid, text)', 'closers()', 'pipeline_board(uuid, uuid, text, int)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
