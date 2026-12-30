-- =============================================================================
-- LIBARA OS — Oferta no lote.
-- O lojista diz quanto paga e quantas unidades quer. A equipe aceita, recusa ou responde com
-- outro valor. A resposta tem prazo, e só vira pedido quando o lojista confirma.
-- =============================================================================
alter table public.products add column accepts_offers boolean not null default true;
comment on column public.products.accepts_offers is 'Só vale para produto de lote: o lojista pode propor outro preço';

create table public.lot_offers (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  -- Como era na hora da oferta: o produto pode mudar ou sair da loja depois.
  product_name text not null,
  unit text not null,
  list_price numeric(12, 2) not null,
  quantity numeric(14, 3) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price > 0),
  note text check (length(note) <= 300),
  status text not null default 'open' check (status in ('open', 'answered', 'closed', 'refused', 'withdrawn', 'expired')),
  -- A resposta: igual à oferta é um "sim"; diferente é contraproposta.
  answer_quantity numeric(14, 3) check (answer_quantity > 0),
  answer_price numeric(12, 2) check (answer_price > 0),
  answer_note text check (length(answer_note) <= 300),
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  expires_at timestamptz,
  order_id uuid references public.orders (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'answered' or (answer_quantity is not null and answer_price is not null and expires_at is not null))
);
-- Uma conversa por vez, por loja e produto.
create unique index lot_offers_one_live on public.lot_offers (customer_id, product_id) where status in ('open', 'answered');
create index lot_offers_status on public.lot_offers (status, created_at desc);
create index lot_offers_product on public.lot_offers (product_id);
create index lot_offers_order on public.lot_offers (order_id);
create trigger lot_offers_updated before update on public.lot_offers for each row execute function public.set_updated_at();
create trigger lot_offers_audit after insert or update or delete on public.lot_offers for each row execute function public.audit_trigger();

-- Ninguém grava direto: só pelas funções abaixo.
alter table public.lot_offers enable row level security;
revoke all on public.lot_offers from public, anon, authenticated;
grant select on public.lot_offers to authenticated;
grant all on public.lot_offers to service_role;
create policy lot_offers_select on public.lot_offers for select to authenticated
  using (customer_id = (select public.current_customer_id()) or (select public.has_permission('sales.write')));

-- -----------------------------------------------------------------------------
-- A mesma lista serve aos dois lados. O custo e o fornecedor vêm de lots, que o lojista não lê.
-- -----------------------------------------------------------------------------
create view public.v_lot_offers with (security_invoker = true) as
  select o.id, o.customer_id, o.product_id, o.product_name, o.unit, o.list_price, o.quantity, o.unit_price, round(o.quantity * o.unit_price, 2) as total, o.note,
    o.answer_quantity, o.answer_price, round(o.answer_quantity * o.answer_price, 2) as answer_total, o.answer_note, o.answered_by, o.answered_at, o.expires_at, o.order_id, o.created_at,
    case when o.status <> 'answered' then o.status when o.expires_at <= now() then 'expired'
      when o.answer_quantity = o.quantity and o.answer_price = o.unit_price then 'accepted' else 'counter' end as situation,
    coalesce(nullif(c.trade_name, ''), c.legal_name) as customer_name, c.contact_name, c.phone as customer_phone,
    l.id as lot_id, l.number as lot_number, l.asking_price as cost, l.min_price as supplier_min,
    case when l.id is not null then greatest(p.stock_quantity - p.reserved_quantity, 0) end as available, p.min_order_qty, p.order_multiple, p.allow_fraction
  from public.lot_offers o join public.customers c on c.id = o.customer_id
  left join public.products p on p.id = o.product_id left join public.lots l on l.id = p.lot_id;
revoke all on public.v_lot_offers from public, anon, authenticated;
grant select on public.v_lot_offers to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Lojista
-- -----------------------------------------------------------------------------
create function public.make_offer(p_product uuid, p_quantity numeric, p_price numeric, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_customer uuid := public.store_customer(); p public.products; o public.lot_offers; q public.price_quote; v_price numeric := round(p_price, 2); v_bad text; v_min numeric; v_id uuid;
begin
  if p_quantity is null or p_quantity <= 0 then raise exception 'Informe a quantidade'; end if;
  if v_price is null or v_price <= 0 then raise exception 'Informe quanto você paga por unidade'; end if;
  if length(trim(coalesce(p_note, ''))) > 300 then raise exception 'O recado pode ter até 300 letras'; end if;
  select * into p from public.products where id = p_product;
  if not found or not p.active then raise exception 'Este produto não está mais à venda'; end if;
  if p.lot_id is null or not p.accepts_offers then raise exception 'Este produto não recebe ofertas'; end if;
  q := public.compute_price(v_customer, p_product, p_quantity);
  v_bad := public.store_problem(p, p_quantity, q.unit_price);
  if v_bad is not null then raise exception '%', v_bad; end if;
  if v_price >= q.unit_price then raise exception 'Na loja já sai por %. Ofereça menos ou coloque no carrinho.', public.format_brl(q.unit_price); end if;
  v_min := public.min_order_amount_for(v_customer);
  if v_price * p_quantity < v_min then raise exception 'O pedido mínimo é de %. Aumente a quantidade.', public.format_brl(v_min); end if;

  select * into o from public.lot_offers where customer_id = v_customer and product_id = p_product and status in ('open', 'answered') for update;
  if o.status = 'open' then raise exception 'Você já tem uma oferta esperando resposta neste produto'; end if;
  if (select count(*) from public.lot_offers where customer_id = v_customer and product_id = p_product and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Você já fez 5 ofertas neste produto hoje. Fale com a LIBARA.';
  end if;
  if (select count(*) from public.lot_offers where customer_id = v_customer and status = 'open') >= 20 then raise exception 'Você já tem 20 ofertas esperando resposta'; end if;
  -- Oferta nova no lugar da resposta que o lojista não quis.
  if o.id is not null then update public.lot_offers set status = case when expires_at <= now() then 'expired' else 'withdrawn' end where id = o.id; end if;
  begin
    insert into public.lot_offers (customer_id, product_id, product_name, unit, list_price, quantity, unit_price, note, created_by)
    values (v_customer, p_product, p.name, p.unit, q.unit_price, p_quantity, v_price, nullif(trim(p_note), ''), auth.uid()) returning * into o;
  exception when unique_violation then raise exception 'Você já tem uma oferta esperando resposta neste produto'; end;
  v_id := o.id;
  insert into public.crm_activities (type, customer_id, description, user_id)
  values ('note', v_customer, 'Oferta na loja: ' || p.name || ', ' || public.format_qty(p_quantity) || ' ' || p.unit || ' a ' || public.format_brl(v_price), auth.uid());
  perform public.notify_staff('sales.write', 'offer.new', 'Oferta nova na loja: ' || public.format_brl(round(v_price * p_quantity, 2)),
    (select coalesce(nullif(trade_name, ''), legal_name) from public.customers where id = v_customer) || ', ' || p.name, '/admin/negociacoes/ofertas?oferta=' || v_id);
  return v_id;
end $$;

create function public.withdraw_offer(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare o public.lot_offers;
begin
  select * into o from public.lot_offers where id = p_id and customer_id = public.current_customer_id() for update;
  if not found then raise exception 'Oferta não encontrada'; end if;
  if o.status = 'withdrawn' then return; end if;  -- toque repetido
  if o.status not in ('open', 'answered') then raise exception 'Esta oferta já foi encerrada'; end if;
  update public.lot_offers set status = 'withdrawn' where id = p_id;
  if o.status = 'answered' and o.expires_at > now() then
    perform public.notify_staff('sales.write', 'offer.withdrawn', 'O lojista não quis o valor da resposta',
      (select coalesce(nullif(trade_name, ''), legal_name) from public.customers where id = o.customer_id) || ', ' || o.product_name, '/admin/negociacoes/ofertas?oferta=' || p_id);
  end if;
end $$;

-- O lojista confirma: só aqui nasce o pedido, com o preço combinado e o estoque reservado.
create function public.close_offer(p_id uuid, p_quantity numeric, p_price numeric, p_pickup boolean, p_address uuid default null, p_notes text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_customer uuid := public.store_customer(); o public.lot_offers; c public.customers; p public.products; q public.price_quote; v_address jsonb := '{}'; v_bad text; v_days int; v_list numeric; v_total numeric; v_subtotal numeric; v_id uuid; v_number text;
begin
  select * into o from public.lot_offers where id = p_id and customer_id = v_customer for update;
  if not found then raise exception 'Oferta não encontrada'; end if;
  if o.status = 'closed' then raise exception 'Esta oferta já virou pedido. Veja em "Meus pedidos".'; end if;
  if o.status = 'open' then raise exception 'A LIBARA ainda não respondeu esta oferta'; end if;
  if o.status <> 'answered' then raise exception 'Esta oferta já foi encerrada'; end if;
  if o.expires_at <= now() then raise exception 'O prazo desta resposta acabou. Faça uma nova oferta.'; end if;
  if o.answer_quantity is distinct from p_quantity or o.answer_price is distinct from round(p_price, 2) then raise exception 'A LIBARA mudou a resposta. Confira os valores e confirme de novo.'; end if;
  if (select count(*) from public.orders where customer_id = v_customer and status = 'pending' and proposal_id is null) >= 10 then
    raise exception 'Você já tem 10 pedidos aguardando confirmação. Fale com a LIBARA.';
  end if;
  if not coalesce(p_pickup, false) then
    select to_jsonb(a) - '{id,customer_id,label,is_default_shipping,is_billing,created_at,updated_at}'::text[] into v_address
    from public.customer_addresses a where a.id = p_address and a.customer_id = v_customer;
    if v_address is null then raise exception 'Escolha o endereço de entrega'; end if;
  end if;
  select * into c from public.customers where id = v_customer;
  select * into p from public.products where id = o.product_id for update;
  q := public.compute_price(v_customer, o.product_id, o.answer_quantity);
  v_bad := public.store_problem(p, o.answer_quantity, o.answer_price);
  if v_bad is not null then raise exception '%', v_bad; end if;
  if q.unit_price < o.answer_price then raise exception 'Na loja agora está mais barato: %. Compre pelo carrinho.', public.format_brl(q.unit_price); end if;
  select payment_terms_days into v_days from public.customer_tiers where id = c.tier_id;

  v_list := greatest(q.list_price, o.answer_price);
  v_subtotal := round(v_list * o.answer_quantity, 2); v_total := round(o.answer_price * o.answer_quantity, 2);
  insert into public.orders (customer_id, customer_name, contact_name, customer_phone, placed_by, seller_id, subtotal, discount_total, shipping_total, total, payment_terms, customer_notes, shipping_address, pickup)
  values (v_customer, coalesce(nullif(c.trade_name, ''), c.legal_name), c.contact_name, c.phone, auth.uid(), c.assigned_seller_id, v_subtotal, v_subtotal - v_total, 0, v_total,
    case when v_days > 0 then v_days || ' dias' end, nullif(left(trim(p_notes), 500), ''), v_address, coalesce(p_pickup, false))
  returning id, number into v_id, v_number;
  insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, discount_percent, line_total, applied_rule)
  values (v_id, p.id, p.sku, p.name, o.answer_quantity, v_list, o.answer_price, round((1 - o.answer_price / v_list) * 100, 2), v_total, 'Oferta aceita');
  perform public.fill_order_stock(v_id);
  update public.lot_offers set status = 'closed', order_id = v_id where id = p_id;
  perform public.log_order(v_id, 'Pedido ' || v_number || ' feito na loja, por oferta: ' || public.format_brl(v_total));
  perform public.notify_staff('sales.write', 'order.placed', 'Oferta virou pedido: ' || public.format_brl(v_total), coalesce(nullif(c.trade_name, ''), c.legal_name) || ', pedido ' || v_number, '/admin/pedidos/' || v_id);
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- Equipe. p_from é a situação que estava na tela: duas pessoas não respondem uma por cima da outra.
-- -----------------------------------------------------------------------------
create function public.answer_offer(p_id uuid, p_from text, p_quantity numeric, p_price numeric, p_days int, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.lot_offers; p public.products; q public.price_quote; v_cost numeric; v_price numeric := round(p_price, 2); v_bad text;
begin
  if not public.has_permission('sales.write') then raise exception 'Você não tem permissão para responder ofertas' using errcode = '42501'; end if;
  select * into o from public.lot_offers where id = p_id for update;
  if not found then raise exception 'Oferta não encontrada'; end if;
  if o.status not in ('open', 'answered') then raise exception 'Esta oferta já foi encerrada'; end if;
  if o.status is distinct from p_from then raise exception 'Outra pessoa já respondeu. Confira a situação atual'; end if;
  if v_price is null or v_price <= 0 then raise exception 'Informe o preço por unidade'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Informe a quantidade'; end if;
  if p_days is null or p_days not between 1 and 15 then raise exception 'Escolha um prazo de 1 a 15 dias'; end if;
  if length(trim(coalesce(p_note, ''))) > 300 then raise exception 'O recado pode ter até 300 letras'; end if;
  if (select status from public.customers where id = o.customer_id) <> 'approved' then raise exception 'Este cliente não está aprovado para comprar'; end if;
  select * into p from public.products where id = o.product_id;
  q := public.compute_price(o.customer_id, o.product_id, p_quantity);
  v_bad := public.store_problem(p, p_quantity, v_price);
  if v_bad is not null then raise exception '%', v_bad; end if;
  if v_price > q.unit_price then raise exception 'Este cliente já compra por % na loja. Responda com esse valor ou menos.', public.format_brl(q.unit_price); end if;
  select asking_price into v_cost from public.lots where id = p.lot_id;
  if not public.has_permission('pricing.write') then
    if v_price < v_cost then raise exception 'Abaixo do que o fornecedor pede (%). Peça a quem cuida dos preços para responder.', public.format_brl(v_cost); end if;
    if (1 - v_price / q.unit_price) * 100 > public.proposal_discount_limit() then raise exception 'Desconto acima do seu limite. Peça a quem cuida dos preços para responder.'; end if;
  end if;
  update public.lot_offers set status = 'answered', answer_quantity = p_quantity, answer_price = v_price, answer_note = nullif(trim(p_note), ''),
    answered_by = auth.uid(), answered_at = now(), expires_at = now() + make_interval(days => p_days) where id = p_id;
  insert into public.crm_activities (type, customer_id, description, user_id)
  values ('note', o.customer_id, case when p_quantity = o.quantity and v_price = o.unit_price then 'Oferta aceita: ' else 'Contraproposta: ' end || o.product_name || ', '
    || public.format_qty(p_quantity) || ' ' || o.unit || ' a ' || public.format_brl(v_price), auth.uid());
end $$;

create function public.refuse_offer(p_id uuid, p_from text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare o public.lot_offers;
begin
  if not public.has_permission('sales.write') then raise exception 'Você não tem permissão para responder ofertas' using errcode = '42501'; end if;
  select * into o from public.lot_offers where id = p_id for update;
  if not found then raise exception 'Oferta não encontrada'; end if;
  if o.status not in ('open', 'answered') then raise exception 'Esta oferta já foi encerrada'; end if;
  if o.status is distinct from p_from then raise exception 'Outra pessoa já respondeu. Confira a situação atual'; end if;
  if length(trim(coalesce(p_note, ''))) > 300 then raise exception 'O recado pode ter até 300 letras'; end if;
  update public.lot_offers set status = 'refused', answer_quantity = null, answer_price = null, expires_at = null, answer_note = nullif(trim(p_note), ''), answered_by = auth.uid(), answered_at = now() where id = p_id;
  insert into public.crm_activities (type, customer_id, description, user_id) values ('note', o.customer_id, 'Oferta recusada: ' || o.product_name, auth.uid());
end $$;

revoke execute on function public.make_offer(uuid, numeric, numeric, text), public.withdraw_offer(uuid), public.close_offer(uuid, numeric, numeric, boolean, uuid, text),
  public.answer_offer(uuid, text, numeric, numeric, int, text), public.refuse_offer(uuid, text, text) from public, anon;
grant execute on function public.make_offer(uuid, numeric, numeric, text), public.withdraw_offer(uuid), public.close_offer(uuid, numeric, numeric, boolean, uuid, text),
  public.answer_offer(uuid, text, numeric, numeric, int, text), public.refuse_offer(uuid, text, text) to authenticated, service_role;

-- A vitrine diz quais produtos recebem oferta (coluna nova, no fim).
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
    lower(f_unaccent(concat_ws(' '::text, p.name, p.sku::text, c.name, pc.name, b.name, p.short_description))) AS search_text,
    p.lot_id IS NOT NULL AND p.accepts_offers AS accepts_offers
   FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN brands b ON b.id = p.brand_id
  WHERE p.active AND (p.lot_id IS NULL OR lot_on_sale(p.lot_id)) AND (( SELECT store_is_open() AS store_is_open) OR ( SELECT is_staff() AS is_staff));

-- "Colocar na loja" guarda se o produto recebe ofertas.
CREATE OR REPLACE FUNCTION public.lot_to_store(p_lot uuid, p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    update public.products set lot_id = p_lot, specs = public.lot_specs(l), accepts_offers = coalesce((p_data ->> 'accepts_offers')::boolean, true) where id = v_id;
    insert into public.product_costs (product_id, average_cost) values (v_id, l.asking_price);
    insert into public.supplier_products (product_id, supplier_id, supplier_sku, cost_price, is_preferred) values (v_id, l.supplier_id, left(l.sku, 60), l.asking_price, true);
    insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id, note)
    values (v_id, 'adjustment_in', l.quantity, 'lot', p_lot, 'Lote ' || l.number || ', com o fornecedor');
  else
    update public.products set name = v_name, description = v_text, category_id = l.category_id, base_price = v_price, suggested_retail_price = v_retail, min_order_qty = v_min, accepts_offers = coalesce((p_data ->> 'accepts_offers')::boolean, accepts_offers), active = true where id = v_id;
  end if;
  perform set_config('libara.lot_sync', 'off', true);
  insert into public.lot_events (lot_id, kind, note, created_by) values (p_lot, 'store', 'Preço para o lojista: ' || public.format_brl(v_price), auth.uid());
  return v_id;
end $function$

