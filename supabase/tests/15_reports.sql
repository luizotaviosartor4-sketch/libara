-- =============================================================================
-- LIBARA OS — Fase 6: relatórios. Roda depois de 14_ai.sql (usa os clientes e produtos T13).
-- =============================================================================
\set QUIET on
select tests.logout();
create temp table k15 as select (select id from public.profiles where email = 'vendas@libara.test') as v, (select id from public.profiles where email = 'admin@libara.test') as a;
grant all on k15 to authenticated;
begin; set local session_replication_role = replica;
update public.orders set status = 'cancelled'; update public.receivables set status = 'cancelled';
update public.leads set created_at = '2019-01-01'; update public.crm_activities set occurred_at = '2019-01-01'; update public.opportunities set closed_at = '2019-01-01' where closed_at is not null;
update public.proposals set sent_at = '2019-01-01' where sent_at is not null;
delete from public.user_permissions;
commit;
create or replace function tests.d(p_ago int) returns date language sql as $$ select public.today_br() - p_ago $$;
create or replace function tests.rep(p_group text, p_from int default 29, p_to int default 0, p_owner uuid default null, p_limit int default 1000) returns jsonb language sql as $$ select public.report_sales(tests.d(p_from), tests.d(p_to), p_group, p_owner, p_limit) $$;
create or replace function tests.has_row(p jsonb, p_match jsonb) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(p -> 'rows') r where r @> p_match) $$;
create or replace function tests.sale(p_customer text, p_days int, p_total numeric, p_sku text default 'T13-C', p_qty numeric default 1, p_status public.order_status default 'delivered') returns void language plpgsql as $$
declare v_id uuid := gen_random_uuid(); t timestamptz := (public.today_br() - p_days + time '12:00') at time zone 'America/Sao_Paulo';
begin
  set local session_replication_role = replica;
  insert into public.orders (id, customer_id, customer_name, seller_id, status, subtotal, total, created_at, confirmed_at)
    select v_id, c.id, c.trade_name, (select v from k15), p_status, p_total, p_total, t, t from public.customers c where c.trade_name = 'T13 ' || p_customer;
  insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, line_total)
    select v_id, id, sku, name, p_qty, base_price, base_price, p_total from public.products where sku = p_sku;
  set local session_replication_role = origin;
end $$;
grant execute on all functions in schema tests to authenticated;

begin;
select tests.sale('Firme', 0, 1000, 'T13-A', 100), tests.sale('Firme', 10, 500, 'T13-B', 50), tests.sale('Caindo', 29, 250.50, 'T13-A', 25);
select tests.sale('Caindo', 30, 800, 'T13-A', 80), tests.sale('Parado', 59, 200, 'T13-B', 20), tests.sale('Parado', 60, 9999, 'T13-B', 1);
select tests.sale('Firme', 3, 7777, 'T13-A', 1, 'cancelled');
commit;
begin; set local session_replication_role = replica;
update public.orders set shipping_total = 40, total = 540 where total = 500 and status <> 'cancelled';
insert into public.order_item_costs (order_item_id, unit_cost) select i.id, 4 from public.order_items i join public.orders o on o.id = i.order_id where o.total in (1000, 540) and o.status <> 'cancelled';
update public.orders set seller_id = (select a from k15) where total = 540 and status <> 'cancelled';
commit;

select tests.login('admin@libara.test');
create temp table r15 as select tests.rep('period') as p, tests.rep('order') as o, tests.rep('customer') as c, tests.rep('seller') as v, tests.rep('segment') as g, tests.rep('product') as i, tests.rep('category') as k;
select tests.ok(p -> 'totals' @> '{"value":1790.50,"before":1000,"sales":3,"sales_before":2,"customers":2,"shipping":40,"items":1750.50}', 'vendas: total, período anterior e frete; cancelada não conta') from r15;
select tests.ok(p ->> 'unit' = 'day' and (p ->> 'count')::int = 3 and p #>> '{rows,0,key}' = tests.d(29)::text and tests.has_row(p, '{"value":540,"sales":1,"items":500}'), 'por dia, do mais antigo ao mais novo') from r15;
select tests.ok(p #> '{totals,profit}' = 'null' and tests.has_row(o, '{"value":1000,"profit":600}') and tests.has_row(o, '{"value":540,"profit":300}') and tests.has_row(o, '{"value":250.50,"profit":null}'), 'lucro só quando há custo de tudo') from r15;
select tests.ok(o #>> '{rows,0,detail}' = 'T13 Firme' and o #>> '{rows,0,last}' = tests.d(0)::text and (o #>> '{rows,0,value}')::numeric = 1000, 'uma a uma, a mais nova primeiro') from r15;
select tests.ok(tests.names(c) = 'Firme,Caindo' and (c #>> '{rows,0,value}')::numeric = 1540 and (c #>> '{rows,0,sales}')::int = 2, 'por cliente, do maior ao menor') from r15;
select tests.ok((v ->> 'count')::int = 2 and tests.has_row(v, '{"value":1250.50,"sales":2,"customers":2}'), 'por vendedor') from r15;
select tests.ok((select sum((r ->> 'value')::numeric) from r15, jsonb_array_elements(g -> 'rows') r) = 1790.50, 'por segmento soma o mesmo total');
select tests.ok(tests.has_row(i, '{"name":"T13 Acaba logo","detail":"T13-A","quantity":125,"unit":"un","value":1250.50,"sales":2}') and (i ->> 'count')::int = 2, 'por produto, sem frete') from r15;
select tests.ok((select sum((r ->> 'value')::numeric) from r15, jsonb_array_elements(k -> 'rows') r) = 1750.50, 'por categoria');
select tests.ok(jsonb_array_length(tests.rep('order', p_limit => 1) -> 'rows') = 1 and (tests.rep('order', p_limit => 1) ->> 'count')::int = 3, 'lista cortada informa quantas existem');
select tests.ok((tests.rep('order', p_owner => (select v from k15)) #>> '{totals,value}')::numeric = 1250.50, 'filtro por vendedor');
select tests.ok(tests.rep('period', 60) ->> 'unit' = 'week' and tests.rep('period', 200) ->> 'unit' = 'month' and tests.rep('period', 10, 10) -> 'totals' @> '{"value":540,"sales":1,"before":0}', 'semana, mês e um dia só');
select tests.ok(tests.rep('period', 2, 1) -> 'rows' = '[]' and (tests.rep('period', 2, 1) #>> '{totals,value}')::numeric = 0, 'período sem venda');
select tests.fails($$select tests.rep('period', 0, 5)$$, 'datas trocadas', 'Confira as datas');
select tests.fails($$select tests.rep('period', 800)$$, 'período longo demais', 'até 2 anos');
select tests.fails($$select tests.rep('senha')$$, 'agrupamento inválido', 'inválido');

-- Estoque
create temp table s15 as select public.report_stock(tests.d(29), tests.d(0)) as a, public.report_stock(tests.d(90), tests.d(0)) as w;
select tests.ok(tests.has_row(a, '{"name":"T13 Encalhado","quantity":50,"cost":6,"value":300,"qty_in":0,"qty_out":0}') and tests.has_row(w, '{"name":"T13 Encalhado","qty_in":50}'), 'estoque: posição de hoje e entrada só no período dela') from s15;
select tests.ok((select sum((r ->> 'value')::numeric) from s15, jsonb_array_elements(a -> 'rows') r) = (select (a #>> '{totals,value}')::numeric from s15), 'valor em estoque soma as linhas');
create temp table m15 as select public.register_stock((select id from public.products where sku = 'T13-B'), 'out', 5, null, 'loss') as r;
select tests.ok(tests.has_row(public.report_stock(tests.d(0), tests.d(0), 'moved'), '{"name":"T13 Encalhado","quantity":45,"qty_out":5}'), 'saída entra no período');
select tests.logout();
create temp table u15 as select max(id) as id from public.stock_movements; grant all on u15 to authenticated;
select tests.login('admin@libara.test');
select public.undo_stock_movement((select id from u15));
select tests.ok(not tests.has_row(public.report_stock(tests.d(0), tests.d(0), 'moved'), '{"name":"T13 Encalhado"}') and tests.has_row(public.report_stock(tests.d(0), tests.d(0), 'idle'), '{"name":"T13 Encalhado"}'), 'saída desfeita não conta');
select tests.ok(not exists (select 1 from jsonb_array_elements(public.report_stock(tests.d(0), tests.d(0), 'out') -> 'rows') r where r ->> 'situation' <> 'out'), 'filtro sem estoque');
select tests.logout();

-- Financeiro
insert into public.receivables (customer_id, order_id, description, amount, paid_amount, due_date, status, installment, installments, paid_at)
  select o.customer_id, o.id, 'T15', x.amount, x.paid, tests.d(x.ago), x.st::public.bill_status, x.n, 4, case when x.st = 'paid' then now() end
  from public.orders o, (values (1, 300, 300, 20, 'paid'), (2, 300, 100, 5, 'partial'), (3, 300, 0, -5, 'open'), (4, 100, 0, 5, 'cancelled')) x(n, amount, paid, ago, st) where o.total = 1000 and o.status <> 'cancelled';
insert into public.receivables (customer_id, description, amount, due_date) select id, 'T15 avulsa', 77, tests.d(400) from public.customers where trade_name = 'T13 Parado';
select tests.login('admin@libara.test');
create temp table f15 as select public.report_finance(tests.d(29), tests.d(-10)) as a, public.report_finance(tests.d(29), tests.d(-10), 'overdue') as o;
select tests.ok(a -> 'totals' @> '{"amount":900,"paid":400,"open":300,"overdue":200,"late":1}' and (a ->> 'overdue_all')::numeric = 277, 'financeiro: recebido, a receber e atrasado; parcela cancelada fora') from f15;
select tests.ok((o ->> 'count')::int = 1 and tests.has_row(o, '{"customer":"T13 Firme","amount":300,"paid":100,"open":200,"situation":"overdue","installment":2}') and o #> '{shown,open}' = '200', 'filtro só atrasadas') from f15;
select tests.ok(tests.has_row(a, '{"installment":1,"situation":"paid","open":0}') and tests.has_row(public.report_finance(tests.d(401), tests.d(399)), '{"customer":"T13 Parado"}'), 'parcela paga e parcela sem pedido') from f15;
select tests.logout();

-- Equipe
begin; set local session_replication_role = replica;
insert into public.leads (company_name, owner_id) select 'T15 Loja', v from k15;
insert into public.crm_activities (lead_id, user_id, type, description, occurred_at) select l.id, k.v, t.x::public.activity_type, 'T15', now() from public.leads l, k15 k, (values ('call'), ('whatsapp'), ('note')) t(x) where l.company_name = 'T15 Loja';
commit;
select tests.login('admin@libara.test');
create temp table e15 as select public.report_team(tests.d(29), tests.d(0)) as t;
select tests.ok(t -> 'totals' @> '{"leads":1,"contacts":2,"sales":3,"value":1790.50}' and (t ->> 'count')::int = 2 and tests.has_row(t, '{"leads":1,"contacts":2,"sales":2,"value":1250.50}'), 'equipe: leads, contatos e vendas por pessoa; anotação não é contato') from e15;
select tests.ok((select (public.report_team('2010-01-01', '2010-02-01') ->> 'count')::int = 0), 'sem atividade, lista vazia');
select tests.logout();

-- Acesso
select tests.login('vendas@libara.test');
select tests.ok((tests.rep('customer') #>> '{totals,value}')::numeric = 1790.50 and tests.rep('order') #> '{rows,0,profit}' = 'null', 'vendas vê as vendas, sem lucro');
select tests.fails($$select public.report_stock(tests.d(9), tests.d(0))$$, 'vendas não vê o estoque', 'permissão');
select tests.fails($$select public.report_finance(tests.d(9), tests.d(0))$$, 'nem o financeiro', 'permissão');
select tests.logout();
select tests.login('estoque@libara.test');
select tests.ok((public.report_stock(tests.d(9), tests.d(0)) ->> 'count')::int > 0 and (tests.rep('product') ->> 'count')::int = 2, 'estoque vê produtos e estoque');
select tests.fails($$select tests.rep('segment')$$, 'não vê por segmento', 'permissão');
select tests.fails($$select public.report_team(tests.d(9), tests.d(0))$$, 'nem a equipe comercial', 'permissão');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.fails($$select tests.rep('order')$$, 'lojista não vê relatório', 'permissão');
select tests.logout();
select tests.ok(not has_function_privilege('anon', 'public.report_sales(date,date,text,uuid,int)', 'execute') and not has_function_privilege('anon', 'public.report_finance(date,date,text,int)', 'execute'), 'sem entrar, nenhum relatório');
