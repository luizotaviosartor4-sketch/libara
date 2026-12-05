-- =============================================================================
-- LIBARA — 0003 CATÁLOGO
-- Categorias, marcas, produtos, imagens, custos (restritos) e favoritos.
-- =============================================================================

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.categories (id) on delete set null,
  name        text not null,
  slug        text not null unique,
  description text,
  image_url   text,
  sort_order  int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index categories_parent_idx on public.categories (parent_id);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create table public.brands (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  slug        text not null unique,
  logo_url    text,
  is_own_brand boolean not null default false,  -- marca própria LIBARA
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger brands_updated_at before update on public.brands
  for each row execute function public.set_updated_at();

create table public.products (
  id                uuid primary key default gen_random_uuid(),
  sku               extensions.citext not null unique,
  name              text not null,
  slug              text not null unique,
  short_description text,
  description       text,
  category_id       uuid references public.categories (id) on delete set null,
  brand_id          uuid references public.brands (id) on delete set null,
  base_price        numeric(12,2) not null check (base_price >= 0),  -- preço de tabela B2B
  suggested_retail_price numeric(12,2) check (suggested_retail_price >= 0), -- preço sugerido de revenda (mostra margem ao lojista)
  stock_quantity    int not null default 0,  -- mantido SOMENTE pelo trigger de stock_movements
  reserved_quantity int not null default 0 check (reserved_quantity >= 0),
  min_stock         int not null default 0 check (min_stock >= 0),
  unit              text not null default 'un',
  min_order_qty     int not null default 1 check (min_order_qty >= 1),
  order_multiple    int not null default 1 check (order_multiple >= 1),  -- ex.: caixa com 10
  weight_grams      int check (weight_grams >= 0),
  length_cm         numeric(6,1), width_cm numeric(6,1), height_cm numeric(6,1),
  ean               text,
  ncm               text,
  specs             jsonb not null default '{}'::jsonb,  -- especificações técnicas {"Potência":"20W", ...}
  is_featured       boolean not null default false,
  launched_at       date,                -- "Lançamentos/Novidades" = launched_at recente
  active            boolean not null default true,
  search            tsvector generated always as (
    setweight(to_tsvector('portuguese', public.f_unaccent(coalesce(name, ''))), 'A') ||
    setweight(to_tsvector('simple', coalesce(sku::text, '')), 'A') ||
    setweight(to_tsvector('portuguese', public.f_unaccent(coalesce(short_description, ''))), 'B') ||
    setweight(to_tsvector('portuguese', public.f_unaccent(coalesce(description, ''))), 'C')
  ) stored,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index products_category_idx on public.products (category_id) where active;
create index products_brand_idx on public.products (brand_id) where active;
create index products_search_idx on public.products using gin (search);
create index products_name_trgm on public.products using gin (name extensions.gin_trgm_ops);
create index products_sku_trgm on public.products using gin ((sku::text) extensions.gin_trgm_ops);
create index products_low_stock_idx on public.products (id) where active and stock_quantity <= min_stock;
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger products_audit after insert or update or delete on public.products
  for each row execute function public.audit_trigger();

-- Estoque só muda por movimentação registrada (exceto pelo próprio trigger de movimentação).
create or replace function public.products_guard_stock()
returns trigger language plpgsql as $$
begin
  if new.stock_quantity is distinct from old.stock_quantity
     and coalesce(current_setting('libara.stock_trigger', true), '') <> 'on' then
    raise exception 'Estoque só pode ser alterado por uma movimentação de estoque' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger products_guard_stock before update on public.products
  for each row execute function public.products_guard_stock();

create or replace function public.products_guard_insert_stock()
returns trigger language plpgsql as $$
begin
  if new.stock_quantity <> 0 then
    raise exception 'Cadastre o produto com estoque zero e registre uma entrada de mercadoria';
  end if;
  return new;
end $$;
create trigger products_guard_insert_stock before insert on public.products
  for each row execute function public.products_guard_insert_stock();

-- Custos ficam em tabela separada: RLS não esconde colunas, e clientes nunca podem ver custo.
create table public.product_costs (
  product_id    uuid primary key references public.products (id) on delete cascade,
  average_cost  numeric(12,4) not null default 0 check (average_cost >= 0),  -- custo médio ponderado
  last_cost     numeric(12,4) check (last_cost >= 0),
  updated_at    timestamptz not null default now()
);

create table public.product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  storage_path text not null,  -- caminho no bucket "products" do Supabase Storage
  alt         text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

create table public.favorites (
  customer_id uuid not null references public.customers (id) on delete cascade,
  product_id  uuid not null references public.products (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, product_id)
);
