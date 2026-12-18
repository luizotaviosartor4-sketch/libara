-- =============================================================================
-- LIBARA — 0011 ETAPA 2: LOJA E CATÁLOGO
-- Busca do catálogo (texto + filtros + ordenação), vitrines (mais vendidos,
-- ofertas, recomendados), slugs automáticos e únicos, proteção contra ciclos de
-- categoria e leitura de favoritos pela equipe comercial.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Slugs: gerados a partir do nome quando vazios, sempre normalizados e únicos.
-- -----------------------------------------------------------------------------
create or replace function public.ensure_unique_slug()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_base text;
  v_candidate text;
  v_n int := 1;
  v_taken boolean;
begin
  if tg_op = 'UPDATE' and new.slug is not distinct from old.slug and coalesce(new.slug, '') <> '' then
    return new;
  end if;
  v_base := public.slugify(coalesce(nullif(trim(new.slug), ''), new.name));
  if coalesce(v_base, '') = '' then v_base := 'item'; end if;
  v_base := left(v_base, 80);
  v_candidate := v_base;
  loop
    execute format('select exists (select 1 from public.%I where slug = $1 and id <> $2)', tg_table_name)
      into v_taken using v_candidate, new.id;
    exit when not v_taken;
    v_n := v_n + 1;
    v_candidate := v_base || '-' || v_n;
  end loop;
  new.slug := v_candidate;
  return new;
end $$;

create trigger categories_slug before insert or update of slug, name on public.categories
  for each row execute function public.ensure_unique_slug();
create trigger brands_slug before insert or update of slug, name on public.brands
  for each row execute function public.ensure_unique_slug();
create trigger products_slug before insert or update of slug, name on public.products
  for each row execute function public.ensure_unique_slug();

-- SKU sempre em maiúsculas e sem espaços nas pontas
create or replace function public.products_normalize()
returns trigger language plpgsql set search_path = public as $$
begin
  new.sku := upper(trim(new.sku::text));
  new.name := trim(new.name);
  return new;
end $$;
create trigger products_normalize before insert or update of sku, name on public.products
  for each row execute function public.products_normalize();

-- -----------------------------------------------------------------------------
-- Categorias: descendentes e proteção contra ciclos (A dentro de B dentro de A)
-- -----------------------------------------------------------------------------
create or replace function public.category_descendants(p_category uuid)
returns setof uuid language sql stable set search_path = public as $$
  with recursive t as (
    select id from public.categories where id = p_category
    union all
    select c.id from public.categories c join t on c.parent_id = t.id
  ) select id from t
$$;

create or replace function public.categories_guard_cycle()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.parent_id is not null and new.parent_id in (select public.category_descendants(new.id)) then
    raise exception 'Uma categoria não pode ficar dentro dela mesma ou de uma subcategoria sua';
  end if;
  return new;
end $$;
create trigger categories_guard_cycle before insert or update of parent_id on public.categories
  for each row execute function public.categories_guard_cycle();

create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function public.audit_trigger();
create trigger brands_audit after insert or update or delete on public.brands
  for each row execute function public.audit_trigger();
create trigger price_lists_audit after insert or update or delete on public.price_lists
  for each row execute function public.audit_trigger();
create trigger customer_tiers_audit after insert or update or delete on public.customer_tiers
  for each row execute function public.audit_trigger();

-- -----------------------------------------------------------------------------
-- Promoções visíveis para quem está navegando
-- Visitante: só promoções para todos. Cliente aprovado: também as do seu nível
-- e as exclusivas dele. Não expõe o percentual, só se há oferta.
-- -----------------------------------------------------------------------------
create or replace function public.product_on_promotion(p_product uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_prod public.products;
  v_cust public.customers;
begin
  select * into v_prod from public.products where id = p_product and active;
  if not found then return false; end if;
  if public.current_customer_is_approved() then
    select * into v_cust from public.customers where id = public.current_customer_id();
  end if;
  return exists (
    select 1 from public.discount_rules r
    where r.active and r.is_promotion
      and (r.starts_at is null or r.starts_at <= now())
      and (r.ends_at   is null or r.ends_at   >  now())
      and (
        r.scope = 'all'
        or (r.scope = 'product'  and r.product_id = p_product)
        or (r.scope = 'brand'    and r.brand_id   = v_prod.brand_id)
        or (r.scope = 'category' and r.category_id in (select public.category_ancestors(v_prod.category_id)))
      )
      and (
        r.target = 'all'
        or (r.target = 'tier'     and v_cust.id is not null and r.tier_id     = v_cust.tier_id)
        or (r.target = 'customer' and v_cust.id is not null and r.customer_id = v_cust.id)
      )
  );
end $$;

-- -----------------------------------------------------------------------------
-- Mais vendidos (quantidade nos últimos N dias, sem pedidos cancelados).
-- Retorna apenas totais agregados por produto: nada de cliente ou valor.
-- -----------------------------------------------------------------------------
create or replace function public.catalog_best_sellers(p_limit int default 12, p_days int default 90)
returns table (product_id uuid, quantity bigint)
language sql stable security definer set search_path = public as $$
  select oi.product_id, sum(oi.quantity)::bigint
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  join public.products p on p.id = oi.product_id and p.active
  where o.status <> 'cancelled'
    and o.created_at >= now() - make_interval(days => greatest(coalesce(p_days, 90), 1))
  group by oi.product_id
  order by 2 desc
  limit least(greatest(coalesce(p_limit, 12), 1), 500)
$$;

-- -----------------------------------------------------------------------------
-- Consulta de texto: cada palavra vira prefixo ("fon" encontra "fone").
-- Retorna null se não sobrar nada útil (ex.: só pontuação ou palavras vazias).
-- -----------------------------------------------------------------------------
create or replace function public.catalog_tsquery(p_q text)
returns tsquery language plpgsql immutable set search_path = public as $$
declare
  v_words text[];
  v_q tsquery;
begin
  select array_agg(w || ':*') into v_words
  from regexp_split_to_table(lower(public.f_unaccent(coalesce(p_q, ''))), '[^a-z0-9]+') as w
  where length(w) > 0;
  if v_words is null then return null; end if;
  v_q := to_tsquery('portuguese', array_to_string(v_words, ' & '));
  if numnode(v_q) = 0 then return null; end if;
  return v_q;
exception when others then
  return null;
end $$;

-- -----------------------------------------------------------------------------
-- Busca do catálogo com filtros, ordenação e paginação.
-- Lê a view pública v_catalog: visitante e cliente veem as mesmas colunas seguras.
--   p_sort: relevance | featured | name | newest | best_selling
--   p_availability: in_stock (exclui esgotados) | null
-- -----------------------------------------------------------------------------
create or replace function public.search_catalog(
  p_q            text    default null,
  p_category     text    default null,
  p_brand        text    default null,
  p_availability text    default null,
  p_offers       boolean default false,
  p_new          boolean default false,
  p_featured     boolean default false,
  p_sort         text    default null,
  p_limit        int     default 24,
  p_offset       int     default 0
) returns table (
  id uuid, sku text, name text, slug text, short_description text,
  category_id uuid, category_name text, category_slug text,
  brand_id uuid, brand_name text, brand_slug text,
  unit text, min_order_qty int, order_multiple int, is_featured boolean, launched_at date,
  public_price numeric, public_suggested_retail_price numeric,
  availability text, cover_image text, on_promotion boolean, is_new boolean,
  total_count bigint
)
language plpgsql stable set search_path = public, extensions as $$
declare
  v_q        text := nullif(left(trim(coalesce(p_q, '')), 100), '');
  v_tsq      tsquery := public.catalog_tsquery(v_q);
  v_like     text;
  v_cat      uuid;
  v_new_days int := coalesce((public.public_setting('new_product_days') #>> '{}')::int, 45);
  v_sort     text := coalesce(nullif(p_sort, ''), case when v_q is null then 'featured' else 'relevance' end);
begin
  if v_q is not null then
    v_like := '%' || replace(replace(replace(lower(public.f_unaccent(v_q)), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  if nullif(p_category, '') is not null then
    select c.id into v_cat from public.categories c where c.slug = p_category and c.active;
    if v_cat is null then return; end if;  -- categoria inexistente: nenhum resultado
  end if;

  return query
  with sales as (
    select s.product_id, s.quantity from public.catalog_best_sellers(500, 90) s
    where v_sort = 'best_selling'
  ),
  base as (
    select v.*,
      (v.launched_at is not null and v.launched_at >= current_date - v_new_days) as v_is_new,
      case when v_q is null then 0::real else
        coalesce(ts_rank(v.search, v_tsq), 0)
        + similarity(lower(public.f_unaccent(v.name)), lower(public.f_unaccent(v_q)))
        + case when upper(v.sku) = upper(v_q) then 10 else 0 end
      end as v_rank
    from public.v_catalog v
    where (v_q is null
           or (v_tsq is not null and v.search @@ v_tsq)
           or lower(public.f_unaccent(v.name)) like v_like
           or upper(v.sku) like upper(v_q) || '%')
      and (v_cat is null or v.category_id in (select public.category_descendants(v_cat)))
      and (nullif(p_brand, '') is null or v.brand_slug = p_brand)
      and (p_availability is distinct from 'in_stock' or v.availability <> 'out_of_stock')
      and (not coalesce(p_featured, false) or v.is_featured)
  ),
  filtered as (
    select b.*, public.product_on_promotion(b.id) as v_promo
    from base b
    where (not coalesce(p_new, false) or b.v_is_new)
  )
  select f.id, f.sku, f.name, f.slug, f.short_description,
         f.category_id, f.category_name, f.category_slug,
         f.brand_id, f.brand_name, f.brand_slug,
         f.unit, f.min_order_qty, f.order_multiple, f.is_featured, f.launched_at,
         f.public_price, f.public_suggested_retail_price,
         f.availability, f.cover_image, f.v_promo, f.v_is_new,
         count(*) over ()
  from filtered f
  left join sales s on s.product_id = f.id
  where (not coalesce(p_offers, false) or f.v_promo)
  order by
    case when v_sort = 'relevance' then f.v_rank end desc nulls last,
    case when v_sort = 'best_selling' then coalesce(s.quantity, 0) end desc nulls last,
    case when v_sort = 'newest' then coalesce(f.launched_at, f.created_at::date) end desc nulls last,
    case when v_sort = 'featured' then f.is_featured end desc nulls last,
    case when v_sort = 'featured' then f.launched_at end desc nulls last,
    case when v_sort = 'featured' then (f.availability = 'out_of_stock') end asc nulls last,
    f.name asc
  limit least(greatest(coalesce(p_limit, 24), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Categoria raiz (família): "Fones de ouvido" → "Áudio"
create or replace function public.category_root(p_category uuid)
returns uuid language sql stable set search_path = public as $$
  with recursive t as (
    select id, parent_id from public.categories where id = p_category
    union all
    select c.id, c.parent_id from public.categories c join t on c.id = t.parent_id
  ) select id from t where parent_id is null limit 1
$$;

-- -----------------------------------------------------------------------------
-- Recomendados para o cliente logado: produtos da mesma família (categoria raiz)
-- do que ele já compra ou favoritou, ainda não comprados nos últimos 60 dias.
-- Sem histórico, vazio (a vitrine usa os destaques).
-- -----------------------------------------------------------------------------
create or replace function public.recommended_for_me(p_limit int default 8)
returns setof uuid language plpgsql stable security definer set search_path = public as $$
declare
  v_customer uuid;
begin
  if not public.current_customer_is_approved() then return; end if;
  v_customer := public.current_customer_id();
  return query
  with interest as (
    select public.category_root(p.category_id) as root_id, count(*) as weight
    from (
      select oi.product_id from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where o.customer_id = v_customer and o.status <> 'cancelled'
      union all
      select f.product_id from public.favorites f where f.customer_id = v_customer
    ) x
    join public.products p on p.id = x.product_id
    where p.category_id is not null
    group by 1
  ),
  recent as (
    select oi.product_id from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.customer_id = v_customer and o.created_at >= now() - interval '60 days'
  )
  select p.id
  from public.products p
  join interest i on i.root_id = public.category_root(p.category_id)
  where p.active
    and p.stock_quantity - p.reserved_quantity > 0
    and p.id not in (select product_id from recent)
    and p.id not in (select product_id from public.favorites where customer_id = v_customer)
  order by i.weight desc, p.is_featured desc, p.launched_at desc nulls last
  limit least(greatest(coalesce(p_limit, 8), 1), 50);
end $$;

-- -----------------------------------------------------------------------------
-- Favoritos: a equipe comercial consulta os de qualquer cliente
-- -----------------------------------------------------------------------------
create policy favorites_staff_read on public.favorites for select to authenticated
  using ((select public.has_permission('customers.read')));

-- Notas internas: o autor pode apagar a própria nota (correção de engano)
create policy customer_notes_delete_own on public.customer_notes for delete to authenticated
  using (created_by = (select auth.uid()) and (select public.has_permission('customers.write')));

-- -----------------------------------------------------------------------------
-- Permissões de execução
-- -----------------------------------------------------------------------------
-- ALTER DEFAULT PRIVILEGES ... IN SCHEMA não remove o EXECUTE que o Postgres dá
-- a PUBLIC em toda função nova (e o Supabase concede a anon/authenticated).
-- Por isso cada função nova é revogada explicitamente antes de liberar.
revoke execute on function
  public.ensure_unique_slug(), public.products_normalize(), public.categories_guard_cycle(),
  public.category_descendants(uuid), public.product_on_promotion(uuid),
  public.catalog_best_sellers(int, int), public.catalog_tsquery(text),
  public.search_catalog(text, text, text, text, boolean, boolean, boolean, text, int, int),
  public.recommended_for_me(int), public.category_root(uuid)
from public, anon, authenticated;

grant execute on function
  public.category_descendants(uuid), public.category_root(uuid), public.product_on_promotion(uuid),
  public.catalog_best_sellers(int, int), public.catalog_tsquery(text),
  public.search_catalog(text, text, text, text, boolean, boolean, boolean, text, int, int)
to anon, authenticated;

grant execute on function public.recommended_for_me(int) to authenticated;
grant execute on all functions in schema public to service_role;
