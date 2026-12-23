-- =============================================================================
-- LIBARA OS — 0021 PRODUTOS (Fase 3, parte 2)
-- Lista com custo e margem, cadastro com código automático, fornecedores do produto e fotos.
--
-- CUSTO: product_costs guarda o custo usado na margem. Enquanto não há compra registrada, ele é
-- informado no cadastro ou vem do fornecedor principal. Depois da primeira entrada de compra
-- (last_cost preenchido), passa a ser a média calculada pelas entradas e não se edita à mão.
-- =============================================================================
create sequence public.product_sku_seq;
revoke all on sequence public.product_sku_seq from public, anon, authenticated;

-- O fornecedor pode ser registrado antes de o preço dele ser conhecido.
alter table public.supplier_products alter column cost_price drop not null;
create unique index supplier_products_one_preferred on public.supplier_products (product_id) where is_preferred;
create trigger supplier_products_updated_at before update on public.supplier_products
  for each row execute function public.set_updated_at();
create trigger supplier_products_audit after insert or update or delete on public.supplier_products
  for each row execute function public.audit_trigger();

create view public.v_products with (security_invoker = true) as
select p.id, p.sku::text as sku, p.name, p.short_description, p.description, p.category_id,
  c.name as category_name, pc.name as parent_category_name,
  p.base_price, p.suggested_retail_price, p.unit, p.allow_fraction, p.min_order_qty, p.min_stock, p.ean, p.ncm, p.active,
  p.created_at, p.updated_at,
  p.stock_quantity, p.reserved_quantity, p.stock_quantity - p.reserved_quantity as available_quantity,
  k.average_cost as cost,
  k.last_cost is not null as cost_from_purchases,
  case when p.base_price > 0 then round((p.base_price - k.average_cost) / p.base_price * 100, 1) end as margin,
  sp.supplier_id, coalesce(nullif(s.trade_name, ''), s.legal_name) as supplier_name,
  (select i.storage_path from public.product_images i where i.product_id = p.id order by i.sort_order, i.created_at limit 1) as cover,
  lower(public.f_unaccent(concat_ws(' ', p.name, p.sku::text, p.ean, c.name, pc.name, s.legal_name, s.trade_name))) as search
from public.products p
left join public.categories c on c.id = p.category_id
left join public.categories pc on pc.id = c.parent_id
left join public.product_costs k on k.product_id = p.id
left join public.supplier_products sp on sp.product_id = p.id and sp.is_preferred
left join public.suppliers s on s.id = sp.supplier_id
where (select public.has_permission('products.read'));  -- lojista usa v_catalog e my_prices
revoke all on public.v_products from anon, authenticated;
grant select on public.v_products to authenticated, service_role;

-- product_costs não tem política de escrita: só muda por aqui ou por entrada de compra.
create or replace function public.set_product_cost(p_product uuid, p_cost numeric)
returns void language plpgsql security definer set search_path = public as $$
declare v_old public.product_costs;
begin
  if not (public.has_permission('products.write')
     and (public.has_permission('inventory.read') or public.has_permission('finance.read') or public.has_permission('pricing.write'))) then
    raise exception 'Você não tem permissão para alterar o custo' using errcode = '42501';
  end if;
  if p_cost < 0 then raise exception 'O custo não pode ser negativo'; end if;
  perform 1 from public.products where id = p_product for update;
  if not found then raise exception 'Produto não encontrado'; end if;
  select * into v_old from public.product_costs where product_id = p_product;
  if v_old.last_cost is not null then
    raise exception 'O custo deste produto é calculado pelas entradas de compra';
  end if;
  if p_cost is not distinct from v_old.average_cost then return; end if;
  if p_cost is null then
    delete from public.product_costs where product_id = p_product;
  else
    insert into public.product_costs (product_id, average_cost) values (p_product, p_cost)
    on conflict (product_id) do update set average_cost = excluded.average_cost, updated_at = now();
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), 'UPDATE', 'product_costs', p_product::text,
    jsonb_build_object('average_cost', v_old.average_cost), jsonb_build_object('average_cost', p_cost));
end $$;

-- Código sugerido: LIB-0001, LIB-0002… pulando os que já existem.
create or replace function public.next_product_sku()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  if not public.has_permission('products.write') then
    raise exception 'Você não tem permissão para cadastrar produtos' using errcode = '42501';
  end if;
  loop
    v := 'LIB-' || lpad(nextval('public.product_sku_seq')::text, 4, '0');
    exit when not exists (select 1 from public.products where sku = v::citext);
  end loop;
  return v;
end $$;

-- Fornecedor de um produto. Principal é um só; o primeiro vira principal.
create or replace function public.save_product_supplier(p_product uuid, p_supplier uuid, p_data jsonb)
returns void language plpgsql set search_path = public as $$
declare r public.supplier_products; v_main boolean;
begin
  if not public.has_permission('suppliers.write') then
    raise exception 'Você não tem permissão para gerenciar fornecedores' using errcode = '42501';
  end if;
  r := jsonb_populate_record(null::public.supplier_products, p_data);
  v_main := coalesce(r.is_preferred, false) or not exists (
    select 1 from public.supplier_products where product_id = p_product and is_preferred and supplier_id <> p_supplier);
  if v_main then
    update public.supplier_products set is_preferred = false where product_id = p_product and is_preferred and supplier_id <> p_supplier;
  end if;
  insert into public.supplier_products (product_id, supplier_id, supplier_sku, cost_price, min_quantity, lead_time_days, is_preferred)
  values (p_product, p_supplier, r.supplier_sku, r.cost_price, coalesce(r.min_quantity, 1), r.lead_time_days, v_main)
  on conflict (supplier_id, product_id) do update set supplier_sku = excluded.supplier_sku, cost_price = excluded.cost_price,
    min_quantity = excluded.min_quantity, lead_time_days = excluded.lead_time_days, is_preferred = excluded.is_preferred;
  if v_main and r.cost_price is not null and public.has_permission('products.write')
     and not exists (select 1 from public.product_costs where product_id = p_product and last_cost is not null) then
    perform public.set_product_cost(p_product, r.cost_price);
  end if;
end $$;

-- Security invoker (padrão): vale o que as políticas de products permitem.
-- "cost" só é gravado quando a chave vem em p_data (quem não vê custo não a envia).
create or replace function public.save_product(p_id uuid, p_data jsonb, p_supplier uuid default null)
returns uuid language plpgsql set search_path = public, extensions as $$
declare v_id uuid; v_slug text; v_base text; v_n int := 1; r public.products; v_cost numeric := (p_data ->> 'cost')::numeric;
begin
  if not public.has_permission('products.write') then
    raise exception 'Você não tem permissão para gerenciar produtos' using errcode = '42501';
  end if;
  r := jsonb_populate_record(null::public.products, p_data);
  if p_id is null then
    r.sku := coalesce(nullif(trim(r.sku::text), ''), public.next_product_sku())::citext;
    v_base := coalesce(nullif(public.slugify(r.name), ''), 'produto');
    v_slug := v_base;
    while exists (select 1 from public.products where slug = v_slug) loop
      v_n := v_n + 1; v_slug := v_base || '-' || v_n;
    end loop;
    insert into public.products (sku, name, slug, short_description, description, category_id, base_price, suggested_retail_price,
      unit, allow_fraction, min_order_qty, min_stock, ean, ncm)
    values (r.sku, r.name, v_slug, r.short_description, r.description, r.category_id, r.base_price, r.suggested_retail_price,
      r.unit, coalesce(r.allow_fraction, false), coalesce(r.min_order_qty, 1), coalesce(r.min_stock, 0), r.ean, r.ncm)
    returning id into v_id;
  else
    if not coalesce(r.allow_fraction, false) and exists (
      select 1 from public.products where id = p_id and (stock_quantity <> trunc(stock_quantity) or reserved_quantity <> trunc(reserved_quantity))) then
      raise exception 'Há estoque fracionado deste produto. Acerte o estoque antes de mudar para esta unidade.';
    end if;
    update public.products set sku = coalesce(nullif(trim(r.sku::text), '')::citext, sku), name = r.name,
      short_description = r.short_description, description = r.description, category_id = r.category_id,
      base_price = r.base_price, suggested_retail_price = r.suggested_retail_price, unit = r.unit,
      allow_fraction = coalesce(r.allow_fraction, false), min_order_qty = coalesce(r.min_order_qty, 1),
      -- produto vendido em unidades não aceita múltiplo fracionado herdado da unidade anterior
      order_multiple = case when coalesce(r.allow_fraction, false) or order_multiple = trunc(order_multiple) then order_multiple else 1 end,
      min_stock = coalesce(r.min_stock, 0), ean = r.ean, ncm = r.ncm
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Produto não encontrado'; end if;
  end if;
  if p_data ? 'cost' then
    perform public.set_product_cost(v_id, v_cost);
    -- O preço combinado com o fornecedor principal acompanha o custo informado.
    if v_cost is not null then
      update public.supplier_products set cost_price = v_cost where product_id = v_id and is_preferred and cost_price is distinct from v_cost;
    end if;
  end if;
  if p_supplier is not null then
    perform public.save_product_supplier(v_id, p_supplier, jsonb_build_object('cost_price', v_cost, 'is_preferred', true));
  end if;
  return v_id;
end $$;

revoke execute on function public.set_product_cost(uuid, numeric), public.next_product_sku(),
  public.save_product_supplier(uuid, uuid, jsonb), public.save_product(uuid, jsonb, uuid) from public, anon;
grant execute on function public.set_product_cost(uuid, numeric), public.next_product_sku(),
  public.save_product_supplier(uuid, uuid, jsonb), public.save_product(uuid, jsonb, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Fotos: só imagens, de até 2 MB, na pasta do próprio produto
-- -----------------------------------------------------------------------------
update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'products';
alter table public.product_images add constraint product_images_own_folder check (storage_path like product_id::text || '/%');
-- Sem permissão de leitura, o Storage ignora a remoção em silêncio.
create policy "products: leitura equipe" on storage.objects for select to authenticated
  using (bucket_id = 'products' and public.has_permission('products.read'));
