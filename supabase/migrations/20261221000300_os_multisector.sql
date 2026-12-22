-- =============================================================================
-- LIBARA OS — 0013 SISTEMA MULTISSETORIAL
-- A LIBARA é uma distribuidora B2B geral: segmentos e categorias são cadastros da
-- empresa, nunca listas fixas. Quantidades aceitam frações (kg, m, L).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Segmentos de mercado (dos lojistas, leads e fornecedores)
-- -----------------------------------------------------------------------------
create table public.segments (
  id          uuid primary key default gen_random_uuid(),
  name        extensions.citext not null unique check (length(trim(name::text)) between 2 and 80),
  description text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger segments_updated_at before update on public.segments
  for each row execute function public.set_updated_at();
create trigger segments_audit after insert or update or delete on public.segments
  for each row execute function public.audit_trigger();

alter table public.segments enable row level security;
revoke all on public.segments from anon, authenticated;
grant select on public.segments to anon;
grant select, insert, update, delete on public.segments to authenticated;
grant all on public.segments to service_role;
create policy segments_select on public.segments for select to anon, authenticated
  using (active or (select public.is_staff()));
create policy segments_write on public.segments for all to authenticated
  using ((select public.has_permission('segments.write')))
  with check ((select public.has_permission('segments.write')));

-- Clientes: segmento estruturado. "business_segment" continua guardando o texto que o
-- próprio lojista digitou; se coincidir com um segmento cadastrado, vincula sozinho.
alter table public.customers add column segment_id uuid references public.segments (id);
create index customers_segment_idx on public.customers (segment_id);

create or replace function public.customers_match_segment()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.segment_id is null and nullif(trim(new.business_segment), '') is not null then
    select s.id into new.segment_id from public.segments s
    where s.active and lower(public.f_unaccent(s.name::text)) = lower(public.f_unaccent(trim(new.business_segment)));
  end if;
  return new;
end $$;
create trigger customers_match_segment before insert on public.customers
  for each row execute function public.customers_match_segment();

-- -----------------------------------------------------------------------------
-- Categorias e subcategorias: árvore livre
-- -----------------------------------------------------------------------------
alter table public.categories
  add column segment_id uuid references public.segments (id),
  alter column slug set default '';  -- preenchido por categories_guard
create index categories_segment_idx on public.categories (segment_id);
create unique index categories_unique_name on public.categories
  (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function public.audit_trigger();

create or replace function public.categories_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_base text;
  v_slug text;
  v_n    int := 1;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.categories where parent_id = old.id) then
      raise exception 'A categoria "%" tem subcategorias. Mova ou exclua as subcategorias antes.', old.name;
    end if;
    if exists (select 1 from public.products where category_id = old.id) then
      raise exception 'A categoria "%" tem produtos. Mova os produtos ou desative a categoria.', old.name;
    end if;
    return old;
  end if;

  new.name := trim(new.name);
  if new.name = '' then raise exception 'Informe o nome da categoria'; end if;

  if new.parent_id is not null and tg_op = 'UPDATE' then
    if new.id in (select public.category_ancestors(new.parent_id)) then
      raise exception 'Uma categoria não pode ficar dentro dela mesma';
    end if;
  end if;

  if coalesce(new.slug, '') = '' then
    v_base := coalesce(nullif(public.slugify(new.name), ''), 'categoria');
    v_slug := v_base;
    while exists (select 1 from public.categories where slug = v_slug and id <> new.id) loop
      v_n := v_n + 1;
      v_slug := v_base || '-' || v_n;
    end loop;
    new.slug := v_slug;
  end if;
  return new;
end $$;
create trigger categories_guard before insert or update or delete on public.categories
  for each row execute function public.categories_guard();

-- Remove as categorias de eletrônicos semeadas pela versão anterior, somente se
-- continuarem intocadas (nunca editadas e sem uso). Categorias em uso são preservadas.
delete from public.categories c
where c.slug in ('fones-de-ouvido', 'carregadores', 'cabos', 'caixas-de-som', 'acessorios-para-celular', 'tecnologia')
  and c.updated_at = c.created_at
  and not exists (select 1 from public.products p where p.category_id = c.id)
  and not exists (select 1 from public.categories f where f.parent_id = c.id)
  and not exists (select 1 from public.discount_rules d where d.category_id = c.id)
  and not exists (select 1 from public.quantity_breaks q where q.category_id = c.id);

-- -----------------------------------------------------------------------------
-- Quantidades fracionadas
-- Mercadorias por peso, metro ou volume exigem decimais (12,5 kg). Produtos
-- vendidos por unidade continuam inteiros: products.allow_fraction decide.
-- -----------------------------------------------------------------------------
drop view public.v_catalog;

alter table public.products
  add column allow_fraction boolean not null default false,
  alter column stock_quantity    type numeric(14,3),
  alter column reserved_quantity type numeric(14,3),
  alter column min_stock         type numeric(14,3),
  alter column min_order_qty     type numeric(14,3),
  alter column order_multiple    type numeric(14,3);
alter table public.products
  drop constraint products_min_order_qty_check,
  drop constraint products_order_multiple_check,
  add constraint products_min_order_qty_check  check (min_order_qty > 0),
  add constraint products_order_multiple_check check (order_multiple > 0),
  add constraint products_integer_quantities_chk check (
    allow_fraction or (min_order_qty = trunc(min_order_qty) and order_multiple = trunc(order_multiple)
                       and min_stock = trunc(min_stock)));

alter table public.discount_rules
  alter column min_quantity type numeric(14,3),
  drop constraint discount_rules_min_quantity_check,
  add constraint discount_rules_min_quantity_check check (min_quantity > 0);
alter table public.quantity_breaks
  alter column min_quantity type numeric(14,3),
  drop constraint quantity_breaks_min_quantity_check,
  add constraint quantity_breaks_min_quantity_check check (min_quantity > 0);
alter table public.supplier_products
  alter column min_quantity type numeric(14,3),
  drop constraint supplier_products_min_quantity_check,
  add constraint supplier_products_min_quantity_check check (min_quantity > 0);

alter table public.cart_items            alter column quantity type numeric(14,3);
alter table public.order_items           alter column quantity type numeric(14,3);
alter table public.proposal_items        alter column quantity type numeric(14,3);
alter table public.purchase_order_items  alter column quantity type numeric(14,3),
                                         alter column received_qty type numeric(14,3);
alter table public.stock_movements       alter column quantity type numeric(14,3),
                                         alter column balance_after type numeric(14,3);
alter table public.inventory_count_items alter column expected_qty type numeric(14,3),
                                         alter column counted_qty type numeric(14,3);

-- Impede fração em produto vendido por unidade, em qualquer documento.
create or replace function public.check_item_quantity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.quantity <> trunc(new.quantity)
     and not coalesce((select allow_fraction from public.products where id = new.product_id), false) then
    raise exception 'Este produto é vendido por unidade e não aceita quantidade fracionada (%)', trim_scale(new.quantity);
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['cart_items','order_items','proposal_items','purchase_order_items','stock_movements'] loop
    -- prefixo "a_": roda antes do trigger que aplica o saldo (ordem alfabética)
    execute format('create trigger a_check_quantity before insert or update on public.%I
                    for each row execute function public.check_item_quantity()', t);
  end loop;
end $$;

create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_prod   public.products;
  v_cost   public.product_costs;
  v_new    numeric(14,3);
  v_allow_negative boolean := coalesce((public.setting('allow_negative_stock') #>> '{}')::boolean, false);
begin
  select * into v_prod from public.products where id = new.product_id for update;
  if not found then raise exception 'Produto inexistente'; end if;

  v_new := v_prod.stock_quantity + new.quantity;
  if v_new < 0 and not v_allow_negative then
    raise exception 'Estoque insuficiente para % (saldo %, movimento %)', v_prod.sku,
      trim_scale(v_prod.stock_quantity), trim_scale(new.quantity) using errcode = 'P0001';
  end if;

  -- Custo médio ponderado em entradas de compra
  if new.type = 'purchase_in' then
    select * into v_cost from public.product_costs where product_id = new.product_id for update;
    if not found then
      insert into public.product_costs (product_id, average_cost, last_cost)
      values (new.product_id, new.unit_cost, new.unit_cost);
    else
      update public.product_costs set
        average_cost = case
          when greatest(v_prod.stock_quantity, 0) + new.quantity = 0 then new.unit_cost
          else round((greatest(v_prod.stock_quantity, 0) * v_cost.average_cost + new.quantity * new.unit_cost)
                     / (greatest(v_prod.stock_quantity, 0) + new.quantity), 4)
        end,
        last_cost = new.unit_cost,
        updated_at = now()
      where product_id = new.product_id;
    end if;
  end if;

  perform set_config('libara.stock_trigger', 'on', true);
  update public.products set stock_quantity = v_new where id = new.product_id;
  perform set_config('libara.stock_trigger', 'off', true);

  new.balance_after := v_new;
  new.created_by := coalesce(new.created_by, auth.uid());

  -- Alerta de estoque baixo ao cruzar o mínimo
  if v_prod.stock_quantity > v_prod.min_stock and v_new <= v_prod.min_stock then
    perform public.notify_staff('inventory.read', 'stock.low', 'Estoque baixo: ' || v_prod.name,
      'SKU ' || v_prod.sku::text || ' — saldo ' || trim_scale(v_new) || ' ' || v_prod.unit
        || ' (mínimo ' || trim_scale(v_prod.min_stock) || ')',
      '/admin/estoque/' || v_prod.id::text);
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Motor de preços com quantidade decimal (mesmas regras da migration 0004)
-- -----------------------------------------------------------------------------
drop function public.my_price(uuid, int);
drop function public.my_prices(uuid[]);
drop function public.quote_for_customer(uuid, uuid, int);
drop function public.compute_price(uuid, uuid, int);
alter type public.price_quote alter attribute quantity type numeric(14,3);

create function public.compute_price(p_customer uuid, p_product uuid, p_qty numeric default 1)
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
  q.quantity   := case when p_qty > 0 then p_qty else 1 end;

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
  q.line_total := round(q.unit_price * q.quantity, 2);
  return q;
end $$;

create function public.my_price(p_product uuid, p_qty numeric default 1)
returns public.price_quote language plpgsql stable security definer set search_path = public as $$
begin
  if not public.current_customer_is_approved() then
    raise exception 'Cadastro ainda não aprovado' using errcode = '42501';
  end if;
  return public.compute_price(public.current_customer_id(), p_product, p_qty);
end $$;

create function public.my_prices(p_products uuid[])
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

create function public.quote_for_customer(p_customer uuid, p_product uuid, p_qty numeric default 1)
returns public.price_quote language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_permission('customers.read') or public.has_permission('pricing.write')) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  return public.compute_price(p_customer, p_product, p_qty);
end $$;

-- Vitrine pública (mesma definição, agora com unidade fracionável)
create view public.v_catalog
with (security_barrier = true) as
select
  p.id, p.sku::text as sku, p.name, p.slug, p.short_description, p.description,
  p.category_id, c.name as category_name, c.slug as category_slug,
  p.brand_id, b.name as brand_name, b.slug as brand_slug,
  p.specs, p.unit, p.allow_fraction, p.min_order_qty, p.order_multiple, p.is_featured, p.launched_at,
  case when coalesce((public.public_setting('show_prices_public') #>> '{}')::boolean, false)
       then p.base_price end as public_price,
  case when coalesce((public.public_setting('show_prices_public') #>> '{}')::boolean, false)
       then p.suggested_retail_price end as public_suggested_retail_price,
  case
    when p.stock_quantity - p.reserved_quantity <= 0 then 'out_of_stock'
    when p.stock_quantity - p.reserved_quantity <= p.min_stock then 'low_stock'
    else 'in_stock'
  end as availability,
  (select pi.storage_path from public.product_images pi
     where pi.product_id = p.id order by pi.sort_order limit 1) as cover_image,
  p.search, p.created_at
from public.products p
left join public.categories c on c.id = p.category_id
left join public.brands b on b.id = p.brand_id
where p.active;
revoke all on public.v_catalog from anon, authenticated;
grant select on public.v_catalog to anon, authenticated, service_role;
comment on view public.v_catalog is 'Vitrine pública intencionalmente SECURITY DEFINER: expõe só colunas seguras (sem custo; preço apenas se show_prices_public).';

-- -----------------------------------------------------------------------------
-- Execução de funções: nada para PUBLIC/anon; só o necessário para authenticated
-- -----------------------------------------------------------------------------
revoke execute on function
  public.compute_price(uuid, uuid, numeric), public.my_price(uuid, numeric), public.my_prices(uuid[]),
  public.quote_for_customer(uuid, uuid, numeric), public.customers_match_segment(),
  public.categories_guard(), public.check_item_quantity()
from public, anon, authenticated;
grant execute on function
  public.my_price(uuid, numeric), public.my_prices(uuid[]), public.quote_for_customer(uuid, uuid, numeric)
to authenticated;
grant execute on all functions in schema public to service_role;
