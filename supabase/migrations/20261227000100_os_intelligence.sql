-- =============================================================================
-- LIBARA OS — 0026 INTELIGÊNCIA COMERCIAL (Fase 5, parte 2)
-- Tudo sai das vendas confirmadas (pedido cancelado não conta) e do estoque. Cada item traz os números que o justificam.
-- =============================================================================

-- Clientes: comprando menos, parados e maiores.
create or replace function public.intel_customers(p_show text default 'falling', p_days int default 60, p_owner uuid default null, p_limit int default 20, p_offset int default 0)
returns jsonb language sql stable set search_path = public as $$
  with cfg as (
    select public.today_br() as d, greatest(7, least(365, p_days)) as w,
      greatest(1, least(365, coalesce((select (value #>> '{customer_inactive,days}')::int from public.settings where key = 'reminders'), 45))) as inactive
  ),
  o as (
    select o.customer_id, o.total, (o.confirmed_at at time zone 'America/Sao_Paulo')::date as day from public.orders o
    where o.confirmed_at is not null and o.status <> 'cancelled' and (select public.has_permission('orders.read')) and (select public.has_permission('customers.read'))
  ),
  x as (
    select o.customer_id, max(o.day) as last,
      coalesce(sum(o.total) filter (where o.day > d - w), 0) as now, coalesce(sum(o.total) filter (where o.day <= d - w and o.day > d - 2 * w), 0) as before,
      coalesce(sum(o.total) filter (where o.day > d - 365), 0) as year, count(*) filter (where o.day > d - 365) as sales,
      -- Ritmo: só com três dias de compra ou mais no último ano.
      case when count(distinct o.day) filter (where o.day > d - 365) >= 3
        then round((max(o.day) - min(o.day) filter (where o.day > d - 365))::numeric / (count(distinct o.day) filter (where o.day > d - 365) - 1)) end as every
    from o cross join cfg group by 1
  ),
  c as (
    select c.id, coalesce(nullif(c.trade_name, ''), c.legal_name) as name, c.phone, c.status, coalesce(nullif(p.full_name, ''), p.email::text) as seller,
      x.last, d - x.last as days, x.now, x.before, x.year, x.sales, x.every,
      c.status = 'approved' and d - x.last >= inactive as stopped,
      x.before > 0 and x.now <= x.before * 0.7 and not (x.now = 0 and x.every is not null and d - x.last <= x.every * 1.5) as fewer,
      x.every is not null and d - x.last > greatest(x.every * 1.5, x.every + 7) as late
    from x cross join cfg join public.customers c on c.id = x.customer_id left join public.profiles p on p.id = c.assigned_seller_id
    where p_owner is null or c.assigned_seller_id = p_owner
  ),
  g as (select c.*, c.status = 'approved' and not c.stopped and (c.fewer or c.late) as falling from c),
  r as (
    select g.*, case p_show when 'falling' then g.before - g.now else g.year end as rank from g
    where case p_show when 'falling' then g.falling when 'stopped' then g.stopped else g.year > 0 end
  )
  select jsonb_build_object('window', (select w from cfg), 'inactive', (select inactive from cfg),
    'falling', (select count(*) from g where falling), 'stopped', (select count(*) from g where stopped), 'buyers', (select count(*) from g where year > 0),
    'lost', (select coalesce(sum(before - now), 0) from g where falling and fewer), 'year', (select coalesce(sum(year), 0) from g),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'phone', t.phone, 'seller', t.seller, 'last', t.last, 'days', t.days, 'now', t.now, 'before', t.before,
        'year', t.year, 'sales', t.sales, 'every', t.every, 'fewer', t.fewer, 'late', t.late) order by t.rank desc, t.name, t.id), '[]')
      from (select * from r order by rank desc, name, id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) t))
$$;

-- Produtos: acabando, parados e mais vendidos. Sem acesso ao estoque, só os mais vendidos.
create or replace function public.intel_products(p_show text default 'ending', p_days int default 60, p_limit int default 20, p_offset int default 0)
returns jsonb language sql stable set search_path = public as $$
  with cfg as (select public.today_br() as d, greatest(7, least(365, p_days)) as w),
  sold as (
    select i.product_id, max(i.product_name) as name,
      coalesce(sum(i.quantity) filter (where x.day > d - w), 0) as qty, coalesce(sum(i.line_total) filter (where x.day > d - w), 0) as value,
      coalesce(sum(i.quantity) filter (where x.day <= d - w), 0) as qty_before, coalesce(sum(i.line_total) filter (where x.day <= d - w), 0) as value_before
    from cfg cross join public.orders o cross join lateral (select (o.confirmed_at at time zone 'America/Sao_Paulo')::date as day) x join public.order_items i on i.order_id = o.id
    where o.status <> 'cancelled' and x.day > d - 2 * w and (select public.has_permission('orders.read')) group by 1
  ),
  s as (
    select v.id, v.name, v.unit, v.cover, v.active, v.allow_fraction, v.available_quantity as available, v.stock_quantity as stock, v.stock_value as cost_value, v.idle_since,
      d - (v.idle_since at time zone 'America/Sao_Paulo')::date as idle, coalesce(sold.qty, 0) as qty, sp.lead_time_days as lead,
      -- Produto novo: divide pelos dias em que ele existe (no mínimo 7).
      coalesce(sold.qty, 0) / greatest(7, least(w, d - (p.created_at at time zone 'America/Sao_Paulo')::date + 1)) as pace
    from cfg cross join public.v_stock v join public.products p on p.id = v.id left join sold on sold.product_id = v.id
      left join public.supplier_products sp on sp.product_id = v.id and sp.is_preferred
  ),
  k as (
    select s.*, case when s.pace > 0 then floor(greatest(s.available, 0) / s.pace) end as cover_days,
      s.active and s.pace > 0 and (s.available <= 0 or s.available / s.pace <= greatest(15, coalesce(s.lead, 0) + 7)) as ending,
      s.stock > 0 and s.idle >= (select w from cfg) as stale
    from s
  ),
  r as (
    select id, name, unit, cover, available, stock, cost_value, idle, qty, null::numeric as value, null::numeric as qty_before, null::numeric as value_before, lead, cover_days,
      -- Para cobrir a entrega do fornecedor e mais 30 dias.
      case when ending then greatest(ceil(pace * (coalesce(lead, 0) + 30) - available), 0) end as buy,
      case p_show when 'ending' then -coalesce(cover_days, 0) else coalesce(cost_value, 0) end as rank, idle as rank2
    from k where case p_show when 'ending' then ending when 'idle' then stale else false end
    union all
    select sold.product_id, coalesce(v.name, sold.name), coalesce(v.unit, 'un'), v.cover, null, null, null, null, sold.qty, sold.value, sold.qty_before, sold.value_before, null, null, null, sold.value, 0
    from sold left join public.v_products v on v.id = sold.product_id where p_show = 'top' and sold.value > 0
  )
  select jsonb_build_object('window', (select w from cfg), 'stock', public.has_permission('inventory.read'),
    'ending', (select count(*) from k where ending), 'idle', (select count(*) from k where stale), 'sold', (select count(*) from sold where value > 0),
    'idle_value', (select sum(cost_value) from k where stale), 'value', (select coalesce(sum(value), 0) from sold),
    'rows', (select coalesce(jsonb_agg(to_jsonb(t) - 'rank' - 'rank2' order by t.rank desc, t.rank2 desc, t.name, t.id), '[]')
      from (select * from r order by rank desc, rank2 desc, name, id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) t))
$$;

-- -----------------------------------------------------------------------------
-- Metas por mês: da empresa (user_id nulo) e de cada pessoa. Gravação só pela função.
-- -----------------------------------------------------------------------------
drop policy sales_goals_write on public.sales_goals;
drop policy sales_goals_select on public.sales_goals;
create policy sales_goals_select on public.sales_goals for select to authenticated using ((select public.has_permission('reports.view')));
revoke all on public.sales_goals from anon, authenticated;
grant select on public.sales_goals to authenticated;
create trigger sales_goals_audit after insert or delete or update of target_amount on public.sales_goals for each row execute function public.audit_trigger();

-- Vendido no mês pela pessoa (nulo: empresa toda).
create or replace function public.sold_in_month(p_month date, p_user uuid) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(o.total), 0) from public.orders o where o.status <> 'cancelled'
    and o.confirmed_at >= p_month::timestamp at time zone 'America/Sao_Paulo' and o.confirmed_at < (p_month + interval '1 month') at time zone 'America/Sao_Paulo'
    and (p_user is null or o.seller_id = p_user)
$$;

create or replace function public.goals_overview(p_month date default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_today date := public.today_br(); v_month date := date_trunc('month', coalesce(p_month, v_today))::date;
begin
  if not public.has_permission('reports.view') or not public.has_permission('orders.read') then raise exception 'Você não tem permissão para ver as metas' using errcode = '42501'; end if;
  return jsonb_build_object('month', v_month, 'today', v_today, 'can_edit', public.has_permission('crm.manage_goals') and v_month >= date_trunc('month', v_today),
    'company', jsonb_build_object('target', (select g.target_amount from public.sales_goals g where g.user_id is null and g.period_start = v_month and g.period_end = (v_month + interval '1 month - 1 day')::date),
      'sold', public.sold_in_month(v_month, null)),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'target', x.target, 'sold', x.sold) order by x.sold desc, x.target desc nulls last, x.name), '[]') from (
      select p.id, coalesce(nullif(p.full_name, ''), p.email::text) as name, g.target_amount as target, public.sold_in_month(v_month, p.id) as sold,
        p.is_active and public.has_permission_for(p.id, 'crm.write') as sells
      from public.profiles p left join public.sales_goals g on g.user_id = p.id and g.period_start = v_month and g.period_end = (v_month + interval '1 month - 1 day')::date
      where p.kind = 'staff') x where x.sells or x.target is not null or x.sold > 0),
    'history', (select jsonb_agg(jsonb_build_object('month', m::date, 'sold', public.sold_in_month(m::date, null),
        'target', (select g.target_amount from public.sales_goals g where g.user_id is null and g.period_start = m::date and g.period_end = (m + interval '1 month - 1 day')::date)) order by m)
      from generate_series(v_month - interval '5 months', v_month, interval '1 month') m));
end $$;

-- p_goals: [{"user": uuid ou nulo (empresa), "amount": valor ou nulo (sem meta)}]
create or replace function public.save_goals(p_month date, p_goals jsonb) returns void language plpgsql security definer set search_path = public as $$
declare g record; v_end date := (p_month + interval '1 month - 1 day')::date;
begin
  if not public.has_permission('crm.manage_goals') then raise exception 'Você não tem permissão para definir metas' using errcode = '42501'; end if;
  if p_month is null or p_month <> date_trunc('month', p_month)::date then raise exception 'Mês inválido'; end if;
  if p_month < date_trunc('month', public.today_br())::date then raise exception 'Este mês já terminou. A meta dele não muda mais'; end if;
  if p_month > public.today_br() + 366 then raise exception 'Escolha um mês mais próximo'; end if;
  if jsonb_typeof(p_goals) is distinct from 'array' or jsonb_array_length(p_goals) > 200 then raise exception 'Metas inválidas'; end if;
  for g in select nullif(e ->> 'user', '')::uuid as uid, round((e ->> 'amount')::numeric, 2) as amount from jsonb_array_elements(p_goals) e loop
    if g.amount is null then
      delete from public.sales_goals where user_id is not distinct from g.uid and period_start = p_month and period_end = v_end;
      continue;
    end if;
    if g.amount <= 0 or g.amount > 999999999 then raise exception 'Informe uma meta maior que zero'; end if;
    if g.uid is not null and not exists (select 1 from public.profiles where id = g.uid and kind = 'staff' and is_active) then raise exception 'Pessoa não encontrada na equipe'; end if;
    -- Meta que já nasce batida não gera aviso; se subir, o aviso volta a valer.
    insert into public.sales_goals (user_id, period_start, period_end, target_amount, reached_notified_at, created_by)
      values (g.uid, p_month, v_end, g.amount, case when public.sold_in_month(p_month, g.uid) >= g.amount then now() end, auth.uid())
    on conflict (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), period_start, period_end) do update
      set target_amount = excluded.target_amount, reached_notified_at = excluded.reached_notified_at where sales_goals.target_amount <> excluded.target_amount;
  end loop;
end $$;

-- Ao confirmar a venda que bate a meta, avisa no sino uma vez.
create or replace function public.orders_goal_reached() returns trigger language plpgsql security definer set search_path = public as $$
declare g record; v_day date := (new.confirmed_at at time zone 'America/Sao_Paulo')::date; v_name text; v_text text;
begin
  for g in select * from public.sales_goals where v_day between period_start and period_end and (user_id is null or user_id = new.seller_id) and reached_notified_at is null order by id for update loop
    continue when public.sold_in_month(g.period_start, g.user_id) < g.target_amount;
    update public.sales_goals set reached_notified_at = now() where id = g.id;
    v_text := 'Meta de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from g.period_start)::int] || ': ' || public.format_brl(g.target_amount) || '.';
    if g.user_id is null then
      perform public.notify_staff('reports.view', 'goal.reached', 'A LIBARA bateu a meta do mês!', v_text, '/admin/inteligencia/metas');
    else
      select coalesce(nullif(full_name, ''), email::text) into v_name from public.profiles where id = g.user_id;
      perform public.notify_user(g.user_id, 'goal.reached', 'Você bateu a sua meta do mês!', v_text, '/admin/inteligencia/metas');
      insert into public.notifications (user_id, type, title, body, link)
      select p.id, 'goal.reached', v_name || ' bateu a meta do mês', v_text, '/admin/inteligencia/metas' from public.profiles p
      where p.kind = 'staff' and p.is_active and p.id <> g.user_id and public.has_permission_for(p.id, 'crm.manage_goals');
    end if;
  end loop;
  return null;
end $$;
-- confirmed_at é preenchido por orders_status_guard quando o status muda.
create trigger orders_goal_reached after update of status on public.orders for each row
  when (old.confirmed_at is null and new.confirmed_at is not null and new.status <> 'cancelled') execute function public.orders_goal_reached();

revoke execute on function public.sold_in_month(date, uuid), public.orders_goal_reached() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['intel_customers(text, int, uuid, int, int)', 'intel_products(text, int, int, int)', 'goals_overview(date)', 'save_goals(date, jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
