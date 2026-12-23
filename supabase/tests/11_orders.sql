-- =============================================================================
-- LIBARA OS — Fase 4: pedidos, vendas e distribuição. Roda depois de 10_proposals.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.orders set status = 'cancelled';  -- pedido deixado pelo roteiro 01
insert into public.products (sku, name, slug, base_price) values ('T11-A', 'T11 Batom', 't11-a', 100), ('T11-B', 'T11 Creme', 't11-b', 50);
insert into public.customers (customer_type, person_type, document, legal_name, trade_name, contact_name, email, phone, status)
  values ('retailer', 'PJ', '11222333000262', 'T11 Cliente Ltda', 'T11 Loja', 'Bia', 't11@x.test', '11999990012', 'pending');
insert into public.leads (company_name, contact_name, whatsapp) values ('T11 Lead', 'Caio', '11999990013');
insert into public.opportunities (title, lead_id, stage_id) select 'T11 Lead', id, (select id from public.pipeline_stages where code = 'qualified') from public.leads l where company_name = 'T11 Lead'
  and not exists (select 1 from public.opportunities o where o.lead_id = l.id);
create temp table k11 as select (select id from public.products where sku = 'T11-A') as a, (select id from public.products where sku = 'T11-B') as b,
  (select id from public.customers where trade_name = 'T11 Loja') as c, null::uuid as p, null::uuid as o, null::uuid as o2;
grant all on k11 to authenticated;
create or replace function tests.data11(p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('customer_id', c, 'valid_until', public.today_br() + 7, 'payment_terms', '28 dias', 'shipping_amount', 20,
    'items', jsonb_build_array(jsonb_build_object('product_id', a, 'quantity', 10, 'unit_price', 90), jsonb_build_object('product_id', b, 'quantity', 4, 'unit_price', 60))) || p_extra from k11 $$;
create or replace function tests.parcels(p_values numeric[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('amount', v, 'due_date', public.today_br() + (n::int - 1) * 30) order by n) from unnest(p_values) with ordinality x(v, n) $$;
create temp view v11 with (security_invoker = true) as select v.* from public.v_orders v join k11 on v.id = k11.o;
grant select on v11 to authenticated;
grant execute on all functions in schema tests to authenticated;
delete from public.notifications;

select tests.login('admin@libara.test');
select public.register_stock((select a from k11), 'purchase', 6, 40);
select public.register_stock((select b from k11), 'purchase', 50, 20);
select tests.logout();

-- Pedido a partir da proposta
select tests.login('vendas@libara.test');
update k11 set p = public.save_proposal(null, tests.data11());
select tests.fails($$select public.create_order((select p from k11))$$, 'rascunho não vira pedido', 'Envie a proposta');
select public.send_proposal((select p from k11));
update k11 set o = public.create_order(p);
select tests.ok((select status = 'pending' and total = 1160 and subtotal = 1240 and discount_total = 100 and shipping_total = 20 and payment = 'none' and customer_name = 'T11 Loja' and items_count = 2 from v11), 'pedido copia itens, desconto e frete');
select tests.ok(public.create_order((select p from k11)) = (select o from k11), 'toque repetido não cria dois pedidos');
select tests.ok((select status = 'accepted' from public.proposals where id = (select p from k11)), 'gerar pedido marca a proposta como aceita');
select tests.fails($$select public.reopen_proposal((select p from k11))$$, 'proposta com pedido não reabre', 'já virou pedido');
select tests.ok((select missing_count = 1 from v11), 'avisa que falta mercadoria de um produto');
select tests.logout();
select tests.ok((select reserved_quantity = 6 from public.products where sku = 'T11-A') and (select reserved_quantity = 4 from public.products where sku = 'T11-B'), 'reserva o que há em estoque');
select tests.ok((select not s.is_won from public.opportunities x join public.pipeline_stages s on s.id = x.stage_id where x.customer_id = (select c from k11)), 'pedido ainda não é venda');
select tests.login('vendas@libara.test');
select tests.ok((select (public.dashboard_sales() #>> '{sales,now}')::int = 0), 'pedido sem confirmação não entra no faturamento');

-- Confirmação
select tests.fails($$select public.confirm_order((select o from k11), 'pix', tests.parcels('{1160}'))$$, 'cadastro sem aprovação não fecha venda', 'não foi aprovado');
select tests.logout();
update public.customers set status = 'approved' where id = (select c from k11);
select tests.login('estoque@libara.test');
select tests.fails($$select public.confirm_order((select o from k11), 'pix', tests.parcels('{1160}'))$$, 'estoque não confirma venda', 'permissão');
select tests.logout();
select tests.login('vendas@libara.test');
select tests.fails($$select public.confirm_order((select o from k11), 'boleto', tests.parcels('{500,500}'))$$, 'parcelas precisam fechar o total', 'somam R$ 1.000,00');
select tests.fails($$select public.confirm_order((select o from k11), 'boleto', '[]')$$, 'venda sem parcela', '1 a 24');
select tests.fails($$select public.advance_order((select o from k11), 'pending', 'confirmed')$$, 'vendedor não movimenta a entrega', 'permissão');
select public.confirm_order((select o from k11), 'boleto', tests.parcels('{580,580}'));
select tests.ok((select status = 'confirmed' and confirmed_at is not null and payment = 'open' and open_total = 1160 and next_due = public.today_br() from v11), 'venda confirmada, com duas parcelas');
select tests.fails($$select public.confirm_order((select o from k11), 'pix', tests.parcels('{1160}'))$$, 'não confirma duas vezes', 'aguardando confirmação');
select tests.ok((select s.is_won and x.order_id = (select o from k11) from public.opportunities x join public.pipeline_stages s on s.id = x.stage_id where x.customer_id = (select c from k11)), 'funil vai para Venda fechada');
select tests.fails($$update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'negotiating') where order_id = (select o from k11)$$, 'venda com pedido não volta no funil', 'Cancele o pedido');
select tests.ok((select (d #>> '{revenue,now}')::numeric = 1160 and (d #>> '{sales,now}')::int = 1 and d ->> 'profit' is null and (d #>> '{products,0,name}') = 'T11 Batom'
  and (d #>> '{top_customers,0,value}')::numeric = 1160 from public.dashboard_sales() d), 'faturamento no Dashboard; vendedor não vê lucro');
select tests.ok((select sum((x ->> 'revenue')::numeric) = 1160 from jsonb_array_elements(public.dashboard_sales('12m') -> 'series') x), 'série por mês soma o faturamento');
select tests.ok((select count(*) = 0 from public.order_item_costs), 'vendedor não vê custo');
select tests.fails($$update public.orders set total = 1$$, 'ninguém altera pedido por fora', 'permission denied');
select tests.fails($$select public.receive_payment((select id from public.receivables where order_id = (select o from k11) limit 1), 10)$$, 'vendedor não registra pagamento', 'permissão');
select tests.fails($$select public.cancel_order((select o from k11), 'x')$$, 'vendedor não cancela venda confirmada', 'permissão');
select tests.logout();
select tests.ok(exists (select 1 from public.notifications where type = 'order.confirmed'), 'estoque é avisado para separar');

-- Pagamento, separado da entrega
select tests.login('admin@libara.test');
select tests.ok((select (public.dashboard_sales() ->> 'profit')::numeric = 1140 - 10 * 40 - 4 * 20), 'lucro bruto com o custo do dia da venda');
select public.receive_payment((select id from public.receivables where order_id = (select o from k11) and installment = 1), 500);
select tests.ok((select paid_total = 500 and open_total = 660 and payment = 'open' from v11), 'recebimento parcial');
select tests.fails($$select public.receive_payment((select id from public.receivables where order_id = (select o from k11) and installment = 1), 81)$$, 'não recebe mais que a parcela', 'Faltam só R$ 80,00');
select tests.fails($$select public.receive_payment((select id from public.receivables where order_id = (select o from k11) and installment = 1), 80, public.today_br() + 1)$$, 'recebimento no futuro', 'futura');
select public.receive_payment((select id from public.receivables where order_id = (select o from k11) and installment = 1), 80);
select public.receive_payment((select id from public.receivables where order_id = (select o from k11) and installment = 2), 580);
select tests.ok((select payment = 'paid' from v11) and (select paid_at is not null from public.orders where id = (select o from k11)), 'pedido quitado');
select public.undo_payment((select id from public.receivables where order_id = (select o from k11) and installment = 2));
select tests.ok((select payment = 'open' and open_total = 580 from v11), 'pagamento desfeito');
select tests.logout();
update public.receivables set due_date = public.today_br() - 1 where order_id = (select o from k11) and installment = 2;
select tests.login('estoque@libara.test');
select tests.ok((select payment = 'overdue' and overdue_total = 580 and customer_name = 'T11 Loja' from v11), 'parcela vencida; o estoque vê o nome do cliente');

-- Distribuição
select public.advance_order((select o from k11), 'confirmed', 'picking');
select tests.fails($$select public.advance_order((select o from k11), 'picking', 'ready')$$, 'sem mercadoria não fecha a separação', 'Falta mercadoria de 1 produto');
select tests.fails($$select public.release_reservation((select id from public.stock_reservations where order_id = (select o from k11) limit 1))$$, 'reserva de pedido não se solta por fora', 'cancele o pedido');
select public.register_stock((select a from k11), 'purchase', 10, 50);
select tests.ok(public.reserve_order((select o from k11)) = 0, 'chegou mercadoria: reserva o que faltava');
select tests.ok((select missing_count = 0 from v11), 'nada mais falta');
select public.advance_order((select o from k11), 'picking', 'ready');
select public.advance_order((select o from k11), 'picking', 'ready');
select tests.fails($$select public.advance_order((select o from k11), 'picking', 'shipped')$$, 'tela desatualizada não anda duas etapas', 'já mudou de etapa');
select tests.fails($$select public.advance_order((select o from k11), 'ready', 'shipped')$$, 'envio exige endereço', 'endereço');
select tests.fails($$select public.set_order_delivery((select o from k11), false, '{"street":"Rua A"}')$$, 'endereço pela metade', 'completo');
select public.set_order_delivery((select o from k11), false, '{"recipient":"Bia","zip_code":"01001000","street":"Praça da Sé","number":"1","district":"Sé","city":"São Paulo","state":"SP"}');
select public.advance_order((select o from k11), 'ready', 'shipped', 'Transportadora X', 'BR123');
select tests.ok((select status = 'shipped' and tracking_code = 'BR123' and shipped_at is not null from v11), 'enviado com rastreio');
select tests.ok((select stock_quantity = 6 and reserved_quantity = 0 from public.products where sku = 'T11-A') and (select stock_quantity = 46 and reserved_quantity = 0 from public.products where sku = 'T11-B'), 'o envio baixa o estoque');
select public.advance_order((select o from k11), 'shipped', 'ready');
select tests.ok((select stock_quantity = 16 and reserved_quantity = 10 from public.products where sku = 'T11-A') and (select shipped_at is null from v11), 'envio desfeito devolve e reserva de novo');
select public.advance_order((select o from k11), 'ready', 'shipped');
select tests.ok((select stock_quantity = 6 from public.products where sku = 'T11-A'), 'novo envio baixa uma vez só');
select public.advance_order((select o from k11), 'shipped', 'delivered');
select tests.fails($$select public.cancel_order((select o from k11), 'x')$$, 'entregue não se cancela direto', 'ocorrência');
select tests.fails($$select public.open_order_issue((select o from k11), ' ')$$, 'ocorrência sem motivo', 'aconteceu');
select public.open_order_issue((select o from k11), 'Caixa amassada');
select tests.ok((select situation = 'issue' and issue_reason = 'Caixa amassada' from v11), 'com ocorrência');
select tests.fails($$select public.advance_order((select o from k11), 'delivered', 'shipped')$$, 'ocorrência trava a etapa', 'Resolva a ocorrência');
select public.resolve_order_issue((select o from k11), 'Cliente aceitou assim');
select tests.ok((select situation = 'delivered' from v11), 'ocorrência resolvida');
select public.open_order_issue((select o from k11), 'Recusou a entrega');
select public.resolve_order_issue((select o from k11), 'Voltou tudo', true);
select tests.ok((select status = 'cancelled' and payment = 'none' and cancel_reason like 'Mercadoria devolvida%' and paid_total = 580 from v11), 'devolução cancela a venda e guarda o que foi pago');
select tests.logout();
select tests.ok((select stock_quantity = 16 from public.products where sku = 'T11-A') and (select count(*) = 1 from public.receivables where order_id = (select o from k11) and status = 'cancelled'), 'mercadoria volta ao estoque; parcela em aberto é cancelada');
select tests.ok((select not s.is_won and x.order_id is null from public.opportunities x join public.pipeline_stages s on s.id = x.stage_id where x.customer_id = (select c from k11)), 'negociação reabre no funil');
select tests.login('admin@libara.test');
select tests.ok((select (public.dashboard_sales() #>> '{revenue,now}')::numeric = 0), 'venda cancelada sai do faturamento');

-- Retirada e cancelamento antes do envio
update k11 set o2 = o;
update k11 set o = public.create_order(p);
select tests.ok((select o <> o2 from k11) and (select missing_count = 0 and shipping_address ->> 'city' = 'São Paulo' from v11), 'depois do cancelamento, novo pedido com o endereço já salvo');
select public.confirm_order((select o from k11), 'cash', tests.parcels('{1160}'));
select public.set_order_delivery((select o from k11), true);
select tests.fails($$select public.advance_order((select o from k11), 'confirmed', 'ready')$$, 'não pula a separação', 'Transição');
select public.advance_order((select o from k11), 'confirmed', 'picking');
select public.advance_order((select o from k11), 'picking', 'ready');
select public.advance_order((select o from k11), 'ready', 'delivered');
select tests.ok((select status = 'delivered' and shipped_at is not null from v11), 'retirada: pronto → entregue');
select public.advance_order((select o from k11), 'delivered', 'ready');
select tests.ok((select status = 'ready' from v11), 'retirada desfeita');
select tests.fails($$select public.cancel_order((select o from k11), '')$$, 'cancelar exige motivo', 'motivo');
select public.cancel_order((select o from k11), 'Desistiu');
select tests.logout();
select tests.ok((select reserved_quantity = 0 and stock_quantity = 16 from public.products where sku = 'T11-A'), 'cancelar solta as reservas');
select tests.ok((select (s ->> 'total')::int >= 2 and (s #>> '{stages,cancelled}')::int = 3 from public.orders_summary() s), 'resumo por etapa');

-- Lead sem cadastro e acessos
select tests.login('vendas@libara.test');
update k11 set p = public.save_proposal(null, tests.data11() || jsonb_build_object('customer_id', '', 'opportunity_id', (select x.id from public.opportunities x join public.leads l on l.id = x.lead_id where l.company_name = 'T11 Lead')));
select public.send_proposal((select p from k11));
select tests.fails($$select public.create_order((select p from k11))$$, 'lead precisa virar cliente', 'Transforme o lead');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) = 0 from public.v_orders where customer_name = 'T11 Loja') and (select count(*) = 0 from public.order_notes), 'lojista não vê pedido de outro nem anotações');
select tests.fails($$select public.create_order((select p from k11))$$, 'nem gera pedido', 'permissão');
select tests.logout();
