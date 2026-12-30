-- =============================================================================
-- LIBARA OS — Regra de revenda. Roda depois de 26_lot_offers.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.settings set value = 'true' where key = 'store_open';
update public.settings set value = '0' where key = 'min_order_amount';
create temp table t27 (k text primary key, id uuid); grant all on t27 to authenticated, anon;
create or replace function tests.t27(k text) returns uuid language sql security definer as $$ select id from t27 where t27.k = $1 $$;
grant execute on function tests.t27(text) to authenticated, anon;
insert into t27 select 'eu', customer_id from public.customer_users u join public.profiles p on p.id = u.user_id where p.email = 't16a@x.test';
update public.customers set status = 'approved' where id = tests.t27('eu');
update public.customer_tiers set min_order_amount = 0;
update public.orders set status = 'cancelled' where customer_id = tests.t27('eu') and status = 'pending';
delete from public.cart_items where cart_id in (select id from public.carts where customer_id = tests.t27('eu'));
delete from public.customer_addresses where customer_id = tests.t27('eu');
delete from public.buyer_profiles where customer_id = tests.t27('eu');
insert into public.customer_addresses (customer_id, recipient, zip_code, street, number, district, city, state, is_default_shipping) values (tests.t27('eu'), 'T27', '95700000', 'Rua A', '1', 'Centro', 'Bento Gonçalves', 'RS', true);
insert into t27 select 'casa', id from public.customer_addresses where customer_id = tests.t27('eu');

-- O texto
create or replace function tests.t27_text(p jsonb) returns text language sql as $$ select public.resale_text(jsonb_populate_record(null::public.lots, '{"blocked_channels":[],"blocked_states":[],"blocked_cities":[]}'::jsonb || p)) $$;
select tests.ok(tests.t27_text('{}') is null, 'sem regra, sem texto');
select tests.ok(tests.t27_text('{"blocked_channels":["site"]}') = 'Não pode ser revendido em site próprio.', 'um canal');
select tests.ok(tests.t27_text('{"blocked_channels":["marketplace","site"]}') = 'Não pode ser revendido em site próprio nem em marketplace (Mercado Livre, Shopee e outros).', 'dois canais, sempre na mesma ordem');
select tests.ok(tests.t27_text('{"blocked_channels":["site","marketplace","social","wholesale"],"blocked_states":["PR"],"blocked_cities":["Caxias do Sul/RS"]}') = 'Só pode ser revendido em loja física. Não pode ser vendido em: PR, Caxias do Sul/RS.', 'só loja física e lugares');

create or replace function tests.t27_total() returns numeric language sql as $$ select (public.my_cart() ->> 'total')::numeric $$;
create or replace function tests.t27_rules() returns text[] language sql as $$ select array_agg(i ->> 'resale_rule') from jsonb_array_elements(public.my_cart() -> 'items') i where i ->> 'resale_rule' is not null $$;
grant execute on all functions in schema tests to authenticated;

-- Quem cadastra
select tests.login('coo@libara.test');
insert into t27 select 'l', tests.t24_lot('{"title":"T27 Lote","quantity":100,"asking_price":10,"min_price":8,"min_order_qty":1,"blocked_channels":["marketplace"],"blocked_cities":["Caxias do Sul/RS"]}');
insert into t27 select 'livre', tests.t24_lot('{"title":"T27 Livre","quantity":100,"asking_price":10,"min_price":8,"min_order_qty":1}');
select tests.ok((select blocked_channels = '{marketplace}' and blocked_states = '{}' and resale_rule like 'Não pode%Caxias do Sul/RS.' from public.v_lots where id = tests.t27('l')), 'lote guarda a regra e mostra o texto');
select tests.ok((select resale_rule is null from public.v_lots where id = tests.t27('livre')), 'lote sem regra');
select tests.fails($$select public.save_lot(null, tests.t18_full('{"title":"T27 X","blocked_channels":["store","site","marketplace","social","wholesale"]}'))$$, 'proibir tudo não faz sentido', 'check');
select tests.fails($$select public.save_lot(null, tests.t18_full('{"title":"T27 X","blocked_channels":["feira"]}'))$$, 'canal que não existe', 'check');
select tests.fails($$select public.save_lot(null, tests.t18_full('{"title":"T27 X","blocked_cities":["Caxias do Sul"]}'))$$, 'cidade sem estado', 'check');
insert into t27 select 'p', public.lot_to_store(tests.t27('l'), '{"name":"T27 Produto","base_price":20,"min_order_qty":1}');
insert into t27 select 'pl', public.lot_to_store(tests.t27('livre'), '{"name":"T27 Livre","base_price":20,"min_order_qty":1}');
select public.save_lot(tests.t27('l'), (select to_jsonb(l) - '{blocked_channels,blocked_states,blocked_cities}'::text[] from public.lots l where id = tests.t27('l')));
select tests.ok((select cardinality(blocked_channels) = 1 and cardinality(blocked_cities) = 1 from public.lots where id = tests.t27('l')), 'salvar sem mandar a regra não apaga a regra');
select tests.logout();

-- Quem vê
select tests.ok(not has_function_privilege('anon', 'public.resale_rules(uuid[],uuid)', 'execute'), 'visitante não vê a regra');
select tests.ok(not has_function_privilege('authenticated', 'public.resale_block(uuid,uuid,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.accept_resale(uuid,text[])', 'execute'), 'funções internas fechadas');
select tests.ok(not has_function_privilege('anon', 'public.place_order(numeric,boolean,uuid,text,text[])', 'execute') and not has_function_privilege('anon', 'public.close_offer(uuid,numeric,numeric,boolean,uuid,text,text[])', 'execute'), 'visitante não faz pedido');
select tests.ok((select count(*) = 2 from pg_proc where proname in ('place_order', 'close_offer')), 'uma versão só de cada função');
select tests.login('t16a@x.test');
select tests.ok((select count(*) = 1 and bool_and(product_id = tests.t27('p') and rule like 'Não pode%' and blocked is null) from public.resale_rules(array[tests.t27('p'), tests.t27('pl')])), 'lojista vê a regra só de quem tem');

-- Pedido: precisa aceitar o texto certo
select public.set_cart_item(tests.t27('p'), 5);
select public.set_cart_item(tests.t27('pl'), 1);
select tests.ok(cardinality(tests.t27_rules()) = 1, 'carrinho traz a regra');
select tests.fails($$select public.place_order(tests.t27_total(), false, tests.t27('casa'))$$, 'sem aceite não envia', 'Leia e aceite');
select tests.fails($$select public.place_order(tests.t27_total(), false, tests.t27('casa'), null, array['Outra regra'])$$, 'aceite de outro texto não vale', 'Leia e aceite');
select tests.ok(jsonb_array_length(public.my_cart() -> 'items') = 2, 'recusou e o carrinho continua inteiro');
insert into t27 select 'o', public.place_order(tests.t27_total(), false, tests.t27('casa'), null, tests.t27_rules());
select tests.ok((select resale_accepted_at is not null from public.orders where id = tests.t27('o')), 'pedido guarda quando aceitou');
select tests.ok((select count(resale_rule) = 1 and count(*) = 2 from public.order_items where order_id = tests.t27('o')), 'e a regra só no item que tem');
select public.set_cart_item(tests.t27('pl'), 1);
insert into t27 select 'o2', public.place_order(tests.t27_total(), false, tests.t27('casa'));
select tests.ok((select resale_accepted_at is null from public.orders where id = tests.t27('o2')), 'sem regra, nada a aceitar');

-- Lugar proibido
insert into public.customer_addresses (customer_id, recipient, zip_code, street, number, district, city, state) values (tests.t27('eu'), 'T27', '95010000', 'Rua B', '2', 'Centro', ' caxias do SUL', 'RS');
insert into t27 select 'caxias', id from public.customer_addresses where customer_id = tests.t27('eu') and street = 'Rua B';
select public.set_cart_item(tests.t27('p'), 5);
select tests.fails($$select public.place_order(tests.t27_total(), false, tests.t27('caxias'), null, tests.t27_rules())$$, 'entrega em cidade proibida não passa, com ou sem acento', 'não permite vender em caxias');
select tests.logout();
delete from public.customer_addresses where id = tests.t27('casa');
select tests.login('t16a@x.test');
select tests.ok((select blocked like '%não permite vender em%' from public.resale_rules(array[tests.t27('p')])), 'loja na cidade proibida: a tela avisa');
select tests.ok((select i ->> 'problem' like '%não permite vender%' from jsonb_array_elements(public.my_cart() -> 'items') i), 'o carrinho também');
select tests.fails($$select public.set_cart_item(tests.t27('p'), 6)$$, 'não põe no carrinho', 'não permite vender');
select tests.fails($$select public.make_offer(tests.t27('p'), 5, 12)$$, 'não faz oferta', 'não permite vender');
select tests.fails($$select public.place_order(tests.t27_total(), true, null, null, tests.t27_rules())$$, 'retirar não contorna a regra', 'não permite vender');
select public.set_cart_item(tests.t27('p'), 0);
select tests.logout();
delete from public.customer_addresses where customer_id = tests.t27('eu');
select tests.login('t16a@x.test');
select public.set_cart_item(tests.t27('p'), 5);
select tests.fails($$select public.place_order(tests.t27_total(), true, null, null, tests.t27_rules())$$, 'sem endereço não dá para conferir', 'Cadastre o endereço');
select public.set_cart_item(tests.t27('p'), 0);
insert into public.customer_addresses (customer_id, recipient, zip_code, street, number, district, city, state, is_default_shipping) values (tests.t27('eu'), 'T27', '95700000', 'Rua A', '1', 'Centro', 'Bento Gonçalves', 'RS', true);
select tests.logout();
insert into t27 select 'bento', id from public.customer_addresses where customer_id = tests.t27('eu');

-- Onde a loja vende
insert into public.buyer_profiles (customer_id, channels) values (tests.t27('eu'), '{marketplace}');
select tests.login('t16a@x.test');
select tests.fails($$select public.set_cart_item(tests.t27('p'), 5)$$, 'loja que só vende onde é proibido não compra', 'onde esta loja vende');
select tests.logout();
update public.buyer_profiles set channels = '{marketplace,store}' where customer_id = tests.t27('eu');
select tests.login('t16a@x.test');
select public.set_cart_item(tests.t27('p'), 5);
select tests.ok(true, 'com outro canal pode, desde que aceite a regra');
select public.set_cart_item(tests.t27('p'), 0);

-- Oferta
insert into t27 select 'of', public.make_offer(tests.t27('p'), 10, 15);
select tests.logout();
select tests.login('cco@libara.test');
select public.answer_offer(tests.t27('of'), 'open', 10, 15, 2);
select tests.ok((select blocked is null and rule is not null from public.resale_rules(array[tests.t27('p')], tests.t27('eu'))), 'equipe vê a regra do produto');
select tests.logout();
select tests.login('t16a@x.test');
select tests.fails($$select public.close_offer(tests.t27('of'), 10, 15, false, tests.t27('bento'))$$, 'oferta também pede o aceite', 'Leia e aceite');
insert into t27 select 'oo', public.close_offer(tests.t27('of'), 10, 15, false, tests.t27('bento'), null, array(select rule from public.resale_rules(array[tests.t27('p')])));
select tests.ok((select resale_accepted_at is not null from public.orders where id = tests.t27('oo')), 'aceite da oferta gravado');
select tests.logout();

-- Pedido feito pela equipe, por proposta
select tests.login('cco@libara.test');
insert into t27 select 'pr', public.save_proposal(null, jsonb_build_object('customer_id', tests.t27('eu'), 'valid_until', public.today_br() + 7, 'items', jsonb_build_array(jsonb_build_object('product_id', tests.t27('p'), 'quantity', 2, 'unit_price', 18))));
select tests.logout();
update public.proposals set status = 'sent', sent_at = now() where id = tests.t27('pr');
update public.lots set blocked_states = '{RS}' where id = tests.t27('l');
select tests.login('cco@libara.test');
select tests.ok((select blocked like '%Bento Gonçalves/RS' from public.resale_rules(array[tests.t27('p')], tests.t27('eu'))), 'equipe vê que o cliente não pode');
select tests.fails($$select public.create_order(tests.t27('pr'))$$, 'nem a equipe vende onde é proibido', 'não permite vender');
select tests.logout();
update public.lots set blocked_states = '{SC}' where id = tests.t27('l');
select tests.login('cco@libara.test');
insert into t27 select 'op', public.create_order(tests.t27('pr'));
select tests.ok((select resale_accepted_at is null from public.orders where id = tests.t27('op')) and (select resale_rule like '%SC%' from public.order_items where order_id = tests.t27('op')), 'pedido da equipe leva a regra, sem fingir aceite');
select tests.ok(exists (select 1 from public.buyer_demand() where channels = '{marketplace,store}' and city = 'Bento Gonçalves' and state = 'RS'), 'procura traz canal e lugar');
select tests.logout();

-- Endereço trocado depois do pedido
select tests.fails($$update public.orders set shipping_address = shipping_address || '{"city":"Joinville","state":"SC"}' where id = tests.t27('op')$$, 'não dá para mandar o pedido a um lugar proibido', 'não permite vender em Joinville/SC');
update public.orders set shipping_address = shipping_address || '{"city":"Canoas"}' where id = tests.t27('op');
select tests.ok((select shipping_address ->> 'city' = 'Canoas' from public.orders where id = tests.t27('op')), 'para um lugar permitido, sim');
update public.orders set shipping_address = shipping_address || '{"city":"Joinville","state":"SC"}' where id = tests.t27('o2');
select tests.ok(true, 'pedido sem regra vai para qualquer lugar');

-- O que o fornecedor conta no site
update public.settings set value = '{"buyer":true,"supplier":true}' where key = 'capture';
select tests.ok(public.public_capture('supplier', '{"company_name":"T27 Fábrica","contact_name":"Ana","phone":"51991000027","products":"Mochilas","quantity":10,"unit":"un","consent":true,"resale_note":" Não vender em Caxias "}', '{}', 't27-visitante') = 'ok', 'formulário com a regra');
insert into t27 select 'sl', id from public.supplier_leads where company_name = 'T27 Fábrica';
select tests.ok((select resale_note = 'Não vender em Caxias' from public.supplier_leads where id = tests.t27('sl')), 'fica no cadastro');
select tests.login('t21-ceo@libara.test');
insert into t27 select 'sll', (public.convert_supplier_lead(tests.t27('sl'), null, 'T27 Fábrica', true) ->> 'lot_id')::uuid;
select tests.ok((select notes like '%segundo a empresa: Não vender em Caxias' and restrictions is null from public.lots where id = tests.t27('sll')), 'vira observação do lote, só para a equipe');
select tests.logout();
