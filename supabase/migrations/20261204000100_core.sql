-- =============================================================================
-- LIBARA — 0001 CORE
-- Extensões, tipos, perfis, permissões, auditoria, configurações e notificações.
-- Toda regra de acesso é aplicada no banco (RLS). O front-end nunca é a única barreira.
-- =============================================================================

-- Extensões no schema "extensions" (padrão Supabase), fora do alcance dos
-- REVOKEs aplicados ao schema public.
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext   with schema extensions;
create extension if not exists pg_trgm  with schema extensions;
create extension if not exists unaccent with schema extensions;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.user_kind as enum ('staff', 'customer');
create type public.staff_role as enum ('admin', 'manager', 'sales', 'inventory', 'finance');

-- -----------------------------------------------------------------------------
-- Utilitários
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Remove acentos de forma IMMUTABLE (necessário para índices/colunas geradas).
create or replace function public.f_unaccent(text)
returns text language sql immutable parallel safe strict
set search_path = public, extensions
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

-- Gera slug a partir de um texto.
create or replace function public.slugify(txt text)
returns text language sql immutable strict as $$
  select trim(both '-' from regexp_replace(lower(public.f_unaccent(txt)), '[^a-z0-9]+', '-', 'g'))
$$;

-- -----------------------------------------------------------------------------
-- Perfis (1:1 com auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  kind        public.user_kind not null,
  staff_role  public.staff_role,
  full_name   text not null default '',
  email       extensions.citext not null,
  phone       text,
  avatar_url  text,
  is_active   boolean not null default true,
  last_seen_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint profiles_staff_role_chk check (
    (kind = 'staff' and staff_role is not null) or (kind = 'customer' and staff_role is null)
  )
);
create index profiles_kind_idx on public.profiles (kind) where is_active;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Permissões (RBAC com padrão por perfil + exceções por funcionário)
-- -----------------------------------------------------------------------------
create table public.permissions (
  code        text primary key,
  module      text not null,
  description text not null
);

create table public.role_permissions (
  role            public.staff_role not null,
  permission_code text not null references public.permissions (code) on delete cascade,
  primary key (role, permission_code)
);

-- Exceções individuais: granted=true concede, granted=false revoga o padrão do perfil.
create table public.user_permissions (
  user_id         uuid not null references public.profiles (id) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  granted         boolean not null,
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  primary key (user_id, permission_code)
);

-- -----------------------------------------------------------------------------
-- Funções de autorização (usadas pelas políticas RLS)
-- SECURITY DEFINER para não depender das próprias políticas (evita recursão).
-- -----------------------------------------------------------------------------
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.kind = 'staff' and p.is_active
  )
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.kind = 'staff' and p.staff_role = 'admin' and p.is_active
  )
$$;

create or replace function public.has_permission_for(p_user uuid, p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when not pr.is_active or pr.kind <> 'staff' then false
      when pr.staff_role = 'admin' then true
      else coalesce(
        (select up.granted from public.user_permissions up
          where up.user_id = pr.id and up.permission_code = p_code),
        exists (select 1 from public.role_permissions rp
          where rp.role = pr.staff_role and rp.permission_code = p_code)
      )
    end
    from public.profiles pr where pr.id = p_user
  ), false)
$$;

create or replace function public.has_permission(p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_permission_for(auth.uid(), p_code)
$$;

-- Lista efetiva de permissões do usuário logado (usada pelo front para montar menus).
create or replace function public.my_permissions()
returns setof text language sql stable security definer set search_path = public as $$
  select p.code from public.permissions p where public.has_permission(p.code)
$$;

-- -----------------------------------------------------------------------------
-- Configurações gerais (chave/valor) — controladas pelo administrador
-- -----------------------------------------------------------------------------
create table public.settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  is_public   boolean not null default false, -- pode ser lida por visitantes?
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id)
);
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

create or replace function public.setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.settings where key = p_key
$$;

-- -----------------------------------------------------------------------------
-- Auditoria — registro imutável de alterações e ações administrativas
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,          -- INSERT / UPDATE / DELETE / ou ação de negócio (ex.: customer.approve)
  entity      text not null,
  entity_id   text,
  old_data    jsonb,
  new_data    jsonb,
  metadata    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  v_id := case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end;
  insert into public.audit_logs (actor_id, action, entity, entity_id, old_data, new_data)
  values (
    auth.uid(), tg_op, tg_table_name, v_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- Registro de ação de negócio (ex.: aprovação de cliente, login administrativo)
create or replace function public.log_action(p_action text, p_entity text, p_entity_id text, p_metadata jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_metadata)
$$;

-- Impede alteração/remoção de tabelas que são trilhas imutáveis.
create or replace function public.forbid_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Registros de % são imutáveis', tg_table_name using errcode = '42501';
end $$;

create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function public.forbid_mutation();

-- -----------------------------------------------------------------------------
-- Notificações in-app + fila de entrega externa (e-mail / WhatsApp)
-- -----------------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null,  -- order.created, payment.approved, order.shipped, stock.low, customer.created, customer.approved, goal.reached, bill.due
  title       text not null,
  body        text,
  link        text,
  data        jsonb,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create type public.delivery_channel as enum ('email', 'whatsapp');
create type public.delivery_status as enum ('queued', 'sent', 'failed', 'skipped');

-- Outbox: o worker (app/api/cron) envia quando o canal estiver configurado.
-- Sem credenciais, o item fica 'skipped' com o motivo — nada é simulado.
create table public.notification_deliveries (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications (id) on delete cascade,
  channel         public.delivery_channel not null,
  recipient       text not null,
  subject         text,
  payload         jsonb not null default '{}',
  status          public.delivery_status not null default 'queued',
  attempts        int not null default 0,
  last_error      text,
  sent_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index notification_deliveries_queue_idx on public.notification_deliveries (status, created_at)
  where status = 'queued';

-- Notifica um usuário específico.
create or replace function public.notify_user(
  p_user uuid, p_type text, p_title text, p_body text default null, p_link text default null, p_data jsonb default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, type, title, body, link, data)
  values (p_user, p_type, p_title, p_body, p_link, p_data);
end $$;

-- Notifica todos os funcionários ativos que tenham determinada permissão.
create or replace function public.notify_staff(
  p_permission text, p_type text, p_title text, p_body text default null, p_link text default null, p_data jsonb default null
) returns int language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  insert into public.notifications (user_id, type, title, body, link, data)
  select p.id, p_type, p_title, p_body, p_link, p_data
  from public.profiles p
  where p.kind = 'staff' and p.is_active and public.has_permission_for(p.id, p_permission);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.notify_user(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.notify_staff(text, text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.log_action(text, text, text, jsonb) from public, anon;
revoke execute on function public.setting(text) from public, anon;
revoke execute on function public.has_permission_for(uuid, text) from public, anon, authenticated;
