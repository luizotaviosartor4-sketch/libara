-- =============================================================================
-- LIBARA OS — Fase 5: inteligência comercial e metas. Roda depois de 12_reminders.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.settings set value = '{"customer_inactive":{"on":true,"days":45}}' where key = 'reminders';
delete from public.notifications;
begin; set local session_replication_role = replica;
update public.orders set status = 'cancelled';
commit;
create temp table k13 as select (select id from public.profiles where email = 'vendas@libara.test') as v, (select id from public.profiles where email = 'admin@libara.test') as a, null::uuid as p, null::uuid as o;
grant all on k13 to authenticated;
insert into public.customers (customer_type, person_type, document, legal_name, trade_name, contact_name, email, phone, status, assigned_seller_id)
  select 'retailer', 'PJ', doc, 'T13 ' || nome, 'T13 ' || nome, 'Bia', 't13' || n || '@x.test', '11999991300', 'approved', case when n = 1 then v end
  from k13, (values (1, 'Caindo', '13456781000175'), (2, 'Parado', '13456782000110'), (3, 'Firme', '13456783000164'), (4, 'Atrasado', '13456784000109'), (5, 'Quinzenal', '13456785000153'), (6, 'Bloqueado', '13456786000106'), (7, 'Só cancelou', '13456787000142')) x(n, nome, doc);
insert into public.products (sku, name, slug, base_price, unit) values ('T13-A', 'T13 Acaba logo', 't13-a', 10, 'un'), ('T13-B', 'T13 Encalhado', 't13-b', 10, 'un'), ('T13-C', 'T13 Folgado', 't13-c', 10, 'un'), ('T13-D', 'T13 Esgotado', 't13-d', 10, 'un');
-- Venda já confirmada há p_days dias.
create or replace function tests.sale(p_customer text, p_days int, p_total numeric, p_sku text default 'T13-C', p_qty numeric default 1, p_status public.order_status default 'delivered') returns void language plpgsql as $$
declare v_id uuid := gen_random_uuid(); t timestamptz := (public.today_br() - p_days + time '12:00') at time zone 'America/Sao_Paulo';
begin
  set local session_replication_role = replica;
  insert into public.orders (id, customer_id, customer_name, seller_id, status, subtotal, total, created_at, confirmed_at)
    select v_id, c.id, c.trade_name, k.v, p_status, p_total, p_total, t, t from public.customers c, k13 k where c.trade_name = 'T13 ' || p_customer;
  insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, line_total)
    select v_id, id, sku, name, p_qty, base_price, base_price, p_total from public.products where sku = p_sku;
  set local session_replication_role = origin;
end $$;
create or replace function tests.names(p jsonb) returns text language sql as $$ select coalesce(string_agg(replace(r ->> 'name', 'T13 ', ''), ',' order by n), '') from jsonb_array_elements(p -> 'rows') with ordinality x(r, n) $$;
grant execute on all functions in schema tests to authenticated;

begin;
select tests.sale('Caindo', 80, 1000), tests.sale('Caindo', 20, 300);
select tests.sale('Parado', 45, 5000);
select tests.sale('Firme', 100, 400), tests.sale('Firme', 70, 400), tests.sale('Firme', 40, 400), tests.sale('Firme', 10, 400);
select tests.sale('Atrasado', 65, 50), tests.sale('Atrasado', 55, 100), tests.sale('Atrasado', 45, 100), tests.sale('Atrasado', 35, 100);
select tests.sale('Bloqueado', 200, 9000);
select tests.sale('Só cancelou', 5, 7000, 'T13-C', 1, 'cancelled');
commit;
update public.customers set status = 'blocked' where trade_name = 'T13 Bloqueado';

select tests.login('vendas@libara.test');
create temp table r13 as select public.intel_customers('falling', 60) as f, public.intel_customers('stopped', 60) as s, public.intel_customers('top', 60) as t;
select tests.ok(tests.names(f) = 'Caindo,Atrasado', 'comprando menos: queda no valor e atraso no ritmo, maior perda primeiro') from r13;
select tests.ok(f #>> '{rows,0,now}' = '300.00' and f #>> '{rows,0,before}' = '1000.00' and (f #>> '{rows,0,fewer}')::boolean and f #>> '{rows,0,seller}' is not null and (f ->> 'lost')::numeric = 700, 'mostra os números que justificam') from r13;
select tests.ok((f #>> '{rows,1,every}')::int = 10 and (f #>> '{rows,1,days}')::int = 35 and (f #>> '{rows,1,late}')::boolean and not (f #>> '{rows,1,fewer}')::boolean, 'ritmo: compra a cada 10 dias e está há 35') from r13;
select tests.ok(tests.names(s) = 'Parado' and (s ->> 'inactive')::int = 45, 'parado no mesmo prazo dos lembretes; bloqueado fora') from r13;
select tests.ok(tests.names(t) = 'Bloqueado,Parado,Firme,Caindo,Atrasado' and (t ->> 'year')::numeric = 17250, 'maiores do ano; pedido cancelado não conta') from r13;
select tests.ok(tests.names(public.intel_customers('top', 60, null, 2, 1)) = 'Parado,Firme', 'páginas');
select tests.ok((select tests.names(public.intel_customers('top', 60, v)) = 'Caindo' from k13), 'filtro por vendedor');
select tests.logout();
update public.settings set value = '{"customer_inactive":{"on":false,"days":30}}' where key = 'reminders';
select tests.login('vendas@libara.test');
select tests.ok(tests.names(public.intel_customers('stopped')) = 'Parado,Atrasado', 'mudou o prazo em Configurações, muda aqui');
select tests.logout();
-- Compra a cada 40 dias e a janela é de 30: não é queda.
begin; select tests.sale('Quinzenal', 111, 100), tests.sale('Quinzenal', 71, 100), tests.sale('Quinzenal', 31, 100); commit;
update public.settings set value = '{"customer_inactive":{"on":true,"days":45}}' where key = 'reminders';
select tests.login('vendas@libara.test');
select tests.ok(tests.names(public.intel_customers('falling', 30)) not like '%Quinzenal%', 'dentro do próprio ritmo não é queda');
select tests.logout();

-- Produtos
select tests.login('admin@libara.test');
select public.register_stock((select id from public.products where sku = 'T13-A'), 'purchase', 20, 4), public.register_stock((select id from public.products where sku = 'T13-B'), 'purchase', 50, 6), public.register_stock((select id from public.products where sku = 'T13-C'), 'purchase', 5000, 1);
select tests.logout();
begin; set local session_replication_role = replica;
update public.stock_movements set created_at = now() - interval '61 days' where product_id in (select id from public.products where sku like 'T13-_');
update public.products set created_at = now() - interval '200 days' where sku like 'T13-_';
commit;
begin; select tests.sale('Firme', 10, 1200, 'T13-A', 120), tests.sale('Firme', 90, 600, 'T13-A', 60), tests.sale('Firme', 15, 300, 'T13-D', 30); commit;
select tests.login('admin@libara.test');
create temp table p13 as select public.intel_products('ending', 60) as e, public.intel_products('idle', 60) as i, public.intel_products('top', 60) as t;
select tests.ok(tests.names(e) = 'Esgotado,Acaba logo', 'acabando: esgotado primeiro') from p13;
select tests.ok((e #>> '{rows,1,cover_days}')::int = 10 and (e #>> '{rows,1,buy}')::int = 40 and (e #>> '{rows,1,qty}')::numeric = 120, '2 por dia, 20 em estoque: 10 dias; comprar 40 para 30 dias') from p13;
select tests.ok(tests.names(i) like '%Encalhado%' and (select (r ->> 'cost_value')::numeric = 300 and (r ->> 'idle')::int = 61 from jsonb_array_elements(i -> 'rows') r where r ->> 'name' = 'T13 Encalhado'), 'parado: dias e dinheiro empatado') from p13;
select tests.ok(t #>> '{rows,0,name}' = 'T13 Folgado' and (select (r ->> 'value')::numeric = 1200 and (r ->> 'value_before')::numeric = 600 from jsonb_array_elements(t -> 'rows') r where r ->> 'name' = 'T13 Acaba logo'), 'mais vendidos com a comparação') from p13;
insert into public.suppliers (legal_name) values ('T13 Fornecedor');
insert into public.supplier_products (supplier_id, product_id, lead_time_days, is_preferred) select s.id, p.id, 20, true from public.suppliers s, public.products p where s.legal_name = 'T13 Fornecedor' and p.sku = 'T13-A';
select tests.ok((select (r ->> 'lead')::int = 20 and (r ->> 'buy')::int = 80 from jsonb_array_elements(public.intel_products('ending', 60) -> 'rows') r where r ->> 'name' = 'T13 Acaba logo'), 'a compra cobre a entrega do fornecedor');
select tests.logout();
select tests.login('vendas@libara.test');
select tests.ok((select not (x ->> 'stock')::boolean and (x ->> 'ending')::int = 0 and x -> 'idle_value' = 'null' from public.intel_products('ending', 60) x) and tests.names(public.intel_products('top', 60)) like '%Acaba logo%', 'vendas vê os mais vendidos, não o estoque');
select tests.logout();
select tests.login('estoque@libara.test');
select tests.ok((select (x ->> 'buyers')::int = 0 from public.intel_customers('top') x) and tests.names(public.intel_products('ending', 60)) like '%Esgotado%', 'estoque vê produtos, não clientes');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select (x ->> 'buyers')::int = 0 from public.intel_customers('top') x) and (select (x ->> 'sold')::int = 0 and (x ->> 'ending')::int = 0 from public.intel_products('top') x), 'lojista não vê nada');
select tests.fails($$select public.goals_overview()$$, 'nem as metas', 'permissão');
select tests.logout();

-- Metas
create or replace function tests.month() returns date language sql as $$ select date_trunc('month', public.today_br())::date $$;
create or replace function tests.goal(p_user uuid, p_amount numeric) returns void language sql as $$ select public.save_goals(tests.month(), jsonb_build_array(jsonb_build_object('user', p_user, 'amount', p_amount))) $$;
grant execute on all functions in schema tests to authenticated;
begin; set local session_replication_role = replica; update public.orders set status = 'cancelled'; commit;
begin; select tests.sale('Firme', 0, 500); commit;
select tests.login('vendas@libara.test');
select tests.fails($$select tests.goal(null, 1000)$$, 'vendas não define meta', 'permissão');
select tests.fails($$insert into public.sales_goals (period_start, period_end, target_amount) values (current_date, current_date, 1)$$, 'nem grava direto', 'permission denied');
select tests.logout();
select tests.login('admin@libara.test');
select tests.goal(null, 1000);
select tests.goal((select v from k13), 1200);
select tests.ok((select (g #>> '{company,target}')::numeric = 1000 and (g #>> '{company,sold}')::numeric = 500 and (g ->> 'can_edit')::boolean and jsonb_array_length(g -> 'history') = 6
  and exists (select 1 from jsonb_array_elements(g -> 'people') p where (p ->> 'target')::numeric = 1200 and (p ->> 'sold')::numeric = 500) from public.goals_overview() g), 'meta e vendido, da empresa e da pessoa');
select tests.goal(null, 900);
select tests.ok((select count(*) = 1 from public.sales_goals where user_id is null and period_start = tests.month()), 'mudar a meta não duplica');
select tests.fails($$select tests.goal(null, 0)$$, 'meta zero não vale', 'maior que zero');
select tests.fails($$select public.save_goals((tests.month() - interval '1 month')::date, '[]')$$, 'mês passado não muda', 'já terminou');
select tests.fails($$select public.save_goals(tests.month() + 1, '[]')$$, 'só mês inteiro', 'inválido');
select tests.fails($$select tests.goal((select id from public.profiles where email = 'loja1@cliente.test'), 10)$$, 'meta só para a equipe', 'não encontrada');
select tests.logout();

-- Venda que bate a meta
select tests.login('vendas@libara.test');
update k13 set p = public.save_proposal(null, jsonb_build_object('customer_id', (select id from public.customers where trade_name = 'T13 Firme'), 'valid_until', public.today_br() + 2, 'shipping_amount', 0,
  'items', jsonb_build_array(jsonb_build_object('product_id', (select id from public.products where sku = 'T13-C'), 'quantity', 45, 'unit_price', 10))));
select public.send_proposal((select p from k13));
update k13 set o = public.create_order(p);
select tests.ok((select count(*) = 0 from public.notifications where type = 'goal.reached'), 'pedido sem confirmar não conta para a meta');
select public.confirm_order((select o from k13), 'pix', tests.parcels('{450}'));
select tests.logout();
select tests.ok((select count(*) from public.notifications where type = 'goal.reached' and title = 'A LIBARA bateu a meta do mês!' and body like 'Meta de %900,00.') = (select count(*) from public.profiles p where kind = 'staff' and is_active and public.has_permission_for(p.id, 'reports.view')), 'bateu a meta da empresa: avisa a equipe');
select tests.ok(not exists (select 1 from public.notifications where title like '%sua meta%'), 'a da pessoa ainda não');
select tests.login('admin@libara.test');
select tests.goal((select v from k13), 700);
select tests.logout();
select tests.ok(not exists (select 1 from public.notifications where title like '%sua meta%') and (select reached_notified_at is not null from public.sales_goals where user_id = (select v from k13)), 'meta baixada para um valor já batido não gera aviso');
select tests.login('admin@libara.test');
select tests.goal((select v from k13), 960);
select public.save_goals(tests.month(), '[{"user":null,"amount":null}]');
select tests.ok((select g #> '{company,target}' = 'null' from public.goals_overview() g), 'apagar a meta');
select tests.logout();
select tests.login('vendas@libara.test');
update k13 set p = public.save_proposal(null, jsonb_build_object('customer_id', (select id from public.customers where trade_name = 'T13 Firme'), 'valid_until', public.today_br() + 2, 'shipping_amount', 0,
  'items', jsonb_build_array(jsonb_build_object('product_id', (select id from public.products where sku = 'T13-C'), 'quantity', 2, 'unit_price', 10))));
select public.send_proposal((select p from k13));
update k13 set o = public.create_order(p);
select public.confirm_order((select o from k13), 'pix', tests.parcels('{20}'));
select tests.logout();
select tests.ok((select count(*) = 1 from public.notifications where title = 'Você bateu a sua meta do mês!' and user_id = (select v from k13)) and exists (select 1 from public.notifications where title like '% bateu a meta do mês' and user_id = (select a from k13)), 'bateu a própria meta: avisa a pessoa e quem define metas');
