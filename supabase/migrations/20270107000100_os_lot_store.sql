-- =============================================================================
-- LIBARA OS — LOTE NA LOJA
-- Um lote publicado vira produto com um toque. A mercadoria continua com o fornecedor:
--   * a quantidade é uma só: vendeu na loja, baixa no lote; corrigiu no lote, muda na loja;
--   * saiu do ar, venceu ou acabou o prazo do lote: some da loja;
--   * não entra no valor do estoque da LIBARA.
-- =============================================================================
alter table public.products add column lot_id uuid unique references public.lots (id);
comment on column public.products.lot_id is 'Lote de fornecedor que deu origem ao produto. Só lot_to_store() preenche';

alter table public.lot_events drop constraint lot_events_kind_check;
alter table public.lot_events add constraint lot_events_kind_check check (kind in ('created', 'edited', 'status', 'store'));

-- Pode ser vendido agora? Diz só sim ou não, por isso qualquer um pode perguntar.
create or replace function public.lot_on_sale(p_lot uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lots l where l.id = p_lot and l.status = 'published' and cardinality(public.lot_blockers(l)) = 0)
$$;
revoke execute on function public.lot_on_sale(uuid) from public;
grant execute on function public.lot_on_sale(uuid) to anon, authenticated, service_role;

-- O que o lojista precisa saber da mercadoria antes de comprar.
create or replace function public.lot_specs(l public.lots) returns jsonb language sql immutable set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'Condição', case l.condition when 'new' then 'Novo' when 'discontinued' then 'Novo, fora de linha' when 'open_box' then 'Caixa aberta'
      when 'damaged_box' then 'Embalagem danificada' when 'used' then 'Usado' when 'defective' then 'Com defeito' end,
    'Validade', to_char(l.expires_on, 'DD/MM/YYYY'), 'Garantia', nullif(trim(l.warranty), ''),
    'Certificação', nullif(trim(l.certification), ''), 'Restrições', nullif(trim(l.restrictions), '')))
$$;
revoke execute on function public.lot_specs(public.lots) from public, anon;
grant execute on function public.lot_specs(public.lots) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Travas: o vínculo, a unidade, o custo e a quantidade vêm do lote
-- -----------------------------------------------------------------------------
create or replace function public.products_guard_lot() returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('libara.lot_sync', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    if new.lot_id is not null then raise exception 'Use o botão "Colocar na loja" do lote' using errcode = '42501'; end if;
    return new;
  end if;
  if new.lot_id is distinct from old.lot_id then raise exception 'O vínculo com o lote não pode ser mudado' using errcode = '42501'; end if;
  if new.lot_id is not null then
    if new.unit <> old.unit then raise exception 'Este produto vem de um lote: a unidade não muda depois que ele vai para a loja'; end if;
    if new.active and not old.active and not public.lot_on_sale(new.lot_id) then
      raise exception 'O lote desta mercadoria não está publicado. Abra o lote e use "Colocar na loja"';
    end if;
  end if;
  return new;
end $$;
create trigger products_guard_lot before insert or update on public.products for each row execute function public.products_guard_lot();

create or replace function public.product_costs_guard_lot() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('libara.lot_sync', true), '') <> 'on'
     and exists (select 1 from public.products where id = coalesce(new.product_id, old.product_id) and lot_id is not null) then
    raise exception 'Este produto vem de um lote: o custo é o preço pedido no lote';
  end if;
  return coalesce(new, old);
end $$;
create trigger product_costs_guard_lot before insert or update or delete on public.product_costs for each row execute function public.product_costs_guard_lot();

create or replace function public.stock_movements_guard_lot() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reference_type = 'manual' and exists (select 1 from public.products where id = new.product_id and lot_id is not null) then
    raise exception 'Esta mercadoria está com o fornecedor. Mude a quantidade no lote';
  end if;
  return new;
end $$;
create trigger a_guard_lot before insert on public.stock_movements for each row execute function public.stock_movements_guard_lot();

-- -----------------------------------------------------------------------------
-- Uma quantidade só
-- -----------------------------------------------------------------------------
-- Loja → lote: saiu (ou voltou) mercadoria de um pedido.
create or replace function public.products_sync_lot() returns trigger language plpgsql security definer set search_path = public as $$
declare o public.lots;
begin
  select * into o from public.lots where id = new.lot_id for update;
  if o.quantity is not distinct from new.stock_quantity then return null; end if;
  update public.lots set quantity = new.stock_quantity, min_order_qty = case when min_order_qty <= new.stock_quantity then min_order_qty end where id = o.id;
  insert into public.lot_events (lot_id, kind, note, changes, created_by)
  values (o.id, 'edited', case when new.stock_quantity < coalesce(o.quantity, 0) then 'Saiu em um pedido' else 'Voltou de um pedido' end,
    jsonb_build_object('quantity', jsonb_build_array(o.quantity, new.stock_quantity)), auth.uid());
  if new.stock_quantity <= 0 and o.status = 'published' then
    perform public.lot_to(o.id, 'sold', 'Tudo vendido pela loja');
  elsif new.stock_quantity > 0 and o.status = 'sold' and o.status_note = 'Tudo vendido pela loja' then
    perform public.lot_to(o.id, 'published', 'A mercadoria de um pedido voltou. Coloque na loja de novo');
  end if;
  return null;
end $$;
create trigger products_sync_lot after update of stock_quantity on public.products for each row
  when (new.lot_id is not null and new.stock_quantity is distinct from old.stock_quantity) execute function public.products_sync_lot();

-- Lote → loja: quantidade, custo, avisos ao lojista e situação.
create or replace function public.lots_sync_store() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.products; v_quantity numeric := coalesce(new.quantity, 0);
begin
  select * into p from public.products where lot_id = new.id for update;
  if not found then return null; end if;
  if new.unit <> old.unit then raise exception 'Este lote já foi para a loja: a unidade não pode mais mudar'; end if;
  if new.supplier_id <> old.supplier_id then raise exception 'Este lote já foi para a loja: o fornecedor não pode mais mudar'; end if;
  if new.status is distinct from old.status and new.status in ('reserved', 'closed') and p.reserved_quantity > 0 then
    raise exception 'Há % em pedidos da loja. Entregue ou cancele esses pedidos antes', public.format_qty(p.reserved_quantity) || ' ' || p.unit;
  end if;

  perform set_config('libara.lot_sync', 'on', true);
  if v_quantity <> p.stock_quantity then
    if v_quantity < p.reserved_quantity then
      raise exception 'Há % em pedidos da loja. A quantidade não pode ficar abaixo disso', public.format_qty(p.reserved_quantity) || ' ' || p.unit;
    end if;
    insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id, note)
    values (p.id, 'inventory', v_quantity - p.stock_quantity, 'lot', new.id, 'Quantidade corrigida no lote ' || new.number);
  end if;
  if new.asking_price is distinct from old.asking_price and new.asking_price is not null then
    update public.product_costs set average_cost = new.asking_price, updated_at = now() where product_id = p.id;
    update public.supplier_products set cost_price = new.asking_price where product_id = p.id and supplier_id = new.supplier_id;
  end if;
  if public.lot_specs(new) <> p.specs then update public.products set specs = public.lot_specs(new) where id = p.id; end if;
  if new.status <> 'published' and p.active then update public.products set active = false where id = p.id; end if;
  perform set_config('libara.lot_sync', 'off', true);
  return null;
end $$;
create trigger lots_sync_store after update on public.lots for each row execute function public.lots_sync_store();

create or replace function public.lots_guard_delete() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.products where lot_id = old.id) then raise exception 'Este lote já foi para a loja e não pode ser apagado. Encerre o lote'; end if;
  return old;
end $$;
create trigger lots_guard_delete before delete on public.lots for each row execute function public.lots_guard_delete();
do $$
declare f text;
begin
  foreach f in array array['products_guard_lot', 'product_costs_guard_lot', 'stock_movements_guard_lot', 'products_sync_lot', 'lots_sync_store', 'lots_guard_delete'] loop
    execute format('revoke execute on function public.%s() from public, anon, authenticated', f);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- O botão. Na primeira vez cria o produto; depois, atualiza e põe de volta.
-- p_data: name, description, base_price, suggested_retail_price, min_order_qty
-- -----------------------------------------------------------------------------
create or replace function public.lot_to_store(p_lot uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  l public.lots; v_id uuid; v_new boolean; v_price numeric := (p_data ->> 'base_price')::numeric; v_retail numeric := (p_data ->> 'suggested_retail_price')::numeric;
  v_min numeric; v_name text := trim(p_data ->> 'name'); v_text text := nullif(trim(p_data ->> 'description'), '');
begin
  if not (public.has_permission('lots.write') and public.has_permission('products.write')) then
    raise exception 'Você não tem permissão para colocar lotes na loja' using errcode = '42501';
  end if;
  select * into l from public.lots where id = p_lot for update;
  if not found then raise exception 'Lote não encontrado'; end if;
  if l.status not in ('approved', 'published') then raise exception 'Só lote aprovado ou publicado vai para a loja'; end if;
  if cardinality(public.lot_missing(l)) > 0 then raise exception 'Falta preencher: %', array_to_string(public.lot_missing(l), ', '); end if;
  if cardinality(public.lot_blockers(l)) > 0 then raise exception 'Não é possível agora. %', array_to_string(public.lot_blockers(l), '. '); end if;
  if length(coalesce(v_name, '')) < 2 or length(v_name) > 200 then raise exception 'Informe o nome do produto'; end if;
  if coalesce(v_price, 0) <= 0 then raise exception 'Informe o preço de venda'; end if;
  v_min := coalesce((p_data ->> 'min_order_qty')::numeric, l.min_order_qty, 1);
  if v_min <= 0 or v_min > l.quantity then raise exception 'A compra mínima precisa ficar entre 1 e a quantidade do lote'; end if;

  select id into v_id from public.products where lot_id = p_lot for update;
  v_new := v_id is null;
  if l.status = 'approved' then perform public.lot_to(p_lot, 'published', null); end if;
  if v_new then
    v_id := public.save_product(null, jsonb_build_object('name', v_name, 'description', v_text, 'category_id', l.category_id, 'base_price', v_price, 'suggested_retail_price', v_retail,
      'unit', l.unit, 'allow_fraction', l.unit in ('kg', 'm', 'm2', 'l'), 'min_order_qty', v_min, 'ean', l.gtin));
    if nullif(trim(l.brand), '') is not null then perform public.set_product_brand(v_id, left(trim(l.brand), 80)); end if;
  end if;

  perform set_config('libara.lot_sync', 'on', true);
  if v_new then
    update public.products set lot_id = p_lot, specs = public.lot_specs(l) where id = v_id;
    insert into public.product_costs (product_id, average_cost) values (v_id, l.asking_price);
    insert into public.supplier_products (product_id, supplier_id, supplier_sku, cost_price, is_preferred) values (v_id, l.supplier_id, left(l.sku, 60), l.asking_price, true);
    insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id, note)
    values (v_id, 'adjustment_in', l.quantity, 'lot', p_lot, 'Lote ' || l.number || ', com o fornecedor');
  else
    update public.products set name = v_name, description = v_text, category_id = l.category_id, base_price = v_price, suggested_retail_price = v_retail, min_order_qty = v_min, active = true where id = v_id;
  end if;
  perform set_config('libara.lot_sync', 'off', true);
  insert into public.lot_events (lot_id, kind, note, created_by) values (p_lot, 'store', 'Preço para o lojista: ' || public.format_brl(v_price), auth.uid());
  return v_id;
end $$;
revoke execute on function public.lot_to_store(uuid, jsonb) from public, anon;
grant execute on function public.lot_to_store(uuid, jsonb) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Vitrine, carrinho e estoque passam a olhar o lote
-- -----------------------------------------------------------------------------
create or replace view public.v_catalog with (security_barrier = true) as
 SELECT p.id,
    p.sku::text AS sku,
    p.name,
    p.slug,
    p.short_description,
    p.description,
    p.category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    p.brand_id,
    b.name AS brand_name,
    b.slug AS brand_slug,
    p.specs,
    p.unit,
    p.allow_fraction,
    p.min_order_qty,
    p.order_multiple,
    p.is_featured,
    p.launched_at,
        CASE
            WHEN COALESCE((public_setting('show_prices_public'::text) #>> '{}'::text[])::boolean, false) THEN p.base_price
            ELSE NULL::numeric
        END AS public_price,
        CASE
            WHEN COALESCE((public_setting('show_prices_public'::text) #>> '{}'::text[])::boolean, false) THEN p.suggested_retail_price
            ELSE NULL::numeric
        END AS public_suggested_retail_price,
        CASE
            WHEN (p.stock_quantity - p.reserved_quantity) <= 0::numeric THEN 'out_of_stock'::text
            WHEN (p.stock_quantity - p.reserved_quantity) <= p.min_stock THEN 'low_stock'::text
            ELSE 'in_stock'::text
        END AS availability,
    ( SELECT pi.storage_path
           FROM product_images pi
          WHERE pi.product_id = p.id
          ORDER BY pi.sort_order, pi.created_at
         LIMIT 1) AS cover_image,
    p.search,
    p.created_at,
    ARRAY( SELECT pi.storage_path
           FROM product_images pi
          WHERE pi.product_id = p.id
          ORDER BY pi.sort_order, pi.created_at) AS images,
    lower(f_unaccent(concat_ws(' '::text, p.name, p.sku::text, c.name, pc.name, b.name, p.short_description))) AS search_text
   FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN brands b ON b.id = p.brand_id
  WHERE p.active AND (p.lot_id IS NULL OR lot_on_sale(p.lot_id)) AND (( SELECT store_is_open() AS store_is_open) OR ( SELECT is_staff() AS is_staff));
create or replace view public.v_products with (security_invoker = true) as
 SELECT p.id,
    p.sku::text AS sku,
    p.name,
    p.short_description,
    p.description,
    p.category_id,
    c.name AS category_name,
    pc.name AS parent_category_name,
    p.base_price,
    p.suggested_retail_price,
    p.unit,
    p.allow_fraction,
    p.min_order_qty,
    p.min_stock,
    p.ean,
    p.ncm,
    p.active,
    p.created_at,
    p.updated_at,
    p.stock_quantity,
    p.reserved_quantity,
    p.stock_quantity - p.reserved_quantity AS available_quantity,
    k.average_cost AS cost,
    k.last_cost IS NOT NULL AS cost_from_purchases,
        CASE
            WHEN p.base_price > 0::numeric THEN round((p.base_price - k.average_cost) / p.base_price * 100::numeric, 1)
            ELSE NULL::numeric
        END AS margin,
    sp.supplier_id,
    COALESCE(NULLIF(s.trade_name, ''::text), s.legal_name) AS supplier_name,
    ( SELECT i.storage_path
           FROM product_images i
          WHERE i.product_id = p.id
          ORDER BY i.sort_order, i.created_at
         LIMIT 1) AS cover,
    lower(f_unaccent(concat_ws(' '::text, p.name, p.sku::text, p.ean, c.name, pc.name, s.legal_name, s.trade_name))) AS search,
    p.lot_id
   FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN product_costs k ON k.product_id = p.id
     LEFT JOIN supplier_products sp ON sp.product_id = p.id AND sp.is_preferred
     LEFT JOIN suppliers s ON s.id = sp.supplier_id
  WHERE ( SELECT has_permission('products.read'::text) AS has_permission);
create or replace view public.v_stock with (security_invoker = true) as
 SELECT v.id,
    v.sku,
    v.name,
    v.category_id,
    v.category_name,
    v.unit,
    v.allow_fraction,
    v.active,
    v.cover,
    v.search,
    v.min_stock,
    v.stock_quantity,
    v.reserved_quantity,
    v.available_quantity,
    v.cost,
    v.cost_from_purchases,
    -- Mercadoria de lote é do fornecedor: não soma no estoque da LIBARA.
        CASE
            WHEN v.lot_id IS NOT NULL THEN 0::numeric
            ELSE round(GREATEST(v.stock_quantity, 0::numeric) * v.cost, 2)
        END AS stock_value,
        CASE
            WHEN v.available_quantity <= 0::numeric THEN 'out'::text
            WHEN v.available_quantity <= v.min_stock THEN 'low'::text
            ELSE 'ok'::text
        END AS situation,
    o.last_out_at,
        CASE
            WHEN v.stock_quantity > 0::numeric THEN GREATEST(o.last_out_at, ( SELECT min(m.created_at) AS min
               FROM stock_movements m
              WHERE m.product_id = v.id AND m.id > COALESCE(( SELECT max(z.id) AS max
                       FROM stock_movements z
                      WHERE z.product_id = v.id AND z.balance_after <= 0::numeric), 0::bigint)))
            ELSE NULL::timestamp with time zone
        END AS idle_since,
    v.lot_id
   FROM v_products v
     LEFT JOIN LATERAL ( SELECT max(m.created_at) AS last_out_at
           FROM stock_movements m
          WHERE m.product_id = v.id AND (m.type = ANY (ARRAY['adjustment_out'::stock_movement_type, 'sale_out'::stock_movement_type])) AND NOT (EXISTS ( SELECT 1
                   FROM stock_movements r
                  WHERE r.reversal_of = m.id))) o ON true
  WHERE (v.active OR (CASE WHEN v.lot_id IS NULL THEN v.stock_quantity ELSE v.reserved_quantity END) <> 0::numeric) AND ( SELECT has_permission('inventory.read'::text) AS has_permission);
create or replace function public.store_problem(p products, p_quantity numeric, p_price numeric)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p.id is null or not p.active or (p.lot_id is not null and not public.lot_on_sale(p.lot_id)) then 'Não está mais à venda'
    when coalesce(p_price, 0) <= 0 then 'Preço sob consulta. Fale com a LIBARA.'
    when p.stock_quantity - p.reserved_quantity <= 0 then 'Acabou o estoque'
    when not p.allow_fraction and p_quantity <> trunc(p_quantity) then 'Use um número inteiro'
    when p_quantity < p.min_order_qty then 'Compra mínima: ' || public.format_qty(p.min_order_qty)
    when not p.allow_fraction and p.order_multiple > 1 and mod(p_quantity, p.order_multiple) <> 0 then 'Vendido de ' || public.format_qty(p.order_multiple) || ' em ' || public.format_qty(p.order_multiple)
    when p_quantity > p.stock_quantity - p.reserved_quantity then 'Só temos ' || public.format_qty(case when p.allow_fraction then p.stock_quantity - p.reserved_quantity else trunc(p.stock_quantity - p.reserved_quantity) end) || ' em estoque'
  end
$function$
;
