-- =============================================================================
-- LIBARA OS — 0012 PERMISSÕES DOS PERFIS E PROTEÇÃO CONTRA ESCALADA
-- =============================================================================

insert into public.permissions (code, module, description) values
  ('segments.write', 'cadastros', 'Criar e editar segmentos de mercado'),
  ('tasks.manage',   'equipe',    'Ver as tarefas de todos e atribuir tarefas a outras pessoas');

-- -----------------------------------------------------------------------------
-- Acesso total: CEO e admin (técnico)
-- -----------------------------------------------------------------------------
create or replace function public.is_full_access_role(p_role public.staff_role)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p_role in ('admin', 'ceo'), false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.kind = 'staff' and p.is_active
      and public.is_full_access_role(p.staff_role)
  )
$$;

create or replace function public.has_permission_for(p_user uuid, p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when not pr.is_active or pr.kind <> 'staff' then false
      when public.is_full_access_role(pr.staff_role) then true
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

-- -----------------------------------------------------------------------------
-- Permissões padrão (o CEO pode ajustar por pessoa em Equipe)
-- -----------------------------------------------------------------------------
insert into public.role_permissions (role, permission_code) values
  -- COO: operação, processos e eficiência
  ('coo', 'dashboard.view'),  ('coo', 'products.read'),   ('coo', 'products.write'),
  ('coo', 'inventory.read'),  ('coo', 'inventory.write'), ('coo', 'suppliers.read'),
  ('coo', 'suppliers.write'), ('coo', 'orders.read'),     ('coo', 'orders.write'),
  ('coo', 'customers.read'),  ('coo', 'reports.view'),    ('coo', 'ai.use'),
  ('coo', 'segments.write'),  ('coo', 'tasks.manage'),
  -- CCO: aquisição, comercial, distribuição e crescimento
  ('cco', 'dashboard.view'),   ('cco', 'crm.read'),        ('cco', 'crm.write'),
  ('cco', 'crm.manage_goals'), ('cco', 'customers.read'),  ('cco', 'customers.write'),
  ('cco', 'customers.approve'),('cco', 'pricing.write'),   ('cco', 'products.read'),
  ('cco', 'inventory.read'),   ('cco', 'suppliers.read'),  ('cco', 'orders.read'),
  ('cco', 'orders.write'),     ('cco', 'reports.view'),    ('cco', 'ai.use'),
  ('cco', 'segments.write'),   ('cco', 'tasks.manage'),
  -- Gestor: já tinha acesso amplo; recebe também as permissões novas
  ('manager', 'segments.write'), ('manager', 'tasks.manage');

-- -----------------------------------------------------------------------------
-- Escalada de privilégio
-- Antes, quem tivesse apenas "staff.manage" (concedido individualmente) podia
-- transformar a si mesmo em administrador ou conceder permissões que não possui.
-- -----------------------------------------------------------------------------
-- Quem não tem acesso total só atribui perfis cujas permissões padrão também possui
-- (senão bastaria criar uma segunda conta com um perfil mais forte).
create or replace function public.can_assign_role(p_role public.staff_role)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (
    public.has_permission('staff.manage')
    and not public.is_full_access_role(p_role)
    and not exists (
      select 1 from public.role_permissions rp
      where rp.role = p_role and not public.has_permission(rp.permission_code)
    )
  )
$$;

create or replace function public.profiles_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  v_access_changed boolean := new.staff_role is distinct from old.staff_role
                           or new.is_active  is distinct from old.is_active;
begin
  if auth.uid() is null then return new; end if;  -- servidor / migrations

  -- Cliente nunca vira funcionário por aqui (nem o contrário)
  if new.kind is distinct from old.kind then
    raise exception 'Alteração não permitida' using errcode = '42501';
  end if;

  if not public.has_permission('staff.manage')
     and (v_access_changed or new.email is distinct from old.email) then
    raise exception 'Alteração não permitida' using errcode = '42501';
  end if;

  if v_access_changed and not public.is_admin() and (
       old.id = auth.uid()
    or public.is_full_access_role(old.staff_role)
    or public.is_full_access_role(new.staff_role)
  ) then
    raise exception 'Somente o CEO ou um administrador pode fazer essa alteração de acesso' using errcode = '42501';
  end if;

  if new.staff_role is distinct from old.staff_role and not public.can_assign_role(new.staff_role) then
    raise exception 'Você só pode atribuir perfis com permissões que também possui' using errcode = '42501';
  end if;

  -- Evita que a empresa fique sem ninguém com acesso total
  if auth.uid() = old.id and public.is_full_access_role(old.staff_role)
     and (not public.is_full_access_role(new.staff_role) or not new.is_active) then
    raise exception 'Você não pode remover seu próprio acesso de administrador' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.user_permissions_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  v_user uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  v_code text := case when tg_op = 'DELETE' then old.permission_code else new.permission_code end;
begin
  if auth.uid() is null or public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if v_user = auth.uid() then
    raise exception 'Você não pode alterar as próprias permissões' using errcode = '42501';
  end if;
  -- Vale também para a remoção de uma exceção: apagar um "negado" equivale a conceder.
  if not public.has_permission(v_code) then
    raise exception 'Você só pode alterar permissões que também possui' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger user_permissions_guard before insert or update or delete on public.user_permissions
  for each row execute function public.user_permissions_guard();

-- profiles_guard executa como o usuário logado e chama estas funções.
revoke execute on function public.is_full_access_role(public.staff_role), public.can_assign_role(public.staff_role)
  from public, anon;
grant execute on function public.is_full_access_role(public.staff_role), public.can_assign_role(public.staff_role)
  to authenticated, service_role;
revoke execute on function public.user_permissions_guard() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Criação de acessos da equipe
-- O Supabase Auth insere o usuário SEM o app_metadata e só depois o grava, com um
-- UPDATE na mesma transação. O gatilho de INSERT nunca via "staff_role": tratava a
-- pessoa como lojista sem CNPJ e recusava o cadastro. Agora:
--   • INSERT cria o cadastro de lojista apenas quando há documento (formulário do site);
--   • UPDATE do app_metadata (só a service role consegue) cria o perfil da equipe.
-- Um login sem perfil não acessa nada: todas as políticas dependem do perfil.
-- -----------------------------------------------------------------------------
drop trigger on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row when (
    new.raw_app_meta_data ->> 'staff_role' is not null
    or new.raw_app_meta_data ->> 'invite_customer_id' is not null
    or coalesce(new.raw_user_meta_data ->> 'document', '') <> ''
  )
  execute function public.handle_new_user();

create or replace function public.handle_user_access_granted()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if exists (select 1 from public.profiles where id = new.id) then
    return new;  -- perfil existente muda somente pela tela de Equipe
  end if;
  if new.raw_app_meta_data ->> 'staff_role' is not null then
    insert into public.profiles (id, kind, staff_role, full_name, email, phone)
    values (new.id, 'staff', (new.raw_app_meta_data ->> 'staff_role')::public.staff_role,
            coalesce(m->>'full_name', ''), new.email, m->>'phone');
  elsif new.raw_app_meta_data ->> 'invite_customer_id' is not null then
    insert into public.profiles (id, kind, full_name, email, phone)
    values (new.id, 'customer', coalesce(m->>'contact_name', m->>'full_name', ''), new.email, m->>'phone');
    insert into public.customer_users (customer_id, user_id, is_owner)
    values ((new.raw_app_meta_data ->> 'invite_customer_id')::uuid, new.id, false);
  end if;
  return new;
end $$;
revoke execute on function public.handle_user_access_granted() from public, anon, authenticated;

create trigger on_auth_user_access_granted
  after update of raw_app_meta_data on auth.users
  for each row when (old.raw_app_meta_data is distinct from new.raw_app_meta_data)
  execute function public.handle_user_access_granted();
