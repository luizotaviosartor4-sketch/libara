-- =============================================================================
-- LIBARA OS — Oferta no lote. Roda depois de 25_contact_side.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.settings set value = 'true' where key = 'store_open';
update public.settings set value = '0' where key = 'min_order_amount';
update public.customers set status = 'approved' where id in (select customer_id from public.customer_users u join public.profiles p on p.id = u.user_id where p.email = 't16a@x.test');
create temp table t26 (k text primary key, id uuid); grant all on t26 to authenticated, anon;
create or replace function tests.t26(k text) returns uuid language sql security definer as $$ select id from t26 where t26.k = $1 $$;
grant execute on function tests.t26(text) to authenticated, anon;

select tests.login('coo@libara.test');
insert into t26 select 'l', tests.t24_lot('{"title":"T26 Lote","quantity":100,"asking_price":10,"min_price":8,"min_order_qty":10}');
insert into t26 select 'p', public.lot_to_store(tests.t26('l'), '{"name":"T26 Produto","base_price":20,"min_order_qty":10}');
select tests.ok((select accepts_offers from public.v_catalog where id = tests.t26('p')), 'produto de lote recebe ofertas por padrão');
select public.lot_to_store(tests.t26('l'), '{"name":"T26 Produto","base_price":20,"min_order_qty":10,"accepts_offers":false}');
select tests.ok((select not accepts_offers from public.v_catalog where id = tests.t26('p')), 'dá para desligar');
select tests.fails($$select public.make_offer(tests.t26('p'), 20, 15)$$, 'equipe não faz oferta', 'aprovado');
select tests.logout();

-- Lojista: o que não passa
select tests.login('t16a@x.test');
select tests.fails($$select public.make_offer(tests.t26('p'), 20, 15)$$, 'desligado não recebe', 'não recebe ofertas');
select tests.logout();
select tests.login('coo@libara.test');
select public.lot_to_store(tests.t26('l'), '{"name":"T26 Produto","base_price":20,"min_order_qty":10,"accepts_offers":true}');
select tests.logout();
insert into t26 select 'comum', id from public.products where lot_id is null and active and base_price > 1 limit 1;
select tests.login('t16a@x.test');
insert into t26 select 'eu', public.current_customer_id();
select tests.fails($$select public.make_offer(tests.t26('comum'), 20, 1)$$, 'produto que não é de lote não recebe', 'não recebe ofertas');
select tests.fails($$select public.make_offer(tests.t26('p'), 0, 15)$$, 'sem quantidade', 'quantidade');
select tests.fails($$select public.make_offer(tests.t26('p'), 20, 0)$$, 'sem preço', 'paga por unidade');
select tests.fails($$select public.make_offer(tests.t26('p'), 5, 15)$$, 'abaixo da compra mínima', 'Compra mínima');
select tests.fails($$select public.make_offer(tests.t26('p'), 101, 15)$$, 'mais do que há', 'Só temos');
select tests.fails($$select public.make_offer(tests.t26('p'), 20, 20)$$, 'oferta igual ao preço não é oferta', 'Na loja já sai');
select tests.fails($$insert into public.lot_offers (customer_id, product_id, product_name, unit, list_price, quantity, unit_price) values (tests.t26('eu'), tests.t26('p'), 'x', 'un', 1, 1, 1)$$, 'não grava direto', 'permission denied');
select tests.logout();
update public.settings set value = '500' where key = 'min_order_amount';
update public.customer_tiers set min_order_amount = 500 where id = (select tier_id from public.customers where id = tests.t26('eu'));
select tests.login('t16a@x.test');
select tests.fails($$select public.make_offer(tests.t26('p'), 20, 15)$$, 'respeita o pedido mínimo', 'pedido mínimo');
select tests.logout();
update public.settings set value = '0' where key = 'min_order_amount';
update public.customer_tiers set min_order_amount = 0 where id = (select tier_id from public.customers where id = tests.t26('eu'));

-- Lojista: faz a oferta
select tests.login('t16a@x.test');
insert into t26 select 'o1', public.make_offer(tests.t26('p'), 20, 9.5, ' Pago no Pix ');
select tests.ok((select situation = 'open' and total = 190 and note = 'Pago no Pix' and list_price > 9.5 and product_name = 'T26 Produto' from public.v_lot_offers where id = tests.t26('o1')), 'oferta gravada com o preço da loja na hora');
select tests.ok((select cost is null and supplier_min is null and lot_number is null and available is null from public.v_lot_offers where id = tests.t26('o1')), 'lojista não vê custo, mínimo nem lote');
select tests.fails($$select public.make_offer(tests.t26('p'), 30, 9)$$, 'uma oferta por vez no produto', 'esperando resposta');
select tests.fails($$select public.close_offer(tests.t26('o1'), 20, 9.5, true)$$, 'não fecha antes da resposta', 'ainda não respondeu');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 9.5, 2)$$, 'lojista não responde a si mesmo', 'permissão');
select tests.fails($$select public.refuse_offer(tests.t26('o1'), 'open')$$, 'nem recusa', 'permissão');
select tests.logout();
select tests.ok(exists (select 1 from public.notifications n join public.profiles p on p.id = n.user_id where n.type = 'offer.new' and p.kind = 'staff' and n.link like '%' || tests.t26('o1')), 'avisa quem vende');
select tests.ok(not exists (select 1 from public.notifications n join public.profiles p on p.id = n.user_id where n.type = 'offer.new' and p.kind = 'customer'), 'e só a equipe');
select tests.ok(not exists (select 1 from public.stock_reservations where product_id = tests.t26('p')), 'oferta não segura estoque');

-- Outra empresa e visitante
insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 't26b@x.test', '{}') on conflict do nothing;
select tests.login('t26b@x.test');
select tests.ok((select count(*) = 0 from public.v_lot_offers), 'outra pessoa não vê a oferta');
select tests.fails($$select public.withdraw_offer(tests.t26('o1'))$$, 'nem mexe', 'não encontrada');
select tests.logout();
set role anon;
select tests.fails($$select * from public.v_lot_offers$$, 'visitante não lê', 'permission denied');
select tests.fails($$select public.make_offer(tests.t26('p'), 20, 9)$$, 'visitante não oferta', 'permission denied');
reset role;

-- Equipe
select tests.login('coo@libara.test');
select tests.ok((select count(*) = 0 from public.v_lot_offers), 'quem não vende não vê ofertas');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 9.5, 2)$$, 'nem responde', 'permissão');
select tests.logout();
update public.profiles set staff_role = 'closer' where email = 'cco@libara.test';
select tests.login('cco@libara.test');
select tests.ok((select cost = 10 and supplier_min = 8 and available = 100 and lot_id = tests.t26('l') from public.v_lot_offers where id = tests.t26('o1')), 'quem vende vê custo, mínimo do fornecedor e saldo');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 9.5, 2)$$, 'closer não vende abaixo do que o fornecedor pede', 'Abaixo do que o fornecedor pede');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 25, 2)$$, 'resposta acima do preço da loja não faz sentido', 'já compra por');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 200, 12, 2)$$, 'nem mais do que há', 'Só temos');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 12, 0)$$, 'prazo obrigatório', 'prazo');
select tests.logout();
update public.settings set value = value || '{"max_discount": 10}' where key = 'proposals';
select tests.login('cco@libara.test');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 12, 2)$$, 'limite de desconto da empresa vale aqui', 'limite');
select tests.logout();
update public.settings set value = value || '{"max_discount": null}' where key = 'proposals';
select tests.login('cco@libara.test');
select public.answer_offer(tests.t26('o1'), 'open', 30, 12, 2, 'Levando 30');
select tests.ok((select situation = 'counter' and answer_total = 360 and expires_at > now() + interval '47 hours' from public.v_lot_offers where id = tests.t26('o1')), 'valor diferente é contraproposta, com prazo');
select tests.fails($$select public.answer_offer(tests.t26('o1'), 'open', 20, 11, 2)$$, 'segunda pessoa não responde por cima', 'Outra pessoa');
select tests.fails($$select public.refuse_offer(tests.t26('o1'), 'open')$$, 'nem recusa por cima', 'Outra pessoa');
select public.answer_offer(tests.t26('o1'), 'answered', 30, 11.5, 2);
select tests.ok((select answer_price = 11.5 and answer_note is null from public.v_lot_offers where id = tests.t26('o1')), 'dá para corrigir a resposta antes de fechar');
select tests.logout();

-- Lojista fecha
select tests.login('t16a@x.test');
select tests.fails($$select public.close_offer(tests.t26('o1'), 30, 12, true)$$, 'não fecha com valor que mudou', 'mudou a resposta');
select tests.fails($$select public.close_offer(tests.t26('o1'), 30, 11.5, false)$$, 'pede o endereço', 'endereço');
insert into t26 select 'ped', public.close_offer(tests.t26('o1'), 30, 11.5, true, null, 'Busco sexta');
select tests.ok((select total = 345 and status = 'pending' and pickup and customer_notes = 'Busco sexta' and discount_total = subtotal - 345 from public.orders where id = tests.t26('ped')), 'vira pedido com o preço combinado');
select tests.ok((select count(*) = 1 and bool_and(quantity = 30 and unit_price = 11.5 and applied_rule = 'Oferta aceita') from public.order_items where order_id = tests.t26('ped')), 'item com a marca da oferta');
select tests.ok((select situation = 'closed' and order_id = tests.t26('ped') from public.v_lot_offers where id = tests.t26('o1')), 'oferta encerrada e ligada ao pedido');
select tests.fails($$select public.close_offer(tests.t26('o1'), 30, 11.5, true)$$, 'dois toques não geram dois pedidos', 'já virou pedido');
select tests.fails($$select public.withdraw_offer(tests.t26('o1'))$$, 'não cancela depois de fechada', 'encerrada');
select tests.logout();
select tests.ok((select sum(quantity) = 30 from public.stock_reservations where order_id = tests.t26('ped') and status = 'active'), 'estoque reservado no pedido');

-- Aceita igual, prazo vencido, recusa e nova oferta
select tests.login('t16a@x.test');
insert into t26 select 'o2', public.make_offer(tests.t26('p'), 20, 9);
select tests.logout();
update public.profiles set staff_role = 'cco' where email = 'cco@libara.test';
select tests.login('cco@libara.test');
select public.answer_offer(tests.t26('o2'), 'open', 20, 9, 1);
select tests.ok((select situation = 'accepted' from public.v_lot_offers where id = tests.t26('o2')), 'quem cuida de preço pode vender abaixo; igual à oferta é aceita');
select tests.logout();
update public.lot_offers set expires_at = now() - interval '1 minute' where id = tests.t26('o2');
select tests.login('t16a@x.test');
select tests.ok((select situation = 'expired' from public.v_lot_offers where id = tests.t26('o2')), 'passou do prazo: vencida');
select tests.fails($$select public.close_offer(tests.t26('o2'), 20, 9, true)$$, 'vencida não vira pedido', 'prazo');
insert into t26 select 'o3', public.make_offer(tests.t26('p'), 20, 10.5);
select tests.ok((select status = 'expired' from public.lot_offers where id = tests.t26('o2')), 'a nova entra no lugar da vencida');
select tests.logout();
select tests.login('cco@libara.test');
select public.refuse_offer(tests.t26('o3'), 'open', 'Precisa ser acima de 11');
select tests.ok((select situation = 'refused' and answer_note = 'Precisa ser acima de 11' from public.v_lot_offers where id = tests.t26('o3')), 'recusa com recado');
select tests.logout();
select tests.login('t16a@x.test');
insert into t26 select 'o4', public.make_offer(tests.t26('p'), 70, 12);
select public.withdraw_offer(tests.t26('o4')); select public.withdraw_offer(tests.t26('o4'));
select tests.ok((select situation = 'withdrawn' from public.v_lot_offers where id = tests.t26('o4')), 'lojista desiste');
insert into t26 select 'o5', public.make_offer(tests.t26('p'), 70, 12);
select public.withdraw_offer(tests.t26('o5'));
select tests.fails($$select public.make_offer(tests.t26('p'), 70, 12)$$, 'limite de ofertas por dia', '5 ofertas');
select tests.logout();

-- O estoque acabou, a loja fechou ou o preço caiu entre a resposta e o fechamento
update public.lot_offers set created_at = now() - interval '2 days' where product_id = tests.t26('p');
select tests.login('t16a@x.test');
insert into t26 select 'o6', public.make_offer(tests.t26('p'), 70, 12);
select tests.logout();
select tests.login('cco@libara.test');
select public.answer_offer(tests.t26('o6'), 'open', 70, 12, 2);
select tests.logout();
update public.settings set value = 'false' where key = 'store_open';
select tests.login('t16a@x.test');
select tests.fails($$select public.close_offer(tests.t26('o6'), 70, 12, true)$$, 'loja fechada não vende', 'fechada');
select tests.logout();
update public.settings set value = 'true' where key = 'store_open';
select tests.login('coo@libara.test');
select public.lot_to_store(tests.t26('l'), '{"name":"T26 Produto","base_price":11,"min_order_qty":10}');
select tests.ok((select accepts_offers from public.products where id = tests.t26('p')), 'mudar o preço não mexe na escolha das ofertas');
select tests.logout();
select tests.login('t16a@x.test');
select tests.fails($$select public.close_offer(tests.t26('o6'), 70, 12, true)$$, 'se a loja ficou mais barata, avisa', 'mais barato');
select tests.logout();
select tests.login('coo@libara.test');
select public.lot_to_store(tests.t26('l'), '{"name":"T26 Produto","base_price":20,"min_order_qty":10}');
select public.save_lot(tests.t26('l'), tests.t18_full('{"title":"T26 Lote","quantity":90,"asking_price":10,"min_price":8,"min_order_qty":10}'));
select tests.logout();
select tests.login('t16a@x.test');
select tests.fails($$select public.close_offer(tests.t26('o6'), 70, 12, true)$$, 'sem saldo não fecha', 'Só temos');
select public.withdraw_offer(tests.t26('o6'));
select tests.logout();
select tests.ok((select count(*) > 0 from public.notifications where type = 'offer.withdrawn' and link like '%' || tests.t26('o6')), 'a equipe sabe que a resposta não foi aceita');
select tests.ok((select count(*) >= 8 from public.audit_logs where entity = 'lot_offers'), 'tudo fica na auditoria');
