-- =============================================================================
-- LIBARA OS — Fase 3, parte 3: estoque. Roda depois de 08_products.sql.
-- =============================================================================
\set QUIET on
insert into public.suppliers (legal_name) values ('T9 Forn');
delete from public.notifications;
select tests.login('coo@libara.test');
create temp table t9 as select public.save_product(null, '{"name":"T9 Produto","base_price":100,"cost":70,"unit":"un","min_stock":5}') as id;
create temp view p9 as select v.* from public.v_stock v join t9 using (id);
create temp view last9 as select m.* from public.stock_movements m join t9 on t9.id = m.product_id order by m.id desc limit 1;

select tests.ok((select situation = 'out' and stock_value = 0 and idle_since is null from p9), 'produto novo aparece sem estoque');
select tests.ok(public.register_stock((select id from t9), 'purchase', 10, 50, null, 'NF 123', (select id from public.suppliers where legal_name = 'T9 Forn'), '00000000-0000-0000-0000-0000000000a1') = 10, 'compra devolve o saldo novo');
select tests.ok(public.register_stock((select id from t9), 'purchase', 10, 50, null, null, null, '00000000-0000-0000-0000-0000000000a1') = 10
  and (select count(*) from public.stock_movements m join t9 on t9.id = m.product_id) = 1, 'envio repetido não lança duas vezes');
select tests.ok((select cost = 50 and stock_value = 500 and situation = 'ok' and idle_since is not null from p9), 'custo, valor e situação');
select tests.ok((select created_by = auth.uid() and supplier_id is not null and note = 'NF 123' from last9), 'autor, fornecedor e observação guardados');
select tests.fails($$select public.register_stock((select id from t9), 'purchase', 5)$$, 'compra exige custo', 'quanto custou');
select tests.fails($$select public.register_stock((select id from t9), 'out', 5)$$, 'saída exige motivo', 'motivo');
select tests.fails($$select public.register_stock((select id from t9), 'out', -5, null, 'loss')$$, 'quantidade negativa é recusada', 'quantidade');
select tests.fails($$select public.register_stock((select id from t9), 'sale', 5)$$, 'venda não é lançamento manual', 'inválido');
select tests.fails($$select public.register_stock((select id from t9), 'out', 11, null, 'loss')$$, 'saída maior que o saldo', 'só há 10');
select tests.fails($$insert into public.stock_movements (product_id, type, quantity) select id, 'adjustment_in', 5 from t9$$, 'ninguém grava movimentação por fora', 'permission denied');
select tests.fails($$update public.products set reserved_quantity = 3 where id = (select id from t9)$$, 'reserva não se altera por fora', 'movimentação de estoque');

-- Desfazer
select public.register_stock((select id from t9), 'purchase', 10, 5000);
select tests.ok((select cost = 2525 from p9), 'custo digitado errado distorce a média');
select tests.fails($$select public.undo_stock_movement((select min(m.id) from public.stock_movements m join t9 on t9.id = m.product_id))$$, 'só o último lançamento se desfaz', 'Só o último');
select tests.ok(public.undo_stock_movement((select id from last9)) = 10, 'desfazer devolve o saldo');
select tests.ok((select cost = 50 and cost_from_purchases and stock_quantity = 10 from p9), 'e o custo');
select tests.fails($$select public.undo_stock_movement((select id from last9))$$, 'o que desfaz não se desfaz', 'não pode ser desfeito');

-- Contagem
select tests.ok(public.register_stock((select id from t9), 'count', 10) = 10 and (select type = 'inventory' and reversal_of is not null from last9), 'contagem igual não cria lançamento');
select public.register_stock((select id from t9), 'count', 12);
select tests.ok((select quantity = 2 and balance_after = 12 from last9), 'contagem lança só a diferença');
select tests.fails($$select public.register_stock((select id from t9), 'count', 1.5)$$, 'contagem não aceita fração', 'fracionada');

-- Reservas
create temp table r9 as select public.reserve_stock((select id from t9), 8, null, 'Loja da Ana', current_date + 3) as id;
select tests.ok((select reserved_quantity = 8 and available_quantity = 4 and situation = 'low' from p9), 'reserva reduz o disponível');
select tests.fails($$select public.reserve_stock((select id from t9), 5)$$, 'não reserva mais do que há', 'Só há 4');
select tests.fails($$select public.register_stock((select id from t9), 'out', 5, null, 'loss')$$, 'saída não consome o reservado', 'reservado');
select tests.ok(public.register_stock((select id from t9), 'out', 1, null, 'sample') = 11, 'saída dentro do disponível');
select public.release_reservation((select id from r9));
select tests.ok((select reserved_quantity = 0 and available_quantity = 11 from p9) and (select status = 'released' and closed_by = auth.uid() from public.stock_reservations join r9 using (id)), 'liberar devolve o disponível');
select tests.fails($$select public.release_reservation((select id from r9))$$, 'reserva encerrada não se libera de novo', 'encerrada');
select tests.fails($$insert into public.stock_reservations (product_id, quantity) select id, 1 from t9$$, 'reserva não se grava por fora', 'permission denied');
select public.register_stock((select id from t9), 'out', 11, null, 'loss');
select tests.ok((select situation = 'out' and idle_since is null from p9), 'estoque zerado');
select tests.logout();
select tests.ok((select count(*) from public.notifications n join public.profiles p on p.id = n.user_id where p.email = 'coo@libara.test' and title = 'Estoque baixo: T9 Produto') = 1
  and (select count(*) from public.notifications n join public.profiles p on p.id = n.user_id where p.email = 'coo@libara.test' and title = 'Acabou o estoque: T9 Produto') = 1, 'avisa uma vez ao ficar baixo e outra ao acabar');
select tests.ok((select count(*) from public.notifications n join public.profiles p on p.id = n.user_id where title like '%T9 Produto' and not public.has_permission_for(p.id, 'inventory.read')) = 0, 'só avisa quem acompanha estoque');

-- Mercadoria parada (datas antigas só o próprio banco consegue gravar)
create temp table i9 as select id, name from public.products where false;
grant all on i9 to authenticated;
with x as (insert into public.products (sku, name, slug, base_price) values ('T9-A', 'T9 Parado', 't9-a', 1), ('T9-B', 'T9 Vendeu', 't9-b', 1), ('T9-C', 'T9 Repôs', 't9-c', 1) returning id, name) insert into i9 select * from x;
insert into public.stock_movements (product_id, type, quantity, unit_cost, created_at) select id, 'purchase_in', 10, 2, now() - interval '100 days' from i9;
insert into public.stock_movements (product_id, type, quantity, created_at) select id, 'adjustment_out', -1, now() - interval '10 days' from i9 where name = 'T9 Vendeu';
insert into public.stock_movements (product_id, type, quantity, created_at) select id, 'adjustment_out', -10, now() - interval '90 days' from i9 where name = 'T9 Repôs';
insert into public.stock_movements (product_id, type, quantity, unit_cost, created_at) select id, 'purchase_in', 5, 2, now() - interval '3 days' from i9 where name = 'T9 Repôs';
insert into public.stock_movements (product_id, type, quantity, unit_cost, created_at) select id, 'purchase_in', 5, 2, now() - interval '1 day' from i9 where name = 'T9 Parado';
select tests.login('cco@libara.test');
select tests.ok((select string_agg(name, ',') from public.v_stock where name like 'T9 %' and idle_since < now() - interval '60 days') = 'T9 Parado', 'parado é o que não sai; reposição recente não esconde nem acusa');
select tests.ok((select (public.stock_summary(60) ->> 'idle')::int >= 1 and (public.stock_summary(60) ->> 'value')::numeric = (select sum(stock_value) from public.v_stock)), 'resumo confere com a lista');
create temp table rc9 as select public.reserve_stock((select id from i9 where name = 'T9 Parado'), 2) as id;
select tests.ok((select created_by = auth.uid() from public.stock_reservations join rc9 using (id)), 'CCO reserva para um cliente');
select tests.fails($$select public.register_stock((select id from t9), 'purchase', 1, 1)$$, 'CCO não lança entrada', 'permissão');
select tests.fails($$select public.undo_stock_movement(1)$$, 'CCO não desfaz lançamento', 'permissão');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.v_stock) = 0 and (select count(*) from public.stock_reservations) = 0 and (select count(*) from public.stock_movements) = 0, 'lojista não vê estoque interno');
select tests.fails($$select public.reserve_stock((select id from i9 limit 1), 1)$$, 'lojista não reserva', 'permissão');
select tests.logout();
select tests.ok(not has_table_privilege('anon', 'public.v_stock', 'select') and not has_table_privilege('anon', 'public.stock_reservations', 'select')
  and not has_function_privilege('anon', 'public.register_stock(uuid,text,numeric,numeric,text,text,uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.stock_summary(int)', 'execute'), 'visitante não acessa');
drop view p9, last9; drop table t9, r9, i9, rc9;
