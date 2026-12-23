-- =============================================================================
-- LIBARA OS — 0019 DASHBOARD: COMPARAÇÃO NO GRÁFICO (Fase 2, parte 4)
-- Mesma consulta da 0018; a série passa a trazer as vendas fechadas e o período anterior.
-- Só leitura, com as mesmas permissões.
-- =============================================================================
create or replace function public.dashboard_commercial(p_period text default '30d', p_owner uuid default null, p_segment uuid default null)
returns jsonb language sql stable set search_path = public as $$
  with today as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  p as (
    select d as last,
      case p_period when '7d' then d - 6 when '13w' then date_trunc('week', d)::date - 84
        when '12m' then (date_trunc('month', d) - interval '11 months')::date else d - 29 end as first,
      case p_period when '13w' then 'week' when '12m' then 'month' else 'day' end as unit
    from today
  ),
  b as (select p.*, p.first - (p.last - p.first + 1) as before from p),
  l as (
    select l.*, (l.created_at at time zone 'America/Sao_Paulo')::date as day from public.leads l
    where (p_owner is null or l.owner_id = p_owner) and (p_segment is null or l.segment_id = p_segment)
  ),
  o as (
    select o.*, s.is_won, s.is_lost, (o.closed_at at time zone 'America/Sao_Paulo')::date as day,
      coalesce(l.segment_id, c.segment_id) as segment_id
    from public.opportunities o
    join public.pipeline_stages s on s.id = o.stage_id
    left join public.leads l on l.id = o.lead_id
    left join public.customers c on c.id = o.customer_id
    where (p_owner is null or o.owner_id = p_owner) and (p_segment is null or coalesce(l.segment_id, c.segment_id) = p_segment)
  ),
  -- Contatos contam para quem fez, não para o responsável pelo lead.
  a as (
    select a.user_id, (a.occurred_at at time zone 'America/Sao_Paulo')::date as day
    from public.crm_activities a
    left join public.leads l on l.id = a.lead_id
    left join public.customers c on c.id = a.customer_id
    where a.type in ('call', 'whatsapp', 'email', 'visit', 'meeting')
      and a.occurred_at >= ((select before from b)::timestamp at time zone 'America/Sao_Paulo')
      and (p_owner is null or a.user_id = p_owner) and (p_segment is null or coalesce(l.segment_id, c.segment_id) = p_segment)
  ),
  closed as (select o.*, o.day >= b.first as current from o, b where (o.is_won or o.is_lost) and o.day >= b.before),
  buckets as (
    select g::date as start from b, generate_series(b.first::timestamp, b.last::timestamp, case b.unit when 'week' then interval '7 days' when 'month' then interval '1 month' else interval '1 day' end) g
  )
  select jsonb_build_object(
    'unit', (select unit from b), 'first', (select first from b), 'last', (select last from b),
    'leads', (select jsonb_build_object('now', count(*) filter (where l.day >= b.first), 'before', count(*) filter (where l.day >= b.before and l.day < b.first)) from l, b),
    'contacts', (select jsonb_build_object('now', count(*) filter (where a.day >= b.first), 'before', count(*) filter (where a.day < b.first)) from a, b),
    'won', (select jsonb_build_object('now', count(*) filter (where current and is_won), 'before', count(*) filter (where not current and is_won),
      'value', coalesce(sum(estimated_value) filter (where current and is_won), 0)) from closed),
    'lost', (select jsonb_build_object('now', count(*) filter (where current and is_lost), 'before', count(*) filter (where not current and is_lost)) from closed),
    -- O período anterior é deslocado para cima do atual (day + duração) e cai na mesma coluna.
    'series', (select jsonb_agg(jsonb_build_object('start', k.start,
        'leads', (select count(*) from l where l.day >= b.first and date_trunc(b.unit, l.day)::date = k.start),
        'leads_before', (select count(*) from l where l.day >= b.before and l.day < b.first and date_trunc(b.unit, l.day + (b.first - b.before))::date = k.start),
        'contacts', (select count(*) from a where a.day >= b.first and date_trunc(b.unit, a.day)::date = k.start),
        'contacts_before', (select count(*) from a where a.day < b.first and date_trunc(b.unit, a.day + (b.first - b.before))::date = k.start),
        'won', (select count(*) from closed x where x.is_won and x.current and date_trunc(b.unit, x.day)::date = k.start),
        'won_before', (select count(*) from closed x where x.is_won and not x.current and date_trunc(b.unit, x.day + (b.first - b.before))::date = k.start)
      ) order by k.start) from buckets k, b),
    'stages', (select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'count', (select count(*) from o where o.stage_id = s.id)) order by s.sort_order)
      from public.pipeline_stages s where not s.is_won and not s.is_lost),
    'segments', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'count', x.n) order by x.n desc, x.name), '[]') from (
        select sg.id, sg.name::text as name, count(*) as n from l left join public.segments sg on sg.id = l.segment_id where l.status = 'open' group by 1, 2) x),
    'lost_reasons', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'count', x.n) order by x.n desc, x.name), '[]') from (
        select min(trim(lost_reason)) as name, count(*) as n from closed where current and is_lost group by lower(public.f_unaccent(trim(lost_reason)))
        order by n desc, name limit 6) x),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'leads', x.leads, 'contacts', x.contacts, 'won', x.won) order by x.won desc, x.contacts desc, x.leads desc, x.name), '[]') from (
        select pr.id, coalesce(nullif(pr.full_name, ''), pr.email::text) as name,
          (select count(*) from l, b where l.owner_id = pr.id and l.day >= b.first) as leads,
          (select count(*) from a, b where a.user_id = pr.id and a.day >= b.first) as contacts,
          (select count(*) from closed where current and is_won and owner_id = pr.id) as won
        from public.profiles pr where pr.kind = 'staff' and (p_owner is null or pr.id = p_owner)) x where x.leads + x.contacts + x.won > 0)
  )
$$;
revoke execute on function public.dashboard_commercial(text, uuid, uuid) from public, anon;
grant execute on function public.dashboard_commercial(text, uuid, uuid) to authenticated, service_role;
