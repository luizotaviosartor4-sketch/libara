-- =============================================================================
-- LIBARA OS — KPIs e auditoria. Roda depois de 19_match.sql, numa janela de datas só dela (2024).
-- =============================================================================
\set QUIET on
create temp table t20 (k text primary key, id uuid); grant all on t20 to authenticated;
insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 't20-cco@libara.test', '{"staff_role":"cco"}'), (gen_random_uuid(), 't20-fin@libara.test', '{"staff_role":"finance"}'),
  (gen_random_uuid(), 't20-sdr@libara.test', '{"staff_role":"sdr"}'), (gen_random_uuid(), 't20-ceo@libara.test', '{"staff_role":"ceo"}'), (gen_random_uuid(), 't20-closer@libara.test', '{"staff_role":"closer"}');

-- Leads de março de 2024: A completo e atendido em 10 h; B sem CNPJ; C com CNPJ errado; D descartado.
insert into public.leads (company_name, document, products_sold, purchase_potential, source, phone, created_at) values
  ('T20 A', '20202020000152', 'papelaria', 5000, 'Feira T20', '11977770020', '2024-03-05 12:00-03'), ('T20 B', null, 'papelaria', 5000, 'feira t20', '11977770020', '2024-03-06 12:00-03'),
  ('T20 C', '20202020000153', 'papelaria', 5000, 'Site T20', null, '2024-03-07 12:00-03'), ('T20 D', '20202020000152', 'papelaria', 5000, 'Site T20', null, '2024-03-08 12:00-03');
update public.leads set status = 'discarded', discard_reason = 'x' where company_name = 'T20 D';
insert into t20 select company_name, id from public.leads where company_name like 'T20 %';
insert into public.crm_activities (lead_id, type, description, occurred_at) select id, 'note', 'anotação não conta', '2024-03-05 13:00-03' from t20 where k = 'T20 A';
insert into public.crm_activities (lead_id, type, description, occurred_at) select id, 'call', 'ligação', '2024-03-05 22:00-03' from t20 where k = 'T20 A';

create or replace function tests.k20(p text) returns jsonb language sql as $$ select public.kpi_leads('2024-03-01', '2024-03-31') -> p $$;
create or replace function tests.p20(p text) returns jsonb language sql as $$ select public.kpi_products('2024-03-01', '2024-03-31') -> p $$;
grant execute on function tests.k20(text), tests.p20(text) to authenticated;

select tests.login('t20-cco@libara.test');
select tests.ok((tests.k20('total'))::int = 4, 'conta os leads do período');
select tests.ok((tests.k20('valid_doc'))::int = 2, 'CNPJ com dígito errado não é válido');
select tests.ok((tests.k20('qualified'))::int = 1, 'qualificado exige CNPJ, perfil, valor e não estar perdido');
select tests.ok((tests.k20('contacted'))::int = 1 and round((tests.k20('contact_avg'))::numeric) = 10, 'tempo até o primeiro contato ignora anotação');
select tests.ok(tests.k20('spend') = 'null'::jsonb, 'sem gasto anotado, o gasto é nulo, não zero');
insert into public.marketing_spend (month, source, amount) values ('2024-03-01', 'FEIRA T20', 300), ('2024-04-01', 'Feira T20', 999);
select tests.ok((tests.k20('spend'))::numeric = 300, 'só o gasto dos meses do período');
select tests.ok((select (x->>'leads')::int = 2 and (x->>'spend')::numeric = 300 and (x->>'qualified')::int = 1 and (x->>'buyers')::int = 0 from jsonb_array_elements(tests.k20('sources')) x where lower(x->>'name') = 'feira t20'), 'junta leads e gasto pela origem, sem ligar para maiúsculas');
select tests.fails($$insert into public.marketing_spend (month, source, amount) values (date_trunc('month', public.today_br())::date + interval '1 month', 'Feira', 10)$$, 'mês que não começou não recebe gasto', 'ainda não começou');
select tests.fails($$insert into public.marketing_spend (month, source, amount) values ('2024-03-05', 'Feira', 10)$$, 'gasto é por mês', 'month');
select tests.fails($$insert into public.marketing_spend (month, source, amount) values ('2024-03-01', 'Feira', 0)$$, 'gasto precisa de valor', 'amount');
select tests.ok(exists (select 1 from jsonb_array_elements(tests.k20('audit') -> 'repeated' -> 'items') x where x->>'name' = 'T20 A') or (tests.k20('audit') -> 'repeated' ->> 'count')::int > 5, 'telefone repetido entre leads abertos aparece');
select tests.ok((tests.k20('waiting'))::int >= 2, 'lead sem contato depois do prazo aparece');
select tests.ok((tests.k20('audit') -> 'no_doc' ->> 'count')::int >= 2, 'lead sem CNPJ válido aparece');
select tests.fails($$select public.kpi_leads('2024-03-31', '2024-03-01')$$, 'datas trocadas são recusadas', 'datas');
select tests.logout();

-- Produtos: um campeão com baixa, um pedido enviado sem baixa, saldo que não bate.
insert into public.customers (customer_type, person_type, document, legal_name, contact_name, email, phone, status) values ('reseller', 'PJ', '20202020000152', 'T20 Cliente', 'Ana', 't20@libara.test', '11999990020', 'approved');
insert into public.products (sku, name, slug, base_price, unit) values ('T20-1', 'T20 Caderno', 't20-caderno', 20, 'un'), ('T20-2', 'T20 Lápis', 't20-lapis', 5, 'un');
insert into t20 select sku, id from public.products where sku like 'T20-%';
insert into public.product_costs (product_id, average_cost) select id, 12 from t20 where k = 'T20-1' on conflict (product_id) do update set average_cost = 12;
insert into public.stock_movements (product_id, type, quantity, reference_type, created_at) select id, 'adjustment_in', 100, 'manual', '2024-02-01' from t20 where k = 'T20-1';
insert into public.orders (customer_id, customer_name, status, total, subtotal, confirmed_at) select id, 'T20 Cliente', 'shipped', 900, 900, '2024-03-10 12:00-03' from public.customers where legal_name = 'T20 Cliente';
insert into t20 select 'order', id from public.orders where customer_name = 'T20 Cliente';
insert into public.order_items (order_id, product_id, product_name, sku, quantity, unit_price, unit_list_price, line_total)
  select (select id from t20 where k = 'order'), id, 'T20 Caderno', 'T20-1', 40, 20, 20, 800 from t20 where k = 'T20-1' union all select (select id from t20 where k = 'order'), id, 'T20 Lápis', 'T20-2', 20, 5, 5, 100 from t20 where k = 'T20-2';
insert into public.order_item_costs (order_item_id, unit_cost) select id, 12 from public.order_items where sku = 'T20-1' on conflict do nothing;

select tests.login('t20-cco@libara.test');
select tests.ok((tests.p20('value'))::numeric = 900 and (tests.p20('orders'))::int = 1, 'soma as vendas do período');
select tests.ok((select string_agg(x->>'class', '' order by (x->>'value')::numeric desc) from jsonb_array_elements(tests.p20('top')) x) = 'AB', 'curva ABC pelo faturamento acumulado');
select tests.ok((tests.p20('known'))::numeric = 800 and (tests.p20('profit'))::numeric = 320, 'margem só sobre o que tem custo');
select tests.ok(exists (select 1 from jsonb_array_elements(tests.p20('unshipped') -> 'items') x where x->>'name' = 'T20 Cliente') or (tests.p20('unshipped') ->> 'count')::int > 5, 'pedido enviado sem baixa aparece');
select tests.ok((tests.p20('buyers') -> 0 ->> 'customers')::int = 1, 'mostra quem compra os produtos A');
select tests.logout();
insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id) select k.id, 'sale_out', -x.q, 'order', (select id::text from t20 where k = 'order') from t20 k join (values ('T20-1', 40)) x(sku, q) on x.sku = k.k;
select tests.login('t20-cco@libara.test');
select tests.ok((select (x->>'entered')::numeric = 100 and (x->>'sold')::numeric = 40 from jsonb_array_elements(tests.p20('top')) x where x->>'sku' = 'T20-1'), 'repasse: 40 vendidos de 100 que entraram');
select tests.logout();
update public.settings set value = value || '{"min_margin_pct": 70, "commission_pct": 5}' where key = 'kpi_targets';
insert into public.order_item_costs (order_item_id, unit_cost) select id, 4 from public.order_items where sku = 'T20-2' on conflict do nothing;
select tests.login('t20-cco@libara.test');
-- (320 + 20) / 900 = 37,8%; menos 5% de comissão = 32,8%.
select tests.ok((tests.p20('low') ->> 'count')::int = 1 and (tests.p20('low') -> 'items' -> 0 ->> 'margin')::numeric = 32.8, 'venda abaixo da margem mínima, já sem a comissão');
select tests.logout();

-- Quem pode ver
select tests.login('t20-fin@libara.test');
select tests.fails($$select public.kpi_leads('2024-03-01', '2024-03-31')$$, 'financeiro não vê leads', 'permissão');
select tests.ok(not (tests.p20('stock'))::boolean and tests.p20('buyers') = 'null'::jsonb and (tests.p20('stale') ->> 'count')::int = 0, 'financeiro vê vendas, sem estoque nem leads');
select tests.ok((select count(*) from public.marketing_spend) = 0, 'financeiro não vê o gasto por origem de lead');
select tests.logout();
select tests.login('t20-closer@libara.test');
select tests.ok(not (tests.p20('costs'))::boolean and tests.p20('profit') = 'null'::jsonb and (tests.p20('low') ->> 'count')::int = 0, 'closer não vê custo nem margem');
select tests.fails($$insert into public.marketing_spend (month, source, amount) values ('2024-03-01', 'Feira', 10)$$, 'closer não anota gasto', 'policy');
select tests.logout();
select tests.login('t20-sdr@libara.test');
select tests.fails($$select public.kpi_products('2024-03-01', '2024-03-31')$$, 'sdr não abre os KPIs', 'permissão');
select tests.logout();
update public.settings set value = value || '{"min_margin_pct": null, "commission_pct": null}' where key = 'kpi_targets';
