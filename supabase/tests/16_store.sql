-- =============================================================================
-- LIBARA OS — Loja: vitrine, carrinho e pedido do lojista. Roda depois de 15_reports.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.settings set value = 'false' where key in ('store_open', 'show_prices_public');
update public.settings set value = '0' where key = 'min_order_amount';
update public.discount_rules set active = false; update public.quantity_breaks set active = false;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('16000000-0000-0000-0000-000000000001', 't16a@x.test', '{}', '{"contact_name":"Ana T16","document":"11222333000343","person_type":"PJ","legal_name":"T16 Loja A Ltda","trade_name":"T16 Loja A","phone":"11999990016","address":{"zip_code":"01001-000","street":"Rua A","number":"1","district":"Centro","city":"São Paulo","state":"SP"}}'),
  ('16000000-0000-0000-0000-000000000002', 't16b@x.test', '{}', '{"contact_name":"Bia T16","document":"11222333000424","person_type":"PJ","legal_name":"T16 Loja B Ltda","phone":"11999990017","address":{"zip_code":"01001-000","street":"Rua B","number":"2","district":"Centro","city":"São Paulo","state":"SP"}}');
insert into public.categories (name, slug) values ('T16 Pai', 't16-pai'); insert into public.categories (name, slug, parent_id) select 'T16 Filha', 't16-filha', id from public.categories where slug = 't16-pai';
insert into public.products (sku, name, slug, base_price, category_id, unit, allow_fraction, min_order_qty, order_multiple, short_description)
select v.sku, v.name, lower(v.sku), v.price, (select id from public.categories where slug = 't16-filha'), v.unit, v.fraction, v.minimum, v.multiple, 'Descrição ótima'
from (values ('T16-A', 'T16 Batom', 100, 'un', false, 2, 1), ('T16-B', 'T16 Tecido', 10, 'm', true, 0.5, 1), ('T16-C', 'T16 Caixa', 50, 'un', false, 6, 6), ('T16-D', 'T16 Sem preço', 0, 'un', false, 1, 1), ('T16-E', 'T16 Sem estoque', 5, 'un', false, 1, 1)) v(sku, name, price, unit, fraction, minimum, multiple);
insert into public.product_images (product_id, storage_path, sort_order) select id, id || '/1.jpg', 1 from public.products where sku = 'T16-A' union all select id, id || '/0.jpg', 0 from public.products where sku = 'T16-A';
create temp table k16 as select (select id from public.products where sku = 'T16-A') a, (select id from public.products where sku = 'T16-B') b, (select id from public.products where sku = 'T16-C') c, (select id from public.products where sku = 'T16-D') d, (select id from public.products where sku = 'T16-E') e,
  (select id from public.customers where document = '11222333000343') ca, (select id from public.customers where document = '11222333000424') cb, null::uuid o, null::uuid o2, null::uuid addr;
update k16 set addr = (select id from public.customer_addresses where customer_id = ca);
grant all on k16 to authenticated, anon;
select tests.login('admin@libara.test');
select public.register_stock(a, 'purchase', 20, 40), public.register_stock(b, 'purchase', 5.5, 4), public.register_stock(c, 'purchase', 13, 20), public.register_stock(d, 'purchase', 5, 2) from k16;
select tests.ok((select count(*) = 5 from public.v_catalog where sku like 'T16%'), 'loja fechada: a equipe vê a prévia');
select tests.logout();
delete from public.notifications;

-- Fechada e em análise
set role anon;
select tests.fails($$select public.my_cart()$$, 'visitante não tem carrinho', 'permission denied');
select tests.fails($$select public.place_order(1, true)$$, 'nem faz pedido', 'permission denied');
reset role;
select tests.login('t16a@x.test');
select tests.fails($$select public.set_cart_item((select a from k16), 2)$$, 'em análise não compra', 'ainda não foi aprovado');
select tests.ok(public.my_cart() is null, 'nem vê carrinho');
select tests.logout();
update public.customers set status = 'approved', tier_id = (select id from public.customer_tiers where discount_percent > 0 order by discount_percent limit 1) where id in (select ca from k16 union select cb from k16);
select tests.login('t16a@x.test');
select tests.fails($$select public.set_cart_item((select a from k16), 2)$$, 'loja fechada não vende', 'fechada');
select tests.ok((select count(*) = 0 from public.v_catalog), 'loja fechada: o lojista também não vê');
select tests.logout();
update public.settings set value = 'true' where key = 'store_open';

-- Vitrine
set role anon;
select tests.ok((select images = array[id || '/0.jpg', id || '/1.jpg'] and cover_image = id || '/0.jpg' and public_price is null and search_text like '%otima%' and search_text like '%t16 pai%' from public.v_catalog where sku = 'T16-A'), 'visitante vê fotos em ordem, sem preço');
select tests.ok((select products = 5 from public.store_categories() where slug = 't16-filha') and (select products = 0 from public.store_categories() where slug = 't16-pai'), 'categorias com a quantidade de produtos');
reset role;

-- Carrinho
select tests.login('t16a@x.test');
select tests.fails($$insert into public.carts (customer_id) select ca from k16$$, 'carrinho não grava direto', 'permission denied');
select tests.fails($$select public.set_cart_item((select a from k16), 1)$$, 'respeita a compra mínima', 'Compra mínima: 2');
select tests.fails($$select public.set_cart_item((select a from k16), 2.5)$$, 'unidade não se divide', 'número inteiro');
select tests.fails($$select public.set_cart_item((select a from k16), 21)$$, 'não passa do estoque', 'Só temos 20 em estoque');
select tests.fails($$select public.set_cart_item((select c from k16), 8)$$, 'vendido em múltiplos', 'Vendido de 6 em 6');
select tests.fails($$select public.set_cart_item((select d from k16), 1)$$, 'sem preço não entra', 'sob consulta');
select tests.fails($$select public.set_cart_item((select e from k16), 1)$$, 'sem estoque não entra', 'Acabou o estoque');
select tests.fails($$select public.set_cart_item(gen_random_uuid(), 1)$$, 'produto que não existe', 'mais à venda');
select public.set_cart_item(a, 2), public.set_cart_item(b, 2.5), public.set_cart_item(c, 6) from k16;
select public.set_cart_item(a, 4) from k16;
select tests.ok(jsonb_array_length(public.my_cart() -> 'items') = 3 and (select (x ->> 'quantity')::numeric = 4 from jsonb_array_elements(public.my_cart() -> 'items') x where x ->> 'sku' = 'T16-A'), 'mudar a quantidade não repete o produto');
select tests.ok((public.my_cart() ->> 'subtotal')::numeric = 725, 'subtotal pelo preço de tabela');
select tests.ok((public.my_cart() ->> 'total')::numeric = (select sum((public.my_price(p, q)).line_total) from k16, lateral (values (a, 4::numeric), (b, 2.5), (c, 6)) v(p, q)) and (public.my_cart() ->> 'total')::numeric < 725, 'total com o desconto do nível');
select tests.logout();
select tests.login('t16b@x.test');
select tests.ok(jsonb_array_length(public.my_cart() -> 'items') = 0 and (select count(*) = 0 from public.cart_items), 'um lojista não vê o carrinho do outro');
select tests.fails($$select public.place_order(0, true)$$, 'carrinho vazio não vira pedido', 'vazio');
select tests.logout();

-- Pedido
select tests.login('t16a@x.test');
select tests.fails($$select public.place_order(1, false, (select addr from k16))$$, 'preço mudou: confere antes', 'O valor mudou para R$');
select tests.fails($$select public.place_order((public.my_cart() ->> 'total')::numeric, false)$$, 'entrega sem endereço', 'Escolha o endereço');
select tests.fails($$select public.place_order((public.my_cart() ->> 'total')::numeric, false, (select id from public.customer_addresses where customer_id = (select cb from k16)))$$, 'nem com o endereço de outro', 'Escolha o endereço');
select tests.logout();
update public.customer_tiers set min_order_amount = 5000 where id = (select tier_id from public.customers where id = (select ca from k16));
select tests.login('t16a@x.test');
select tests.fails($$select public.place_order((public.my_cart() ->> 'total')::numeric, true)$$, 'pedido mínimo', 'O pedido mínimo é de R$ 5.000,00');
select tests.logout();
update public.customer_tiers set min_order_amount = 0;
update public.products set active = false where sku = 'T16-C';
select tests.login('t16a@x.test');
select tests.fails($$select public.place_order((public.my_cart() ->> 'total')::numeric, true)$$, 'produto que saiu de linha trava o envio', 'T16 Caixa: não está mais à venda');
select public.set_cart_item(c, 0) from k16;
update k16 set o = public.place_order((public.my_cart() ->> 'total')::numeric, false, addr, '  Entregar de manhã  ');
select tests.ok((select status = 'pending' and total = subtotal - discount_total and shipping_total = 0 and subtotal = 425 and customer_notes = 'Entregar de manhã' and shipping_address ->> 'street' = 'Rua A' and not shipping_address ? 'customer_id' and proposal_id is null from public.orders where id = (select o from k16)), 'pedido entra como aguardando confirmação');
select tests.ok((select count(*) = 2 and sum(line_total) = (select total from public.orders where id = (select o from k16)) from public.order_items where order_id = (select o from k16)), 'com os itens e o preço da hora');
select tests.ok(jsonb_array_length(public.my_cart() -> 'items') = 0, 'e o carrinho fica vazio');
select tests.fails($$select public.place_order(1, true)$$, 'segundo toque não cria outro pedido', 'Meus pedidos');
select tests.fails($$select public.set_order_shipping((select o from k16), 1)$$, 'o cliente não mexe no frete', 'permissão');
select tests.fails($$select public.confirm_order((select o from k16), 'pix', '[]')$$, 'nem confirma a venda', 'permissão');
select tests.logout();
select tests.ok((select reserved_quantity = 4 from public.products where sku = 'T16-A') and (select reserved_quantity = 2.5 from public.products where sku = 'T16-B'), 'o estoque fica reservado');
select tests.ok((select count(*) > 0 from public.notifications where type = 'order.placed' and body like 'T16 Loja A, pedido LB%'), 'a equipe comercial é avisada');
select tests.login('t16b@x.test');
select tests.ok((select count(*) = 0 from public.orders where id = (select o from k16)), 'outro lojista não vê o pedido');
select tests.fails($$select public.cancel_my_order((select o from k16))$$, 'nem cancela', 'não encontrado');
select tests.fails($$select public.repeat_order((select o from k16))$$, 'nem repete', 'não encontrado');
select tests.logout();

-- A equipe segue daqui com as funções que já existiam
select tests.login('vendas@libara.test');
select tests.ok((select situation = 'pending' and missing_count = 0 from public.v_orders where id = (select o from k16)), 'aparece em pedidos e vendas');
select public.set_order_shipping(o, 30) from k16;
select tests.ok((select shipping_total = 30 and total = subtotal - discount_total + 30 from public.orders where id = (select o from k16)), 'a equipe coloca o frete');
select tests.fails($$select public.set_order_shipping((select o from k16), -1)$$, 'frete negativo', 'valor do frete');
select public.confirm_order(o, 'pix', jsonb_build_array(jsonb_build_object('amount', (select total from public.orders where id = o), 'due_date', public.today_br()))) from k16;
select tests.ok((select status = 'confirmed' from public.orders where id = (select o from k16)), 'e confirma a venda');
select tests.fails($$select public.set_order_shipping((select o from k16), 10)$$, 'depois disso o frete não muda', 'antes de confirmar');
select tests.logout();
select tests.login('t16a@x.test');
select tests.fails($$select public.cancel_my_order((select o from k16))$$, 'venda confirmada o cliente não cancela', 'Fale com a LIBARA');
select tests.ok((select count(*) = 1 from public.receivables where order_id = (select o from k16)), 'mas acompanha as parcelas');
select tests.ok((select count(*) = 0 from public.product_costs) and (select count(*) = 0 from public.order_item_costs), 'e nunca vê custo');

-- Comprar de novo e cancelar
select tests.ok(public.repeat_order((select o from k16)) = '{"added":2,"skipped":0}', 'comprar de novo enche o carrinho');
select public.set_cart_item(b, 0) from k16;
update k16 set o2 = public.place_order((public.my_cart() ->> 'total')::numeric, true);
select tests.ok((select pickup and shipping_address = '{}' from public.orders where id = (select o2 from k16)), 'pedido para retirar');
select public.cancel_my_order(o2), public.cancel_my_order(o2) from k16;
select tests.ok((select status = 'cancelled' and cancel_reason = 'Cancelado pelo cliente na loja' from public.orders where id = (select o2 from k16)), 'o cliente cancela enquanto não foi confirmado');
select tests.logout();
select tests.ok((select reserved_quantity = 4 from public.products where sku = 'T16-A'), 'e a reserva dele volta ao estoque');
update public.customers set status = 'blocked' where id = (select ca from k16);
select tests.login('t16a@x.test');
select tests.fails($$select public.repeat_order((select o from k16))$$, 'bloqueado não compra', 'aprovado');
select tests.ok(public.my_cart() is null, 'nem vê preço no carrinho');
select tests.logout();
update public.settings set value = 'false' where key = 'store_open';
