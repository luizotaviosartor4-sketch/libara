-- =============================================================================
-- LIBARA OS — 0014 ESTRUTURA COMERCIAL E DE EQUIPE
-- Funil com as etapas da LIBARA, campos de prospecção, fornecedores por segmento e
-- tarefas. As telas e automações destes módulos chegam nas fases 2, 3 e 5.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Funil: Lead identificado → qualificado → contato → negociação → proposta →
--        venda fechada | perdido
-- "code" é a referência estável usada pelo sistema; o nome pode ser editado.
-- -----------------------------------------------------------------------------
alter table public.pipeline_stages
  add column code    text,
  add column is_lost boolean not null default false;

update public.pipeline_stages set sort_order = sort_order + 100;
update public.pipeline_stages set code = 'identified',  sort_order = 1 where name = 'Lead identificado';
update public.pipeline_stages set code = 'qualified',   sort_order = 2, name = 'Lead qualificado'  where name = 'Cliente interessado';
update public.pipeline_stages set code = 'contacted',   sort_order = 3, name = 'Contato realizado' where name = 'Primeiro contato';
update public.pipeline_stages set code = 'negotiating', sort_order = 4, name = 'Em negociação'     where name = 'Negociação';
update public.pipeline_stages set code = 'proposal',    sort_order = 5 where name = 'Proposta enviada';
update public.pipeline_stages set code = 'won',         sort_order = 6 where name = 'Venda fechada';
insert into public.pipeline_stages (name, code, sort_order, is_lost) values ('Perdido', 'lost', 7, true);

-- "Pós-venda" deixa de ser etapa do funil: o relacionamento segue no CRM do cliente.
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'won')
  where stage_id in (select id from public.pipeline_stages where is_after_sale);
delete from public.pipeline_stages where is_after_sale;
alter table public.pipeline_stages drop column is_after_sale;
-- Etapas criadas à mão, se houver, são mantidas depois das oficiais.
update public.pipeline_stages set code = 'custom-' || left(id::text, 8) where code is null;
alter table public.pipeline_stages
  alter column code set not null,
  add constraint pipeline_stages_code_key unique (code),
  add constraint pipeline_stages_outcome_chk check (not (is_won and is_lost));

alter table public.opportunities add column stage_changed_at timestamptz not null default now();

create table public.opportunity_stage_history (
  id             bigint generated always as identity primary key,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  from_stage_id  uuid references public.pipeline_stages (id),
  to_stage_id    uuid not null references public.pipeline_stages (id),
  changed_by     uuid references public.profiles (id),
  created_at     timestamptz not null default now()
);
create index opportunity_stage_history_opp_idx on public.opportunity_stage_history (opportunity_id, created_at);

-- Mantém etapa, resultado (ganha/perdida) e datas sempre coerentes.
create or replace function public.opportunities_stage_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_stage public.pipeline_stages;
begin
  if tg_op = 'UPDATE' and new.stage_id is not distinct from old.stage_id then
    new.lost := old.lost;  -- "lost" deriva da etapa
    new.stage_changed_at := old.stage_changed_at;
    return new;
  end if;
  select * into v_stage from public.pipeline_stages where id = new.stage_id;
  new.lost := v_stage.is_lost;
  if v_stage.is_lost and coalesce(trim(new.lost_reason), '') = '' then
    raise exception 'Informe o motivo da perda';
  end if;
  if not v_stage.is_lost then new.lost_reason := null; end if;
  new.closed_at := case when v_stage.is_won or v_stage.is_lost then now() end;
  new.stage_changed_at := now();
  return new;
end $$;
create trigger opportunities_stage_guard before insert or update on public.opportunities
  for each row execute function public.opportunities_stage_guard();

create or replace function public.opportunities_stage_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.opportunity_stage_history (opportunity_id, to_stage_id, changed_by)
    values (new.id, new.stage_id, auth.uid());
  elsif new.stage_id is distinct from old.stage_id then
    insert into public.opportunity_stage_history (opportunity_id, from_stage_id, to_stage_id, changed_by)
    values (new.id, old.stage_id, new.stage_id, auth.uid());
  end if;
  return new;
end $$;
create trigger opportunities_stage_log after insert or update on public.opportunities
  for each row execute function public.opportunities_stage_log();

-- -----------------------------------------------------------------------------
-- Leads (aquisição de lojistas)
-- -----------------------------------------------------------------------------
create type public.lead_rating as enum ('A', 'B', 'C');

alter table public.leads
  add column whatsapp           text,
  add column segment_id         uuid references public.segments (id),
  add column products_sold      text,                 -- produtos comercializados pela loja
  add column purchase_potential numeric(14,2) check (purchase_potential >= 0),  -- R$/mês estimado
  add column rating             public.lead_rating,   -- classificação A, B, C
  add column last_contact_at    timestamptz,
  add column next_contact_at    timestamptz,
  add constraint leads_state_chk check (state ~ '^[A-Z]{2}$');
comment on column public.leads.company_name is 'Nome da loja';
comment on column public.leads.contact_name is 'Responsável pela compra';
comment on column public.leads.owner_id     is 'Responsável pela prospecção';
create index leads_segment_idx on public.leads (segment_id);
create index leads_rating_idx on public.leads (rating) where status = 'open';
create index leads_next_contact_idx on public.leads (next_contact_at) where status = 'open';
create trigger leads_audit after insert or update or delete on public.leads
  for each row execute function public.audit_trigger();
create trigger opportunities_audit after insert or update or delete on public.opportunities
  for each row execute function public.audit_trigger();

-- -----------------------------------------------------------------------------
-- Fornecedores
-- -----------------------------------------------------------------------------
alter table public.suppliers
  add column whatsapp           text,
  add column city               text,
  add column state              char(2) check (state ~ '^[A-Z]{2}$'),
  add column products_available text;  -- descrição livre; itens cadastrados ficam em supplier_products
comment on column public.suppliers.legal_name   is 'Empresa';
comment on column public.suppliers.contact_name is 'Nome do contato';
create trigger suppliers_audit after insert or update or delete on public.suppliers
  for each row execute function public.audit_trigger();

create table public.supplier_segments (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  segment_id  uuid not null references public.segments (id),
  primary key (supplier_id, segment_id)
);
create index supplier_segments_segment_idx on public.supplier_segments (segment_id);

create type public.supplier_negotiation_status as enum ('open', 'agreed', 'lost');
create table public.supplier_negotiations (
  id              uuid primary key default gen_random_uuid(),
  supplier_id     uuid not null references public.suppliers (id) on delete cascade,
  subject         text not null check (trim(subject) <> ''),
  status          public.supplier_negotiation_status not null default 'open',
  terms           text,
  estimated_value numeric(14,2) check (estimated_value >= 0),
  next_action_at  timestamptz,
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index supplier_negotiations_supplier_idx on public.supplier_negotiations (supplier_id, created_at desc);
create trigger supplier_negotiations_updated_at before update on public.supplier_negotiations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Tarefas individuais
-- -----------------------------------------------------------------------------
create type public.task_status   as enum ('todo', 'in_progress', 'done', 'cancelled');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) between 2 and 200),
  description  text,
  status       public.task_status not null default 'todo',
  priority     public.task_priority not null default 'medium',
  assignee_id  uuid not null references public.profiles (id) default auth.uid(),
  created_by   uuid references public.profiles (id) default auth.uid(),
  due_at       timestamptz,
  completed_at timestamptz,
  -- Vínculo opcional com um registro do sistema
  related_type text check (related_type in ('lead','customer','opportunity','supplier','product','proposal','order')),
  related_id   uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((related_type is null) = (related_id is null))
);
create index tasks_assignee_idx on public.tasks (assignee_id, due_at) where status in ('todo', 'in_progress');
create index tasks_related_idx on public.tasks (related_type, related_id);
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create or replace function public.tasks_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = new.assignee_id and kind = 'staff' and is_active) then
    raise exception 'A tarefa precisa ser atribuída a uma pessoa ativa da equipe';
  end if;
  if tg_op = 'UPDATE' then new.created_by := old.created_by; end if;
  new.completed_at := case when new.status = 'done' then coalesce(new.completed_at, now()) end;
  return new;
end $$;
create trigger tasks_guard before insert or update of assignee_id, status, created_by, completed_at on public.tasks
  for each row execute function public.tasks_guard();

create or replace function public.tasks_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is distinct from auth.uid()
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    perform public.notify_user(new.assignee_id, 'task.assigned', 'Nova tarefa: ' || new.title, null,
      '/admin/equipe', jsonb_build_object('task_id', new.id));
  end if;
  return new;
end $$;
create trigger tasks_notify after insert or update of assignee_id on public.tasks
  for each row execute function public.tasks_notify();

-- -----------------------------------------------------------------------------
-- RLS e grants das tabelas novas
-- -----------------------------------------------------------------------------
alter table public.opportunity_stage_history enable row level security;
alter table public.supplier_segments         enable row level security;
alter table public.supplier_negotiations     enable row level security;
alter table public.tasks                     enable row level security;

revoke all on public.opportunity_stage_history, public.supplier_segments,
              public.supplier_negotiations, public.tasks from anon, authenticated;
grant select on public.opportunity_stage_history to authenticated;  -- escrita só pelo trigger
grant select, insert, update, delete on public.supplier_segments, public.supplier_negotiations, public.tasks to authenticated;
grant all on public.opportunity_stage_history, public.supplier_segments,
             public.supplier_negotiations, public.tasks to service_role;
grant usage, select on all sequences in schema public to service_role;

create policy opportunity_stage_history_select on public.opportunity_stage_history for select to authenticated
  using ((select public.has_permission('crm.read')));

create policy supplier_segments_select on public.supplier_segments for select to authenticated
  using ((select public.has_permission('suppliers.read')));
create policy supplier_segments_write on public.supplier_segments for all to authenticated
  using ((select public.has_permission('suppliers.write'))) with check ((select public.has_permission('suppliers.write')));
create policy supplier_negotiations_select on public.supplier_negotiations for select to authenticated
  using ((select public.has_permission('suppliers.read')));
create policy supplier_negotiations_write on public.supplier_negotiations for all to authenticated
  using ((select public.has_permission('suppliers.write'))) with check ((select public.has_permission('suppliers.write')));

create policy tasks_select on public.tasks for select to authenticated using (
  (select public.is_staff()) and
  (assignee_id = (select auth.uid()) or created_by = (select auth.uid()) or (select public.has_permission('tasks.manage')))
);
create policy tasks_insert on public.tasks for insert to authenticated with check (
  (select public.is_staff()) and created_by = (select auth.uid())
  and (assignee_id = (select auth.uid()) or (select public.has_permission('tasks.manage')))
);
create policy tasks_update on public.tasks for update to authenticated
  using ((select public.is_staff()) and (assignee_id = (select auth.uid()) or (select public.has_permission('tasks.manage'))))
  with check ((select public.is_staff()) and (assignee_id = (select auth.uid()) or (select public.has_permission('tasks.manage'))));
create policy tasks_delete on public.tasks for delete to authenticated using (
  (select public.is_staff()) and (created_by = (select auth.uid()) or (select public.has_permission('tasks.manage')))
);

revoke execute on function
  public.opportunities_stage_guard(), public.opportunities_stage_log(),
  public.tasks_guard(), public.tasks_notify()
from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- Identidade do sistema (a loja continua exibindo os dados preenchidos pela empresa)
update public.settings set description = 'Dados da empresa exibidos no sistema, na loja e nos comprovantes' where key = 'company';
