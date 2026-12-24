-- =============================================================================
-- LIBARA OS — 0029 LOJA
-- O lojista aprovado escolhe os produtos, vê o preço dele e faz o pedido. O pedido entra em "Pedidos e vendas" como
-- "aguardando confirmação": a equipe combina frete e pagamento e só então vira venda (confirm_order, já existente).
-- Pedido sem proposta (orders.proposal_id nulo) = pedido feito na loja.
-- =============================================================================
insert into public.settings (key, value, description, is_public) values
  ('store_open', 'false', 'Loja aberta ao público. Fechada, só a equipe vê.', true)
on conflict (key) do nothing;

create or replace function public.store_is_open() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((public.setting('store_open') #>> '{}')::boolean, false) $$;

-- Vitrine: a mesma de antes, com todas as fotos, a busca por partes de palavras e a loja fechada valendo também aqui.
create or replace view public.v_catalog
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
     where pi.product_id = p.id order by pi.sort_order, pi.created_at limit 1) as cover_image,
  p.search, p.created_at,
  array(select pi.storage_path from public.product_images pi where pi.product_id = p.id order by pi.sort_order, pi.created_at) as images,
  lower(public.f_unaccent(concat_ws(' ', p.name, p.sku::text, c.name, pc.name, b.name, p.short_description))) as search_text
from public.products p
left join public.categories c on c.id = p.category_id
left join public.categories pc on pc.id = c.parent_id
left join public.brands b on b.id = p.brand_id
where p.active and ((select public.store_is_open()) or (select public.is_staff()));
revoke all on public.v_catalog from anon, authenticated;
grant select on public.v_catalog to anon, authenticated, service_role;

-- Categorias da loja, com a quantidade de produtos à venda em cada uma (sem somar as subcategorias).
create or replace function public.store_categories()
returns table (id uuid, name text, slug text, parent_id uuid, products int) language sql stable set search_path = public as $$
  select c.id, c.name, c.slug, c.parent_id, (select count(*)::int from public.v_catalog v where v.category_id = c.id)
  from public.categories c where c.active order by c.sort_order, c.name
$$;

-- -----------------------------------------------------------------------------
-- Carrinho: só pelas funções abaixo
-- -----------------------------------------------------------------------------
drop policy carts_own on public.carts;
drop policy cart_items_own on public.cart_items;
create policy carts_own on public.carts for select to authenticated using (customer_id = (select public.current_customer_id()));
create policy cart_items_own on public.cart_items for select to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.customer_id = (select public.current_customer_id())));
revoke insert, update, delete, truncate on public.carts, public.cart_items from anon, authenticated;

create or replace function public.format_qty(p numeric) returns text language sql immutable set search_path = public as
$$ select replace(trim_scale(p)::text, '.', ',') $$;

-- Por que esta quantidade não pode ser pedida; nulo quando pode.
create or replace function public.store_problem(p public.products, p_quantity numeric, p_price numeric)
returns text language sql stable set search_path = public as $$
  select case
    when p.id is null or not p.active then 'Não está mais à venda'
    when coalesce(p_price, 0) <= 0 then 'Preço sob consulta. Fale com a LIBARA.'
    when p.stock_quantity - p.reserved_quantity <= 0 then 'Acabou o estoque'
    when not p.allow_fraction and p_quantity <> trunc(p_quantity) then 'Use um número inteiro'
    when p_quantity < p.min_order_qty then 'Compra mínima: ' || public.format_qty(p.min_order_qty)
    when not p.allow_fraction and p.order_multiple > 1 and mod(p_quantity, p.order_multiple) <> 0 then 'Vendido de ' || public.format_qty(p.order_multiple) || ' em ' || public.format_qty(p.order_multiple)
    when p_quantity > p.stock_quantity - p.reserved_quantity then 'Só temos ' || public.format_qty(case when p.allow_fraction then p.stock_quantity - p.reserved_quantity else trunc(p.stock_quantity - p.reserved_quantity) end) || ' em estoque'
  end
$$;

-- Quem está comprando. Bloqueado, em análise ou com a loja fechada, ninguém compra.
create or replace function public.store_customer() returns uuid language plpgsql stable security definer set search_path = public as $$
begin
  if not public.current_customer_is_approved() then raise exception 'Seu cadastro ainda não foi aprovado para comprar' using errcode = '42501'; end if;
  if not public.store_is_open() then raise exception 'A loja está fechada no momento'; end if;
  return public.current_customer_id();
end $$;

-- Quantidade zero tira o produto do carrinho.
create or replace function public.set_cart_item(p_product uuid, p_quantity numeric)
returns void language plpgsql security definer set search_path = public as $$
declare v_customer uuid := public.store_customer(); v_cart uuid; p public.products; v_problem text;
begin
  insert into public.carts (customer_id) values (v_customer) on conflict (customer_id) do update set updated_at = now() returning id into v_cart;
  if coalesce(p_quantity, 0) <= 0 then delete from public.cart_items where cart_id = v_cart and product_id = p_product; return; end if;
  select * into p from public.products where id = p_product;
  v_problem := public.store_problem(p, p_quantity, (public.compute_price(v_customer, p_product, p_quantity)).unit_price);
  if v_problem is not null then raise exception '%', v_problem; end if;
  insert into public.cart_items (cart_id, product_id, quantity) values (v_cart, p_product, p_quantity)
  on conflict (cart_id, product_id) do update set quantity = excluded.quantity;
  if (select count(*) from public.cart_items where cart_id = v_cart) > 200 then raise exception 'Máximo de 200 produtos por pedido'; end if;
end $$;

create or replace function public.my_cart() returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select public.current_customer_id() as id where public.current_customer_is_approved()),
  i as (
    select c.added_at, c.quantity, p.id, p.name, p.slug, p.sku::text as sku, p.unit, p.allow_fraction, p.min_order_qty, p.order_multiple, p.active,
      greatest(p.stock_quantity - p.reserved_quantity, 0) as available,
      (select g.storage_path from public.product_images g where g.product_id = p.id order by g.sort_order, g.created_at limit 1) as cover,
      q.list_price, q.unit_price, q.line_total, public.store_problem(p, c.quantity, q.unit_price) as problem
    from me join public.carts k on k.customer_id = me.id join public.cart_items c on c.cart_id = k.id join public.products p on p.id = c.product_id
    cross join lateral public.compute_price(me.id, p.id, c.quantity) q
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.added_at, i.name) from i), '[]'),
    'subtotal', coalesce((select sum(round(greatest(list_price, unit_price) * quantity, 2)) from i), 0),
    'total', coalesce((select sum(line_total) from i), 0),
    'min_order', public.min_order_amount_for(me.id))
  from me
$$;

-- -----------------------------------------------------------------------------
-- Pedido
-- -----------------------------------------------------------------------------
-- p_expected: total que a pessoa via na tela. Se algum preço mudou, ela confere antes de enviar.
create or replace function public.place_order(p_expected numeric, p_pickup boolean, p_address uuid default null, p_notes text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_customer uuid := public.store_customer(); c public.customers; v_cart uuid; v_id uuid; v_number text; v_address jsonb := '{}'; v_days int; v_bad text;
  v_subtotal numeric; v_total numeric; v_min numeric;
begin
  select * into c from public.customers where id = v_customer;
  select id into v_cart from public.carts where customer_id = v_customer for update;  -- dois toques: o segundo encontra o carrinho vazio
  if v_cart is null or not exists (select 1 from public.cart_items where cart_id = v_cart) then
    raise exception 'Seu carrinho está vazio. Se você acabou de enviar, o pedido está em "Meus pedidos".';
  end if;
  if (select count(*) from public.orders where customer_id = v_customer and status = 'pending' and proposal_id is null) >= 10 then
    raise exception 'Você já tem 10 pedidos aguardando confirmação. Fale com a LIBARA.';
  end if;
  if not coalesce(p_pickup, false) then
    select to_jsonb(a) - '{id,customer_id,label,is_default_shipping,is_billing,created_at,updated_at}'::text[] into v_address
    from public.customer_addresses a where a.id = p_address and a.customer_id = v_customer;
    if v_address is null then raise exception 'Escolha o endereço de entrega'; end if;
  end if;

  perform 1 from public.products where id in (select product_id from public.cart_items where cart_id = v_cart) order by id for update;
  select min(x.name || ': ' || lower(left(x.problem, 1)) || substr(x.problem, 2)), sum(round(greatest(x.list_price, x.unit_price) * x.quantity, 2)), sum(x.line_total)
    into v_bad, v_subtotal, v_total
  from (select p.name, i.quantity, q.list_price, q.unit_price, q.line_total, public.store_problem(p, i.quantity, q.unit_price) as problem
    from public.cart_items i join public.products p on p.id = i.product_id cross join lateral public.compute_price(v_customer, p.id, i.quantity) q where i.cart_id = v_cart) x;
  if v_bad is not null then raise exception '%', v_bad; end if;
  if v_total is distinct from round(p_expected, 2) then raise exception 'O valor mudou para %. Confira o carrinho e envie de novo.', public.format_brl(v_total); end if;
  v_min := public.min_order_amount_for(v_customer);
  if v_total < v_min then raise exception 'O pedido mínimo é de %', public.format_brl(v_min); end if;
  select payment_terms_days into v_days from public.customer_tiers where id = c.tier_id;

  insert into public.orders (customer_id, customer_name, contact_name, customer_phone, placed_by, seller_id, subtotal, discount_total, shipping_total, total,
    payment_terms, customer_notes, shipping_address, pickup)
  values (v_customer, coalesce(nullif(c.trade_name, ''), c.legal_name), c.contact_name, c.phone, auth.uid(), c.assigned_seller_id, v_subtotal, v_subtotal - v_total, 0, v_total,
    case when v_days > 0 then v_days || ' dias' end, nullif(left(trim(p_notes), 500), ''), v_address, coalesce(p_pickup, false))
  returning id, number into v_id, v_number;
  insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, discount_percent, line_total, applied_rule)
  select v_id, p.id, p.sku, p.name, i.quantity, greatest(q.list_price, q.unit_price), q.unit_price, q.total_discount, q.line_total, q.rule_name
  from public.cart_items i join public.products p on p.id = i.product_id cross join lateral public.compute_price(v_customer, p.id, i.quantity) q where i.cart_id = v_cart;
  perform public.fill_order_stock(v_id);
  perform public.log_order(v_id, 'Pedido ' || v_number || ' feito na loja: ' || public.format_brl(v_total));
  perform public.notify_staff('crm.write', 'order.placed', 'Pedido novo na loja: ' || public.format_brl(v_total), coalesce(nullif(c.trade_name, ''), c.legal_name) || ', pedido ' || v_number, '/admin/pedidos/' || v_id);
  delete from public.cart_items where cart_id = v_cart;
  return v_id;
end $$;

create or replace function public.cancel_my_order(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_id and customer_id = public.current_customer_id() for update;
  if not found then raise exception 'Pedido não encontrado'; end if;
  if o.status = 'cancelled' then return; end if;
  if o.status <> 'pending' or o.proposal_id is not null then raise exception 'Este pedido já está com a equipe. Fale com a LIBARA para cancelar.'; end if;
  perform public.finish_order(p_id, 'Cancelado pelo cliente na loja');
  perform public.notify_staff('crm.write', 'order.cancelled', 'Pedido cancelado pelo cliente: ' || o.number, o.customer_name, '/admin/pedidos/' || p_id);
end $$;

-- "Comprar de novo": põe no carrinho o que ainda dá para comprar, com o preço de hoje.
create or replace function public.repeat_order(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_customer uuid := public.store_customer(); i record; v_added int := 0; v_skipped int := 0;
begin
  if not exists (select 1 from public.orders where id = p_id and customer_id = v_customer) then raise exception 'Pedido não encontrado'; end if;
  for i in select product_id, sum(quantity) as quantity from public.order_items where order_id = p_id group by 1 loop
    begin
      perform public.set_cart_item(i.product_id, i.quantity);
      v_added := v_added + 1;
    exception when raise_exception then v_skipped := v_skipped + 1;
    end;
  end loop;
  return jsonb_build_object('added', v_added, 'skipped', v_skipped);
end $$;

-- Frete do pedido da loja: combinado depois, enquanto a venda não foi confirmada.
create or replace function public.set_order_shipping(p_id uuid, p_amount numeric) returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para mudar o frete' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.status <> 'pending' then raise exception 'O frete só muda antes de confirmar a venda'; end if;
  if o.proposal_id is not null then raise exception 'O frete deste pedido vem da proposta'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 9999999 then raise exception 'Informe o valor do frete'; end if;
  update public.orders set shipping_total = round(p_amount, 2), total = subtotal - discount_total + round(p_amount, 2) where id = p_id;
end $$;

-- -----------------------------------------------------------------------------
revoke execute on function public.store_customer(), public.store_problem(public.products, numeric, numeric), public.format_qty(numeric) from public, anon, authenticated;
revoke execute on function public.store_is_open(), public.store_categories() from public;
grant execute on function public.store_is_open(), public.store_categories() to anon, authenticated, service_role;
do $$
declare f text;
begin
  foreach f in array array['set_cart_item(uuid, numeric)', 'my_cart()', 'place_order(numeric, boolean, uuid, text)', 'cancel_my_order(uuid)', 'repeat_order(uuid)', 'set_order_shipping(uuid, numeric)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
