-- =============================================================================
-- LIBARA OS — 0028 RELATÓRIOS (Fase 6)
-- Quatro consultas por período, em dias de São Paulo. Rodam com o acesso de quem pede (security invoker): as políticas
-- de cada tabela continuam valendo. Venda = pedido confirmado e não cancelado, na data da confirmação, como no Dashboard.
-- =============================================================================
create or replace function public.report_guard(p_from date, p_to date, variadic p_needs text[]) returns void language plpgsql stable set search_path = public as $$
declare n text;
begin
  foreach n in array array_append(p_needs, 'reports.view') loop
    if not public.has_permission(n) then raise exception 'Você não tem permissão para ver este relatório' using errcode = '42501'; end if;
  end loop;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Confira as datas do período'; end if;
  if p_to - p_from > 731 then raise exception 'O período pode ter até 2 anos'; end if;
end $$;

-- Vendas por dia/semana/mês, cliente, vendedor, segmento, produto, categoria ou uma a uma.
-- Sem laço aninhado: o banco subestima as linhas dos blocos abaixo e compararia cada venda com todas as outras.
create or replace function public.report_sales(p_from date, p_to date, p_group text default 'period', p_owner uuid default null, p_limit int default 1000)
returns jsonb language plpgsql stable set search_path = public set plan_cache_mode = force_custom_plan set enable_nestloop = off as $$
declare v jsonb; v_unit text := case when p_to - p_from <= 31 then 'day' when p_to - p_from <= 124 then 'week' else 'month' end;
begin
  perform public.report_guard(p_from, p_to, 'orders.read');
  if p_group not in ('period', 'order', 'customer', 'seller', 'segment', 'product', 'category') then raise exception 'Relatório inválido'; end if;
  if p_group = 'segment' and not public.has_permission('customers.read') or p_group = 'category' and not public.has_permission('products.read') then
    raise exception 'Você não tem permissão para ver este relatório' using errcode = '42501';
  end if;
  with s as (
    select o.id, o.number, o.customer_id, o.customer_name, o.seller_id, o.total, o.shipping_total, x.day, x.day >= p_from as current
    from public.orders o cross join lateral (select (o.confirmed_at at time zone 'America/Sao_Paulo')::date as day) x
    where o.status <> 'cancelled' and o.confirmed_at >= (p_from - (p_to - p_from + 1))::timestamp at time zone 'America/Sao_Paulo'
      and o.confirmed_at < (p_to + 1)::timestamp at time zone 'America/Sao_Paulo' and (p_owner is null or o.seller_id = p_owner)
  ),
  i as (
    select s.id as order_id, i.product_id, i.product_name, i.sku, i.quantity, i.line_total, i.line_total - round(k.unit_cost * i.quantity, 2) as profit
    from s join public.order_items i on i.order_id = s.id left join public.order_item_costs k on k.order_item_id = i.id where s.current
  ),
  -- Lucro só quando há custo de todos os itens do grupo.
  n as (select order_id, sum(line_total) as items, case when count(profit) = count(*) then sum(profit) end as profit from i group by 1),
  g as (
    select case p_group when 'period' then date_trunc(v_unit, s.day)::date::text when 'order' then s.id::text when 'customer' then s.customer_id::text
        when 'seller' then s.seller_id::text else c.segment_id::text end as key,
      max(case p_group when 'order' then s.number when 'customer' then s.customer_name when 'seller' then coalesce(nullif(r.full_name, ''), r.email::text) when 'segment' then sg.name::text end) as name,
      max(case p_group when 'order' then s.customer_name when 'customer' then sg.name::text end) as detail,
      max(case when p_group = 'order' then coalesce(nullif(r.full_name, ''), r.email::text) end) as seller, max(s.day) as last,
      count(*)::int as sales, count(distinct s.customer_id)::int as customers, null::numeric as quantity, null::text as unit, sum(s.total) as value, sum(s.shipping_total) as shipping,
      sum(n.items) as items, case when count(n.profit) = count(*) then sum(n.profit) end as profit
    from s left join n on n.order_id = s.id left join public.customers c on c.id = s.customer_id left join public.segments sg on sg.id = c.segment_id left join public.profiles r on r.id = s.seller_id
    where s.current and p_group not in ('product', 'category') group by 1
    union all
    select case p_group when 'product' then i.product_id::text else q.category_id::text end,
      max(case p_group when 'product' then i.product_name else ct.name end), max(case when p_group = 'product' then i.sku end), null, max(s.day),
      count(distinct i.order_id)::int, count(distinct s.customer_id)::int, case when p_group = 'product' then sum(i.quantity) end, max(case when p_group = 'product' then q.unit end), sum(i.line_total), 0,
      sum(i.line_total), case when count(i.profit) = count(*) then sum(i.profit) end
    from i join s on s.id = i.order_id left join public.products q on q.id = i.product_id left join public.categories ct on ct.id = q.category_id
    where p_group in ('product', 'category') group by 1
  )
  select jsonb_build_object('unit', v_unit, 'count', (select count(*) from g),
    'totals', (select jsonb_build_object('value', coalesce(sum(total) filter (where current), 0), 'before', coalesce(sum(total) filter (where not current), 0),
        'sales', count(*) filter (where current), 'sales_before', count(*) filter (where not current), 'customers', count(distinct customer_id) filter (where current),
        'shipping', coalesce(sum(shipping_total) filter (where current), 0), 'items', (select coalesce(sum(line_total), 0) from i),
        'profit', (select case when count(*) > 0 and count(profit) = count(*) then sum(profit) end from i)) from s),
    'rows', (select coalesce(jsonb_agg(to_jsonb(t) - 'o1' - 'o2'), '[]') from (
      select g.*, case when p_group in ('period', 'order') then g.last end as o1, case when p_group not in ('period', 'order') then g.value end as o2
      from g order by case when p_group = 'period' then key end, 14 desc nulls last, 15 desc nulls last, name limit least(greatest(p_limit, 1), 5000)) t)) into v;
  return v;
end $$;

-- Posição do estoque hoje, com o que entrou e saiu no período. Lançamento desfeito não conta.
create or replace function public.report_stock(p_from date, p_to date, p_show text default 'all', p_limit int default 1000)
returns jsonb language plpgsql stable set search_path = public set plan_cache_mode = force_custom_plan as $$
declare v jsonb;
begin
  perform public.report_guard(p_from, p_to, 'inventory.read');
  with m as (
    select m.product_id, sum(m.quantity) filter (where m.quantity > 0) as qty_in, -sum(m.quantity) filter (where m.quantity < 0) as qty_out
    from public.stock_movements m
    where m.created_at >= p_from::timestamp at time zone 'America/Sao_Paulo' and m.created_at < (p_to + 1)::timestamp at time zone 'America/Sao_Paulo' and m.reversal_of is null
      and not exists (select 1 from public.stock_movements r where r.reversal_of = m.id)
    group by 1
  ),
  s as (
    select v.id, v.name, v.sku, v.category_name as category, v.unit, v.stock_quantity as quantity, v.reserved_quantity as reserved, v.available_quantity as available, v.min_stock as minimum,
      v.situation, v.cost, v.stock_value as value, coalesce(m.qty_in, 0) as qty_in, coalesce(m.qty_out, 0) as qty_out
    from public.v_stock v left join m on m.product_id = v.id
  ),
  f as (select * from s where case p_show when 'low' then situation = 'low' when 'out' then situation = 'out' when 'idle' then quantity > 0 and qty_out = 0 when 'moved' then qty_in + qty_out > 0 else true end)
  select jsonb_build_object('count', (select count(*) from f),
    'totals', (select jsonb_build_object('products', count(*), 'low', count(*) filter (where situation = 'low'), 'out', count(*) filter (where situation = 'out'),
      'idle', count(*) filter (where quantity > 0 and qty_out = 0), 'value', sum(value), 'uncosted', count(*) filter (where quantity > 0 and cost is null)) from s),
    'value', (select sum(value) from f),
    'rows', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (select * from f order by value desc nulls last, name limit least(greatest(p_limit, 1), 5000)) t)) into v;
  return v;
end $$;

-- Parcelas pelo vencimento.
create or replace function public.report_finance(p_from date, p_to date, p_show text default 'all', p_limit int default 1000)
returns jsonb language plpgsql stable set search_path = public set plan_cache_mode = force_custom_plan as $$
declare v jsonb;
begin
  perform public.report_guard(p_from, p_to, 'reports.finance');
  with a as (
    select r.id, r.order_id, o.number, coalesce(nullif(o.customer_name, ''), nullif(c.trade_name, ''), c.legal_name, r.description) as customer, r.installment, r.installments, r.due_date as due,
      r.amount, r.paid_amount as paid, greatest(r.amount - r.paid_amount, 0) as open, (r.paid_at at time zone 'America/Sao_Paulo')::date as paid_on, o.payment_method as method,
      case when r.status = 'paid' or r.paid_amount >= r.amount then 'paid' when r.due_date < public.today_br() then 'overdue' else 'open' end as situation
    from public.receivables r left join public.orders o on o.id = r.order_id left join public.customers c on c.id = r.customer_id where r.status <> 'cancelled'
  ),
  s as (select * from a where due between p_from and p_to),
  f as (select * from s where p_show = 'all' or situation = p_show)
  select jsonb_build_object('count', (select count(*) from f),
    'totals', (select jsonb_build_object('amount', coalesce(sum(amount), 0), 'paid', coalesce(sum(paid), 0), 'open', coalesce(sum(open) filter (where situation = 'open'), 0),
      'overdue', coalesce(sum(open) filter (where situation = 'overdue'), 0), 'late', count(*) filter (where situation = 'overdue')) from s),
    -- Tudo o que está vencido hoje, mesmo fora do período.
    'overdue_all', (select coalesce(sum(open), 0) from a where situation = 'overdue'),
    'shown', (select jsonb_build_object('amount', coalesce(sum(amount), 0), 'paid', coalesce(sum(paid), 0), 'open', coalesce(sum(open), 0)) from f),
    'rows', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (select * from f order by due, customer, installment limit least(greatest(p_limit, 1), 5000)) t)) into v;
  return v;
end $$;

-- Trabalho de cada pessoa. Vendas só para quem vê pedidos. Quem não fez nada no período não aparece.
create or replace function public.report_team(p_from date, p_to date)
returns jsonb language plpgsql stable set search_path = public set plan_cache_mode = force_custom_plan as $$
declare v jsonb; v_a timestamptz := p_from::timestamp at time zone 'America/Sao_Paulo'; v_b timestamptz := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  perform public.report_guard(p_from, p_to, 'crm.read');
  with l as (select owner_id as id, count(*)::int as n from public.leads where created_at >= v_a and created_at < v_b group by 1),
  a as (select user_id as id, count(*)::int as n from public.crm_activities where type in ('call', 'whatsapp', 'email', 'visit', 'meeting') and occurred_at >= v_a and occurred_at < v_b group by 1),
  p as (select created_by as id, count(*)::int as n from public.proposals where sent_at >= v_a and sent_at < v_b group by 1),
  d as (select o.owner_id as id, count(*) filter (where s.is_won)::int as won, count(*) filter (where s.is_lost)::int as lost
    from public.opportunities o join public.pipeline_stages s on s.id = o.stage_id where (s.is_won or s.is_lost) and o.closed_at >= v_a and o.closed_at < v_b group by 1),
  o as (select seller_id as id, count(*)::int as n, sum(total) as value from public.orders where status <> 'cancelled' and confirmed_at >= v_a and confirmed_at < v_b group by 1),
  k as (select id from l union select id from a union select id from p union select id from d union select id from o),
  t as (
    select k.id, coalesce(nullif(r.full_name, ''), r.email::text, 'Sem responsável') as name, coalesce(l.n, 0) as leads, coalesce(a.n, 0) as contacts, coalesce(p.n, 0) as proposals,
      coalesce(d.won, 0) as won, coalesce(d.lost, 0) as lost, coalesce(o.n, 0) as sales, coalesce(o.value, 0) as value
    from k left join public.profiles r on r.id = k.id left join l on l.id is not distinct from k.id left join a on a.id is not distinct from k.id left join p on p.id is not distinct from k.id
      left join d on d.id is not distinct from k.id left join o on o.id is not distinct from k.id
  )
  select jsonb_build_object('count', count(*), 'sees_sales', public.has_permission('orders.read'),
    'totals', jsonb_build_object('leads', coalesce(sum(leads), 0), 'contacts', coalesce(sum(contacts), 0), 'proposals', coalesce(sum(proposals), 0), 'won', coalesce(sum(won), 0), 'lost', coalesce(sum(lost), 0),
      'sales', coalesce(sum(sales), 0), 'value', coalesce(sum(value), 0)),
    'lost_reasons', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'count', x.n) order by x.n desc, x.name), '[]') from (
      select coalesce(min(nullif(trim(q.lost_reason), '')), 'Sem motivo') as name, count(*) as n from public.opportunities q join public.pipeline_stages s on s.id = q.stage_id
      where s.is_lost and q.closed_at >= v_a and q.closed_at < v_b group by lower(public.f_unaccent(trim(coalesce(q.lost_reason, '')))) order by 2 desc, 1 limit 10) x),
    'rows', coalesce(jsonb_agg(to_jsonb(t) order by value desc, won desc, contacts desc, leads desc, name), '[]')) into v from t;
  return v;
end $$;

do $$
declare f text;
begin
  foreach f in array array['report_guard(date, date, text[])', 'report_sales(date, date, text, uuid, int)', 'report_stock(date, date, text, int)', 'report_finance(date, date, text, int)', 'report_team(date, date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
