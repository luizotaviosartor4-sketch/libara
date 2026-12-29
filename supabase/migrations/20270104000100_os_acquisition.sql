-- =============================================================================
-- LIBARA OS — CAPTAÇÃO E CAMPANHAS (Libara Intelligence, Parte 3)
-- Funil de fornecedores separado do de lojistas, páginas públicas de captação, campanhas com atribuição,
-- registro de importações e exportações, consentimento, "não contatar" e pedidos de privacidade (LGPD).
-- Nada aqui envia mensagem: o sistema só registra e avisa a equipe dentro do app.
-- =============================================================================
insert into public.permissions (code, module, description) values
  ('crm.export', 'crm', 'Exportar leads para planilha, com motivo registrado') on conflict (code) do nothing;
insert into public.role_permissions (role, permission_code) values ('cco', 'crm.export'), ('manager', 'crm.export') on conflict do nothing;

insert into public.settings (key, value, is_public) values
  -- Critério de atribuição: qual campanha leva o crédito, e até quantos dias depois uma compra ainda conta.
  ('attribution', '{"model": "last", "window_days": 90}', false),
  -- Liga e desliga os formulários públicos.
  ('capture', '{"supplier": true, "buyer": true}', true),
  ('privacy', '{"retention_months": 24}', false)
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- Campanhas. O nome é a origem do lead e do gasto: é o que liga as três coisas.
-- -----------------------------------------------------------------------------
create table public.campaigns (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 2 and 80),
  audience   text not null check (audience in ('buyer', 'supplier')),
  channel    text not null check (channel in ('instagram', 'facebook', 'google', 'whatsapp', 'email', 'event', 'referral', 'list', 'other')),
  code       text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(code) between 2 and 60),
  starts_on  date,
  ends_on    date,
  notes      text check (length(notes) <= 500),
  active     boolean not null default true,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_dates_chk check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
create unique index campaigns_name_key on public.campaigns (lower(public.f_unaccent(trim(name))));
create trigger campaigns_updated_at before update on public.campaigns for each row execute function public.set_updated_at();
create trigger campaigns_audit after insert or update or delete on public.campaigns for each row execute function public.audit_trigger();

-- -----------------------------------------------------------------------------
-- Funil do fornecedor
-- -----------------------------------------------------------------------------
create table public.supplier_leads (
  id              uuid primary key default gen_random_uuid(),
  company_name    text not null check (length(trim(company_name)) between 2 and 160),
  contact_name    text check (length(contact_name) <= 120),
  document        text,
  email           extensions.citext,
  phone           text,
  whatsapp        text,
  city            text,
  state           char(2) check (state ~ '^[A-Z]{2}$'),
  products        text check (length(products) <= 500),
  category_id     uuid references public.categories (id) on delete set null,
  quantity        numeric(14,3) check (quantity > 0),
  unit            text not null default 'un' check (length(unit) between 1 and 20),
  -- O que a empresa espera receber pelo estoque inteiro.
  asked_value     numeric(14,2) check (asked_value > 0),
  condition       text check (condition in ('new', 'discontinued', 'open_box', 'damaged_box', 'used', 'defective')),
  idle_time       text check (idle_time in ('3', '6', '12', 'more')),
  evidence        text not null default 'unverified' check (evidence in ('confirmed', 'possible', 'unverified', 'discarded')),
  evidence_note   text check (length(evidence_note) <= 500),
  stage           text not null default 'new' check (stage in ('new', 'qualified', 'contacted', 'diagnosis', 'proposal', 'negotiation', 'won', 'lost')),
  stage_at        timestamptz not null default now(),
  lost_reason     text check (length(lost_reason) <= 300),
  tags            text[] not null default '{}' check (cardinality(tags) <= 15),
  source          text check (length(source) <= 80),
  owner_id        uuid references public.profiles (id) on delete set null,
  notes           text check (length(notes) <= 2000),
  last_contact_at timestamptz,
  next_contact_at timestamptz,
  legal_basis     text check (legal_basis in ('consent', 'legitimate_interest', 'contract')),
  contact_kind    text check (contact_kind in ('company', 'person')),
  obtained_on     date default public.today_br(),
  blocked_at      timestamptz,
  blocked_reason  text,
  supplier_id     uuid references public.suppliers (id) on delete set null,
  converted_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index supplier_leads_stage_idx on public.supplier_leads (stage, created_at desc);
create index supplier_leads_owner_idx on public.supplier_leads (owner_id);
create index supplier_leads_category_idx on public.supplier_leads (category_id);
create index supplier_leads_supplier_idx on public.supplier_leads (supplier_id);
create index supplier_leads_phone_idx on public.supplier_leads (phone);
create index supplier_leads_whatsapp_idx on public.supplier_leads (whatsapp);
create index supplier_leads_document_idx on public.supplier_leads (document);

create table public.supplier_lead_history (
  id               bigint generated always as identity primary key,
  supplier_lead_id uuid not null references public.supplier_leads (id) on delete cascade,
  from_stage       text,
  to_stage         text not null,
  note             text,
  changed_by       uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now()
);
create index supplier_lead_history_idx on public.supplier_lead_history (supplier_lead_id, created_at desc);

create or replace function public.supplier_leads_guard() returns trigger language plpgsql set search_path = public as $$
declare v_app boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'INSERT' then
    if v_app and new.stage <> 'new' then raise exception 'Todo fornecedor novo entra na primeira etapa'; end if;
    if v_app then new.supplier_id := null; new.converted_at := null; end if;
  else
    if v_app and (new.supplier_id is distinct from old.supplier_id or (new.stage is distinct from old.stage and 'won' in (new.stage, old.stage))) then
      raise exception 'Use a opção "Transformar em fornecedor"' using errcode = '42501';
    end if;
    if new.stage is distinct from old.stage then
      new.stage_at := now();
      if new.stage <> 'lost' then new.lost_reason := null; end if;
    end if;
  end if;
  if new.stage = 'lost' and coalesce(trim(new.lost_reason), '') = '' then raise exception 'Informe o motivo da perda'; end if;
  if new.stage in ('won', 'lost') then new.next_contact_at := null; end if;
  -- Perfil de empresa não prova estoque: "confirmado" exige dizer como foi visto.
  if new.evidence = 'confirmed' and coalesce(trim(new.evidence_note), '') = '' then raise exception 'Diga como o estoque foi confirmado'; end if;
  return new;
end $$;
create trigger supplier_leads_guard before insert or update on public.supplier_leads for each row execute function public.supplier_leads_guard();
create trigger supplier_leads_owner_ins before insert on public.supplier_leads for each row execute function public.leads_owner_guard();
create trigger supplier_leads_owner_upd before update of owner_id on public.supplier_leads for each row when (new.owner_id is distinct from old.owner_id) execute function public.leads_owner_guard();
create trigger supplier_leads_updated_at before update on public.supplier_leads for each row execute function public.set_updated_at();
create trigger supplier_leads_audit after insert or update or delete on public.supplier_leads for each row execute function public.audit_trigger();

create or replace function public.supplier_leads_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then insert into public.supplier_lead_history (supplier_lead_id, to_stage) values (new.id, new.stage);
  elsif new.stage is distinct from old.stage then
    insert into public.supplier_lead_history (supplier_lead_id, from_stage, to_stage, note) values (new.id, old.stage, new.stage, new.lost_reason);
  end if;
  return null;
end $$;
create trigger supplier_leads_log after insert or update of stage on public.supplier_leads for each row execute function public.supplier_leads_log();

-- -----------------------------------------------------------------------------
-- Leads de lojistas: origem dos dados, etiquetas e alertas
-- -----------------------------------------------------------------------------
alter table public.leads
  add column tags text[] not null default '{}' check (cardinality(tags) <= 15),
  add column legal_basis text check (legal_basis in ('consent', 'legitimate_interest', 'contract')),
  add column contact_kind text check (contact_kind in ('company', 'person')),
  add column obtained_on date,
  add column blocked_at timestamptz,
  add column blocked_reason text,
  add column alerts_at timestamptz;
-- Só os novos ganham a data sozinhos: nos antigos, a tela mostra a data do cadastro.
alter table public.leads alter column obtained_on set default public.today_br();

-- -----------------------------------------------------------------------------
-- "Não contatar". Guarda só a impressão digital do telefone ou e-mail: continua valendo se o cadastro for
-- apagado ou importado de novo, sem guardar o dado em si.
-- -----------------------------------------------------------------------------
create table public.contact_blocks (
  hash       text primary key,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create or replace function public.contact_hash(p_value text) returns text language sql immutable strict set search_path = public as $$
  select case when v = '' then null else encode(sha256(convert_to(v, 'UTF8')), 'hex') end
  from (select case when p_value like '%@%' then lower(trim(p_value)) else regexp_replace(p_value, '\D', '', 'g') end as v) x
$$;
create or replace function public.contact_hashes(p_email text, p_phone text, p_whatsapp text) returns text[] language sql immutable set search_path = public as $$
  select coalesce(array_agg(distinct h) filter (where h is not null), '{}') from unnest(array[public.contact_hash(p_email), public.contact_hash(p_phone), public.contact_hash(p_whatsapp)]) h
$$;
create or replace function public.contact_block_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.blocked_at := null; new.blocked_reason := null;
    elsif new.blocked_at is distinct from old.blocked_at or new.blocked_reason is distinct from old.blocked_reason then
      raise exception 'Use a opção "Não contatar mais"' using errcode = '42501';
    end if;
  end if;
  if new.blocked_at is not null then new.next_contact_at := null; end if;
  return new;
end $$;
-- Consulta a lista por dentro: ninguém da equipe nem de fora consegue perguntar à lista se um telefone está nela.
create or replace function public.contact_block_list() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.blocked_at is null and (tg_op = 'INSERT' or (new.email, new.phone, new.whatsapp) is distinct from (old.email, old.phone, old.whatsapp))
     and exists (select 1 from public.contact_blocks where hash = any (public.contact_hashes(new.email::text, new.phone, new.whatsapp))) then
    new.blocked_at := now(); new.blocked_reason := 'Este contato já tinha pedido para não ser procurado'; new.next_contact_at := null;
  end if;
  return new;
end $$;
create trigger leads_block_guard before insert or update on public.leads for each row execute function public.contact_block_guard();
create trigger leads_block_list before insert or update on public.leads for each row execute function public.contact_block_list();
create trigger supplier_leads_block_list before insert or update on public.supplier_leads for each row execute function public.contact_block_list();
create trigger supplier_leads_block_guard before insert or update on public.supplier_leads for each row execute function public.contact_block_guard();

-- Cada sim e cada não que a pessoa deu, com a data. Só cresce.
create table public.contact_consents (
  id               bigint generated always as identity primary key,
  lead_id          uuid references public.leads (id) on delete cascade,
  supplier_lead_id uuid references public.supplier_leads (id) on delete cascade,
  customer_id      uuid references public.customers (id) on delete cascade,
  purpose          text not null check (purpose in ('contact', 'alerts')),
  granted          boolean not null,
  origin           text not null check (origin in ('site', 'team')),
  note             text check (length(note) <= 300),
  created_by       uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  constraint contact_consents_one check (num_nonnulls(lead_id, supplier_lead_id, customer_id) = 1)
);
create index contact_consents_lead_idx on public.contact_consents (lead_id);
create index contact_consents_supplier_idx on public.contact_consents (supplier_lead_id);
create index contact_consents_customer_idx on public.contact_consents (customer_id);

-- Marca (ou libera) quem pediu para não ser procurado, em todos os cadastros com o mesmo telefone ou e-mail.
create or replace function public.apply_contact_block(p_hashes text[], p_on boolean, p_reason text, p_origin text) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int := 0; r record;
begin
  if cardinality(p_hashes) = 0 then return 0; end if;
  if p_on then insert into public.contact_blocks (hash) select unnest(p_hashes) on conflict do nothing;
  else delete from public.contact_blocks where hash = any (p_hashes); end if;
  for r in select id from public.leads where public.contact_hashes(email::text, phone, whatsapp) && p_hashes and (blocked_at is null) = p_on loop
    update public.leads set blocked_at = case when p_on then now() end, blocked_reason = case when p_on then p_reason end, alerts_at = case when p_on then null else alerts_at end where id = r.id;
    insert into public.contact_consents (lead_id, purpose, granted, origin, note) values (r.id, 'contact', not p_on, p_origin, left(p_reason, 300)); v_n := v_n + 1;
  end loop;
  for r in select id from public.supplier_leads where public.contact_hashes(email::text, phone, whatsapp) && p_hashes and (blocked_at is null) = p_on loop
    update public.supplier_leads set blocked_at = case when p_on then now() end, blocked_reason = case when p_on then p_reason end where id = r.id;
    insert into public.contact_consents (supplier_lead_id, purpose, granted, origin, note) values (r.id, 'contact', not p_on, p_origin, left(p_reason, 300)); v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.set_contact_block(p_entity text, p_id uuid, p_on boolean, p_reason text) returns int
language plpgsql security definer set search_path = public as $$
declare v_hashes text[]; v_blocked timestamptz; v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para alterar leads' using errcode = '42501'; end if;
  if length(v_reason) not between 3 and 300 then raise exception 'Conte o que a pessoa pediu'; end if;
  if p_entity = 'lead' then select public.contact_hashes(email::text, phone, whatsapp), blocked_at into v_hashes, v_blocked from public.leads where id = p_id;
  elsif p_entity = 'supplier_lead' then select public.contact_hashes(email::text, phone, whatsapp), blocked_at into v_hashes, v_blocked from public.supplier_leads where id = p_id; end if;
  if v_hashes is null then raise exception 'Cadastro não encontrado'; end if;
  if (v_blocked is not null) = p_on then return 0; end if;
  if cardinality(v_hashes) = 0 then
    -- Sem telefone nem e-mail, só este cadastro é marcado.
    if p_entity = 'lead' then
      update public.leads set blocked_at = case when p_on then now() end, blocked_reason = case when p_on then v_reason end, alerts_at = null where id = p_id;
      insert into public.contact_consents (lead_id, purpose, granted, origin, note) values (p_id, 'contact', not p_on, 'team', v_reason);
    else
      update public.supplier_leads set blocked_at = case when p_on then now() end, blocked_reason = case when p_on then v_reason end where id = p_id;
      insert into public.contact_consents (supplier_lead_id, purpose, granted, origin, note) values (p_id, 'contact', not p_on, 'team', v_reason);
    end if;
    return 1;
  end if;
  return public.apply_contact_block(v_hashes, p_on, v_reason, 'team');
end $$;

-- -----------------------------------------------------------------------------
-- Contatos e tarefas também valem para o funil do fornecedor
-- -----------------------------------------------------------------------------
alter table public.crm_activities add column supplier_lead_id uuid references public.supplier_leads (id) on delete cascade;
create index crm_activities_supplier_lead_idx on public.crm_activities (supplier_lead_id, occurred_at desc) where supplier_lead_id is not null;
-- O nome e as colunas desta regra mudam entre bancos (o de produção veio do CRM antigo): aproveita a que existe.
do $$
declare v_name text; v_def text;
begin
  select conname, pg_get_constraintdef(oid) into strict v_name, v_def from pg_constraint where conrelid = 'public.crm_activities'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%(opportunity_id IS NOT NULL)%';
  execute format('alter table public.crm_activities drop constraint %I', v_name);
  execute format('alter table public.crm_activities add constraint %I %s', v_name, replace(v_def, '(opportunity_id IS NOT NULL)', '(opportunity_id IS NOT NULL) OR (supplier_lead_id IS NOT NULL)'));
end $$;

create or replace function public.crm_activities_block() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('call', 'whatsapp', 'email', 'visit', 'meeting') and (
       exists (select 1 from public.leads where id = new.lead_id and blocked_at is not null and status <> 'converted')
       or exists (select 1 from public.supplier_leads where id = new.supplier_lead_id and blocked_at is not null and stage <> 'won')) then
    raise exception 'Esta pessoa pediu para não ser contatada. Se ela procurou a LIBARA, libere o contato antes ou registre como anotação';
  end if;
  if new.supplier_lead_id is not null then
    update public.supplier_leads l set
      last_contact_at = case when new.type in ('call', 'whatsapp', 'email', 'visit', 'meeting') then greatest(l.last_contact_at, new.occurred_at) else l.last_contact_at end,
      next_contact_at = case when l.stage in ('won', 'lost') then null when new.next_action_at is not null then new.next_action_at
        when new.type <> 'note' and l.next_contact_at < now() + interval '1 day' then null else l.next_contact_at end
    where l.id = new.supplier_lead_id;
  end if;
  return new;
end $$;
create trigger crm_activities_guard_block before insert on public.crm_activities for each row execute function public.crm_activities_block();

alter table public.tasks drop constraint tasks_related_type_check;
alter table public.tasks add constraint tasks_related_type_check check (related_type in ('lead', 'customer', 'opportunity', 'supplier', 'product', 'proposal', 'order', 'supplier_lead'));

-- -----------------------------------------------------------------------------
-- Captações: cada formulário enviado, com a campanha e o caminho de onde a pessoa veio
-- -----------------------------------------------------------------------------
create table public.captures (
  id               uuid primary key default gen_random_uuid(),
  audience         text not null check (audience in ('buyer', 'supplier')),
  campaign_id      uuid references public.campaigns (id) on delete set null,
  lead_id          uuid references public.leads (id) on delete cascade,
  supplier_lead_id uuid references public.supplier_leads (id) on delete cascade,
  customer_id      uuid references public.customers (id) on delete cascade,
  is_new           boolean not null,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text, referrer text,
  details          jsonb not null default '{}',
  created_at       timestamptz not null default now()
);
create index captures_created_idx on public.captures (created_at);
create index captures_campaign_idx on public.captures (campaign_id);
create index captures_lead_idx on public.captures (lead_id);
create index captures_supplier_idx on public.captures (supplier_lead_id);
create index captures_customer_idx on public.captures (customer_id);

-- Proteção contra abuso: quantas vezes o mesmo visitante enviou. Apagado em 2 dias.
create table public.public_attempts (
  id bigint generated always as identity primary key,
  visitor text not null,
  created_at timestamptz not null default now()
);
create index public_attempts_idx on public.public_attempts (created_at, visitor);
create or replace function public.public_allow(p_visitor text) returns boolean language plpgsql security definer set search_path = public as $$
declare v text := left(coalesce(nullif(trim(p_visitor), ''), 'sem-identificacao'), 100);
begin
  perform pg_advisory_xact_lock(hashtext('public_attempts'));
  delete from public.public_attempts where created_at < now() - interval '2 days';
  if (select count(*) from public.public_attempts where visitor = v and created_at > now() - interval '1 hour') >= 6
     or (select count(*) from public.public_attempts where created_at > now() - interval '1 day') >= 500 then return false; end if;
  insert into public.public_attempts (visitor) values (v);
  return true;
end $$;

create or replace function public.public_text(p jsonb, p_key text, p_max int) returns text language sql immutable set search_path = public as $$
  select nullif(left(trim(regexp_replace(coalesce(p ->> p_key, ''), '[\x01-\x08\x0b-\x1f]', '', 'g')), p_max), '')
$$;

-- Formulários públicos. Devolve só "ok", "limit" ou "closed": nunca diz se o contato já existe.
create or replace function public.public_capture(p_audience text, p_data jsonb, p_track jsonb, p_visitor text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_company text := public.public_text(p_data, 'company_name', 160); v_name text := public.public_text(p_data, 'contact_name', 120);
  v_phone text := nullif(regexp_replace(coalesce(p_data ->> 'phone', ''), '\D', '', 'g'), ''); v_email text := lower(public.public_text(p_data, 'email', 200));
  v_doc text := nullif(public.normalize_document(coalesce(p_data ->> 'document', '')), ''); v_city text := public.public_text(p_data, 'city', 100); v_state text := upper(public.public_text(p_data, 'state', 2));
  v_products text := public.public_text(p_data, 'products', 500); v_category uuid; v_campaign public.campaigns; v_source text; v_alerts boolean := coalesce((p_data ->> 'alerts')::boolean, false);
  v_lead uuid; v_supplier uuid; v_customer uuid; v_new boolean := false; v_link text; v_blocked boolean := false; v_details jsonb; v_qty numeric; v_value numeric; v_budget numeric; v_note text;
begin
  if p_audience not in ('buyer', 'supplier') then raise exception 'Formulário inválido'; end if;
  if not coalesce((select (value ->> p_audience)::boolean from public.settings where key = 'capture'), false) then return 'closed'; end if;
  if v_company is null or length(v_company) < 2 or v_name is null or length(v_name) < 2 then raise exception 'Informe seu nome e o da empresa'; end if;
  if v_phone is not null and length(v_phone) not in (10, 11) then raise exception 'Telefone com DDD'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido'; end if;
  if v_phone is null and v_email is null then raise exception 'Informe um telefone ou e-mail'; end if;
  if v_doc is not null and not public.is_valid_cnpj(v_doc) then raise exception 'CNPJ inválido'; end if;
  if v_state is not null and v_state !~ '^[A-Z]{2}$' then raise exception 'Estado inválido'; end if;
  if (p_data ->> 'consent')::boolean is distinct from true then raise exception 'Autorize o contato para enviar'; end if;
  if p_audience = 'supplier' and v_products is null then raise exception 'Conte o que você tem em estoque'; end if;
  if not public.public_allow(p_visitor) then return 'limit'; end if;

  select c.id into v_category from public.categories c where c.active and c.id::text = p_data ->> 'category_id';
  v_qty := least(nullif(p_data ->> 'quantity', '')::numeric, 99999999); v_value := least(nullif(p_data ->> 'asked_value', '')::numeric, 999999999); v_budget := least(nullif(p_data ->> 'budget', '')::numeric, 999999999);
  select * into v_campaign from public.campaigns where code = lower(p_track ->> 'utm_campaign') and audience = p_audience;
  v_source := coalesce(v_campaign.name, 'Site');
  v_details := jsonb_strip_nulls(jsonb_build_object('products', v_products, 'category_id', v_category, 'quantity', v_qty, 'unit', public.public_text(p_data, 'unit', 20), 'asked_value', v_value, 'budget', v_budget,
    'condition', public.public_text(p_data, 'condition', 20), 'idle_time', public.public_text(p_data, 'idle_time', 10), 'channel', public.public_text(p_data, 'channel', 20), 'city', v_city, 'state', v_state, 'alerts', v_alerts));
  v_note := concat_ws(E'\n', 'Enviou o formulário do site' || case when v_campaign.id is not null then ' (campanha ' || v_campaign.name || ')' else '' end || '.', 'Produtos: ' || v_products,
    'Quantidade: ' || rtrim(rtrim(v_qty::text, '0'), '.'), 'Valor desejado: ' || public.format_brl(v_value), 'Capital para investir: ' || public.format_brl(v_budget), 'Cidade: ' || concat_ws(' / ', v_city, v_state));

  if p_audience = 'supplier' then
    select id, blocked_at is not null into v_supplier, v_blocked from public.supplier_leads l
      where (v_doc is not null and l.document = v_doc) or (v_phone is not null and v_phone in (l.phone, l.whatsapp)) or (v_email is not null and l.email::text = v_email)
      order by (l.stage in ('won', 'lost')), l.created_at desc limit 1;
    if v_supplier is null then
      -- A própria empresa disse que tem o estoque: é uma possibilidade, ainda não uma prova.
      insert into public.supplier_leads (company_name, contact_name, document, email, whatsapp, city, state, products, category_id, quantity, unit, asked_value, condition, idle_time, evidence, evidence_note, source, legal_basis)
      values (v_company, v_name, v_doc, v_email, v_phone, v_city, v_state, v_products, v_category, nullif(v_qty, 0), coalesce(public.public_text(p_data, 'unit', 20), 'un'), nullif(v_value, 0),
        public.public_text(p_data, 'condition', 20), public.public_text(p_data, 'idle_time', 10), 'possible', 'Declarado pela empresa no site', v_source, 'consent')
      returning id, blocked_at is not null into v_supplier, v_blocked; v_new := true;
    elsif exists (select 1 from public.captures where supplier_lead_id = v_supplier and created_at > now() - interval '10 minutes') then return 'ok';
    else insert into public.crm_activities (supplier_lead_id, type, description) values (v_supplier, 'note', v_note); end if;
    v_link := '/admin/captacao/' || v_supplier;
  else
    select id into v_customer from public.customers c where (v_doc is not null and c.document = v_doc) or (v_email is not null and c.email::text = v_email) order by c.created_at limit 1;
    if v_customer is null then
      select id, blocked_at is not null, converted_customer_id into v_lead, v_blocked, v_customer from public.leads l
        where (v_doc is not null and l.document = v_doc) or (v_phone is not null and v_phone in (l.phone, l.whatsapp)) or (v_email is not null and l.email::text = v_email)
        order by (l.status <> 'open'), l.created_at desc limit 1;
      if v_customer is not null then v_lead := null; end if;
    end if;
    if v_customer is not null then
      if exists (select 1 from public.captures where customer_id = v_customer and created_at > now() - interval '10 minutes') then return 'ok'; end if;
      insert into public.crm_activities (customer_id, type, description) values (v_customer, 'note', v_note);
      v_link := '/admin/clientes/' || v_customer;
    else
      if v_lead is null then
        insert into public.leads (company_name, contact_name, document, email, whatsapp, city, state, products_sold, source, legal_basis)
        values (v_company, v_name, v_doc, v_email, v_phone, v_city, v_state, v_products, v_source, 'consent') returning id, blocked_at is not null into v_lead, v_blocked; v_new := true;
        insert into public.buyer_profiles (lead_id, category_ids, states, channels, budget, updated_by) values (v_lead, case when v_category is null then '{}' else array[v_category] end, '{}',
          case when p_data ->> 'channel' in ('store', 'site', 'marketplace', 'social', 'wholesale') then array[p_data ->> 'channel'] else '{}' end, nullif(v_budget, 0), null);
      elsif exists (select 1 from public.captures where lead_id = v_lead and created_at > now() - interval '10 minutes') then return 'ok';
      else insert into public.crm_activities (lead_id, type, description) values (v_lead, 'note', v_note); end if;
      if v_alerts and not v_blocked then update public.leads set alerts_at = coalesce(alerts_at, now()) where id = v_lead; end if;
      v_link := '/admin/aquisicao/' || v_lead;
    end if;
  end if;

  insert into public.captures (audience, campaign_id, lead_id, supplier_lead_id, customer_id, is_new, utm_source, utm_medium, utm_campaign, utm_content, utm_term, referrer, details)
  values (p_audience, v_campaign.id, v_lead, v_supplier, v_customer, v_new, public.public_text(p_track, 'utm_source', 100), public.public_text(p_track, 'utm_medium', 100), public.public_text(p_track, 'utm_campaign', 100),
    public.public_text(p_track, 'utm_content', 100), public.public_text(p_track, 'utm_term', 100), public.public_text(p_track, 'referrer', 200), v_details);
  insert into public.contact_consents (lead_id, supplier_lead_id, customer_id, purpose, granted, origin, note) values (v_lead, v_supplier, v_customer, 'contact', true, 'site', 'Marcou a autorização no formulário');
  if v_alerts then insert into public.contact_consents (lead_id, supplier_lead_id, customer_id, purpose, granted, origin, note) values (v_lead, v_supplier, v_customer, 'alerts', true, 'site', 'Pediu para receber oportunidades'); end if;
  perform public.notify_staff('crm.write', 'site_capture', case when p_audience = 'supplier' then 'Fornecedor pelo site: ' else 'Lojista pelo site: ' end || v_company,
    case when v_blocked then 'Este contato está como "não contatar". Confira antes de procurar.' when v_new then 'Pediu contato agora.' else 'Já estava cadastrado e enviou o formulário de novo.' end, v_link);
  return 'ok';
end $$;

create or replace function public.public_categories() returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select c.id, c.name::text from public.categories c where c.active and c.parent_id is null order by c.name limit 100
$$;

-- -----------------------------------------------------------------------------
-- Pedidos de privacidade. Descadastro vale na hora; os outros têm 15 dias.
-- -----------------------------------------------------------------------------
create table public.privacy_requests (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('opt_out', 'access', 'correction', 'deletion')),
  name       text check (length(name) <= 120),
  contact    text check (length(contact) <= 200),
  message    text check (length(message) <= 1000),
  status     text not null default 'open' check (status in ('open', 'done', 'refused')),
  answer     text check (length(answer) <= 1000),
  due_on     date not null,
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index privacy_requests_idx on public.privacy_requests (status, due_on);
create or replace function public.public_privacy_request(p_data jsonb, p_visitor text) returns text language plpgsql security definer set search_path = public as $$
declare v_kind text := p_data ->> 'kind'; v_contact text := public.public_text(p_data, 'contact', 200);
begin
  if v_kind is null or v_kind not in ('opt_out', 'access', 'correction', 'deletion') then raise exception 'Escolha o pedido'; end if;
  if v_contact is null or not (v_contact ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(regexp_replace(v_contact, '\D', '', 'g')) in (10, 11)) then raise exception 'Informe o e-mail ou o telefone com DDD'; end if;
  if v_kind <> 'opt_out' and length(coalesce(public.public_text(p_data, 'name', 120), '')) < 2 then raise exception 'Informe seu nome'; end if;
  if not public.public_allow(p_visitor) then return 'limit'; end if;
  v_contact := case when v_contact like '%@%' then lower(v_contact) else regexp_replace(v_contact, '\D', '', 'g') end;
  if v_kind = 'opt_out' then perform public.apply_contact_block(array[public.contact_hash(v_contact)], true, 'Pediu pelo site para não ser contatado', 'site'); end if;
  insert into public.privacy_requests (kind, name, contact, message, status, answer, due_on, handled_at)
  values (v_kind, public.public_text(p_data, 'name', 120), v_contact, public.public_text(p_data, 'message', 1000), case when v_kind = 'opt_out' then 'done' else 'open' end,
    case when v_kind = 'opt_out' then 'Aplicado na hora pelo sistema' end, public.today_br() + 15, case when v_kind = 'opt_out' then now() end);
  if v_kind <> 'opt_out' then
    perform public.notify_staff('settings.write', 'privacy_request', 'Pedido de privacidade: ' || case v_kind when 'access' then 'ver os dados' when 'correction' then 'corrigir os dados' else 'apagar os dados' end,
      'Responder até ' || to_char(public.today_br() + 15, 'DD/MM') || '.', '/admin/configuracoes/privacidade');
  end if;
  return 'ok';
end $$;

-- Onde está o contato de quem pediu.
create or replace function public.privacy_matches(p_request uuid) returns table (entity text, id uuid, name text, contact text, since timestamptz, blocked boolean, converted boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_hash text;
begin
  if not public.has_permission('settings.write') then raise exception 'Você não tem permissão para tratar pedidos de privacidade' using errcode = '42501'; end if;
  select public.contact_hash(r.contact) into v_hash from public.privacy_requests r where r.id = p_request;
  if v_hash is null then return; end if;
  return query
    select 'lead', l.id, l.company_name, l.contact_name, l.created_at, l.blocked_at is not null, l.converted_customer_id is not null from public.leads l where v_hash = any (public.contact_hashes(l.email::text, l.phone, l.whatsapp))
    union all select 'supplier_lead', l.id, l.company_name, l.contact_name, l.created_at, l.blocked_at is not null, l.supplier_id is not null from public.supplier_leads l where v_hash = any (public.contact_hashes(l.email::text, l.phone, l.whatsapp))
    union all select 'customer', c.id, coalesce(nullif(c.trade_name, ''), c.legal_name), c.contact_name, c.created_at, false, true from public.customers c where v_hash = any (public.contact_hashes(c.email::text, c.phone, null))
    union all select 'supplier', s.id, coalesce(s.trade_name, s.legal_name), s.contact_name, s.created_at, false, true from public.suppliers s where v_hash = any (public.contact_hashes(s.email::text, s.phone, s.whatsapp));
end $$;

create or replace function public.answer_privacy_request(p_id uuid, p_status text, p_answer text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('settings.write') then raise exception 'Você não tem permissão para tratar pedidos de privacidade' using errcode = '42501'; end if;
  if p_status not in ('done', 'refused') or length(trim(coalesce(p_answer, ''))) < 3 then raise exception 'Escreva o que foi feito'; end if;
  update public.privacy_requests set status = p_status, answer = left(trim(p_answer), 1000), handled_by = auth.uid(), handled_at = now() where id = p_id and status = 'open';
  if not found then raise exception 'Este pedido já foi respondido'; end if;
end $$;

-- O registro de auditoria continua imutável. A única exceção é apagar dados pessoais a pedido do titular, só por dentro de erase_contact.
create or replace function public.audit_logs_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and current_user not in ('authenticated', 'anon') and current_setting('libara.erasing', true) = 'on'
     and (new.id, new.actor_id, new.action, new.entity, new.entity_id, new.created_at) is not distinct from (old.id, old.actor_id, old.action, old.entity, old.entity_id, old.created_at) then return new; end if;
  raise exception 'Registros de % são imutáveis', tg_table_name using errcode = '42501';
end $$;
drop trigger audit_logs_immutable on public.audit_logs;
create trigger audit_logs_immutable before delete or update on public.audit_logs for each row execute function public.audit_logs_guard();

-- Apaga os dados da pessoa e mantém o registro da empresa e os números. Quem já é cliente ou fornecedor fica de fora:
-- pedidos e notas têm prazo legal de guarda e precisam de uma decisão da empresa.
create or replace function public.erase_contact(p_entity text, p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare
  v_hashes text[]; v_gone constant text := 'Apagado a pedido da pessoa'; v_done boolean; v_person boolean; v_ids text[]; v_table text;
  v_keys constant text[] := array['contact_name', 'email', 'phone', 'whatsapp', 'notes', 'description', 'handoff_note', 'blocked_reason', 'evidence_note', 'outcome'];
begin
  if not public.has_permission('settings.write') then raise exception 'Você não tem permissão para apagar dados pessoais' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo'; end if;
  if p_entity = 'lead' then
    select public.contact_hashes(email::text, phone, whatsapp), converted_customer_id is not null, coalesce(length(document) = 11, false) into v_hashes, v_done, v_person from public.leads where id = p_id for update; v_table := 'leads';
  elsif p_entity = 'supplier_lead' then
    select public.contact_hashes(email::text, phone, whatsapp), supplier_id is not null, coalesce(length(document) = 11, false) into v_hashes, v_done, v_person from public.supplier_leads where id = p_id for update; v_table := 'supplier_leads';
  end if;
  if v_hashes is null then raise exception 'Cadastro não encontrado'; end if;
  if v_done then raise exception 'Já virou cliente ou fornecedor. Pedidos e notas têm prazo legal de guarda: trate direto na ficha'; end if;
  -- A impressão digital fica, para a pessoa não voltar em outra lista.
  perform public.apply_contact_block(v_hashes, true, v_gone, 'team');
  if p_entity = 'lead' then
    update public.leads set contact_name = null, email = null, phone = null, whatsapp = null, notes = null, alerts_at = null, next_contact_at = null, blocked_at = coalesce(blocked_at, now()), blocked_reason = v_gone,
      document = case when v_person then null else document end, company_name = case when v_person then 'Contato apagado' else company_name end where id = p_id;
    update public.buyer_profiles set notes = null where lead_id = p_id;
    update public.opportunities set handoff_note = case when handoff_note is not null then v_gone end, title = case when v_person then 'Contato apagado' else title end where lead_id = p_id;
    update public.opportunity_handoffs set note = v_gone where opportunity_id in (select id from public.opportunities where lead_id = p_id);
  else
    update public.supplier_leads set contact_name = null, email = null, phone = null, whatsapp = null, notes = null, next_contact_at = null, blocked_at = coalesce(blocked_at, now()), blocked_reason = v_gone,
      document = case when v_person then null else document end, company_name = case when v_person then 'Contato apagado' else company_name end where id = p_id;
  end if;
  update public.crm_activities set description = v_gone where (p_entity = 'lead' and lead_id = p_id) or (p_entity = 'supplier_lead' and supplier_lead_id = p_id);
  update public.captures set details = '{}', referrer = null where (p_entity = 'lead' and lead_id = p_id) or (p_entity = 'supplier_lead' and supplier_lead_id = p_id);
  update public.contact_consents set note = null where (p_entity = 'lead' and lead_id = p_id) or (p_entity = 'supplier_lead' and supplier_lead_id = p_id);
  update public.tasks set description = null where related_type = p_entity and related_id = p_id;

  v_ids := array[p_id::text];
  if p_entity = 'lead' then v_ids := v_ids || array(select id::text from public.opportunities where lead_id = p_id) || array(select id::text from public.buyer_profiles where lead_id = p_id); end if;
  v_ids := v_ids || array(select id::text from public.crm_activities where (p_entity = 'lead' and lead_id = p_id) or (p_entity = 'supplier_lead' and supplier_lead_id = p_id));
  perform set_config('libara.erasing', 'on', true);
  update public.audit_logs set old_data = old_data - v_keys - case when v_person then array['document', 'company_name', 'title'] else '{}' end,
    new_data = new_data - v_keys - case when v_person then array['document', 'company_name', 'title'] else '{}' end
  where entity in (v_table, 'opportunities', 'buyer_profiles', 'crm_activities') and entity_id = any (v_ids);
  perform set_config('libara.erasing', 'off', true);
  perform public.log_action('contact.erased', v_table, p_id::text, jsonb_build_object('reason', left(trim(p_reason), 300)));
end $$;

-- -----------------------------------------------------------------------------
-- Importações e exportações
-- -----------------------------------------------------------------------------
create table public.import_runs (
  id         uuid primary key,  -- gerado na tela: repetir o envio não cadastra duas vezes
  audience   text not null check (audience in ('buyer', 'supplier')),
  file_name  text not null check (length(file_name) between 1 and 200),
  file_hash  text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  source     text check (length(source) <= 80),
  total      int not null check (total >= 0),
  imported   int not null check (imported >= 0),
  issues     jsonb not null default '[]' check (jsonb_typeof(issues) = 'array'),
  created_by uuid not null references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index import_runs_created_idx on public.import_runs (created_at desc);
create index import_runs_hash_idx on public.import_runs (file_hash);

-- Cadastra as linhas certas e guarda o que ficou de fora, tudo junto ou nada. Vale o RLS de quem importa.
create or replace function public.import_contacts(p_run jsonb, p_rows jsonb) returns int language plpgsql set search_path = public, extensions as $$
declare v_n int; v_id uuid := (p_run ->> 'id')::uuid; v_audience text := p_run ->> 'audience';
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para cadastrar leads' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 500 then raise exception 'Importe até 500 linhas por vez'; end if;
  insert into public.import_runs (id, audience, file_name, file_hash, source, total, imported, issues)
  values (v_id, v_audience, p_run ->> 'file_name', p_run ->> 'file_hash', nullif(p_run ->> 'source', ''), (p_run ->> 'total')::int, jsonb_array_length(p_rows), coalesce(p_run -> 'issues', '[]'))
  on conflict (id) do nothing;
  if not found then return (select imported from public.import_runs where id = v_id); end if;
  if v_audience = 'buyer' then
    insert into public.leads (company_name, document, contact_name, phone, whatsapp, email, city, state, segment_id, products_sold, purchase_potential, rating, source, owner_id, notes, legal_basis, contact_kind, obtained_on, tags)
    select r.company_name, r.document, r.contact_name, r.phone, r.whatsapp, r.email, r.city, r.state, r.segment_id, r.products_sold, r.purchase_potential, r.rating, r.source, r.owner_id, r.notes, r.legal_basis, r.contact_kind, r.obtained_on, coalesce(r.tags, '{}')
    from jsonb_populate_recordset(null::public.leads, p_rows) r;
  else
    insert into public.supplier_leads (company_name, document, contact_name, phone, whatsapp, email, city, state, products, source, owner_id, notes, legal_basis, contact_kind, obtained_on, tags)
    select r.company_name, r.document, r.contact_name, r.phone, r.whatsapp, r.email, r.city, r.state, r.products, r.source, r.owner_id, r.notes, r.legal_basis, r.contact_kind, r.obtained_on, coalesce(r.tags, '{}')
    from jsonb_populate_recordset(null::public.supplier_leads, p_rows) r;
  end if;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create table public.data_exports (
  id         uuid primary key default gen_random_uuid(),
  audience   text not null check (audience in ('buyer', 'supplier')),
  filters    jsonb not null default '{}',
  rows       int not null check (rows >= 0),
  reason     text not null check (length(trim(reason)) between 5 and 300),
  created_by uuid not null references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index data_exports_created_idx on public.data_exports (created_at desc);

-- -----------------------------------------------------------------------------
-- Fornecedor em captação que fechou: vira fornecedor, e o estoque pode virar um lote em rascunho.
-- -----------------------------------------------------------------------------
create or replace function public.convert_supplier_lead(p_id uuid, p_document text, p_legal_name text, p_lot boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.supplier_leads; v_doc text := nullif(public.normalize_document(coalesce(p_document, '')), ''); v_supplier uuid; v_lot uuid; v_existed boolean := false; v_name text := trim(coalesce(p_legal_name, ''));
begin
  if not (public.has_permission('crm.write') and public.has_permission('suppliers.write')) then raise exception 'Você não tem permissão para cadastrar fornecedores' using errcode = '42501'; end if;
  select * into l from public.supplier_leads where id = p_id for update;
  if not found then raise exception 'Cadastro não encontrado'; end if;
  if l.supplier_id is not null then raise exception 'Este contato já virou fornecedor'; end if;
  if l.stage = 'lost' then raise exception 'Este contato está perdido. Mude a etapa antes de transformar em fornecedor'; end if;
  if v_doc is not null and not (public.is_valid_cnpj(v_doc) or public.is_valid_cpf(v_doc)) then raise exception 'CNPJ inválido'; end if;
  if length(v_name) < 2 then raise exception 'Informe o nome da empresa'; end if;
  if p_lot and not public.has_permission('lots.write') then raise exception 'Você não tem permissão para cadastrar lotes' using errcode = '42501'; end if;
  if p_lot and coalesce(trim(l.products), '') = '' then raise exception 'Preencha o que a empresa tem em estoque antes de criar o lote'; end if;
  if v_doc is not null then select id into v_supplier from public.suppliers where document = v_doc; v_existed := v_supplier is not null; end if;
  if v_supplier is null then
    insert into public.suppliers (document, legal_name, trade_name, contact_name, email, phone, whatsapp, city, state, products_available, notes)
    values (v_doc, v_name, case when l.company_name <> v_name then l.company_name end, l.contact_name, l.email, l.phone, l.whatsapp, l.city, l.state, l.products, l.notes) returning id into v_supplier;
  end if;
  if p_lot then
    v_lot := public.save_lot(null, jsonb_strip_nulls(jsonb_build_object('supplier_id', v_supplier, 'title', left(l.products, 200), 'category_id', l.category_id, 'quantity', l.quantity, 'unit', l.unit,
      'asking_price', case when l.quantity > 0 then nullif(round(l.asked_value / l.quantity, 2), 0) end, 'condition', l.condition, 'city', l.city, 'state', l.state, 'evidence', l.evidence,
      'notes', case l.idle_time when '3' then 'Parado há até 3 meses, segundo a empresa.' when '6' then 'Parado há 3 a 6 meses, segundo a empresa.' when '12' then 'Parado há 6 a 12 meses, segundo a empresa.' when 'more' then 'Parado há mais de 1 ano, segundo a empresa.' end)));
  end if;
  update public.supplier_leads set stage = 'won', supplier_id = v_supplier, converted_at = now() where id = p_id;
  perform public.log_action('supplier_lead.converted', 'supplier_leads', p_id::text, jsonb_build_object('supplier_id', v_supplier, 'lot_id', v_lot, 'already_existed', v_existed));
  return jsonb_build_object('supplier_id', v_supplier, 'lot_id', v_lot, 'already_existed', v_existed);
end $$;

-- -----------------------------------------------------------------------------
-- Mudar o nome da campanha leva junto a origem dos leads e do gasto.
-- -----------------------------------------------------------------------------
create or replace function public.campaigns_rename() returns trigger language plpgsql security definer set search_path = public as $$
declare v_old text := lower(public.f_unaccent(trim(old.name)));
begin
  if new.audience = 'buyer' then update public.leads set source = new.name where lower(public.f_unaccent(trim(source))) = v_old;
  else update public.supplier_leads set source = new.name where lower(public.f_unaccent(trim(source))) = v_old; end if;
  update public.marketing_spend set source = new.name where lower(public.f_unaccent(trim(source))) = v_old;
  return null;
end $$;
create trigger campaigns_rename after update of name on public.campaigns for each row when (new.name is distinct from old.name) execute function public.campaigns_rename();
create or replace function public.campaigns_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.audience is distinct from old.audience then raise exception 'O público da campanha não muda. Crie outra campanha'; end if;
  return new;
end $$;
create trigger campaigns_guard before update on public.campaigns for each row execute function public.campaigns_guard();

-- -----------------------------------------------------------------------------
-- Resultado das campanhas. Conta quem chegou no período; a venda conta se veio até N dias depois da chegada.
-- Uma pessoa pode ter passado por várias campanhas: o crédito vai inteiro para a primeira ou para a última.
-- -----------------------------------------------------------------------------
create or replace function public.campaign_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare
  v jsonb; v_a timestamptz := p_from::timestamp at time zone 'America/Sao_Paulo'; v_b timestamptz := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo'; v_cfg jsonb := (select value from public.settings where key = 'attribution');
  v_first boolean := coalesce(v_cfg ->> 'model', 'last') = 'first'; v_window interval := make_interval(days => greatest(1, least(365, coalesce((v_cfg ->> 'window_days')::int, 90))));
begin
  if not public.has_permission('crm.manage_goals') then raise exception 'Você não tem permissão para ver as campanhas' using errcode = '42501'; end if;
  perform public.report_guard(p_from, p_to, 'crm.read');
  with touch as (
    select c.lead_id as id, 'buyer' as audience, c.campaign_id, c.created_at as at from public.captures c where c.lead_id is not null and c.campaign_id is not null
    union all select c.supplier_lead_id, 'supplier', c.campaign_id, c.created_at from public.captures c where c.supplier_lead_id is not null and c.campaign_id is not null
    -- Lead cadastrado ou importado com o nome da campanha como origem.
    union all select l.id, 'buyer', k.id, l.created_at from public.leads l join public.campaigns k on k.audience = 'buyer' and lower(public.f_unaccent(trim(l.source))) = lower(public.f_unaccent(trim(k.name)))
    union all select l.id, 'supplier', k.id, l.created_at from public.supplier_leads l join public.campaigns k on k.audience = 'supplier' and lower(public.f_unaccent(trim(l.source))) = lower(public.f_unaccent(trim(k.name)))
  ),
  won as (
    select l.id, min(o.confirmed_at) as at from public.leads l join public.orders o on o.customer_id = l.converted_customer_id where o.confirmed_at is not null and o.status <> 'cancelled' and o.confirmed_at >= l.created_at group by 1
    union all select id, converted_at from public.supplier_leads where converted_at is not null
  ),
  credit as (
    select distinct on (t.audience, t.id) t.* from touch t left join won w on w.id = t.id
    where w.at is null or t.at <= w.at
    order by t.audience, t.id, case when v_first then t.at end asc, case when not v_first then t.at end desc
  ),
  everyone as (
    select l.id, 'buyer' as audience, c.campaign_id, coalesce(c.at, l.created_at) as at, l.converted_customer_id as customer_id,
      l.status <> 'discarded' and length(l.document) = 14 and public.is_valid_cnpj(l.document) and (l.segment_id is not null or nullif(trim(l.products_sold), '') is not null or cardinality(coalesce(b.category_ids, '{}')) > 0)
        and coalesce(l.purchase_potential > 0 or b.budget > 0, false) as qualified,
      exists (select 1 from public.opportunities o join public.opportunity_stage_history h on h.opportunity_id = o.id join public.pipeline_stages s on s.id = h.to_stage_id where o.lead_id = l.id and not s.is_lost and s.sort_order > 1) as opportunity,
      exists (select 1 from public.proposals p where p.sent_at is not null and (p.lead_id = l.id or p.opportunity_id in (select o.id from public.opportunities o where o.lead_id = l.id))) as proposal
    from public.leads l left join public.buyer_profiles b on b.lead_id = l.id left join credit c on c.audience = 'buyer' and c.id = l.id
    union all
    select l.id, 'supplier', c.campaign_id, coalesce(c.at, l.created_at), null,
      l.stage not in ('new', 'lost') or (l.stage = 'lost' and h.best >= 2), coalesce(h.best >= 4, false), coalesce(h.best >= 5, false)
    from public.supplier_leads l left join credit c on c.audience = 'supplier' and c.id = l.id
      left join lateral (select max(array_position(array['new', 'qualified', 'contacted', 'diagnosis', 'proposal', 'negotiation', 'won'], x.to_stage)) as best from public.supplier_lead_history x where x.supplier_lead_id = l.id) h on true
  ),
  n as (
    select e.*, coalesce(w.at <= e.at + v_window, false) as win,
      exists (select 1 from public.crm_activities a where (a.lead_id = e.id or a.supplier_lead_id = e.id) and a.type in ('call', 'whatsapp', 'email', 'visit', 'meeting')) as contacted,
      exists (select 1 from public.crm_activities a where (a.lead_id = e.id or a.supplier_lead_id = e.id) and a.type = 'meeting') as meeting,
      (select sum(o.total) from public.orders o where o.customer_id = e.customer_id and o.confirmed_at is not null and o.status <> 'cancelled' and o.confirmed_at >= e.at and o.confirmed_at <= e.at + v_window) as revenue
    from everyone e left join won w on w.id = e.id where e.at >= v_a and e.at < v_b
  ),
  sums as (
    select audience, campaign_id, count(*) as leads, count(*) filter (where qualified) as qualified, count(*) filter (where contacted) as contacted, count(*) filter (where meeting) as meetings,
      count(*) filter (where opportunity) as opportunities, count(*) filter (where proposal) as proposals, count(*) filter (where win) as won, sum(revenue) as revenue from n group by 1, 2
  ),
  forms as (select audience, campaign_id, count(*) as captures from public.captures where created_at >= v_a and created_at < v_b group by 1, 2),
  spent as (select k.id, sum(s.amount) as spend from public.campaigns k join public.marketing_spend s on lower(public.f_unaccent(trim(s.source))) = lower(public.f_unaccent(trim(k.name)))
    where s.month between date_trunc('month', p_from) and p_to group by 1)
  select jsonb_build_object('model', case when v_first then 'first' else 'last' end, 'window_days', extract(day from v_window)::int,
    'campaigns', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'audience', k.audience, 'channel', k.channel, 'code', k.code, 'active', k.active, 'starts_on', k.starts_on, 'ends_on', k.ends_on, 'notes', k.notes,
        'captures', coalesce(f.captures, 0), 'leads', coalesce(s.leads, 0), 'qualified', coalesce(s.qualified, 0), 'contacted', coalesce(s.contacted, 0), 'meetings', coalesce(s.meetings, 0),
        'opportunities', coalesce(s.opportunities, 0), 'proposals', coalesce(s.proposals, 0), 'won', coalesce(s.won, 0), 'revenue', s.revenue, 'spend', p.spend) order by k.active desc, coalesce(s.leads, 0) desc, k.name), '[]')
      from public.campaigns k left join sums s on s.campaign_id = k.id left join forms f on f.campaign_id = k.id left join spent p on p.id = k.id),
    'none', (select coalesce(jsonb_object_agg(a, jsonb_build_object('captures', coalesce((select captures from forms where campaign_id is null and audience = a), 0), 'leads', coalesce((select leads from sums where campaign_id is null and audience = a), 0),
        'qualified', coalesce((select qualified from sums where campaign_id is null and audience = a), 0))), '{}') from unnest(array['buyer', 'supplier']) a)) into v;
  return v;
end $$;

-- -----------------------------------------------------------------------------
-- Ajustes no que já existia. Cada troca confere se encontrou o trecho; se não, a migração para.
-- -----------------------------------------------------------------------------
create or replace function public.patch_function(p_name text, p_old text, p_new text) returns void language plpgsql set search_path = public as $$
declare v text := pg_get_functiondef(p_name::regproc);
begin
  if position(p_old in v) = 0 then raise exception 'Trecho não encontrado em %: %', p_name, left(p_old, 60); end if;
  execute replace(v, p_old, p_new);
end $$;
revoke execute on function public.patch_function(text, text, text) from public, anon, authenticated;
-- KPIs de lojistas: gasto para achar fornecedor não entra, e quem pediu para não ser contatado não está "esperando contato".
select public.patch_function('public.kpi_leads', 'from public.marketing_spend s where s.month between date_trunc(''month'', p_from) and p_to)',
  'from public.marketing_spend s where s.month between date_trunc(''month'', p_from) and p_to
    and not exists (select 1 from public.campaigns k where k.audience = ''supplier'' and lower(public.f_unaccent(trim(k.name))) = lower(public.f_unaccent(trim(s.source)))))');
select public.patch_function('public.kpi_leads', 'where last_contact_at is null and created_at <', 'where last_contact_at is null and blocked_at is null and created_at <');
select public.patch_function('public.kpi_leads', 'from open where next_contact_at is null)', 'from open where next_contact_at is null and blocked_at is null)');
-- Lembrete de contato marcado também para fornecedores em captação.
select public.patch_function('public.reminder_items', E'  union all\n  select ''deal_stalled''', E'  union all
  select ''lead_due'', l.id, d.day, l.owner_id, ''crm.read'', ''customers.approve'', l.company_name,
    case when d.day = p_today then ''Contato marcado para hoje: '' else ''Contato atrasado: '' end || l.company_name,
    case when d.day < p_today then ''Era para '' || to_char(d.day, ''DD/MM'') || ''.'' end, ''/admin/captacao/'' || l.id
  from cfg join public.supplier_leads l on cfg.k = ''lead_due'' and cfg.active cross join lateral (select (l.next_contact_at at time zone ''America/Sao_Paulo'')::date as day) d
  where d.day <= p_today and l.stage not in (''won'', ''lost'')
  union all\n  select ''deal_stalled''');
drop function public.patch_function(text, text, text);

-- Quem pediu para não ser contatado sai das combinações com lotes; quem aceitou alertas aparece marcado.
do $$
declare v text := pg_get_viewdef('public.v_buyers'::regclass);
begin
  if position('(l.status = ''open''::lead_status)' in v) = 0 or position(' AS available' in v) = 0 then raise exception 'v_buyers mudou'; end if;
  v := replace(v, '(l.status = ''open''::lead_status)', '(l.status = ''open''::lead_status and l.blocked_at is null)');
  v := replace(v, ' AS available', ' AS available, l.alerts_at is not null as alerts');
  execute 'create or replace view public.v_buyers with (security_invoker = true) as ' || v;
  v := pg_get_viewdef('public.v_leads'::regclass);
  if position('o.handoff_note' in v) = 0 or position('l.products_sold)))' in v) = 0 then raise exception 'v_leads mudou'; end if;
  v := regexp_replace(v, 'o\.handoff_note\s+FROM', 'o.handoff_note, l.document, l.tags, l.legal_basis, l.contact_kind, l.obtained_on, l.blocked_at, l.blocked_reason, l.alerts_at FROM');
  v := replace(v, 'l.products_sold)))', 'l.products_sold, l.document, array_to_string(l.tags, '' ''))))');
  if position('l.blocked_reason' in v) = 0 then raise exception 'v_leads mudou'; end if;
  execute 'create or replace view public.v_leads with (security_invoker = true) as ' || v;
end $$;

create view public.v_supplier_leads with (security_invoker = true) as
select l.*, c.name::text as category_name, p.full_name as owner_name,
  lower(public.f_unaccent(concat_ws(' ', l.company_name, l.contact_name, l.email::text, l.phone, l.whatsapp, l.city, l.products, l.document, array_to_string(l.tags, ' ')))) as search
from public.supplier_leads l left join public.categories c on c.id = l.category_id left join public.profiles p on p.id = l.owner_id;

-- Números do topo da tela de captação, em uma consulta só. Vale o RLS de quem olha.
create or replace function public.supplier_funnel() returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'stages', coalesce((select jsonb_object_agg(stage, n) from (select stage, count(*) as n from public.supplier_leads group by stage) s), '{}'),
    'overdue', count(*) filter (where next_contact_at < now()),
    'none', count(*) filter (where next_contact_at is null and blocked_at is null),
    'confirmed', count(*) filter (where evidence = 'confirmed'))
  from public.supplier_leads where stage not in ('won', 'lost')
$$;

-- -----------------------------------------------------------------------------
-- Acesso
-- -----------------------------------------------------------------------------
do $$
declare t text; f text;
begin
  foreach t in array array['campaigns', 'supplier_leads', 'supplier_lead_history', 'contact_blocks', 'contact_consents', 'captures', 'public_attempts', 'privacy_requests', 'import_runs', 'data_exports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  revoke all on public.v_supplier_leads from anon, authenticated;
  foreach f in array array['supplier_leads_guard()', 'supplier_leads_log()', 'contact_block_guard()', 'contact_block_list()', 'contact_hash(text)', 'contact_hashes(text, text, text)', 'crm_activities_block()', 'campaigns_rename()', 'campaigns_guard()', 'audit_logs_guard()',
    'apply_contact_block(text[], boolean, text, text)', 'public_allow(text)', 'public_text(jsonb, text, int)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['set_contact_block(text, uuid, boolean, text)', 'privacy_matches(uuid)', 'answer_privacy_request(uuid, text, text)',
    'erase_contact(text, uuid, text)', 'import_contacts(jsonb, jsonb)', 'convert_supplier_lead(uuid, text, text, boolean)', 'campaign_report(date, date)', 'supplier_funnel()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['public_capture(text, jsonb, jsonb, text)', 'public_privacy_request(jsonb, text)', 'public_categories()'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
grant select, insert, update on public.campaigns to authenticated;
grant select, insert, update on public.supplier_leads to authenticated;
grant select on public.supplier_lead_history, public.contact_consents, public.captures, public.privacy_requests to authenticated;
grant select on public.v_supplier_leads to authenticated, service_role;
grant select, insert on public.import_runs, public.data_exports to authenticated;

create policy campaigns_select on public.campaigns for select to authenticated using ((select public.has_permission('crm.read')));
create policy campaigns_insert on public.campaigns for insert to authenticated with check ((select public.has_permission('crm.manage_goals')));
create policy campaigns_update on public.campaigns for update to authenticated using ((select public.has_permission('crm.manage_goals'))) with check ((select public.has_permission('crm.manage_goals')));
create policy supplier_leads_select on public.supplier_leads for select to authenticated using ((select public.has_permission('crm.read')));
create policy supplier_leads_insert on public.supplier_leads for insert to authenticated with check ((select public.has_permission('crm.write')));
create policy supplier_leads_update on public.supplier_leads for update to authenticated using ((select public.has_permission('crm.write'))) with check ((select public.has_permission('crm.write')));
create policy supplier_lead_history_select on public.supplier_lead_history for select to authenticated using ((select public.has_permission('crm.read')));
create policy contact_consents_select on public.contact_consents for select to authenticated using ((select public.has_permission('crm.read')));
create policy captures_select on public.captures for select to authenticated using ((select public.has_permission('crm.read')));
create policy privacy_requests_select on public.privacy_requests for select to authenticated using ((select public.has_permission('settings.write')));
create policy import_runs_select on public.import_runs for select to authenticated using ((select public.has_permission('crm.read')));
create policy import_runs_insert on public.import_runs for insert to authenticated with check ((select public.has_permission('crm.write')) and created_by = (select auth.uid()));
create policy data_exports_select on public.data_exports for select to authenticated using ((select public.has_permission('crm.export')));
create policy data_exports_insert on public.data_exports for insert to authenticated with check ((select public.has_permission('crm.export')) and created_by = (select auth.uid()));
