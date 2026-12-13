-- =============================================================================
-- LIBARA — 0011 CRM DE INTELIGÊNCIA COMERCIAL B2B
-- Empresas (lojistas e fornecedores), contatos, diagnóstico, mercadorias
-- disponíveis/paradas, produtos procurados, motor de oportunidades (cruzamento
-- oferta × demanda), pipeline de negociações, representantes e comissões,
-- equipe/sócios, tarefas e indicadores.
--
-- Regras:
--   • Todo registro tem is_demo. Dados de demonstração são marcados, aparecem com
--     selo na interface e ficam FORA dos indicadores por padrão.
--   • Uma correspondência do motor é só uma SUGESTÃO: nasce "suggested" e precisa
--     de validação comercial antes de virar negociação.
--   • Auditoria (audit_trigger) em todas as tabelas.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.crm_company_kind      as enum ('retailer', 'supplier', 'both');
create type public.crm_relationship      as enum ('prospect', 'contacted', 'qualified', 'active', 'inactive', 'lost');
create type public.crm_product_condition as enum ('new', 'used', 'refurbished', 'open_box', 'other');
create type public.crm_offer_status      as enum ('available', 'reserved', 'sold', 'withdrawn');
create type public.crm_demand_status     as enum ('open', 'negotiating', 'fulfilled', 'cancelled');
create type public.crm_match_status      as enum ('suggested', 'validating', 'approved', 'discarded');
create type public.crm_deal_stage        as enum ('prospecting', 'qualification', 'proposal', 'negotiation', 'won', 'lost');
create type public.crm_commission_status as enum ('pending', 'approved', 'paid', 'cancelled');
create type public.crm_task_status       as enum ('todo', 'doing', 'done', 'cancelled');
create type public.crm_priority          as enum ('low', 'medium', 'high', 'urgent');
create type public.crm_area              as enum ('strategy', 'operations', 'commercial', 'other');

-- Região do Brasil a partir da UF (usada no cruzamento por localização)
create or replace function public.br_region(uf text)
returns text language sql immutable set search_path = public as $$
  select case
    when uf in ('AC','AP','AM','PA','RO','RR','TO') then 'Norte'
    when uf in ('AL','BA','CE','MA','PB','PE','PI','RN','SE') then 'Nordeste'
    when uf in ('DF','GO','MT','MS') then 'Centro-Oeste'
    when uf in ('ES','MG','RJ','SP') then 'Sudeste'
    when uf in ('PR','RS','SC') then 'Sul'
  end
$$;

-- Valor em reais no padrão brasileiro (R$ 1.234,56), para as explicações do motor
create or replace function public.crm_brl(v numeric)
returns text language sql immutable set search_path = public as $$
  select 'R$ ' || translate(to_char(v, 'FM999G999G999G990D00'), ',.', '.,')
$$;

-- Número no padrão brasileiro, sem casas decimais desnecessárias
create or replace function public.crm_num(v numeric)
returns text language sql immutable set search_path = public as $$
  select rtrim(rtrim(translate(to_char(v, 'FM999G999G999G990D000'), ',.', '.,'), '0'), ',')
$$;

-- Texto normalizado para comparação (minúsculas, sem acentos, espaços simples)
create or replace function public.crm_norm(txt text)
returns text language sql immutable set search_path = public, extensions as $$
  select nullif(trim(regexp_replace(lower(public.f_unaccent(coalesce(txt, ''))), '\s+', ' ', 'g')), '')
$$;

-- -----------------------------------------------------------------------------
-- Equipe e sócios (pessoas da LIBARA; o vínculo com login é opcional)
-- -----------------------------------------------------------------------------
create table public.crm_team_members (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(trim(name)) >= 2),
  title            text,                              -- ex.: CEO, COO, CCO
  area             public.crm_area not null default 'other',
  responsibilities text,
  email            extensions.citext,
  user_id          uuid unique references public.profiles (id) on delete set null,
  active           boolean not null default true,
  is_demo          boolean not null default false,
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Representantes comerciais
-- -----------------------------------------------------------------------------
create table public.crm_representatives (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null check (length(trim(name)) >= 2),
  email                   extensions.citext,
  phone                   text,
  document                text check (document is null or public.is_valid_cpf(document) or public.is_valid_cnpj(document)),
  region                  text,
  states                  text[] not null default '{}',
  commission_rate         numeric(5,2) not null default 0 check (commission_rate between 0 and 100),
  commission_base         text not null default 'value' check (commission_base in ('value', 'margin')),
  user_id                 uuid unique references public.profiles (id) on delete set null,
  active                  boolean not null default true,
  notes                   text,
  is_demo                 boolean not null default false,
  created_by              uuid references public.profiles (id) default auth.uid(),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Empresas: lojistas, fornecedores ou ambos
-- -----------------------------------------------------------------------------
create table public.crm_companies (
  id                uuid primary key default gen_random_uuid(),
  kind              public.crm_company_kind not null,
  legal_name        text not null check (length(trim(legal_name)) >= 2),
  trade_name        text,
  document          text unique check (
                      document is null
                      or (document = public.normalize_document(document)
                          and (public.is_valid_cnpj(document) or public.is_valid_cpf(document)))),
  segment           text,
  categories        text[] not null default '{}',
  size              text check (size in ('mei', 'micro', 'small', 'medium', 'large')),
  zip_code          text check (zip_code ~ '^\d{8}$'),
  address           text,
  city              text,
  state             char(2) check (state ~ '^[A-Z]{2}$'),
  region            text generated always as (public.br_region(state)) stored,
  phone             text,
  email             extensions.citext,
  website           text,
  instagram         text,
  sales_channels    text[] not null default '{}',   -- loja física, e-commerce, marketplace, atacado...
  relationship      public.crm_relationship not null default 'prospect',
  source            text,                            -- indicação, prospecção, feira, site...
  owner_id          uuid references public.crm_team_members (id) on delete set null,
  representative_id uuid references public.crm_representatives (id) on delete set null,
  customer_id       uuid references public.customers (id) on delete set null,   -- vínculo com a loja B2B
  supplier_id       uuid references public.suppliers (id) on delete set null,   -- vínculo com compras
  tags              text[] not null default '{}',
  notes             text,
  last_contact_at   timestamptz,
  is_demo           boolean not null default false,
  created_by        uuid references public.profiles (id) default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index crm_companies_kind_idx on public.crm_companies (kind, relationship);
create index crm_companies_state_idx on public.crm_companies (state);
create index crm_companies_name_trgm on public.crm_companies using gin (legal_name extensions.gin_trgm_ops);
create index crm_companies_trade_trgm on public.crm_companies using gin (trade_name extensions.gin_trgm_ops);

create table public.crm_contacts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.crm_companies (id) on delete cascade,
  name        text not null check (length(trim(name)) >= 2),
  role        text,
  email       extensions.citext,
  phone       text,
  whatsapp    text,
  is_primary  boolean not null default false,
  notes       text,
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index crm_contacts_company_idx on public.crm_contacts (company_id);
create unique index crm_contacts_one_primary on public.crm_contacts (company_id) where is_primary;

-- -----------------------------------------------------------------------------
-- Diagnóstico das necessidades do lojista
-- -----------------------------------------------------------------------------
create table public.crm_diagnostics (
  id                       uuid primary key default gen_random_uuid(),
  company_id               uuid not null references public.crm_companies (id) on delete cascade,
  performed_at             date not null default current_date,
  performed_by             uuid references public.crm_team_members (id) on delete set null,
  channel                  text check (channel in ('visit', 'call', 'whatsapp', 'video', 'email', 'event', 'other')),
  main_challenges          text,
  categories_of_interest   text[] not null default '{}',
  current_suppliers        text,
  purchase_frequency       text check (purchase_frequency in ('weekly', 'biweekly', 'monthly', 'quarterly', 'sporadic')),
  avg_ticket               numeric(14,2) check (avg_ticket >= 0),
  monthly_purchase_volume  numeric(14,2) check (monthly_purchase_volume >= 0),
  payment_preference       text,
  delivery_needs           text,
  has_stagnant_stock       boolean,
  stagnant_stock_notes     text,
  growth_goals             text,
  decision_maker           text,
  urgency                  smallint check (urgency between 1 and 5),
  interest_level           smallint check (interest_level between 1 and 5),
  next_steps               text,
  -- Potencial (0–100): urgência e interesse valem até 40 cada; volume mensal até 20.
  potential_score          smallint generated always as (
    least(100,
      coalesce(urgency, 0) * 8 + coalesce(interest_level, 0) * 8 +
      case when monthly_purchase_volume >= 100000 then 20
           when monthly_purchase_volume >= 20000 then 12
           when monthly_purchase_volume > 0 then 6 else 0 end)
  ) stored,
  is_demo                  boolean not null default false,
  created_by               uuid references public.profiles (id) default auth.uid(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index crm_diagnostics_company_idx on public.crm_diagnostics (company_id, performed_at desc);

-- -----------------------------------------------------------------------------
-- Mercadorias disponíveis (inclui mercadorias PARADAS de lojistas e fornecedores)
-- -----------------------------------------------------------------------------
create table public.crm_offers (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.crm_companies (id) on delete cascade,
  title            text not null check (length(trim(title)) >= 2),
  category         text not null check (length(trim(category)) >= 2),
  brand            text,
  model            text,
  description      text,
  condition        public.crm_product_condition not null default 'new',
  quantity         numeric(14,3) not null check (quantity > 0),
  unit             text not null default 'un',
  unit_price       numeric(14,2) check (unit_price >= 0),   -- preço pedido pelo dono
  cost_price       numeric(14,2) check (cost_price >= 0),   -- custo informado (opcional)
  min_lot          numeric(14,3) check (min_lot > 0),
  is_stagnant      boolean not null default false,
  stagnant_since   date,
  stagnant_reason  text,
  city             text,
  state            char(2) check (state ~ '^[A-Z]{2}$'),
  payment_terms    text,
  delivery_terms   text,
  available_until  date,
  status           public.crm_offer_status not null default 'available',
  total_value      numeric(16,2) generated always as (quantity * unit_price) stored,
  notes            text,
  is_demo          boolean not null default false,
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (not is_stagnant or stagnant_since is null or stagnant_since <= current_date)
);
create index crm_offers_status_idx on public.crm_offers (status, is_stagnant);
create index crm_offers_company_idx on public.crm_offers (company_id);
create index crm_offers_title_trgm on public.crm_offers using gin (title extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- Produtos procurados (demanda)
-- -----------------------------------------------------------------------------
create table public.crm_demands (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.crm_companies (id) on delete cascade,
  title             text not null check (length(trim(title)) >= 2),
  category          text not null check (length(trim(category)) >= 2),
  brand             text,
  specs             text,
  quantity          numeric(14,3) not null check (quantity > 0),
  unit              text not null default 'un',
  max_unit_price    numeric(14,2) check (max_unit_price >= 0),   -- teto que o comprador aceita
  target_unit_price numeric(14,2) check (target_unit_price >= 0),
  city              text,
  state             char(2) check (state ~ '^[A-Z]{2}$'),
  needed_by         date,
  payment_terms     text,
  status            public.crm_demand_status not null default 'open',
  notes             text,
  is_demo           boolean not null default false,
  created_by        uuid references public.profiles (id) default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (target_unit_price is null or max_unit_price is null or target_unit_price <= max_unit_price)
);
create index crm_demands_status_idx on public.crm_demands (status);
create index crm_demands_company_idx on public.crm_demands (company_id);
create index crm_demands_title_trgm on public.crm_demands using gin (title extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- Pipeline de negociações
-- -----------------------------------------------------------------------------
create table public.crm_deals (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (length(trim(title)) >= 2),
  buyer_company_id   uuid references public.crm_companies (id) on delete set null,
  seller_company_id  uuid references public.crm_companies (id) on delete set null,
  match_id           uuid unique,   -- FK adicionada após crm_matches
  stage              public.crm_deal_stage not null default 'prospecting',
  value              numeric(14,2) check (value >= 0),
  expected_margin    numeric(14,2),
  probability        smallint check (probability between 0 and 100),
  owner_id           uuid references public.crm_team_members (id) on delete set null,
  representative_id  uuid references public.crm_representatives (id) on delete set null,
  commission_rate    numeric(5,2) check (commission_rate between 0 and 100),  -- sobrescreve a do representante
  expected_close_date date,
  stage_changed_at   timestamptz not null default now(),
  closed_at          timestamptz,
  lost_reason        text,
  notes              text,
  is_demo            boolean not null default false,
  created_by         uuid references public.profiles (id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (buyer_company_id is not null or seller_company_id is not null),
  check (stage <> 'lost' or nullif(trim(lost_reason), '') is not null)
);
create index crm_deals_stage_idx on public.crm_deals (stage);
create index crm_deals_owner_idx on public.crm_deals (owner_id);

-- -----------------------------------------------------------------------------
-- Oportunidades sugeridas pelo motor (oferta × demanda)
-- -----------------------------------------------------------------------------
create table public.crm_matches (
  id               uuid primary key default gen_random_uuid(),
  offer_id         uuid not null references public.crm_offers (id) on delete cascade,
  demand_id        uuid not null references public.crm_demands (id) on delete cascade,
  score            smallint not null check (score between 0 and 100),
  breakdown        jsonb not null default '{}',
  reasons          text[] not null default '{}',
  warnings         text[] not null default '{}',
  matched_quantity numeric(14,3),
  estimated_value  numeric(16,2),
  estimated_margin numeric(16,2),
  status           public.crm_match_status not null default 'suggested',
  discard_reason   text,
  reviewed_by      uuid references public.profiles (id),
  reviewed_at      timestamptz,
  deal_id          uuid references public.crm_deals (id) on delete set null,
  is_demo          boolean not null default false,
  generated_at     timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (offer_id, demand_id),
  check (status <> 'discarded' or nullif(trim(discard_reason), '') is not null)
);
create index crm_matches_status_idx on public.crm_matches (status, score desc);
alter table public.crm_deals add constraint crm_deals_match_fk
  foreign key (match_id) references public.crm_matches (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Comissões
-- -----------------------------------------------------------------------------
create table public.crm_commissions (
  id                uuid primary key default gen_random_uuid(),
  deal_id           uuid not null references public.crm_deals (id) on delete cascade,
  representative_id uuid not null references public.crm_representatives (id),
  base              text not null check (base in ('value', 'margin')),
  base_amount       numeric(14,2) not null check (base_amount >= 0),
  rate              numeric(5,2) not null check (rate between 0 and 100),
  amount            numeric(14,2) generated always as (round(base_amount * rate / 100, 2)) stored,
  status            public.crm_commission_status not null default 'pending',
  approved_by       uuid references public.profiles (id),
  approved_at       timestamptz,
  paid_at           timestamptz,
  notes             text,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (deal_id, representative_id)
);
create index crm_commissions_rep_idx on public.crm_commissions (representative_id, status);

-- -----------------------------------------------------------------------------
-- Histórico de contatos e atividades (estende a tabela existente)
-- -----------------------------------------------------------------------------
alter table public.crm_activities
  add column company_id uuid references public.crm_companies (id) on delete cascade,
  add column deal_id    uuid references public.crm_deals (id) on delete cascade,
  add column contact_id uuid references public.crm_contacts (id) on delete set null,
  add column outcome    text,
  add column is_demo    boolean not null default false;
alter table public.crm_activities drop constraint if exists crm_activities_check;
alter table public.crm_activities add constraint crm_activities_target_chk check (
  lead_id is not null or customer_id is not null or opportunity_id is not null
  or company_id is not null or deal_id is not null);
alter table public.crm_activities alter column user_id set default auth.uid();
create index crm_activities_company_idx on public.crm_activities (company_id, occurred_at desc);
create index crm_activities_deal_idx on public.crm_activities (deal_id, occurred_at desc);

-- -----------------------------------------------------------------------------
-- Tarefas e indicadores (gestão dos sócios e da equipe)
-- -----------------------------------------------------------------------------
create table public.crm_tasks (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (length(trim(title)) >= 2),
  description   text,
  assignee_id   uuid references public.crm_team_members (id) on delete set null,
  area          public.crm_area not null default 'commercial',
  priority      public.crm_priority not null default 'medium',
  status        public.crm_task_status not null default 'todo',
  due_date      date,
  company_id    uuid references public.crm_companies (id) on delete set null,
  deal_id       uuid references public.crm_deals (id) on delete set null,
  completed_at  timestamptz,
  is_demo       boolean not null default false,
  created_by    uuid references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index crm_tasks_assignee_idx on public.crm_tasks (assignee_id, status, due_date);

create table public.crm_kpis (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(trim(name)) >= 2),
  description  text,
  owner_id     uuid references public.crm_team_members (id) on delete set null,
  area         public.crm_area not null default 'commercial',
  unit         text not null default 'un',      -- un, R$, %
  target       numeric(16,2) check (target >= 0),
  direction    text not null default 'up' check (direction in ('up', 'down')),  -- maior é melhor / menor é melhor
  period_start date,
  period_end   date,
  active       boolean not null default true,
  is_demo      boolean not null default false,
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (period_end is null or period_start is null or period_end >= period_start)
);

create table public.crm_kpi_entries (
  id          uuid primary key default gen_random_uuid(),
  kpi_id      uuid not null references public.crm_kpis (id) on delete cascade,
  value       numeric(16,2) not null,
  recorded_on date not null default current_date,
  note        text,
  is_demo     boolean not null default false,
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index crm_kpi_entries_kpi_idx on public.crm_kpi_entries (kpi_id, recorded_on desc);

-- -----------------------------------------------------------------------------
-- Triggers: updated_at e auditoria
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['crm_team_members','crm_representatives','crm_companies','crm_contacts',
    'crm_diagnostics','crm_offers','crm_demands','crm_deals','crm_matches','crm_commissions',
    'crm_tasks','crm_kpis'] loop
    execute format('create trigger %1$s_updated_at before update on public.%1$I
      for each row execute function public.set_updated_at()', t);
  end loop;
  foreach t in array array['crm_team_members','crm_representatives','crm_companies','crm_contacts',
    'crm_diagnostics','crm_offers','crm_demands','crm_deals','crm_matches','crm_commissions',
    'crm_tasks','crm_kpis','crm_kpi_entries','crm_activities'] loop
    execute format('create trigger %1$s_audit after insert or update or delete on public.%1$I
      for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- Normaliza documento, UF e textos antes de gravar
create or replace function public.crm_normalize_company()
returns trigger language plpgsql set search_path = public as $$
begin
  new.document := nullif(public.normalize_document(coalesce(new.document, '')), '');
  new.state := nullif(upper(trim(coalesce(new.state, ''))), '');
  new.zip_code := nullif(regexp_replace(coalesce(new.zip_code, ''), '\D', '', 'g'), '');
  new.legal_name := trim(new.legal_name);
  return new;
end $$;
create trigger crm_companies_normalize before insert or update on public.crm_companies
  for each row execute function public.crm_normalize_company();

create or replace function public.crm_normalize_state()
returns trigger language plpgsql set search_path = public as $$
begin
  new.state := nullif(upper(trim(coalesce(new.state, ''))), '');
  return new;
end $$;
create trigger crm_offers_normalize before insert or update on public.crm_offers
  for each row execute function public.crm_normalize_state();
create trigger crm_demands_normalize before insert or update on public.crm_demands
  for each row execute function public.crm_normalize_state();

-- Atividade registrada atualiza o "último contato" da empresa
create or replace function public.crm_touch_company_contact()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is not null and new.type <> 'stage_change' then
    update public.crm_companies set last_contact_at = greatest(coalesce(last_contact_at, new.occurred_at), new.occurred_at)
    where id = new.company_id;
  end if;
  return new;
end $$;
create trigger crm_activities_touch_company after insert on public.crm_activities
  for each row execute function public.crm_touch_company_contact();

-- Tarefa concluída registra a data
create or replace function public.crm_task_completion()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger crm_tasks_completion before insert or update on public.crm_tasks
  for each row execute function public.crm_task_completion();

-- -----------------------------------------------------------------------------
-- Negociação: mudança de etapa gera histórico, fecha datas e calcula comissão
-- -----------------------------------------------------------------------------
create or replace function public.crm_deal_before()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    if new.stage in ('won', 'lost') then
      new.closed_at := coalesce(new.closed_at, now());
    else
      new.closed_at := null;
    end if;
    if new.probability is null or tg_op = 'UPDATE' then
      new.probability := case new.stage
        when 'prospecting' then 10 when 'qualification' then 25 when 'proposal' then 50
        when 'negotiation' then 70 when 'won' then 100 when 'lost' then 0 end;
    end if;
  end if;
  return new;
end $$;
create trigger crm_deals_before before insert or update on public.crm_deals
  for each row execute function public.crm_deal_before();

create or replace function public.crm_deal_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_rep public.crm_representatives;
  v_rate numeric;
  v_base_amount numeric;
  v_label text;
begin
  if tg_op = 'UPDATE' and new.stage is distinct from old.stage then
    v_label := case new.stage
      when 'prospecting' then 'Prospecção' when 'qualification' then 'Qualificação'
      when 'proposal' then 'Proposta' when 'negotiation' then 'Negociação'
      when 'won' then 'Fechada (ganha)' when 'lost' then 'Perdida' end;
    insert into public.crm_activities (type, deal_id, company_id, description, user_id, is_demo)
    values ('stage_change', new.id, coalesce(new.buyer_company_id, new.seller_company_id),
            'Etapa alterada para ' || v_label ||
            case when new.stage = 'lost' then ' — motivo: ' || new.lost_reason else '' end,
            auth.uid(), new.is_demo);
  end if;

  -- Ganhou: gera comissão pendente para o representante (se houver)
  if new.stage = 'won' and (tg_op = 'INSERT' or old.stage is distinct from 'won') and new.representative_id is not null then
    select * into v_rep from public.crm_representatives where id = new.representative_id;
    v_rate := coalesce(new.commission_rate, v_rep.commission_rate, 0);
    v_base_amount := case v_rep.commission_base when 'margin' then greatest(coalesce(new.expected_margin, 0), 0)
                                                 else coalesce(new.value, 0) end;
    insert into public.crm_commissions (deal_id, representative_id, base, base_amount, rate, is_demo)
    values (new.id, new.representative_id, v_rep.commission_base, v_base_amount, v_rate, new.is_demo)
    on conflict (deal_id, representative_id) do update
      set base = excluded.base, base_amount = excluded.base_amount, rate = excluded.rate,
          status = case when public.crm_commissions.status = 'cancelled' then 'pending'
                        else public.crm_commissions.status end;
  end if;

  -- Saiu de "ganha": comissões ainda não pagas são canceladas
  if tg_op = 'UPDATE' and old.stage = 'won' and new.stage <> 'won' then
    update public.crm_commissions set status = 'cancelled'
    where deal_id = new.id and status in ('pending', 'approved');
  end if;

  -- Demanda ligada à negociação acompanha o resultado
  if new.match_id is not null and (tg_op = 'INSERT' or new.stage is distinct from old.stage) then
    if new.stage = 'won' then
      update public.crm_demands set status = 'fulfilled'
      where id = (select demand_id from public.crm_matches where id = new.match_id) and status in ('open', 'negotiating');
    end if;
  end if;
  return new;
end $$;
create trigger crm_deals_after after insert or update on public.crm_deals
  for each row execute function public.crm_deal_after();

-- -----------------------------------------------------------------------------
-- MOTOR DE OPORTUNIDADES
-- Pontuação de 0 a 100, com explicação. Nenhuma correspondência é negócio garantido.
--   Produto (até 40): semelhança do nome (até 30) + mesma categoria (10) + marca
--   Preço (até 25): preço pedido × teto do comprador e espaço de margem
--   Quantidade (até 15): quanto da demanda a oferta cobre, respeitando lote mínimo
--   Localização (até 10): mesma cidade, UF ou região
--   Condições (até 5): condições de pagamento compatíveis
--   Mercadoria parada (5): o dono tem motivo para negociar
-- -----------------------------------------------------------------------------
create or replace function public.crm_score_pair(o public.crm_offers, d public.crm_demands)
returns jsonb language plpgsql stable set search_path = public, extensions as $$
declare
  v_ot text := public.crm_norm(o.title || ' ' || coalesce(o.brand, '') || ' ' || coalesce(o.model, ''));
  v_dt text := public.crm_norm(d.title || ' ' || coalesce(d.brand, ''));
  v_sim numeric;
  v_cat boolean := public.crm_norm(o.category) = public.crm_norm(d.category);
  v_brand_conflict boolean := d.brand is not null and o.brand is not null
                              and public.crm_norm(d.brand) <> public.crm_norm(o.brand);
  p_product int; p_price int; p_qty int; p_loc int; p_terms int; p_stag int;
  v_matched numeric; v_value numeric; v_margin numeric;
  v_reasons text[] := '{}'; v_warn text[] := '{}';
  v_oc text; v_dc text; v_os text; v_dcity text;
begin
  v_sim := greatest(similarity(v_ot, v_dt), word_similarity(public.crm_norm(d.title), v_ot),
                    word_similarity(public.crm_norm(o.title), v_dt));
  -- Sem afinidade mínima de produto, não há oportunidade
  if v_sim < 0.25 and not (v_cat and v_sim >= 0.12) then
    return null;
  end if;

  -- Produto
  p_product := least(40, round(v_sim * 30)::int + case when v_cat then 10 else 0 end)
               - case when v_brand_conflict then 10 else 0 end;
  p_product := greatest(p_product, 0);
  v_reasons := array_append(v_reasons, format('Produto semelhante (%s%% de semelhança no nome%s)',
    round(v_sim * 100), case when v_cat then ', mesma categoria' else '' end));
  if v_brand_conflict then
    v_warn := array_append(v_warn, format('Comprador pediu a marca %s; a oferta é %s', d.brand, o.brand));
  end if;

  -- Preço
  if o.unit_price is null then
    p_price := 5;
    v_warn := array_append(v_warn, 'Oferta sem preço informado');
  elsif d.max_unit_price is null then
    p_price := 10;
    v_warn := array_append(v_warn, 'Comprador não informou preço máximo');
  elsif o.unit_price <= d.max_unit_price then
    p_price := 15 + least(10, round((d.max_unit_price - o.unit_price) / nullif(d.max_unit_price, 0) * 50)::int);
    v_reasons := array_append(v_reasons, format('Preço pedido (%s) dentro do teto do comprador (%s)',
      public.crm_brl(o.unit_price), public.crm_brl(d.max_unit_price)));
  elsif o.unit_price <= d.max_unit_price * 1.10 then
    p_price := 5;
    v_warn := array_append(v_warn, format('Preço pedido %s%% acima do teto do comprador: depende de negociação',
      round((o.unit_price / d.max_unit_price - 1) * 100)));
  else
    p_price := 0;
    v_warn := array_append(v_warn, format('Preço pedido %s%% acima do teto do comprador',
      round((o.unit_price / d.max_unit_price - 1) * 100)));
  end if;

  -- Quantidade
  v_matched := least(o.quantity, d.quantity);
  if o.min_lot is not null and o.min_lot > d.quantity then
    p_qty := 0;
    v_warn := array_append(v_warn, format('Lote mínimo da oferta (%s) maior que a quantidade procurada (%s)',
      public.crm_num(o.min_lot), public.crm_num(d.quantity)));
  else
    p_qty := round(v_matched / d.quantity * 12)::int + case when o.quantity >= d.quantity then 3 else 0 end;
    if o.quantity >= d.quantity then
      v_reasons := array_append(v_reasons, 'Quantidade disponível cobre toda a demanda');
    else
      v_reasons := array_append(v_reasons, format('Quantidade disponível cobre %s%% da demanda', round(o.quantity / d.quantity * 100)));
    end if;
  end if;
  if o.unit is distinct from d.unit then
    v_warn := array_append(v_warn, format('Unidades diferentes (%s × %s): confirmar conversão', o.unit, d.unit));
  end if;

  -- Localização (usa a da oferta/demanda; se faltar, a da empresa)
  select coalesce(o.city, c.city), coalesce(o.state, c.state) into v_oc, v_os
    from public.crm_companies c where c.id = o.company_id;
  select coalesce(d.city, c.city), coalesce(d.state, c.state) into v_dcity, v_dc
    from public.crm_companies c where c.id = d.company_id;
  if v_os is null or v_dc is null then
    p_loc := 2;
    v_warn := array_append(v_warn, 'Localização incompleta');
  elsif v_os = v_dc and public.crm_norm(v_oc) = public.crm_norm(v_dcity) then
    p_loc := 10; v_reasons := array_append(v_reasons, format('Mesma cidade (%s/%s): frete e entrega mais simples', v_oc, v_dc));
  elsif v_os = v_dc then
    p_loc := 7; v_reasons := array_append(v_reasons, format('Mesmo estado (%s)', v_dc));
  elsif public.br_region(v_os) = public.br_region(v_dc) then
    p_loc := 4; v_reasons := array_append(v_reasons, format('Mesma região (%s)', public.br_region(v_dc)));
  else
    p_loc := 0; v_warn := array_append(v_warn, format('Regiões diferentes (%s → %s): avaliar frete', v_os, v_dc));
  end if;

  -- Condições comerciais
  if o.payment_terms is null or d.payment_terms is null then
    p_terms := 2;
  elsif similarity(public.crm_norm(o.payment_terms), public.crm_norm(d.payment_terms)) >= 0.4 then
    p_terms := 5; v_reasons := array_append(v_reasons, 'Condições de pagamento compatíveis');
  else
    p_terms := 0; v_warn := array_append(v_warn, format('Condições de pagamento diferentes (%s × %s)', o.payment_terms, d.payment_terms));
  end if;
  if d.needed_by is not null and o.available_until is not null and o.available_until < d.needed_by then
    v_warn := array_append(v_warn, 'A oferta vence antes da data em que o comprador precisa');
  end if;

  -- Mercadoria parada
  p_stag := case when o.is_stagnant then 5 else 0 end;
  if o.is_stagnant then
    v_reasons := array_append(v_reasons, ('Mercadoria parada' ||
      case when o.stagnant_since is not null then format(' desde %s', to_char(o.stagnant_since, 'DD/MM/YYYY')) else '' end ||
      ': o dono tem motivo para negociar'));
  end if;

  -- Valor e margem potencial (estimativas, não garantias)
  v_value := v_matched * coalesce(d.target_unit_price, d.max_unit_price, o.unit_price);
  if o.unit_price is not null and d.max_unit_price is not null and d.max_unit_price > o.unit_price then
    v_margin := v_matched * (coalesce(d.target_unit_price, d.max_unit_price) - o.unit_price);
    if v_margin <= 0 then v_margin := null; end if;
  end if;
  if v_margin is not null then
    v_reasons := array_append(v_reasons, format('Margem potencial estimada de %s entre o preço pedido e o preço do comprador',
      public.crm_brl(v_margin)));
  end if;

  return jsonb_build_object(
    'score', least(100, p_product + p_price + p_qty + p_loc + p_terms + p_stag),
    'breakdown', jsonb_build_object('produto', p_product, 'preco', p_price, 'quantidade', p_qty,
                                    'localizacao', p_loc, 'condicoes', p_terms, 'parada', p_stag),
    'reasons', to_jsonb(v_reasons),
    'warnings', to_jsonb(v_warn),
    'matched_quantity', v_matched,
    'estimated_value', round(v_value, 2),
    'estimated_margin', round(v_margin, 2)
  );
end $$;

-- Recalcula as sugestões. Mantém intactas as que já estão em validação, aprovadas ou descartadas.
create or replace function public.crm_refresh_matches(p_min_score int default 35)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_new int := 0; v_updated int := 0; v_removed int := 0;
  r record; v jsonb; v_existing public.crm_matches;
  v_keep uuid[] := '{}';
begin
  if not public.has_permission('crm.write') then
    raise exception 'Sem permissão para gerar oportunidades' using errcode = '42501';
  end if;

  for r in
    select o as o, d as d
    from public.crm_offers o
    join public.crm_demands d on d.company_id <> o.company_id
    where o.status = 'available' and d.status in ('open', 'negotiating')
      and (o.available_until is null or o.available_until >= current_date)
  loop
    v := public.crm_score_pair(r.o, r.d);
    continue when v is null or (v->>'score')::int < p_min_score;

    select * into v_existing from public.crm_matches where offer_id = (r.o).id and demand_id = (r.d).id;
    if v_existing.id is null then
      insert into public.crm_matches (offer_id, demand_id, score, breakdown, reasons, warnings,
        matched_quantity, estimated_value, estimated_margin, is_demo)
      values ((r.o).id, (r.d).id, (v->>'score')::int, v->'breakdown',
        array(select jsonb_array_elements_text(v->'reasons')),
        array(select jsonb_array_elements_text(v->'warnings')),
        (v->>'matched_quantity')::numeric, (v->>'estimated_value')::numeric, (v->>'estimated_margin')::numeric,
        (r.o).is_demo or (r.d).is_demo)
      returning id into v_existing.id;
      v_new := v_new + 1;
    elsif v_existing.status = 'suggested' then
      update public.crm_matches set score = (v->>'score')::int, breakdown = v->'breakdown',
        reasons = array(select jsonb_array_elements_text(v->'reasons')),
        warnings = array(select jsonb_array_elements_text(v->'warnings')),
        matched_quantity = (v->>'matched_quantity')::numeric,
        estimated_value = (v->>'estimated_value')::numeric,
        estimated_margin = (v->>'estimated_margin')::numeric,
        generated_at = now()
      where id = v_existing.id;
      v_updated := v_updated + 1;
    end if;
    v_keep := v_keep || v_existing.id;
  end loop;

  -- Sugestões que deixaram de fazer sentido (oferta vendida, demanda atendida, preço mudou...)
  delete from public.crm_matches where status = 'suggested' and not (id = any (v_keep));
  get diagnostics v_removed = row_count;

  perform public.log_action('crm.matches_refresh', 'crm_matches', null,
    jsonb_build_object('new', v_new, 'updated', v_updated, 'removed', v_removed));
  return jsonb_build_object('new', v_new, 'updated', v_updated, 'removed', v_removed);
end $$;

-- Validação comercial: muda o status da sugestão
create or replace function public.crm_review_match(p_match uuid, p_status public.crm_match_status, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('crm.write') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if p_status not in ('validating', 'discarded', 'suggested') then
    raise exception 'Use crm_convert_match para aprovar uma oportunidade';
  end if;
  update public.crm_matches set status = p_status,
    discard_reason = case when p_status = 'discarded' then p_reason else null end,
    reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_match and status <> 'approved';
  if not found then raise exception 'Oportunidade não encontrada ou já aprovada'; end if;
end $$;

-- Aprova a oportunidade validada e abre a negociação no pipeline
create or replace function public.crm_convert_match(p_match uuid, p_owner uuid default null, p_representative uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  m public.crm_matches; o public.crm_offers; d public.crm_demands; v_deal uuid;
begin
  if not public.has_permission('crm.write') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  select * into m from public.crm_matches where id = p_match for update;
  if m.id is null then raise exception 'Oportunidade não encontrada'; end if;
  if m.status = 'approved' then return m.deal_id; end if;
  if m.status = 'discarded' then raise exception 'Oportunidade descartada não pode virar negociação'; end if;
  select * into o from public.crm_offers where id = m.offer_id;
  select * into d from public.crm_demands where id = m.demand_id;

  insert into public.crm_deals (title, buyer_company_id, seller_company_id, match_id, stage, value,
    expected_margin, owner_id, representative_id, is_demo, notes)
  values (left(d.title, 80) || ' — ' || left(o.title, 60), d.company_id, o.company_id, m.id, 'qualification',
    m.estimated_value, m.estimated_margin, p_owner, p_representative, m.is_demo,
    'Criada a partir de oportunidade validada (pontuação ' || m.score || ').')
  returning id into v_deal;

  update public.crm_matches set status = 'approved', deal_id = v_deal, reviewed_by = auth.uid(), reviewed_at = now()
  where id = m.id;
  update public.crm_demands set status = 'negotiating' where id = d.id and status = 'open';
  return v_deal;
end $$;

-- -----------------------------------------------------------------------------
-- Indicadores e inteligência (SECURITY INVOKER: respeitam o RLS de quem consulta)
-- -----------------------------------------------------------------------------
create or replace function public.crm_dashboard(p_include_demo boolean default false, p_from date default null, p_to date default null)
returns jsonb language sql stable security invoker set search_path = public as $$
  with
  per as (select coalesce(p_from, current_date - 90) as d0, coalesce(p_to, current_date) as d1),
  co as (select * from public.crm_companies where p_include_demo or not is_demo),
  ofr as (select * from public.crm_offers where p_include_demo or not is_demo),
  dem as (select * from public.crm_demands where p_include_demo or not is_demo),
  mat as (select * from public.crm_matches where p_include_demo or not is_demo),
  dl as (select * from public.crm_deals where p_include_demo or not is_demo),
  act as (select * from public.crm_activities a where a.company_id is not null or a.deal_id is not null)
  select jsonb_build_object(
    'period', (select jsonb_build_object('from', d0, 'to', d1) from per),
    'retailers', (select count(*) from co where kind in ('retailer','both')),
    'retailers_active', (select count(*) from co where kind in ('retailer','both') and relationship = 'active'),
    'suppliers', (select count(*) from co where kind in ('supplier','both')),
    'companies_new_period', (select count(*) from co, per where created_at::date between d0 and d1),
    'diagnostics', (select count(*) from public.crm_diagnostics x where p_include_demo or not x.is_demo),
    'offers_available', (select count(*) from ofr where status = 'available'),
    'offers_value', (select sum(total_value) from ofr where status = 'available'),
    'stagnant_count', (select count(*) from ofr where status = 'available' and is_stagnant),
    'stagnant_value', (select sum(total_value) from ofr where status = 'available' and is_stagnant),
    'demands_open', (select count(*) from dem where status in ('open','negotiating')),
    'demands_unmatched', (select count(*) from dem where status = 'open'
                            and not exists (select 1 from mat where mat.demand_id = dem.id and mat.status <> 'discarded')),
    'matches_suggested', (select count(*) from mat where status = 'suggested'),
    'matches_validating', (select count(*) from mat where status = 'validating'),
    'matches_potential_value', (select sum(estimated_value) from mat where status in ('suggested','validating')),
    'matches_potential_margin', (select sum(estimated_margin) from mat where status in ('suggested','validating')),
    'deals_open', (select count(*) from dl where stage not in ('won','lost')),
    'pipeline_value', (select sum(value) from dl where stage not in ('won','lost')),
    'pipeline_weighted', (select sum(value * probability / 100.0) from dl where stage not in ('won','lost')),
    'pipeline_by_stage', (select coalesce(jsonb_object_agg(stage, jsonb_build_object('count', n, 'value', v)), '{}')
                          from (select stage, count(*) n, sum(value) v from dl group by stage) s),
    'won_count_period', (select count(*) from dl, per where stage = 'won' and closed_at::date between d0 and d1),
    'won_value_period', (select sum(value) from dl, per where stage = 'won' and closed_at::date between d0 and d1),
    'won_margin_period', (select sum(expected_margin) from dl, per where stage = 'won' and closed_at::date between d0 and d1),
    'lost_count_period', (select count(*) from dl, per where stage = 'lost' and closed_at::date between d0 and d1),
    'avg_cycle_days', (select round(avg(extract(epoch from closed_at - created_at) / 86400)::numeric, 1)
                       from dl, per where stage = 'won' and closed_at::date between d0 and d1),
    'activities_period', (select count(*) from act, per where (p_include_demo or not act.is_demo)
                          and act.type <> 'stage_change' and occurred_at::date between d0 and d1),
    'retailers_no_contact_30d', (select count(*) from co where kind in ('retailer','both')
                                 and relationship in ('qualified','active')
                                 and (last_contact_at is null or last_contact_at < now() - interval '30 days')),
    'tasks_open', (select count(*) from public.crm_tasks t where (p_include_demo or not t.is_demo) and status in ('todo','doing')),
    'tasks_overdue', (select count(*) from public.crm_tasks t where (p_include_demo or not t.is_demo)
                      and status in ('todo','doing') and due_date < current_date),
    'demo_records', (select count(*) from public.crm_companies where is_demo)
  )
$$;

-- Inteligência de mercado por categoria: oferta × demanda
create or replace function public.crm_market_by_category(p_include_demo boolean default false)
returns table (category text, offers bigint, offer_qty numeric, offer_value numeric, stagnant_offers bigint,
               stagnant_value numeric, avg_ask_price numeric, demands bigint, demand_qty numeric,
               avg_max_price numeric, unmatched_demands bigint, retailers_interested bigint)
language sql stable security invoker set search_path = public as $$
  with
  o as (select public.crm_norm(category) k, min(category) label, count(*) n, sum(quantity) q, sum(total_value) v,
               count(*) filter (where is_stagnant) sn, sum(total_value) filter (where is_stagnant) sv,
               round(avg(unit_price), 2) ap
        from public.crm_offers where status = 'available' and (p_include_demo or not is_demo) group by 1),
  d as (select public.crm_norm(category) k, min(category) label, count(*) n, sum(quantity) q,
               round(avg(max_unit_price), 2) mp,
               count(*) filter (where status = 'open' and not exists (
                 select 1 from public.crm_matches m where m.demand_id = crm_demands.id and m.status <> 'discarded')) un
        from public.crm_demands where status in ('open','negotiating') and (p_include_demo or not is_demo) group by 1),
  i as (select public.crm_norm(c) k, count(distinct x.company_id) n
        from public.crm_diagnostics x, unnest(x.categories_of_interest) c
        where p_include_demo or not x.is_demo group by 1)
  select coalesce(o.label, d.label, initcap(i.k)), coalesce(o.n, 0), o.q, o.v, coalesce(o.sn, 0), o.sv, o.ap,
         coalesce(d.n, 0), d.q, d.mp, coalesce(d.un, 0), coalesce(i.n, 0)
  from o full join d on d.k = o.k full join i on i.k = coalesce(o.k, d.k)
  order by coalesce(o.v, 0) + coalesce(d.q, 0) desc
$$;

create or replace function public.crm_market_by_state(p_include_demo boolean default false)
returns table (state text, region text, retailers bigint, suppliers bigint, offers bigint, offer_value numeric,
               demands bigint, stagnant_value numeric)
language sql stable security invoker set search_path = public as $$
  with c as (select * from public.crm_companies where (p_include_demo or not is_demo) and state is not null)
  select c.state, public.br_region(c.state),
    count(*) filter (where c.kind in ('retailer','both')),
    count(*) filter (where c.kind in ('supplier','both')),
    (select count(*) from public.crm_offers o join c c2 on c2.id = o.company_id where c2.state = c.state and o.status = 'available'),
    (select sum(o.total_value) from public.crm_offers o join c c2 on c2.id = o.company_id where c2.state = c.state and o.status = 'available'),
    (select count(*) from public.crm_demands d join c c2 on c2.id = d.company_id where c2.state = c.state and d.status in ('open','negotiating')),
    (select sum(o.total_value) from public.crm_offers o join c c2 on c2.id = o.company_id where c2.state = c.state and o.status = 'available' and o.is_stagnant)
  from c group by c.state order by count(*) desc
$$;

-- Desempenho por responsável (sócios/equipe) e por representante
create or replace function public.crm_performance(p_include_demo boolean default false, p_from date default null, p_to date default null)
returns table (kind text, person_id uuid, name text, companies bigint, deals_open bigint, pipeline_value numeric,
               won_count bigint, won_value numeric, lost_count bigint, conversion numeric, tasks_open bigint, tasks_overdue bigint)
language sql stable security invoker set search_path = public as $$
  with per as (select coalesce(p_from, current_date - 90) d0, coalesce(p_to, current_date) d1),
  dl as (select * from public.crm_deals where p_include_demo or not is_demo)
  select 'member', m.id, m.name,
    (select count(*) from public.crm_companies c where c.owner_id = m.id and (p_include_demo or not c.is_demo)),
    (select count(*) from dl where dl.owner_id = m.id and stage not in ('won','lost')),
    (select sum(value) from dl where dl.owner_id = m.id and stage not in ('won','lost')),
    (select count(*) from dl, per where dl.owner_id = m.id and stage = 'won' and closed_at::date between d0 and d1),
    (select sum(value) from dl, per where dl.owner_id = m.id and stage = 'won' and closed_at::date between d0 and d1),
    (select count(*) from dl, per where dl.owner_id = m.id and stage = 'lost' and closed_at::date between d0 and d1),
    (select round(100.0 * count(*) filter (where stage = 'won') / nullif(count(*), 0), 1)
       from dl, per where dl.owner_id = m.id and stage in ('won','lost') and closed_at::date between d0 and d1),
    (select count(*) from public.crm_tasks t where t.assignee_id = m.id and t.status in ('todo','doing') and (p_include_demo or not t.is_demo)),
    (select count(*) from public.crm_tasks t where t.assignee_id = m.id and t.status in ('todo','doing') and t.due_date < current_date and (p_include_demo or not t.is_demo))
  from public.crm_team_members m where m.active and (p_include_demo or not m.is_demo)
  union all
  select 'representative', r.id, r.name,
    (select count(*) from public.crm_companies c where c.representative_id = r.id and (p_include_demo or not c.is_demo)),
    (select count(*) from dl where dl.representative_id = r.id and stage not in ('won','lost')),
    (select sum(value) from dl where dl.representative_id = r.id and stage not in ('won','lost')),
    (select count(*) from dl, per where dl.representative_id = r.id and stage = 'won' and closed_at::date between d0 and d1),
    (select sum(value) from dl, per where dl.representative_id = r.id and stage = 'won' and closed_at::date between d0 and d1),
    (select count(*) from dl, per where dl.representative_id = r.id and stage = 'lost' and closed_at::date between d0 and d1),
    (select round(100.0 * count(*) filter (where stage = 'won') / nullif(count(*), 0), 1)
       from dl, per where dl.representative_id = r.id and stage in ('won','lost') and closed_at::date between d0 and d1),
    null, null
  from public.crm_representatives r where r.active and (p_include_demo or not r.is_demo)
$$;

-- Histórico de alterações de um registro do CRM (para quem pode ver o CRM)
create or replace function public.crm_record_history(p_entity text, p_id uuid)
returns table (created_at timestamptz, action text, actor_name text, old_data jsonb, new_data jsonb, metadata jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission('crm.read') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if p_entity not in ('crm_companies','crm_contacts','crm_diagnostics','crm_offers','crm_demands','crm_deals',
                      'crm_matches','crm_commissions','crm_representatives','crm_team_members','crm_tasks','crm_kpis') then
    raise exception 'Entidade inválida';
  end if;
  if p_entity = 'crm_commissions' and not public.has_permission('crm.commissions') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  return query
    select a.created_at, a.action, coalesce(nullif(p.full_name, ''), p.email::text, 'Sistema'), a.old_data, a.new_data, a.metadata
    from public.audit_logs a left join public.profiles p on p.id = a.actor_id
    where a.entity = p_entity and a.entity_id = p_id::text
    order by a.created_at desc limit 200;
end $$;

-- -----------------------------------------------------------------------------
-- Dados de demonstração (sempre marcados com is_demo e o prefixo [DEMO])
-- -----------------------------------------------------------------------------
create or replace function public.crm_purge_demo()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_companies int; v_members int; v_reps int;
begin
  if not public.has_permission('crm.admin') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  delete from public.crm_kpis where is_demo;
  delete from public.crm_tasks where is_demo;
  delete from public.crm_activities where is_demo;
  delete from public.crm_commissions where is_demo;
  delete from public.crm_deals where is_demo;
  delete from public.crm_matches where is_demo;
  delete from public.crm_companies where is_demo;
  get diagnostics v_companies = row_count;
  delete from public.crm_representatives where is_demo;
  get diagnostics v_reps = row_count;
  delete from public.crm_team_members where is_demo;
  get diagnostics v_members = row_count;
  perform public.log_action('crm.demo_purge', 'crm', null, jsonb_build_object('companies', v_companies));
  return jsonb_build_object('companies', v_companies, 'representatives', v_reps, 'team_members', v_members);
end $$;

create or replace function public.crm_seed_demo()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m_ceo uuid; m_coo uuid; m_cco uuid; r1 uuid; r2 uuid;
  l1 uuid; l2 uuid; l3 uuid; f1 uuid; f2 uuid; f3 uuid;
  v_res jsonb; v_deal uuid; v_match uuid; v_kpi uuid;
begin
  if not public.has_permission('crm.admin') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if exists (select 1 from public.crm_companies where is_demo) then
    raise exception 'Os dados de demonstração já existem. Remova-os antes de criar de novo.';
  end if;

  insert into public.crm_team_members (name, title, area, responsibilities, is_demo) values
    ('[DEMO] Sócio Estratégia', 'CEO', 'strategy', 'Direção estratégica (exemplo)', true) returning id into m_ceo;
  insert into public.crm_team_members (name, title, area, responsibilities, is_demo) values
    ('[DEMO] Sócio Operações', 'COO', 'operations', 'Operações e execução (exemplo)', true) returning id into m_coo;
  insert into public.crm_team_members (name, title, area, responsibilities, is_demo) values
    ('[DEMO] Sócio Comercial', 'CCO', 'commercial', 'Distribuição, CRM e prospecção (exemplo)', true) returning id into m_cco;

  insert into public.crm_representatives (name, region, states, commission_rate, commission_base, is_demo)
    values ('[DEMO] Representante Sul', 'Sul', '{PR,SC,RS}', 5, 'value', true) returning id into r1;
  insert into public.crm_representatives (name, region, states, commission_rate, commission_base, is_demo)
    values ('[DEMO] Representante Sudeste', 'Sudeste', '{SP,MG,RJ}', 20, 'margin', true) returning id into r2;

  insert into public.crm_companies (kind, legal_name, trade_name, segment, categories, size, city, state, relationship, source, owner_id, representative_id, sales_channels, is_demo)
    values ('retailer', '[DEMO] Loja Exemplo Centro', 'Exemplo Centro', 'Utilidades domésticas', '{Utilidades domésticas,Eletroportáteis}', 'small', 'Curitiba', 'PR', 'active', 'prospecção', m_cco, r1, '{loja física,whatsapp}', true)
    returning id into l1;
  insert into public.crm_companies (kind, legal_name, trade_name, segment, categories, size, city, state, relationship, source, owner_id, representative_id, sales_channels, is_demo)
    values ('retailer', '[DEMO] Mercado Exemplo Bairro', 'Exemplo Bairro', 'Mercearia', '{Mercearia,Bebidas}', 'micro', 'São Paulo', 'SP', 'qualified', 'indicação', m_cco, r2, '{loja física}', true)
    returning id into l2;
  insert into public.crm_companies (kind, legal_name, trade_name, segment, categories, size, city, state, relationship, source, owner_id, sales_channels, is_demo)
    values ('both', '[DEMO] Atacarejo Exemplo', 'Atacarejo Exemplo', 'Atacado e varejo', '{Bebidas,Papelaria}', 'medium', 'Joinville', 'SC', 'contacted', 'feira', m_cco, '{loja física,atacado}', true)
    returning id into l3;
  insert into public.crm_companies (kind, legal_name, trade_name, segment, categories, size, city, state, relationship, source, owner_id, is_demo)
    values ('supplier', '[DEMO] Distribuidora Exemplo Sul', 'Distribuidora Sul', 'Distribuição', '{Utilidades domésticas,Eletroportáteis}', 'medium', 'Curitiba', 'PR', 'active', 'prospecção', m_coo, true)
    returning id into f1;
  insert into public.crm_companies (kind, legal_name, trade_name, segment, categories, size, city, state, relationship, source, owner_id, is_demo)
    values ('supplier', '[DEMO] Indústria Exemplo Bebidas', 'Exemplo Bebidas', 'Indústria', '{Bebidas}', 'large', 'Campinas', 'SP', 'qualified', 'site', m_coo, true)
    returning id into f2;
  insert into public.crm_companies (kind, legal_name, trade_name, segment, categories, size, city, state, relationship, source, is_demo)
    values ('supplier', '[DEMO] Importadora Exemplo', 'Importadora Exemplo', 'Importação', '{Papelaria,Eletroportáteis}', 'small', 'Recife', 'PE', 'prospect', 'indicação', true)
    returning id into f3;

  insert into public.crm_contacts (company_id, name, role, phone, is_primary, is_demo) values
    (l1, '[DEMO] Contato Loja Centro', 'Proprietário(a)', '(00) 00000-0000', true, true),
    (l2, '[DEMO] Contato Mercado', 'Comprador(a)', '(00) 00000-0000', true, true),
    (f1, '[DEMO] Contato Distribuidora', 'Gerente comercial', '(00) 00000-0000', true, true);

  insert into public.crm_diagnostics (company_id, performed_by, channel, main_challenges, categories_of_interest, purchase_frequency,
     avg_ticket, monthly_purchase_volume, payment_preference, has_stagnant_stock, stagnant_stock_notes, growth_goals, urgency, interest_level, next_steps, is_demo)
  values
    (l1, m_cco, 'visit', 'Giro baixo em eletroportáteis; falta de fornecedor regional com prazo', '{Eletroportáteis,Utilidades domésticas}', 'monthly',
     3500, 25000, 'Boleto 30/60', true, 'Lote de panelas parado há 4 meses', 'Abrir segunda loja', 4, 5, 'Enviar opções de liquidificador', true),
    (l2, m_cco, 'call', 'Ruptura de bebidas no fim de semana', '{Bebidas}', 'weekly',
     1200, 8000, 'PIX', false, null, 'Aumentar mix de bebidas', 5, 4, 'Cotar refrigerante 2L', true);

  insert into public.crm_offers (company_id, title, category, brand, condition, quantity, unit, unit_price, cost_price, min_lot, is_stagnant, stagnant_since, stagnant_reason, payment_terms, is_demo) values
    (f1, '[DEMO] Liquidificador 2L 600W', 'Eletroportáteis', 'Marca A', 'new', 300, 'un', 89.90, 70, 20, false, null, null, 'Boleto 30/60', true),
    (l1, '[DEMO] Jogo de panelas antiaderente 5 peças', 'Utilidades domésticas', 'Marca B', 'new', 80, 'un', 120.00, 150, 10, true, current_date - 120, 'Coleção anterior, baixo giro', 'PIX', true),
    (f2, '[DEMO] Refrigerante 2L cola (fardo 6 un)', 'Bebidas', 'Marca C', 'new', 500, 'fardo', 38.00, null, 50, false, null, null, 'Boleto 28 dias', true),
    (f3, '[DEMO] Caderno universitário 10 matérias', 'Papelaria', null, 'new', 2000, 'un', 9.50, null, 200, true, current_date - 60, 'Sobra de volta às aulas', 'Boleto 30', true);

  insert into public.crm_demands (company_id, title, category, brand, quantity, unit, max_unit_price, target_unit_price, needed_by, payment_terms, is_demo) values
    (l1, '[DEMO] Liquidificador 2L', 'Eletroportáteis', null, 40, 'un', 110, 99, current_date + 20, 'Boleto 30/60', true),
    (l2, '[DEMO] Refrigerante cola 2L fardo', 'Bebidas', null, 60, 'fardo', 42, 40, current_date + 7, 'PIX', true),
    (l3, '[DEMO] Panela antiaderente jogo', 'Utilidades domésticas', null, 30, 'un', 140, 130, current_date + 30, 'PIX', true),
    (l3, '[DEMO] Caderno 10 matérias', 'Papelaria', null, 500, 'un', 8.00, 7.50, current_date + 45, 'Boleto 30', true);

  v_res := public.crm_refresh_matches(35);

  -- Uma oportunidade validada vira negociação e é ganha (gera comissão de exemplo)
  select id into v_match from public.crm_matches m
   where m.is_demo and m.demand_id = (select id from public.crm_demands where company_id = l2 and is_demo limit 1)
   order by score desc limit 1;
  if v_match is not null then
    v_deal := public.crm_convert_match(v_match, m_cco, r2);
    update public.crm_deals set stage = 'proposal' where id = v_deal;
    update public.crm_deals set stage = 'won' where id = v_deal;
  end if;

  insert into public.crm_deals (title, buyer_company_id, seller_company_id, stage, value, expected_margin, owner_id, representative_id, expected_close_date, is_demo)
    values ('[DEMO] Mix de utilidades para loja nova', l1, f1, 'negotiation', 18000, 3600, m_cco, r1, current_date + 15, true);

  insert into public.crm_activities (type, company_id, description, occurred_at, next_action_at, is_demo) values
    ('visit', l1, '[DEMO] Visita de diagnóstico na loja', now() - interval '3 days', now() + interval '4 days', true),
    ('whatsapp', l2, '[DEMO] Envio de cotação de bebidas', now() - interval '1 day', null, true),
    ('call', f1, '[DEMO] Negociação de lote mínimo', now() - interval '2 days', null, true);

  insert into public.crm_tasks (title, assignee_id, area, priority, status, due_date, company_id, is_demo) values
    ('[DEMO] Definir metas comerciais do trimestre', m_ceo, 'strategy', 'high', 'doing', current_date + 10, null, true),
    ('[DEMO] Organizar logística de entrega regional', m_coo, 'operations', 'medium', 'todo', current_date - 2, null, true),
    ('[DEMO] Visitar 10 lojistas novos', m_cco, 'commercial', 'high', 'todo', current_date + 14, null, true),
    ('[DEMO] Retornar ao mercado sobre cotação', m_cco, 'commercial', 'urgent', 'done', current_date - 1, l2, true);

  insert into public.crm_kpis (name, owner_id, area, unit, target, period_start, period_end, is_demo)
    values ('[DEMO] Lojistas ativos', m_cco, 'commercial', 'un', 50, date_trunc('quarter', current_date)::date,
            (date_trunc('quarter', current_date) + interval '3 months - 1 day')::date, true)
    returning id into v_kpi;
  insert into public.crm_kpi_entries (kpi_id, value, recorded_on, note, is_demo) values
    (v_kpi, 12, current_date - 30, '[DEMO] medição inicial', true),
    (v_kpi, 19, current_date, '[DEMO] medição atual', true);

  perform public.log_action('crm.demo_seed', 'crm', null, v_res);
  return jsonb_build_object('companies', 6, 'matches', v_res);
end $$;

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------
insert into public.permissions (code, module, description) values
  ('crm.commissions', 'crm', 'Ver e gerenciar representantes e comissões'),
  ('crm.export',      'crm', 'Exportar dados do CRM (CSV e cópia completa)'),
  ('crm.admin',       'crm', 'Excluir registros, gerenciar equipe, indicadores e dados de demonstração')
on conflict (code) do nothing;
update public.permissions set description = 'Ver o CRM: empresas, mercadorias, oportunidades, pipeline e indicadores' where code = 'crm.read';
update public.permissions set description = 'Cadastrar e editar no CRM, validar oportunidades e mover negociações' where code = 'crm.write';

insert into public.role_permissions (role, permission_code) values
  ('manager', 'crm.commissions'), ('manager', 'crm.export'), ('manager', 'crm.admin')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Grants e RLS
-- -----------------------------------------------------------------------------
grant select, insert, update, delete on
  public.crm_team_members, public.crm_representatives, public.crm_companies, public.crm_contacts,
  public.crm_diagnostics, public.crm_offers, public.crm_demands, public.crm_deals, public.crm_matches,
  public.crm_commissions, public.crm_tasks, public.crm_kpis, public.crm_kpi_entries
  to authenticated;
grant all on
  public.crm_team_members, public.crm_representatives, public.crm_companies, public.crm_contacts,
  public.crm_diagnostics, public.crm_offers, public.crm_demands, public.crm_deals, public.crm_matches,
  public.crm_commissions, public.crm_tasks, public.crm_kpis, public.crm_kpi_entries
  to service_role;
revoke all on
  public.crm_team_members, public.crm_representatives, public.crm_companies, public.crm_contacts,
  public.crm_diagnostics, public.crm_offers, public.crm_demands, public.crm_deals, public.crm_matches,
  public.crm_commissions, public.crm_tasks, public.crm_kpis, public.crm_kpi_entries
  from anon;
-- Sugestões só mudam pelas funções do motor (status, aprovação); comissões são calculadas
revoke insert on public.crm_matches from authenticated;
revoke update on public.crm_matches from authenticated;
revoke insert on public.crm_commissions from authenticated;
revoke update on public.crm_commissions from authenticated;
grant update (status, notes, approved_by, approved_at, paid_at) on public.crm_commissions to authenticated;

do $$
declare t text;
begin
  foreach t in array array['crm_companies','crm_contacts','crm_diagnostics','crm_offers','crm_demands',
    'crm_deals','crm_matches','crm_tasks','crm_kpi_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using ((select public.has_permission(''crm.read'')))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check ((select public.has_permission(''crm.write'')))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using ((select public.has_permission(''crm.write''))) with check ((select public.has_permission(''crm.write'')))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using ((select public.has_permission(''crm.admin'')))', t);
  end loop;

  -- Equipe e indicadores: todos do CRM leem; administração do CRM edita
  foreach t in array array['crm_team_members','crm_kpis'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using ((select public.has_permission(''crm.read'')))', t);
    execute format('create policy %1$s_write on public.%1$I for all to authenticated using ((select public.has_permission(''crm.admin''))) with check ((select public.has_permission(''crm.admin'')))', t);
  end loop;
end $$;

-- Representantes: nome visível para quem usa o CRM; edição e taxas para quem gerencia comissões
alter table public.crm_representatives enable row level security;
create policy crm_representatives_select on public.crm_representatives for select to authenticated
  using ((select public.has_permission('crm.read')));
create policy crm_representatives_write on public.crm_representatives for all to authenticated
  using ((select public.has_permission('crm.commissions'))) with check ((select public.has_permission('crm.commissions')));

alter table public.crm_commissions enable row level security;
create policy crm_commissions_select on public.crm_commissions for select to authenticated
  using ((select public.has_permission('crm.commissions'))
         or representative_id in (select id from public.crm_representatives where user_id = (select auth.uid())));
create policy crm_commissions_update on public.crm_commissions for update to authenticated
  using ((select public.has_permission('crm.commissions'))) with check ((select public.has_permission('crm.commissions')));
create policy crm_commissions_delete on public.crm_commissions for delete to authenticated
  using ((select public.has_permission('crm.admin')));

-- Funções: só usuários autenticados (as próprias funções checam permissão)
revoke execute on function public.crm_refresh_matches(int) from public, anon;
revoke execute on function public.crm_review_match(uuid, public.crm_match_status, text) from public, anon;
revoke execute on function public.crm_convert_match(uuid, uuid, uuid) from public, anon;
revoke execute on function public.crm_seed_demo() from public, anon;
revoke execute on function public.crm_purge_demo() from public, anon;
revoke execute on function public.crm_record_history(text, uuid) from public, anon;
revoke execute on function public.crm_dashboard(boolean, date, date) from public, anon;
revoke execute on function public.crm_market_by_category(boolean) from public, anon;
revoke execute on function public.crm_market_by_state(boolean) from public, anon;
revoke execute on function public.crm_performance(boolean, date, date) from public, anon;
revoke execute on function public.crm_score_pair(public.crm_offers, public.crm_demands) from public, anon;
grant execute on function public.crm_refresh_matches(int), public.crm_review_match(uuid, public.crm_match_status, text),
  public.crm_convert_match(uuid, uuid, uuid), public.crm_seed_demo(), public.crm_purge_demo(),
  public.crm_record_history(text, uuid), public.crm_dashboard(boolean, date, date),
  public.crm_market_by_category(boolean), public.crm_market_by_state(boolean),
  public.crm_performance(boolean, date, date), public.crm_score_pair(public.crm_offers, public.crm_demands)
  to authenticated, service_role;
revoke execute on function public.crm_touch_company_contact() from public, anon, authenticated;
revoke execute on function public.crm_deal_after() from public, anon, authenticated;
