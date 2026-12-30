-- =============================================================================
-- LIBARA OS — Lote na loja. Roda depois de 23_product_import.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.settings set value = 'true' where key = 'store_open';
update public.settings set value = '0' where key = 'min_order_amount';
update public.customers set status = 'approved' where document = '11222333000343';
delete from public.cart_items;
create temp table t24 (k text primary key, id uuid); grant all on t24 to authenticated, anon;
create or replace function tests.t24_lot(p jsonb default '{}') returns uuid language plpgsql as $$
declare v uuid;
begin
  v := public.save_lot(null, tests.t18_full(jsonb_build_object('title', 'T24 Lote', 'brand', 'Marca T24', 'warranty', '3 meses') || p));
  perform public.set_lot_status(v, 'draft', 'review'); perform public.set_lot_status(v, 'review', 'approved');
  return v;
end $$;
grant execute on function tests.t24_lot(jsonb) to authenticated;
create or replace function tests.t24(k text) returns uuid language sql security definer as $$ select id from t24 where t24.k = $1 $$;
grant execute on function tests.t24(text) to authenticated, anon;

select tests.login('coo@libara.test');
select tests.ok((select stock_value from public.v_stock where lot_id is not null) is null, 'começa sem produto de lote');
insert into t24 select 'l', tests.t24_lot();
insert into t24 select 'antes', null;
select tests.fails($$select public.lot_to_store(tests.t24('l'), '{"name":"T24 Produto"}')$$, 'sem preço', 'preço de venda');
select tests.fails($$select public.lot_to_store(tests.t24('l'), '{"name":"T24 Produto","base_price":15,"min_order_qty":101}')$$, 'mínimo maior que o lote', 'compra mínima');
select tests.fails($$select public.lot_to_store(tests.t24('l'), '{"name":" ","base_price":15}')$$, 'sem nome', 'nome');
create temp table sum24 as select public.stock_summary() as s;
insert into t24 select 'p', public.lot_to_store(tests.t24('l'), '{"name":"T24 Produto","description":"Texto da loja","base_price":15,"suggested_retail_price":30}');
select tests.ok((select status = 'published' from public.lots where id = tests.t24('l')), 'lote aprovado é publicado junto');
select tests.ok((select name = 'T24 Produto' and description = 'Texto da loja' and base_price = 15 and suggested_retail_price = 30 and cost = 10 and not cost_from_purchases and available_quantity = 100 and min_order_qty = 10
  and active and supplier_name = 'T18 Fornecedor' and category_name = 'T18 Categoria' from public.v_products where id = tests.t24('p')), 'produto nasce com preço, custo, quantidade, mínimo e fornecedor do lote');
select tests.ok((select brand_name = 'Marca T24' and specs = '{"Condição":"Novo","Garantia":"3 meses"}' and availability = 'in_stock' from public.v_catalog where id = tests.t24('p')), 'vitrine mostra a marca, a condição e a garantia');
select tests.ok((select stock_value = 0 and situation = 'ok' from public.v_stock where id = tests.t24('p')) and (select (public.stock_summary() ->> 'value')::numeric = (s ->> 'value')::numeric from sum24), 'não soma no valor do estoque da LIBARA');
select tests.ok((select count(*) = 1 from public.lot_events where lot_id = tests.t24('l') and kind = 'store' and note like 'Preço para o lojista: R$%15,00'), 'fica no histórico do lote');
select tests.ok(not exists (select 1 from public.lot_events where lot_id = tests.t24('l') and kind = 'edited'), 'ir para a loja não vira correção de quantidade');

-- Travas
select tests.fails($$select public.register_stock(tests.t24('p'), 'purchase', 5, 1)$$, 'entrada manual não vale', 'está com o fornecedor');
select tests.fails($$select public.register_stock(tests.t24('p'), 'count', 5)$$, 'nem contagem', 'está com o fornecedor');
select tests.fails($$select public.set_product_cost(tests.t24('p'), 1)$$, 'custo vem do lote', 'preço pedido no lote');
select tests.fails($$update public.products set lot_id = null where id = tests.t24('p')$$, 'vínculo não muda', 'vínculo');
select tests.fails($$update public.products set unit = 'kg' where id = tests.t24('p')$$, 'unidade não muda no produto', 'unidade');
select tests.fails($$insert into public.products (sku, name, slug, base_price, lot_id) select 'T24X', 'x', 't24x', 1, id from public.lots where id <> tests.t24('l') limit 1$$, 'vínculo não se inventa', 'Colocar na loja');
select tests.fails($$select public.save_lot(tests.t24('l'), tests.t18_full('{"title":"T24 Lote","unit":"cx"}'))$$, 'unidade não muda no lote', 'unidade');
update public.products set name = 'T24 Produto novo', base_price = 16 where id = tests.t24('p');
select tests.ok((select base_price = 16 from public.products where id = tests.t24('p')), 'nome e preço continuam livres');
select tests.logout();
select tests.login('cco@libara.test');
select tests.fails($$select public.lot_to_store(tests.t24('l'), '{"name":"T24 Produto","base_price":15}')$$, 'quem não cuida de produto não põe na loja', 'permissão');
select tests.logout();
set role anon;
select tests.fails($$select public.lot_to_store(tests.t24('l'), '{}')$$, 'visitante não chama a função', 'permission denied');
select tests.ok((select count(*) = 1 from public.v_catalog where id = tests.t24('p')), 'visitante vê o produto');
reset role;

-- Lote → loja
select tests.login('coo@libara.test');
select public.save_lot(tests.t24('l'), tests.t18_full('{"title":"T24 Lote","quantity":60,"asking_price":11,"condition":"damaged_box"}'));
select tests.ok((select available_quantity = 60 and cost = 11 and base_price = 16 from public.v_products where id = tests.t24('p')), 'quantidade e custo acompanham o lote; o preço de venda não');
select tests.ok((select cost_price = 11 from public.supplier_products where product_id = tests.t24('p')), 'custo do fornecedor também');
select tests.ok((select specs = '{"Condição":"Embalagem danificada"}' from public.products where id = tests.t24('p')), 'o lojista vê a condição nova');
select tests.ok((select type = 'inventory' and quantity = -40 and note like 'Quantidade corrigida no lote LT-%' from public.stock_movements where product_id = tests.t24('p') order by id desc limit 1), 'a correção fica no histórico do estoque');
select tests.logout();

-- Loja → lote
select tests.login('t16a@x.test');
select public.set_cart_item(tests.t24('p'), 50);
insert into t24 select 'o', public.place_order((public.my_cart() ->> 'total')::numeric, true);
select tests.logout();
select tests.login('coo@libara.test');
select tests.fails($$select public.save_lot(tests.t24('l'), tests.t18_full('{"title":"T24 Lote","quantity":49}'))$$, 'não baixa do que já foi pedido', 'Há 50');
select tests.fails($$select public.set_lot_status(tests.t24('l'), 'published', 'closed', 'Vendeu fora')$$, 'não encerra com pedido aberto', 'pedidos da loja');
select tests.fails($$select public.set_lot_status(tests.t24('l'), 'published', 'reserved', 'Loja Z')$$, 'nem reserva para outra loja', 'pedidos da loja');
select tests.logout();
select tests.login('admin@libara.test');
select public.confirm_order(tests.t24('o'), 'pix', jsonb_build_array(jsonb_build_object('amount', (select total from public.orders where id = tests.t24('o')), 'due_date', public.today_br())));
select tests.ok((select unit_cost = 11 from public.order_item_costs c join public.order_items i on i.id = c.order_item_id where i.order_id = tests.t24('o')), 'o lucro da venda usa o preço pedido no lote');
select public.advance_order(tests.t24('o'), 'confirmed', 'picking');
select public.advance_order(tests.t24('o'), 'picking', 'ready');
select tests.ok((select quantity = 60 from public.lots where id = tests.t24('l')), 'separar ainda não baixa');
select public.advance_order(tests.t24('o'), 'ready', 'delivered');
select tests.ok((select quantity = 10 and status = 'published' and min_order_qty = 10 from public.lots where id = tests.t24('l')), 'entregou: baixa no lote');
select tests.ok((select note = 'Saiu em um pedido' and changes = '{"quantity":[60,10]}' from public.lot_events where lot_id = tests.t24('l') order by id desc limit 1), 'e fica no histórico dele');
select tests.logout();
select tests.login('t16a@x.test');
select public.set_cart_item(tests.t24('p'), 10);
insert into t24 select 'o2', public.place_order((public.my_cart() ->> 'total')::numeric, true);
select tests.logout();
select tests.login('admin@libara.test');
select public.confirm_order(tests.t24('o2'), 'pix', jsonb_build_array(jsonb_build_object('amount', (select total from public.orders where id = tests.t24('o2')), 'due_date', public.today_br())));
select public.advance_order(tests.t24('o2'), 'confirmed', 'picking');
select public.advance_order(tests.t24('o2'), 'picking', 'ready');
select public.advance_order(tests.t24('o2'), 'ready', 'delivered');
select tests.ok((select status = 'sold' and quantity = 0 and status_note = 'Tudo vendido pela loja' from public.lots where id = tests.t24('l')), 'acabou: o lote vira vendido');
select tests.ok((select not active and stock_quantity = 0 from public.products where id = tests.t24('p')) and not exists (select 1 from public.v_stock where id = tests.t24('p')), 'e sai da loja e do estoque');
select public.advance_order(tests.t24('o2'), 'delivered', 'ready');
select tests.ok((select status = 'published' and quantity = 10 from public.lots where id = tests.t24('l')) and (select not active and reserved_quantity = 10 from public.products where id = tests.t24('p')), 'envio desfeito: o lote volta, e a loja espera um toque');
select tests.ok((select count(*) = 1 from public.v_stock where id = tests.t24('p')), 'com mercadoria reservada, aparece no estoque');
select public.advance_order(tests.t24('o2'), 'ready', 'delivered');

-- Entrar e sair do ar
insert into t24 select 'l2', tests.t24_lot('{"title":"T24 Lote 2"}');
insert into t24 select 'p2', public.lot_to_store(tests.t24('l2'), '{"name":"T24 Dois","base_price":20}');
select tests.logout();
select tests.login('t16a@x.test');
select public.set_cart_item(tests.t24('p2'), 10);
select tests.logout();
select tests.login('coo@libara.test');
select public.set_lot_status(tests.t24('l2'), 'published', 'approved');
select tests.ok((select not active from public.products where id = tests.t24('p2')), 'lote fora do ar sai da loja');
select tests.fails($$update public.products set active = true where id = tests.t24('p2')$$, 'não reativa por fora do lote', 'não está publicado');
select tests.logout();
select tests.login('t16a@x.test');
select tests.ok((public.my_cart() -> 'items' -> 0 ->> 'problem') = 'Não está mais à venda', 'o carrinho avisa o lojista');
select tests.fails($$select public.place_order(0, true)$$, 'e o pedido não passa', 'à venda');
select tests.logout();
select tests.login('coo@libara.test');
select tests.ok(public.lot_to_store(tests.t24('l2'), '{"name":"T24 Dois B","base_price":21,"min_order_qty":5}') = tests.t24('p2'), 'colocar de novo usa o mesmo produto');
select tests.ok((select active and name = 'T24 Dois B' and base_price = 21 and min_order_qty = 5 and stock_quantity = 100 from public.products where id = tests.t24('p2')), 'com o preço novo e sem dobrar a quantidade');
select tests.logout();
-- O prazo acaba sozinho, sem ninguém tocar no lote.
update public.lots set available_until = public.today_br() - 1 where id = tests.t24('l2');
select tests.login('t16a@x.test');
select tests.ok(not exists (select 1 from public.v_catalog where id = tests.t24('p2')), 'prazo vencido some da vitrine');
select tests.fails($$select public.set_cart_item(tests.t24('p2'), 10)$$, 'e não entra no carrinho', 'à venda');
select tests.logout();
select tests.login('coo@libara.test');
select tests.fails($$select public.lot_to_store(tests.t24('l2'), '{"name":"T24 Dois","base_price":20}')$$, 'nem volta antes de acertar a data', 'já passou');
select public.set_lot_status(tests.t24('l2'), 'published', 'closed', 'Prazo acabou');
select public.set_lot_status(tests.t24('l2'), 'closed', 'draft');
select tests.fails($$select public.delete_lot(tests.t24('l2'))$$, 'lote que já foi para a loja não se apaga', 'não pode ser apagado');
select tests.fails($$select public.lot_to_store(tests.t24('l2'), '{"name":"T24 Dois","base_price":20}')$$, 'rascunho não vai para a loja', 'aprovado ou publicado');
-- Mercadoria por peso
insert into t24 select 'l3', tests.t24_lot('{"title":"T24 Tecido","unit":"m","quantity":12.5,"min_order_qty":0.5}');
insert into t24 select 'p3', public.lot_to_store(tests.t24('l3'), '{"name":"T24 Tecido","base_price":20}');
select tests.ok((select allow_fraction and stock_quantity = 12.5 and min_order_qty = 0.5 from public.products where id = tests.t24('p3')), 'metro e quilo aceitam fração');
select tests.logout();
