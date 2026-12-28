-- =============================================================================
-- LIBARA OS — KPIs E AUDITORIA
-- Duas consultas (lojistas e produtos) com indicadores e falhas de sincronia. O banco entrega os números;
-- os textos, os alertas e o plano de ação ficam em src/lib/kpis.ts. Sem dado suficiente, o valor vem nulo, nunca zero.
-- =============================================================================

-- Metas usadas nos alertas. Nulo = ainda não definido: o indicador avisa em vez de presumir.
insert into public.settings (key, value) values
  ('kpi_targets', '{"contact_hours": 24, "stale_days": 60, "min_margin_pct": null, "commission_pct": null, "logistics_pct": null}') on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- Gasto com captação, por mês e origem: base do CPL e do CAC.
-- -----------------------------------------------------------------------------
create table public.marketing_spend (
  id         uuid primary key default gen_random_uuid(),
  month      date not null check (month = date_trunc('month', month)::date and month >= '2020-01-01'),
  source     text not null check (length(trim(source)) between 2 and 80),
  amount     numeric(14,2) not null check (amount > 0),
  note       text check (length(note) <= 300),
  created_by uuid not null references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index marketing_spend_month_idx on public.marketing_spend (month);
create trigger marketing_spend_audit after insert or update or delete on public.marketing_spend for each row execute function public.audit_trigger();
create or replace function public.marketing_spend_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.month > date_trunc('month', public.today_br()) then raise exception 'Este mês ainda não começou'; end if;
  return new;
end $$;
revoke execute on function public.marketing_spend_guard() from public, anon, authenticated;
create trigger marketing_spend_guard before insert on public.marketing_spend for each row execute function public.marketing_spend_guard();
alter table public.marketing_spend enable row level security;
revoke all on public.marketing_spend from anon, authenticated;
grant select, insert, delete on public.marketing_spend to authenticated;
grant all on public.marketing_spend to service_role;
create policy marketing_spend_select on public.marketing_spend for select to authenticated
  using ((select public.has_permission('reports.view')) and (select public.has_permission('crm.read')));
create policy marketing_spend_insert on public.marketing_spend for insert to authenticated
  with check ((select public.has_permission('crm.manage_goals')) and created_by = (select auth.uid()));
create policy marketing_spend_delete on public.marketing_spend for delete to authenticated
  using ((select public.has_permission('crm.manage_goals')));

create or replace function public.kpi_target(p_key text) returns numeric language sql stable security definer set search_path = public as $$
  select (value ->> p_key)::numeric from public.settings where key = 'kpi_targets'
$$;

-- -----------------------------------------------------------------------------
-- Aba 1: lojistas
-- -----------------------------------------------------------------------------
create or replace function public.kpi_leads(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare
  v jsonb; v_a timestamptz := p_from::timestamp at time zone 'America/Sao_Paulo'; v_b timestamptz := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_before timestamptz := (p_from - (p_to - p_from + 1))::timestamp at time zone 'America/Sao_Paulo';
  v_hours numeric := coalesce(public.kpi_target('contact_hours'), 24);
  v_inactive int := greatest(1, least(365, coalesce((select (value #>> '{customer_inactive,days}')::int from public.settings where key = 'reminders'), 45)));
begin
  perform public.report_guard(p_from, p_to, 'crm.read', 'customers.read', 'orders.read');
  with x as (
    select l.*, coalesce(nullif(trim(l.source), ''), 'Não informada') as origin,
      -- Qualificado: CNPJ com número válido, sabe-se o que a loja vende ou compra, e quanto investe.
      l.status <> 'discarded' and length(l.document) = 14 and public.is_valid_cnpj(l.document)
        and (l.segment_id is not null or nullif(trim(l.products_sold), '') is not null or cardinality(coalesce(b.category_ids, '{}')) > 0)
        and coalesce(l.purchase_potential > 0 or b.budget > 0, false) as qualified
    from public.leads l left join public.buyer_profiles b on b.lead_id = l.id
  ),
  n as (select * from x where created_at >= v_a and created_at < v_b),
  -- Sem contato ou proposta, o tempo fica nulo. Registro com data anterior ao cadastro (importado) conta como zero.
  t as (
    select case when c.at is not null then greatest(0, extract(epoch from c.at - n.created_at)) / 3600 end as contact,
      case when q.at is not null then greatest(0, extract(epoch from q.at - n.created_at)) / 3600 end as proposal
    from n
      cross join lateral (select min(a.occurred_at) as at from public.crm_activities a where a.lead_id = n.id and a.type in ('call', 'whatsapp', 'email', 'visit', 'meeting')) c
      cross join lateral (select min(p.sent_at) as at from public.proposals p where p.lead_id = n.id or p.opportunity_id in (select o.id from public.opportunities o where o.lead_id = n.id)
        or p.customer_id = n.converted_customer_id and p.sent_at >= n.created_at) q
  ),
  o as (select o.customer_id, o.total, o.confirmed_at, (o.confirmed_at at time zone 'America/Sao_Paulo')::date as day from public.orders o where o.confirmed_at is not null and o.status <> 'cancelled'),
  b as (select customer_id, min(confirmed_at) as first, max(confirmed_at) as last, count(*) as orders, count(distinct day) as days, sum(total) as total from o group by 1),
  sp as (select s.source, s.amount from public.marketing_spend s where s.month between date_trunc('month', p_from) and p_to),
  open as (select * from x where status = 'open'),
  phones as (select distinct id, u.p from open cross join lateral unnest(array[phone, whatsapp]) u(p) where u.p is not null),
  wait as (select * from open where last_contact_at is null and created_at < now() - v_hours * interval '1 hour')
  select jsonb_build_object(
    'hours', v_hours, 'inactive', v_inactive,
    'total', (select count(*) from n), 'before', (select count(*) from x where created_at >= v_before and created_at < v_a),
    'valid_doc', (select count(*) from n where length(document) = 14 and public.is_valid_cnpj(document)), 'qualified', (select count(*) from n where qualified),
    'qualified_before', (select count(*) from x where qualified and created_at >= v_before and created_at < v_a),
    'spend', (select sum(amount) from sp), 'new_buyers', (select count(*) from b where first >= v_a and first < v_b),
    'buyers', (select count(*) from b), 'repeat', (select count(*) from b where days > 1), 'revenue', (select sum(total) from b), 'orders', (select coalesce(sum(orders), 0) from b),
    'dormant', (select count(*) from b join public.customers c on c.id = b.customer_id where c.status = 'approved' and public.today_br() - (b.last at time zone 'America/Sao_Paulo')::date >= v_inactive),
    'contacted', (select count(contact) from t), 'contact_avg', (select avg(contact) from t), 'proposed', (select count(proposal) from t), 'proposal_avg', (select avg(proposal) from t),
    'approval', (select jsonb_build_object('approved', count(*) filter (where status = 'approved' and created_at >= v_a), 'rejected', count(*) filter (where status = 'rejected' and created_at >= v_a),
        'approved_before', count(*) filter (where status = 'approved' and created_at < v_a), 'rejected_before', count(*) filter (where status = 'rejected' and created_at < v_a),
        'pending', (select count(*) from public.customers where status = 'pending')) from public.customers where created_at >= v_before and created_at < v_b),
    'sources', (select coalesce(jsonb_agg(to_jsonb(q) order by q.leads desc, q.spend desc nulls last, q.name), '[]') from (
      select max(name) as name, sum(leads)::int as leads, sum(qualified)::int as qualified, sum(buyers)::int as buyers, sum(spend) as spend from (
        select origin as name, 1 as leads, qualified::int as qualified, coalesce(converted_customer_id in (select customer_id from b), false)::int as buyers, null::numeric as spend from n
        union all select trim(source), 0, 0, 0, amount from sp) z group by lower(public.f_unaccent(trim(z.name))) order by 2 desc, 5 desc nulls last limit 12) q),
    'open', (select count(*) from open), 'waiting', (select count(*) from wait),
    'waiting_list', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'name', w.company_name, 'hours', floor(extract(epoch from now() - w.created_at) / 3600), 'owner', coalesce(nullif(p.full_name, ''), p.email::text)) order by w.rating nulls last, w.created_at, w.id), '[]')
      from (select * from wait order by rating nulls last, created_at, id limit 5) w left join public.profiles p on p.id = w.owner_id),
    'audit', jsonb_build_object(
      'no_deal', (select jsonb_build_object('count', count(*), 'items', coalesce((jsonb_agg(jsonb_build_object('id', id, 'name', company_name) order by created_at) filter (where r <= 5)), '[]'))
        from (select id, company_name, created_at, row_number() over (order by created_at) r from open where not exists (select 1 from public.opportunities d where d.lead_id = open.id)) q),
      'repeated', (select jsonb_build_object('count', count(*), 'items', coalesce((jsonb_agg(jsonb_build_object('id', id, 'name', company_name) order by r) filter (where r <= 5)), '[]'))
        from (select l.id, l.company_name, row_number() over (order by l.company_name, l.id) r from open l where exists (select 1 from phones a join phones c on c.p = a.p and c.id <> a.id where a.id = l.id)
          or exists (select 1 from open d where d.document = l.document and d.id <> l.id)) q),
      'customer', (select jsonb_build_object('count', count(*), 'items', coalesce((jsonb_agg(jsonb_build_object('id', id, 'name', company_name) order by r) filter (where r <= 5)), '[]'))
        from (select l.id, l.company_name, row_number() over (order by l.company_name, l.id) r from open l where exists (select 1 from public.customers c where c.document = l.document)) q),
      'no_doc', (select jsonb_build_object('count', count(*), 'items', coalesce((jsonb_agg(jsonb_build_object('id', id, 'name', company_name) order by r) filter (where r <= 5)), '[]'))
        from (select id, company_name, row_number() over (order by rating nulls last, company_name, id) r from open where not coalesce(length(document) = 14 and public.is_valid_cnpj(document), false)) q),
      'no_owner', (select count(*) from open where owner_id is null), 'no_next', (select count(*) from open where next_contact_at is null))
  ) into v;
  return v;
end $$;

-- -----------------------------------------------------------------------------
-- Aba 2: produtos. Venda = pedido confirmado e não cancelado, na data da confirmação, como nos Relatórios.
-- -----------------------------------------------------------------------------
create or replace function public.kpi_products(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare
  v jsonb; v_a timestamptz := p_from::timestamp at time zone 'America/Sao_Paulo'; v_b timestamptz := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_stock boolean := public.has_permission('inventory.read'); v_cost boolean := public.has_permission('inventory.read') or public.has_permission('finance.read') or public.has_permission('pricing.write');
  v_crm boolean := public.has_permission('crm.read') and public.has_permission('customers.read'); v_lots boolean := public.has_permission('lots.read');
  v_stale int := greatest(7, least(365, coalesce(public.kpi_target('stale_days'), 60)))::int; v_min numeric := public.kpi_target('min_margin_pct');
  v_extra numeric := coalesce(public.kpi_target('commission_pct'), 0) + coalesce(public.kpi_target('logistics_pct'), 0);
begin
  perform public.report_guard(p_from, p_to, 'orders.read');
  with i as (
    select o.id as order_id, o.number, o.customer_id, o.customer_name, i.product_id, i.product_name, i.sku, i.quantity, i.line_total,
      case when v_cost then i.line_total - round(k.unit_cost * i.quantity, 2) end as profit
    from public.orders o join public.order_items i on i.order_id = o.id left join public.order_item_costs k on k.order_item_id = i.id
    where o.status <> 'cancelled' and o.confirmed_at >= v_a and o.confirmed_at < v_b
  ),
  s as (
    select i.product_id as id, max(i.product_name) as name, max(i.sku) as sku, sum(i.quantity) as qty, sum(i.line_total) as value, count(distinct i.order_id)::int as orders,
      case when count(i.profit) = count(*) then sum(i.profit) end as profit from i group by 1
  ),
  abc as (
    select s.*, case when before < 0.8 * whole then 'A' when before < 0.95 * whole then 'B' else 'C' end as class
    from (select s.*, coalesce(sum(value) over (order by value desc, name, id rows between unbounded preceding and 1 preceding), 0) as before, sum(value) over () as whole from s where value > 0) s
  ),
  -- Lançamento desfeito não conta, nem o que desfaz.
  m as (
    select m.product_id, sum(m.quantity) filter (where m.type in ('purchase_in', 'adjustment_in')) as entered,
      -sum(m.quantity) filter (where m.type in ('sale_out', 'return_in')) as sold, min(m.created_at) filter (where m.type = 'purchase_in') as since
    from public.stock_movements m where v_stock and m.reversal_of is null and not exists (select 1 from public.stock_movements r where r.reversal_of = m.id) group by 1
  ),
  k as (
    select v.id, v.name, v.sku, v.unit, v.active, v.stock_quantity as stock, v.available_quantity as available, case when v_cost then v.stock_value end as cost_value, v.cost,
      public.today_br() - (v.idle_since at time zone 'America/Sao_Paulo')::date as idle, m.entered, m.sold, m.since,
      -- Oferecido: esteve em proposta enviada ou em pedido nos últimos 60 dias.
      exists (select 1 from public.proposal_items q join public.proposals p on p.id = q.proposal_id where q.product_id = v.id and p.sent_at > now() - interval '60 days')
        or exists (select 1 from public.order_items q join public.orders o on o.id = q.order_id where q.product_id = v.id and o.created_at > now() - interval '60 days') as offered,
      coalesce((select sum(q.quantity) from public.order_items q join public.orders o on o.id = q.order_id where q.product_id = v.id and o.status <> 'cancelled' and o.confirmed_at > now() - interval '60 days'), 0) as recent
    from public.v_stock v left join m on m.product_id = v.id where v_stock
  ),
  stale as (select * from k where stock > 0 and idle >= v_stale),
  gone as (select k.*, abc.class from k left join abc on abc.id = k.id where k.active and k.available <= 0 and k.recent > 0),
  g as (
    select order_id as id, max(number) as number, max(customer_name) as name, case when count(profit) = count(*) and sum(line_total) > 0 then round(sum(profit) / sum(line_total) * 100 - v_extra, 1) end as margin
    from i group by 1
  ),
  low as (select * from g where margin < v_min),
  unshipped as (
    select distinct o.id, o.number, o.customer_name as name from public.orders o join public.order_items q on q.order_id = o.id
    where v_stock and o.status in ('shipped', 'delivered') and not exists (select 1 from public.stock_movements z where z.reference_type = 'order' and z.reference_id = o.id::text and z.product_id = q.product_id
      and z.type = 'sale_out' and not exists (select 1 from public.stock_movements r where r.reversal_of = z.id))
  ),
  wrong as (select p.id, p.name from public.products p where v_stock and p.stock_quantity <> coalesce((select sum(z.quantity) from public.stock_movements z where z.product_id = p.id), 0)),
  promised as (
    select distinct p.id, p.number, coalesce(nullif(c.trade_name, ''), c.legal_name, l.company_name) as name
    from public.proposals p join (select proposal_id, product_id, sum(quantity) as quantity from public.proposal_items group by 1, 2) q on q.proposal_id = p.id
      join public.products r on r.id = q.product_id left join public.customers c on c.id = p.customer_id left join public.leads l on l.id = p.lead_id
    where v_stock and p.status = 'sent' and (p.valid_until is null or p.valid_until >= public.today_br()) and q.quantity > r.stock_quantity - r.reserved_quantity
      and not exists (select 1 from public.orders o where o.proposal_id = p.id and o.status <> 'cancelled')
  ),
  want as (
    select c.id, c.name::text as name, count(*)::int as stores from public.v_buyers b cross join lateral unnest(b.category_ids) u(id) join public.categories c on c.id = u.id
    where v_crm and b.available and not exists (select 1 from public.products p join public.categories pc on pc.id = p.category_id where p.active and p.stock_quantity > p.reserved_quantity and c.id in (pc.id, pc.parent_id))
      and not exists (select 1 from public.lots t join public.categories pc on pc.id = t.category_id where t.status = 'published' and c.id in (pc.id, pc.parent_id)) group by 1, 2
  )
  select jsonb_build_object('stock', v_stock, 'costs', v_cost, 'crm', v_crm, 'stale_days', v_stale, 'days', p_to - p_from + 1,
    'targets', (select value from public.settings where key = 'kpi_targets'),
    'value', (select coalesce(sum(value), 0) from s), 'orders', (select count(*) from g),
    'known', (select coalesce(sum(line_total), 0) from i where profit is not null), 'profit', (select sum(profit) from i),
    'abc', (select coalesce(jsonb_agg(to_jsonb(q) order by q.class), '[]') from (select class, count(*)::int as count, sum(value) as value from abc group by 1) q),
    'top', (select coalesce(jsonb_agg(to_jsonb(q) order by q.value desc, q.name), '[]') from (
      select a.id, a.name, a.sku, a.class, a.qty, a.value, a.orders, a.profit, p.unit, case when v_stock then p.stock_quantity - p.reserved_quantity end as available,
        k.entered, k.sold, public.today_br() - (k.since at time zone 'America/Sao_Paulo')::date as days_here
      from abc a left join public.products p on p.id = a.id left join k on k.id = a.id order by a.value desc, a.name limit 10) q),
    'categories', (select coalesce(jsonb_agg(to_jsonb(q) order by q.value desc, q.name), '[]') from (
      select coalesce(c.name::text, 'Sem categoria') as name, sum(s.value) as value, count(*)::int as products from s left join public.products p on p.id = s.id left join public.categories c on c.id = p.category_id group by 1 order by 2 desc limit 6) q),
    -- Giro geral: peso de cada produto pelo custo, para não somar caixas com metros.
    'turnover', (select case when v_cost and sum(entered * cost) > 0 then round(least(1, greatest(0, sum(least(sold, entered) * cost) / sum(entered * cost))) * 100, 1) end from (select entered, coalesce(sold, 0) as sold, cost from k where entered > 0 and cost > 0) q),
    'idle_avg', (select round(avg(idle)) from k where stock > 0),
    'with_stock', (select count(*) from public.products p where p.active and p.stock_quantity > p.reserved_quantity),
    'lots', case when v_lots then (select jsonb_build_object('published', count(*) filter (where status = 'published'), 'reserved', count(*) filter (where status = 'reserved'), 'sold', count(*) filter (where status = 'sold'),
      'days', (select round(avg(extract(epoch from e.sold - e.published) / 86400), 1) from (select min(created_at) filter (where status = 'published') as published, max(created_at) filter (where status = 'sold') as sold
        from public.lot_events where lot_id in (select id from public.lots where status = 'sold') group by lot_id) e where e.published is not null)) from public.lots) end,
    'stale', (select jsonb_build_object('count', count(*), 'value', sum(cost_value), 'not_offered', count(*) filter (where not offered)) from stale),
    'stale_list', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from (select id, name, unit, stock, cost_value, idle, offered from stale order by cost_value desc nulls last, idle desc, name limit 5) q),
    'gone', (select count(*) from gone), 'gone_list', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from (select id, name, unit, recent, class from gone order by class nulls last, recent desc, name limit 5) q),
    'low', (select jsonb_build_object('count', count(*), 'items', coalesce((select jsonb_agg(to_jsonb(q)) from (select id, number, name, margin from low order by margin, number limit 5) q), '[]')) from low),
    'unshipped', (select jsonb_build_object('count', count(*), 'items', coalesce((select jsonb_agg(to_jsonb(q)) from (select * from unshipped order by number limit 5) q), '[]')) from unshipped),
    'wrong', (select jsonb_build_object('count', count(*), 'items', coalesce((select jsonb_agg(to_jsonb(q)) from (select * from wrong order by name limit 5) q), '[]')) from wrong),
    'promised', (select jsonb_build_object('count', count(*), 'items', coalesce((select jsonb_agg(to_jsonb(q)) from (select * from promised order by number limit 5) q), '[]')) from promised),
    'want', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from (select * from want order by stores desc, name limit 5) q),
    'open_leads', case when v_crm then (select count(*) from public.leads where status = 'open') end,
    -- Quem compra os produtos A, e em quanto tempo depois de entrar como lead.
    'buyers', case when v_crm then (select coalesce(jsonb_agg(to_jsonb(q) order by q.value desc, q.name), '[]') from (
      select coalesce(sg.name::text, 'Sem segmento') as name, sum(i.line_total) as value, count(distinct i.customer_id)::int as customers,
        (select round(avg(greatest(0, extract(epoch from f.first - l.created_at) / 86400))) from public.leads l join lateral (select min(o.confirmed_at) as first from public.orders o where o.customer_id = l.converted_customer_id and o.status <> 'cancelled') f on f.first is not null
          where l.converted_customer_id = any (array_agg(i.customer_id))) as days
      from i join abc a on a.id = i.product_id and a.class = 'A' left join public.customers c on c.id = i.customer_id left join public.segments sg on sg.id = c.segment_id group by 1 order by 2 desc limit 5) q) end
  ) into v;
  return v;
end $$;

do $$
declare f text;
begin
  revoke execute on function public.kpi_target(text) from public, anon, authenticated;
  foreach f in array array['kpi_leads(date, date)', 'kpi_products(date, date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
