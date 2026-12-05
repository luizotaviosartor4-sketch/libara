-- =============================================================================
-- LIBARA — 0004 PREÇOS B2B
-- Tabelas de preço, regras de desconto (categoria/marca/produto, por nível,
-- por cliente, promoções), faixas de quantidade e o motor de cálculo.
--
-- Regra de cálculo (uma única fonte da verdade — usada pela loja e pelo pedido):
--   1. Preço de lista = preço da tabela personalizada do cliente, se houver;
--      senão, o base_price do produto.
--   2. Descontos aplicados em cascata (multiplicativos):
--        a) desconto do nível do cliente (Bronze/Prata/Ouro/VIP);
--        b) a MELHOR regra de desconto/promoção aplicável (não acumulam entre si);
--        c) a melhor faixa de desconto por quantidade.
--   3. Teto de desconto total configurável (settings.max_total_discount_percent).
-- =============================================================================

create table public.price_lists (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  valid_from  date,
  valid_to    date,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create trigger price_lists_updated_at before update on public.price_lists
  for each row execute function public.set_updated_at();

create table public.price_list_items (
  price_list_id uuid not null references public.price_lists (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  price         numeric(12,2) not null check (price >= 0),
  primary key (price_list_id, product_id)
);

alter table public.customers
  add constraint customers_price_list_fk foreign key (price_list_id)
  references public.price_lists (id) on delete set null;

create type public.discount_scope  as enum ('all', 'category', 'brand', 'product');
create type public.discount_target as enum ('all', 'tier', 'customer');

create table public.discount_rules (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  description      text,
  is_promotion     boolean not null default false,  -- aparece como "Oferta" na loja
  scope            public.discount_scope not null default 'all',
  category_id      uuid references public.categories (id) on delete cascade,
  brand_id         uuid references public.brands (id) on delete cascade,
  product_id       uuid references public.products (id) on delete cascade,
  target           public.discount_target not null default 'all',
  tier_id          uuid references public.customer_tiers (id) on delete cascade,
  customer_id      uuid references public.customers (id) on delete cascade,
  discount_percent numeric(5,2) not null check (discount_percent > 0 and discount_percent < 100),
  min_quantity     int not null default 1 check (min_quantity >= 1),
  starts_at        timestamptz,
  ends_at          timestamptz,
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (
    (scope = 'all') or
    (scope = 'category' and category_id is not null) or
    (scope = 'brand'    and brand_id    is not null) or
    (scope = 'product'  and product_id  is not null)
  ),
  check (
    (target = 'all') or
    (target = 'tier'     and tier_id     is not null) or
    (target = 'customer' and customer_id is not null)
  )
);
create index discount_rules_active_idx on public.discount_rules (active, scope);
create trigger discount_rules_updated_at before update on public.discount_rules
  for each row execute function public.set_updated_at();
create trigger discount_rules_audit after insert or update or delete on public.discount_rules
  for each row execute function public.audit_trigger();

-- Faixas de desconto por quantidade (produto ou categoria; ambos nulos = todos os produtos)
create table public.quantity_breaks (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid references public.products (id) on delete cascade,
  category_id      uuid references public.categories (id) on delete cascade,
  min_quantity     int not null check (min_quantity >= 2),
  discount_percent numeric(5,2) not null check (discount_percent > 0 and discount_percent < 100),
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  check (product_id is null or category_id is null)
);
create index quantity_breaks_product_idx on public.quantity_breaks (product_id);
create index quantity_breaks_category_idx on public.quantity_breaks (category_id);

-- Categoria e seus ancestrais (regra na categoria "Áudio" vale para "Fones")
create or replace function public.category_ancestors(p_category uuid)
returns setof uuid language sql stable as $$
  with recursive t as (
    select id, parent_id from public.categories where id = p_category
    union all
    select c.id, c.parent_id from public.categories c join t on c.id = t.parent_id
  ) select id from t
$$;

-- -----------------------------------------------------------------------------
-- Motor de preços
-- -----------------------------------------------------------------------------
create type public.price_quote as (
  product_id        uuid,
  quantity          int,
  list_price        numeric(12,2),
  tier_discount     numeric(5,2),
  rule_discount     numeric(5,2),
  rule_id           uuid,
  rule_name         text,
  is_promotion      boolean,
  quantity_discount numeric(5,2),
  total_discount    numeric(7,4),
  unit_price        numeric(12,2),
  line_total        numeric(14,2)
);

-- Uso interno: calcula para qualquer cliente. Exposta somente via wrappers com checagem.
create or replace function public.compute_price(p_customer uuid, p_product uuid, p_qty int default 1)
returns public.price_quote language plpgsql stable security definer set search_path = public as $$
declare
  q        public.price_quote;
  v_prod   public.products;
  v_cust   public.customers;
  v_tier   public.customer_tiers;
  v_cap    numeric := coalesce((public.setting('max_total_discount_percent') #>> '{}')::numeric, 60);
  v_factor numeric;
begin
  select * into v_prod from public.products where id = p_product and active;
  if not found then return null; end if;
  if p_customer is not null then
    select * into v_cust from public.customers where id = p_customer;
    if v_cust.tier_id is not null then
      select * into v_tier from public.customer_tiers where id = v_cust.tier_id and active;
    end if;
  end if;

  q.product_id := p_product;
  q.quantity   := greatest(coalesce(p_qty, 1), 1);

  -- 1) preço de lista
  q.list_price := coalesce((
      select pli.price from public.price_list_items pli
      join public.price_lists pl on pl.id = pli.price_list_id
      where pli.price_list_id = v_cust.price_list_id and pli.product_id = p_product and pl.active
        and (pl.valid_from is null or pl.valid_from <= current_date)
        and (pl.valid_to   is null or pl.valid_to   >= current_date)
    ), v_prod.base_price);

  -- 2a) nível
  q.tier_discount := coalesce(v_tier.discount_percent, 0);

  -- 2b) melhor regra aplicável
  select r.discount_percent, r.id, r.name, r.is_promotion
    into q.rule_discount, q.rule_id, q.rule_name, q.is_promotion
  from public.discount_rules r
  where r.active
    and (r.starts_at is null or r.starts_at <= now())
    and (r.ends_at   is null or r.ends_at   >  now())
    and r.min_quantity <= q.quantity
    and (
      r.scope = 'all'
      or (r.scope = 'product'  and r.product_id = p_product)
      or (r.scope = 'brand'    and r.brand_id   = v_prod.brand_id)
      or (r.scope = 'category' and r.category_id in (select public.category_ancestors(v_prod.category_id)))
    )
    and (
      r.target = 'all'
      or (r.target = 'tier'     and r.tier_id     = v_cust.tier_id)
      or (r.target = 'customer' and r.customer_id = v_cust.id)
    )
  order by r.discount_percent desc
  limit 1;
  q.rule_discount := coalesce(q.rule_discount, 0);
  q.is_promotion  := coalesce(q.is_promotion, false);

  -- 2c) faixa de quantidade (prioridade: produto > categoria > geral; maior faixa atingida)
  select qb.discount_percent into q.quantity_discount
  from public.quantity_breaks qb
  where qb.active and qb.min_quantity <= q.quantity
    and (
      qb.product_id = p_product
      or qb.category_id in (select public.category_ancestors(v_prod.category_id))
      or (qb.product_id is null and qb.category_id is null)
    )
  order by (qb.product_id is not null) desc, (qb.category_id is not null) desc, qb.min_quantity desc
  limit 1;
  q.quantity_discount := coalesce(q.quantity_discount, 0);

  -- 3) cascata + teto
  v_factor := (1 - q.tier_discount / 100) * (1 - q.rule_discount / 100) * (1 - q.quantity_discount / 100);
  v_factor := greatest(v_factor, 1 - v_cap / 100);
  q.total_discount := round((1 - v_factor) * 100, 4);
  q.unit_price := round(q.list_price * v_factor, 2);
  q.line_total := q.unit_price * q.quantity;
  return q;
end $$;
revoke execute on function public.compute_price(uuid, uuid, int) from public, anon, authenticated;

-- Para o cliente logado (somente se aprovado).
create or replace function public.my_price(p_product uuid, p_qty int default 1)
returns public.price_quote language plpgsql stable security definer set search_path = public as $$
begin
  if not public.current_customer_is_approved() then
    raise exception 'Cadastro ainda não aprovado' using errcode = '42501';
  end if;
  return public.compute_price(public.current_customer_id(), p_product, p_qty);
end $$;

-- Em lote para a vitrine: preços de vários produtos de uma vez.
create or replace function public.my_prices(p_products uuid[])
returns setof public.price_quote language plpgsql stable security definer set search_path = public as $$
declare
  v_customer uuid;
begin
  if not public.current_customer_is_approved() then
    return;  -- visitante/pendente: sem preço
  end if;
  v_customer := public.current_customer_id();
  return query select (public.compute_price(v_customer, pid, 1)).* from unnest(p_products) as pid;
end $$;

-- Simulação para a equipe (comercial / preços)
create or replace function public.quote_for_customer(p_customer uuid, p_product uuid, p_qty int default 1)
returns public.price_quote language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_permission('customers.read') or public.has_permission('pricing.write')) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  return public.compute_price(p_customer, p_product, p_qty);
end $$;

-- Pedido mínimo efetivo para um cliente
create or replace function public.min_order_amount_for(p_customer uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select t.min_order_amount from public.customers c join public.customer_tiers t on t.id = c.tier_id where c.id = p_customer),
    (public.setting('min_order_amount') #>> '{}')::numeric,
    0)
$$;
