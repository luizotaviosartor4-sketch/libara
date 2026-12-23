-- =============================================================================
-- LIBARA OS — 0025 LEMBRETES AUTOMÁTICOS (Fase 5, parte 1)
-- Todo dia, às 8h de Brasília, o banco confere os prazos e avisa a pessoa certa no sino. Nada sai do sistema.
-- Cada situação é avisada uma vez; negociação parada se repete a cada novo período sem novidade.
-- =============================================================================
insert into public.settings (key, value, description) values ('reminders',
  '{"lead_due":{"on":true},"deal_stalled":{"on":true,"days":7},"proposal_expiring":{"on":true,"days":2},"customer_inactive":{"on":true,"days":45},"bill_overdue":{"on":true},"task_due":{"on":true}}',
  'Lembretes automáticos: quais estão ligados e os prazos em dias') on conflict (key) do nothing;

-- O que já foi avisado, para não repetir.
create table public.reminder_log (
  kind       text not null,
  entity_id  uuid not null,
  occurrence date not null,          -- a data que gerou o aviso: mudou a data, avisa de novo
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (kind, entity_id, occurrence, user_id)
);
create index reminder_log_user_idx on public.reminder_log (user_id);
create table public.reminder_runs (
  id     bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  sent   int not null,
  manual boolean not null default false
);
alter table public.reminder_log enable row level security;
alter table public.reminder_runs enable row level security;
revoke all on public.reminder_log, public.reminder_runs from anon, authenticated;
grant select on public.reminder_runs to authenticated;
create policy reminder_runs_select on public.reminder_runs for select to authenticated using ((select public.has_permission('settings.write')));

-- Situações que pedem aviso hoje, com o responsável (nulo quando ninguém cuida).
create or replace function public.reminder_items(p_today date)
returns table (kind text, entity_id uuid, occurrence date, owner_id uuid, need text, fallback text, name text, title text, body text, link text)
language sql stable security definer set search_path = public as $$
  with cfg as (
    select k, coalesce((v ->> 'on')::boolean, true) as active, greatest(1, least(365, coalesce((v ->> 'days')::int, d))) as days
    from (values ('lead_due', 0), ('deal_stalled', 7), ('proposal_expiring', 2), ('customer_inactive', 45), ('bill_overdue', 0), ('task_due', 0)) x(k, d)
    cross join lateral (select (select value -> x.k from public.settings where key = 'reminders') as v) s
  ),
  deals as (
    select o.id, o.title, o.owner_id, o.customer_id, o.lead_id, (l.next_contact_at at time zone 'America/Sao_Paulo')::date as next_contact, s.name as stage,
      (greatest(o.created_at, o.stage_changed_at, (select max(a.occurred_at) from public.crm_activities a
        where a.occurred_at <= now() and (a.opportunity_id = o.id or a.lead_id = o.lead_id or a.customer_id = o.customer_id))) at time zone 'America/Sao_Paulo')::date as moved
    from public.opportunities o join public.pipeline_stages s on s.id = o.stage_id left join public.leads l on l.id = o.lead_id
    -- A primeira etapa é só a lista de lojas encontradas: ainda não é negociação.
    where not o.lost and not s.is_won and not s.is_lost and s.sort_order > (select min(sort_order) from public.pipeline_stages)
  )
  select 'lead_due', l.id, d.day, l.owner_id, 'crm.read', 'customers.approve', l.company_name,
    case when d.day = p_today then 'Contato marcado para hoje: ' else 'Contato atrasado: ' end || l.company_name,
    case when d.day < p_today then 'Era para ' || to_char(d.day, 'DD/MM') || '.' end, '/admin/aquisicao/' || l.id
  from cfg join public.leads l on cfg.k = 'lead_due' and cfg.active cross join lateral (select (l.next_contact_at at time zone 'America/Sao_Paulo')::date as day) d
  where d.day <= p_today and l.status not in ('converted', 'discarded')
  union all
  select 'deal_stalled', o.id, o.moved + cfg.days * ((p_today - o.moved) / cfg.days), o.owner_id, 'crm.read', 'customers.approve', o.title,
    'Negociação parada: ' || o.title, (p_today - o.moved) || ' dias sem novidade. Etapa: ' || o.stage || '.', case when o.customer_id is not null then '/admin/clientes/' || o.customer_id else '/admin/aquisicao/' || o.lead_id end
  from cfg join deals o on cfg.k = 'deal_stalled' and cfg.active
  where p_today - o.moved >= cfg.days and (o.next_contact is null or o.next_contact <= p_today - cfg.days)  -- com contato marcado, já há outro aviso
  union all
  select 'proposal_expiring', p.id, p.valid_until, coalesce(p.owner, p.created_by), 'crm.read', 'customers.approve', p.party_name,
    'Proposta ' || p.number || case p.valid_until - p_today when 0 then ' vence hoje' when 1 then ' vence amanhã' else ' vence em ' || (p.valid_until - p_today) || ' dias' end,
    p.party_name || ' ainda não respondeu. Valor: ' || public.format_brl(p.total) || '.', '/admin/negociacoes/' || p.id
  from cfg join (select v.*, (select o.owner_id from public.opportunities o where o.id = v.opportunity_id) as owner from public.v_proposals v where v.status = 'sent') p
    on cfg.k = 'proposal_expiring' and cfg.active
  where p.valid_until between p_today and p_today + cfg.days
  union all
  select 'customer_inactive', c.id, d.day, c.assigned_seller_id, 'customers.read', 'customers.approve', n.name,
    n.name || ' está há ' || (p_today - d.day) || ' dias sem comprar', 'Última compra em ' || to_char(d.day, 'DD/MM/YYYY') || '.', '/admin/clientes/' || c.id
  from cfg join public.customers c on cfg.k = 'customer_inactive' and cfg.active and c.status = 'approved'
  cross join lateral (select (c.last_order_at at time zone 'America/Sao_Paulo')::date as day) d cross join lateral (select coalesce(nullif(c.trade_name, ''), c.legal_name) as name) n
  where d.day <= p_today - cfg.days
  union all
  select 'bill_overdue', r.id, r.due_date, null, 'finance.write', 'finance.write', o.customer_name,
    'Parcela atrasada: ' || o.customer_name, public.format_brl(r.amount - r.paid_amount) || ' do pedido ' || o.number || ', venceu em ' || to_char(r.due_date, 'DD/MM') || '.', '/admin/pedidos/' || o.id
  from cfg join public.receivables r on cfg.k = 'bill_overdue' and cfg.active join public.orders o on o.id = r.order_id
  where r.status in ('open', 'partial') and r.due_date < p_today
  union all
  select 'task_due', t.id, d.day, t.assignee_id, 'dashboard.view', 'tasks.manage', t.title,
    case when d.day = p_today then 'Tarefa para hoje: ' else 'Tarefa atrasada: ' end || t.title,
    case when d.day < p_today then 'Era para ' || to_char(d.day, 'DD/MM') || '.' end, '/admin/equipe'
  from cfg join public.tasks t on cfg.k = 'task_due' and cfg.active cross join lateral (select (t.due_at at time zone 'America/Sao_Paulo')::date as day) d
  where t.status in ('todo', 'in_progress') and d.day <= p_today
$$;

-- Avisa o que é novo. Até 3 do mesmo tipo, um aviso para cada; acima disso, um só com o resumo.
create or replace function public.run_reminders(p_manual boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare v_today date := public.today_br(); g record; v_sent int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('run_reminders'));
  for g in
    with items as (select * from public.reminder_items(v_today)),
    targets as (
      select i.*, u.id as user_id from items i join public.profiles u on u.kind = 'staff' and u.is_active and case
        when i.owner_id is not null and public.has_permission_for(i.owner_id, i.need) then u.id = i.owner_id
        else public.has_permission_for(u.id, i.fallback) end  -- sem responsável ativo, vai para quem coordena
    ),
    fresh as (
      insert into public.reminder_log (kind, entity_id, occurrence, user_id) select t.kind, t.entity_id, t.occurrence, t.user_id from targets t
      on conflict do nothing returning kind, entity_id, occurrence, user_id
    )
    select t.kind, t.user_id, count(*) as n, bool_and(t.owner_id is not distinct from t.user_id) as mine, array_agg(t.name order by t.occurrence, t.name) as names,
      jsonb_agg(jsonb_build_object('title', t.title, 'body', t.body, 'link', t.link) order by t.occurrence, t.name) as list
    from targets t join fresh f using (kind, entity_id, occurrence, user_id) group by 1, 2 order by 2, 1
  loop
    if g.n <= 3 then
      insert into public.notifications (user_id, type, title, body, link)
      select g.user_id, 'reminder.' || g.kind, e ->> 'title', e ->> 'body', e ->> 'link' from jsonb_array_elements(g.list) e;
      v_sent := v_sent + g.n;
    else
      insert into public.notifications (user_id, type, title, body, link) values (g.user_id, 'reminder.' || g.kind,
        g.n || case g.kind when 'lead_due' then ' contatos para fazer' when 'deal_stalled' then ' negociações paradas' when 'proposal_expiring' then ' propostas perto de vencer'
          when 'customer_inactive' then ' clientes que pararam de comprar' when 'bill_overdue' then ' parcelas atrasadas' else ' tarefas no prazo ou atrasadas' end,
        array_to_string(g.names[1:5], ', ') || case when g.n > 5 then ' e mais ' || (g.n - 5) else '' end || '.',
        case g.kind when 'lead_due' then '/admin/aquisicao?contato=today' || case when g.mine then '&responsavel=' || g.user_id else '' end when 'deal_stalled' then '/admin/funil' when 'proposal_expiring' then '/admin/negociacoes?situacao=sent'
          when 'customer_inactive' then '/admin/clientes?status=approved' when 'bill_overdue' then '/admin/pedidos?pagamento=overdue' else '/admin/equipe' end);
      v_sent := v_sent + 1;
    end if;
  end loop;
  insert into public.reminder_runs (sent, manual) values (v_sent, p_manual);
  delete from public.reminder_runs where ran_at < now() - interval '90 days';
  return v_sent;
end $$;

-- Botão "Conferir agora", em Configurações.
create or replace function public.check_reminders_now()
returns int language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('settings.write') then raise exception 'Você não tem permissão para conferir os lembretes' using errcode = '42501'; end if;
  return public.run_reminders(true);
end $$;

revoke execute on function public.reminder_items(date), public.run_reminders(boolean) from public, anon, authenticated;
revoke execute on function public.check_reminders_now() from public, anon;
grant execute on function public.check_reminders_now() to authenticated, service_role;

-- 11h em UTC = 8h em Brasília (sem horário de verão). O Postgres dos testes não tem o agendador.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $c$select cron.schedule('libara-lembretes', '0 11 * * *', 'select public.run_reminders()')$c$;
  end if;
end $$;
