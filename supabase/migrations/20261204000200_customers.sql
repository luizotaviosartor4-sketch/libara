-- =============================================================================
-- LIBARA — 0002 CLIENTES B2B
-- Validação de CPF/CNPJ (inclui CNPJ alfanumérico, vigente desde jul/2026),
-- níveis comerciais, empresas clientes, usuários vinculados e endereços.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Validação de documentos
-- -----------------------------------------------------------------------------
-- Normaliza: remove pontuação e coloca em maiúsculas.
create or replace function public.normalize_document(doc text)
returns text language sql immutable strict as $$
  select upper(regexp_replace(doc, '[^0-9A-Za-z]', '', 'g'))
$$;

create or replace function public.is_valid_cpf(doc text)
returns boolean language plpgsql immutable strict as $$
declare
  d text := regexp_replace(doc, '\D', '', 'g');
  s int; r int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  s := 0;
  for i in 1..9 loop s := s + substr(d, i, 1)::int * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  if r <> substr(d, 10, 1)::int then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + substr(d, i, 1)::int * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  return r = substr(d, 11, 1)::int;
end $$;

-- CNPJ numérico ou alfanumérico (IN RFB 2.229/2024): 12 posições [0-9A-Z] + 2 DVs numéricos.
-- Valor de cada caractere = código ASCII - 48; pesos e módulo 11 como no CNPJ tradicional.
create or replace function public.is_valid_cnpj(doc text)
returns boolean language plpgsql immutable strict as $$
declare
  d text := public.normalize_document(doc);
  w1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
  w2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
  s int; r int; i int;
begin
  if d !~ '^[0-9A-Z]{12}[0-9]{2}$' or d ~ '^(.)\1{13}$' then return false; end if;
  s := 0;
  for i in 1..12 loop s := s + (ascii(substr(d, i, 1)) - 48) * w1[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  if r <> substr(d, 13, 1)::int then return false; end if;
  s := 0;
  for i in 1..13 loop s := s + (ascii(substr(d, i, 1)) - 48) * w2[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  return r = substr(d, 14, 1)::int;
end $$;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.customer_status as enum ('pending', 'approved', 'blocked', 'rejected');
create type public.customer_type   as enum ('company', 'retailer', 'reseller'); -- empresa, lojista, revendedor
create type public.person_type     as enum ('PF', 'PJ');

-- -----------------------------------------------------------------------------
-- Níveis comerciais (Bronze, Prata, Ouro, VIP) — condições editáveis pelo admin
-- -----------------------------------------------------------------------------
create table public.customer_tiers (
  id                      uuid primary key default gen_random_uuid(),
  code                    text not null unique,
  name                    text not null,
  description             text,
  discount_percent        numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  min_order_amount        numeric(12,2) check (min_order_amount >= 0),  -- null = usa o pedido mínimo geral
  payment_terms_days      int not null default 0 check (payment_terms_days >= 0),
  free_shipping_threshold numeric(12,2) check (free_shipping_threshold >= 0),
  sort_order              int not null default 0,
  active                  boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create trigger customer_tiers_updated_at before update on public.customer_tiers
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Clientes (empresa / lojista / revendedor)
-- -----------------------------------------------------------------------------
create table public.customers (
  id                  uuid primary key default gen_random_uuid(),
  customer_type       public.customer_type not null,
  person_type         public.person_type not null,
  document            text not null unique,  -- CPF ou CNPJ normalizado (sem pontuação)
  legal_name          text not null,         -- razão social / nome completo
  trade_name          text,                  -- nome fantasia
  contact_name        text not null,         -- responsável
  email               extensions.citext not null,
  phone               text not null,
  state_registration  text,                  -- inscrição estadual
  business_segment    text,                  -- dados comerciais
  monthly_volume_estimate numeric(12,2),
  website             text,
  status              public.customer_status not null default 'pending',
  tier_id             uuid references public.customer_tiers (id),
  price_list_id       uuid,                  -- FK adicionada na migration de preços
  credit_limit        numeric(12,2) not null default 0 check (credit_limit >= 0),
  assigned_seller_id  uuid references public.profiles (id),
  status_reason       text,                  -- motivo de bloqueio / reprovação
  approved_at         timestamptz,
  approved_by         uuid references public.profiles (id),
  last_order_at       timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint customers_document_chk check (
    (person_type = 'PF' and public.is_valid_cpf(document)) or
    (person_type = 'PJ' and public.is_valid_cnpj(document))
  ),
  constraint customers_document_normalized_chk check (document = public.normalize_document(document))
);
create index customers_status_idx on public.customers (status);
create index customers_tier_idx on public.customers (tier_id);
create index customers_seller_idx on public.customers (assigned_seller_id);
create index customers_name_trgm on public.customers using gin (legal_name extensions.gin_trgm_ops);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();
create trigger customers_audit after insert or update or delete on public.customers
  for each row execute function public.audit_trigger();

-- Observações internas ficam em tabela própria: RLS protege linhas, não colunas,
-- e o cliente pode ler a própria linha em "customers".
create table public.customer_notes (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  note        text not null,
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index customer_notes_customer_idx on public.customer_notes (customer_id, created_at desc);

-- Usuários (logins) vinculados a um cliente. Um cliente pode ter vários compradores.
create table public.customer_users (
  customer_id uuid not null references public.customers (id) on delete cascade,
  user_id     uuid not null unique references public.profiles (id) on delete cascade,
  is_owner    boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (customer_id, user_id)
);

create table public.customer_addresses (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid not null references public.customers (id) on delete cascade,
  label         text not null default 'Principal',
  recipient     text not null,
  zip_code      text not null check (zip_code ~ '^\d{8}$'),
  street        text not null,
  number        text not null,
  complement    text,
  district      text not null,
  city          text not null,
  state         char(2) not null check (state ~ '^[A-Z]{2}$'),
  is_default_shipping boolean not null default false,
  is_billing    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index customer_addresses_customer_idx on public.customer_addresses (customer_id);
create unique index customer_addresses_one_default on public.customer_addresses (customer_id)
  where is_default_shipping;
create trigger customer_addresses_updated_at before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Helpers de cliente
-- -----------------------------------------------------------------------------
create or replace function public.current_customer_id()
returns uuid language sql stable security definer set search_path = public as $$
  select cu.customer_id from public.customer_users cu where cu.user_id = auth.uid()
$$;

create or replace function public.current_customer_is_approved()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.customer_users cu
    join public.customers c on c.id = cu.customer_id
    where cu.user_id = auth.uid() and c.status = 'approved'
  )
$$;

-- Cliente não pode alterar campos comerciais/de status do próprio cadastro.
create or replace function public.customers_guard_self_update()
returns trigger language plpgsql as $$
begin
  if public.is_staff() or auth.uid() is null then
    return new;
  end if;
  if new.status is distinct from old.status
     or new.tier_id is distinct from old.tier_id
     or new.price_list_id is distinct from old.price_list_id
     or new.credit_limit is distinct from old.credit_limit
     or new.assigned_seller_id is distinct from old.assigned_seller_id
     or new.status_reason is distinct from old.status_reason
     or new.approved_at is distinct from old.approved_at
     or new.approved_by is distinct from old.approved_by
     or new.document is distinct from old.document
     or new.person_type is distinct from old.person_type
     or new.customer_type is distinct from old.customer_type
  then
    raise exception 'Somente a equipe LIBARA pode alterar esses dados' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger customers_guard before update on public.customers
  for each row execute function public.customers_guard_self_update();

-- -----------------------------------------------------------------------------
-- Aprovação / bloqueio de clientes (ação administrativa auditada + notificação)
-- -----------------------------------------------------------------------------
create or replace function public.set_customer_status(
  p_customer uuid, p_status public.customer_status, p_reason text default null, p_tier uuid default null
) returns public.customers language plpgsql security definer set search_path = public as $$
declare
  v_row public.customers;
  v_user uuid;
begin
  if not public.has_permission('customers.approve') then
    raise exception 'Sem permissão para alterar o status de clientes' using errcode = '42501';
  end if;
  if p_status in ('blocked', 'rejected') and coalesce(trim(p_reason), '') = '' then
    raise exception 'Informe o motivo do bloqueio/reprovação';
  end if;

  update public.customers set
    status        = p_status,
    status_reason = case when p_status in ('blocked','rejected') then p_reason else null end,
    tier_id       = coalesce(p_tier, tier_id,
                      case when p_status = 'approved'
                        then (select id from public.customer_tiers where code = (public.setting('default_tier_code') #>> '{}')) end),
    approved_at   = case when p_status = 'approved' and approved_at is null then now() else approved_at end,
    approved_by   = case when p_status = 'approved' and approved_by is null then auth.uid() else approved_by end
  where id = p_customer
  returning * into v_row;

  if not found then raise exception 'Cliente não encontrado'; end if;

  perform public.log_action('customer.status.' || p_status::text, 'customers', p_customer::text,
    jsonb_build_object('reason', p_reason));

  for v_user in select user_id from public.customer_users where customer_id = p_customer loop
    if p_status = 'approved' then
      perform public.notify_user(v_user, 'customer.approved', 'Cadastro aprovado',
        'Sua empresa foi aprovada. Você já pode ver preços e fazer pedidos.', '/conta');
    elsif p_status = 'blocked' then
      perform public.notify_user(v_user, 'customer.blocked', 'Conta bloqueada',
        'Entre em contato com a equipe comercial da LIBARA.', '/conta');
    end if;
  end loop;

  return v_row;
end $$;

-- -----------------------------------------------------------------------------
-- Criação automática de perfil + cliente no cadastro (trigger em auth.users)
--
-- Segurança: o papel de FUNCIONÁRIO só vem de raw_app_meta_data, que apenas a
-- service role consegue definir. Qualquer cadastro pelo site vira CLIENTE pendente.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m          jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role     text  := new.raw_app_meta_data ->> 'staff_role';
  v_doc      text;
  v_ptype    public.person_type;
  v_customer uuid;
begin
  if v_role is not null then
    insert into public.profiles (id, kind, staff_role, full_name, email, phone)
    values (new.id, 'staff', v_role::public.staff_role,
            coalesce(m->>'full_name', ''), new.email, m->>'phone');
    return new;
  end if;

  insert into public.profiles (id, kind, full_name, email, phone)
  values (new.id, 'customer', coalesce(m->>'contact_name', m->>'full_name', ''), new.email, m->>'phone');

  -- Comprador adicional convidado para um cliente existente (fluxo de convite)
  if (new.raw_app_meta_data ->> 'invite_customer_id') is not null then
    insert into public.customer_users (customer_id, user_id, is_owner)
    values ((new.raw_app_meta_data ->> 'invite_customer_id')::uuid, new.id, false);
    return new;
  end if;

  v_doc   := public.normalize_document(coalesce(m->>'document', ''));
  v_ptype := coalesce(nullif(m->>'person_type', ''), case when length(v_doc) = 11 then 'PF' else 'PJ' end)::public.person_type;

  if exists (select 1 from public.customers where document = v_doc) then
    raise exception 'Documento já cadastrado. Fale com a LIBARA para incluir um novo usuário na empresa.'
      using errcode = '23505';
  end if;

  insert into public.customers (
    customer_type, person_type, document, legal_name, trade_name, contact_name,
    email, phone, state_registration, business_segment, monthly_volume_estimate, website
  ) values (
    coalesce(nullif(m->>'customer_type', ''), 'retailer')::public.customer_type,
    v_ptype, v_doc,
    coalesce(m->>'legal_name', ''), nullif(m->>'trade_name', ''), coalesce(m->>'contact_name', ''),
    new.email, coalesce(m->>'phone', ''), nullif(m->>'state_registration', ''),
    nullif(m->>'business_segment', ''), nullif(m->>'monthly_volume_estimate', '')::numeric,
    nullif(m->>'website', '')
  ) returning id into v_customer;

  insert into public.customer_users (customer_id, user_id, is_owner) values (v_customer, new.id, true);

  if m ? 'address' and jsonb_typeof(m->'address') = 'object' then
    insert into public.customer_addresses (
      customer_id, label, recipient, zip_code, street, number, complement, district, city, state,
      is_default_shipping, is_billing
    ) values (
      v_customer, 'Principal', coalesce(m->>'contact_name', ''),
      regexp_replace(m->'address'->>'zip_code', '\D', '', 'g'),
      m->'address'->>'street', m->'address'->>'number', nullif(m->'address'->>'complement', ''),
      m->'address'->>'district', m->'address'->>'city', upper(m->'address'->>'state'),
      true, true
    );
  end if;

  perform public.notify_staff('customers.approve', 'customer.created', 'Novo cadastro aguardando aprovação',
    coalesce(m->>'legal_name', '') || ' (' || v_doc || ')', '/admin/clientes?status=pending');

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mantém e-mail do perfil sincronizado com auth.users
create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();
