-- =============================================================================
-- LIBARA OS — Marca no cadastro do produto e importação de produtos por planilha ou PDF.
-- Tudo roda com as permissões de quem importa (security invoker).
-- =============================================================================

-- Marca pelo nome: a que já existe (sem diferenciar maiúsculas) ou uma nova. Em branco → nulo.
create or replace function public.brand_by_name(p_name text)
returns uuid language plpgsql set search_path = public as $$
declare v_name text := nullif(regexp_replace(trim(p_name), '\s+', ' ', 'g'), ''); v_id uuid; v_base text; v_slug text; v_n int := 1;
begin
  if not public.has_permission('products.write') then
    raise exception 'Você não tem permissão para gerenciar produtos' using errcode = '42501';
  end if;
  if v_name is null then return null; end if;
  if length(v_name) > 80 then raise exception 'A marca aceita até 80 caracteres'; end if;
  perform pg_advisory_xact_lock(hashtext('libara.brands'));
  select id into v_id from public.brands where lower(name) = lower(v_name) order by active desc limit 1;
  if v_id is null then
    v_base := coalesce(nullif(public.slugify(v_name), ''), 'marca'); v_slug := v_base;
    while exists (select 1 from public.brands where slug = v_slug) loop v_n := v_n + 1; v_slug := v_base || '-' || v_n; end loop;
    insert into public.brands (name, slug) values (v_name, v_slug) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.set_product_brand(p_product uuid, p_name text)
returns void language plpgsql set search_path = public as $$
declare v_id uuid := public.brand_by_name(p_name);
begin
  update public.products set brand_id = v_id where id = p_product and brand_id is distinct from v_id;
end $$;

-- Todas as linhas ou nenhuma. Cada linha traz os campos de save_product e, se houver:
--   "brand" (nome), "new_category" (nome a criar na raiz) e "stock" (quantidade que já está na LIBARA).
-- Marca e fornecedor entram juntos no fim: um a um, 500 produtos chegavam perto do limite de tempo.
-- O PostgREST aplica o statement_timeout da função à chamada (o padrão é 8 s).
create or replace function public.import_products(p_rows jsonb, p_supplier uuid default null)
returns int language plpgsql set search_path = public set statement_timeout = '50s' as $$
declare v_row jsonb; v_id uuid; v_category uuid; v_name text; v_ids uuid[] := '{}'; v_brands text[] := '{}';
begin
  if not public.has_permission('products.write') then
    raise exception 'Você não tem permissão para gerenciar produtos' using errcode = '42501';
  end if;
  if p_supplier is not null and not public.has_permission('suppliers.write') then
    raise exception 'Você não tem permissão para gerenciar fornecedores' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Importe de 1 a 500 produtos por vez';
  end if;
  -- Dois envios iguais ao mesmo tempo: o segundo espera e encontra os produtos do primeiro.
  perform pg_advisory_xact_lock(hashtext('libara.import_products'));
  -- Sem código, o nome identifica o produto.
  with incoming as (
    select value ->> 'name' as name, lower(public.f_unaccent(trim(value ->> 'name'))) as key from jsonb_array_elements(p_rows)
    where nullif(trim(value ->> 'sku'), '') is null
  )
  select i.name into v_name from incoming i
  where exists (select 1 from (select lower(public.f_unaccent(name)) as key from public.products) p where p.key = i.key)
     or (select count(*) from incoming o where o.key = i.key) > 1 limit 1;
  if v_name is not null then raise exception 'O produto "%" já está cadastrado ou repetido. Confira a lista de novo.', v_name; end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_name := nullif(trim(v_row ->> 'new_category'), '');
    if v_name is not null and nullif(v_row ->> 'category_id', '') is null then
      select id into v_category from public.categories where parent_id is null and lower(name) = lower(v_name);
      if v_category is null then insert into public.categories (name) values (v_name) returning id into v_category; end if;
      v_row := v_row || jsonb_build_object('category_id', v_category);
    end if;
    v_id := public.save_product(null, v_row - 'brand' - 'new_category' - 'stock');
    v_ids := v_ids || v_id; v_brands := v_brands || coalesce(lower(regexp_replace(trim(v_row ->> 'brand'), '\s+', ' ', 'g')), '');
    -- Contagem, e não compra: a planilha diz quanto há, não quanto foi pago agora.
    if (v_row ->> 'stock')::numeric > 0 then
      perform public.register_stock(v_id, 'count', (v_row ->> 'stock')::numeric, null, null, 'Quantidade inicial, da importação');
    end if;
  end loop;

  -- Uma vez por marca, com a primeira grafia da lista.
  for v_name in select distinct on (lower(b)) b from (select regexp_replace(trim(value ->> 'brand'), '\s+', ' ', 'g') as b, n from jsonb_array_elements(p_rows) with ordinality as t(value, n)) x
    where b <> '' order by lower(b), n loop
    v_id := public.brand_by_name(v_name);
    update public.products set brand_id = v_id where id in (select i from unnest(v_ids, v_brands) as u(i, k) where k = lower(v_name));
  end loop;
  if p_supplier is not null then
    insert into public.supplier_products (product_id, supplier_id, cost_price, min_quantity, is_preferred)
    select v_ids[n], p_supplier, (value ->> 'cost')::numeric, 1, true from jsonb_array_elements(p_rows) with ordinality as t(value, n);
  end if;
  return cardinality(v_ids);
end $$;

revoke execute on function public.brand_by_name(text), public.set_product_brand(uuid, text), public.import_products(jsonb, uuid) from public, anon;
grant execute on function public.brand_by_name(text), public.set_product_brand(uuid, text), public.import_products(jsonb, uuid) to authenticated, service_role;
