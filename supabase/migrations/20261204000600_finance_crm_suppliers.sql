-- =============================================================================
-- LIBARA — 0006 FINANCEIRO, CRM E FORNECEDORES
-- Faturamento (pedidos) ≠ recebimentos (contas a receber pagas) ≠ custos ≠ lucro:
-- cada conceito tem origem própria para que os relatórios não se misturem.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Fornecedores
-- -----------------------------------------------------------------------------
create table public.suppliers (
  id              uuid primary key default gen_random_uuid(),
  document        text unique check (document is null or public.is_valid_cnpj(document) or public.is_valid_cpf(document)),
  legal_name      text not null,
  trade_name      text,
  contact_name    text,
  email           extensions.citext,
  phone           text,
  website         text,
  address         jsonb,
  lead_time_days  int check (lead_time_days >= 0),   -- prazo de entrega padrão
  payment_terms   text,                              -- ex.: "30/60/90"
  commercial_conditions text,
  notes           text,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

-- Produtos fornecidos e preço de aquisição por fornecedor (comparação de custos)
create table public.supplier_products (
  supplier_id     uuid not null references public.suppliers (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete cascade,
  supplier_sku    text,
  cost_price      numeric(12,4) not null check (cost_price >= 0),
  min_quantity    int not null default 1 check (min_quantity >= 1),
  lead_time_days  int check (lead_time_days >= 0),
  is_preferred    boolean not null default false,
  updated_at      timestamptz not null default now(),
  primary key (supplier_id, product_id)
);
create index supplier_products_product_idx on public.supplier_products (product_id, cost_price);

create table public.supplier_evaluations (
  id           uuid primary key default gen_random_uuid(),
  supplier_id  uuid not null references public.suppliers (id) on delete cascade,
  quality      smallint not null check (quality between 1 and 5),
  delivery     smallint not null check (delivery between 1 and 5),
  price        smallint not null check (price between 1 and 5),
  service      smallint not null check (service between 1 and 5),
  comment      text,
  evaluated_by uuid references public.profiles (id),
  created_at   timestamptz not null default now()
);
create index supplier_evaluations_supplier_idx on public.supplier_evaluations (supplier_id);

create type public.purchase_status as enum ('draft', 'sent', 'partially_received', 'received', 'cancelled');
create sequence public.purchase_number_seq;

create table public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default ('OC-' || lpad(nextval('public.purchase_number_seq')::text, 6, '0')),
  supplier_id   uuid not null references public.suppliers (id),
  status        public.purchase_status not null default 'draft',
  expected_at   date,
  freight_cost  numeric(12,2) not null default 0,
  total         numeric(14,2) not null default 0,
  notes         text,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id, created_at desc);
create trigger purchase_orders_updated_at before update on public.purchase_orders
  for each row execute function public.set_updated_at();

create table public.purchase_order_items (
  id                uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  product_id        uuid not null references public.products (id),
  quantity          int not null check (quantity > 0),
  unit_cost         numeric(12,4) not null check (unit_cost >= 0),
  received_qty      int not null default 0 check (received_qty >= 0)
);
create index purchase_order_items_po_idx on public.purchase_order_items (purchase_order_id);

-- -----------------------------------------------------------------------------
-- Financeiro
-- -----------------------------------------------------------------------------
create type public.finance_kind as enum ('income', 'expense');
create type public.bill_status  as enum ('open', 'partial', 'paid', 'cancelled');

create table public.finance_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  kind       public.finance_kind not null,
  -- Classificação para DRE gerencial / margem de contribuição
  dre_group  text not null default 'other' check (dre_group in
             ('revenue','deductions','cogs','variable_expense','fixed_expense','financial','other')),
  active     boolean not null default true,
  unique (name, kind)
);

create table public.bank_accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,  -- ex.: "Banco X - CC 1234", "Caixa"
  opening_balance numeric(14,2) not null default 0,
  active          boolean not null default true
);

create table public.receivables (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid references public.customers (id),
  order_id      uuid references public.orders (id),
  category_id   uuid references public.finance_categories (id),
  description   text not null,
  amount        numeric(14,2) not null check (amount > 0),
  paid_amount   numeric(14,2) not null default 0 check (paid_amount >= 0),
  due_date      date not null,
  status        public.bill_status not null default 'open',
  installment   int not null default 1,
  installments  int not null default 1,
  document_ref  text,  -- nº do boleto / NF
  paid_at       timestamptz,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index receivables_due_idx on public.receivables (status, due_date);
create index receivables_customer_idx on public.receivables (customer_id);
create trigger receivables_updated_at before update on public.receivables
  for each row execute function public.set_updated_at();
create trigger receivables_audit after insert or update or delete on public.receivables
  for each row execute function public.audit_trigger();

create table public.payables (
  id                uuid primary key default gen_random_uuid(),
  supplier_id       uuid references public.suppliers (id),
  purchase_order_id uuid references public.purchase_orders (id),
  category_id       uuid references public.finance_categories (id),
  description       text not null,
  amount            numeric(14,2) not null check (amount > 0),
  paid_amount       numeric(14,2) not null default 0 check (paid_amount >= 0),
  due_date          date not null,
  status            public.bill_status not null default 'open',
  installment       int not null default 1,
  installments      int not null default 1,
  document_ref      text,
  paid_at           timestamptz,
  created_by        uuid references public.profiles (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index payables_due_idx on public.payables (status, due_date);
create index payables_supplier_idx on public.payables (supplier_id);
create trigger payables_updated_at before update on public.payables
  for each row execute function public.set_updated_at();
create trigger payables_audit after insert or update or delete on public.payables
  for each row execute function public.audit_trigger();

-- Fluxo de caixa REALIZADO: cada recebimento/pagamento efetivo gera uma transação.
create table public.cash_transactions (
  id              uuid primary key default gen_random_uuid(),
  kind            public.finance_kind not null,
  amount          numeric(14,2) not null check (amount > 0),
  occurred_on     date not null,
  bank_account_id uuid references public.bank_accounts (id),
  category_id     uuid references public.finance_categories (id),
  receivable_id   uuid references public.receivables (id),
  payable_id      uuid references public.payables (id),
  payment_id      uuid references public.payments (id),
  description     text not null,
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  check (not (receivable_id is not null and payable_id is not null))
);
create index cash_transactions_date_idx on public.cash_transactions (occurred_on);
create trigger cash_transactions_audit after insert or update or delete on public.cash_transactions
  for each row execute function public.audit_trigger();

-- -----------------------------------------------------------------------------
-- CRM
-- -----------------------------------------------------------------------------
create table public.pipeline_stages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  sort_order  int not null unique,
  is_won      boolean not null default false,
  is_after_sale boolean not null default false
);

create type public.lead_status as enum ('open', 'converted', 'discarded');

create table public.leads (
  id                    uuid primary key default gen_random_uuid(),
  company_name          text not null,
  contact_name          text,
  email                 extensions.citext,
  phone                 text,
  document              text,
  city                  text,
  state                 char(2),
  source                text,  -- indicação, Instagram, feira, site, prospecção...
  status                public.lead_status not null default 'open',
  owner_id              uuid references public.profiles (id),
  converted_customer_id uuid references public.customers (id),
  converted_at          timestamptz,
  discard_reason        text,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index leads_owner_idx on public.leads (owner_id, status);
create trigger leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();

create table public.opportunities (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null,
  lead_id             uuid references public.leads (id) on delete set null,
  customer_id         uuid references public.customers (id) on delete set null,
  stage_id            uuid not null references public.pipeline_stages (id),
  estimated_value     numeric(14,2) check (estimated_value >= 0),
  owner_id            uuid references public.profiles (id),
  expected_close_date date,
  closed_at           timestamptz,
  lost                boolean not null default false,
  lost_reason         text,
  order_id            uuid references public.orders (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (lead_id is not null or customer_id is not null)
);
create index opportunities_stage_idx on public.opportunities (stage_id) where not lost;
create index opportunities_owner_idx on public.opportunities (owner_id);
create trigger opportunities_updated_at before update on public.opportunities
  for each row execute function public.set_updated_at();

create type public.activity_type as enum ('call', 'whatsapp', 'email', 'visit', 'meeting', 'note', 'stage_change');

create table public.crm_activities (
  id             uuid primary key default gen_random_uuid(),
  type           public.activity_type not null,
  lead_id        uuid references public.leads (id) on delete cascade,
  customer_id    uuid references public.customers (id) on delete cascade,
  opportunity_id uuid references public.opportunities (id) on delete cascade,
  description    text not null,
  occurred_at    timestamptz not null default now(),
  next_action_at timestamptz,
  user_id        uuid references public.profiles (id),
  created_at     timestamptz not null default now(),
  check (lead_id is not null or customer_id is not null or opportunity_id is not null)
);
create index crm_activities_lead_idx on public.crm_activities (lead_id, occurred_at desc);
create index crm_activities_customer_idx on public.crm_activities (customer_id, occurred_at desc);
create index crm_activities_opp_idx on public.crm_activities (opportunity_id, occurred_at desc);

create type public.proposal_status as enum ('draft', 'sent', 'accepted', 'rejected', 'expired');
create sequence public.proposal_number_seq;

create table public.proposals (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique default ('PR-' || lpad(nextval('public.proposal_number_seq')::text, 6, '0')),
  opportunity_id uuid references public.opportunities (id) on delete set null,
  customer_id    uuid references public.customers (id),
  lead_id        uuid references public.leads (id),
  status         public.proposal_status not null default 'draft',
  valid_until    date,
  conditions     text,
  total          numeric(14,2) not null default 0,
  created_by     uuid references public.profiles (id),
  sent_at        timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger proposals_updated_at before update on public.proposals
  for each row execute function public.set_updated_at();

create table public.proposal_items (
  id          uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  product_id  uuid not null references public.products (id),
  quantity    int not null check (quantity > 0),
  unit_price  numeric(12,2) not null check (unit_price >= 0)
);

-- Metas: user_id nulo = meta da equipe
create table public.sales_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (id) on delete cascade,
  period_start  date not null,
  period_end    date not null,
  target_amount numeric(14,2) not null check (target_amount > 0),
  reached_notified_at timestamptz,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  check (period_end >= period_start)
);
create unique index sales_goals_unique on public.sales_goals (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), period_start, period_end);
