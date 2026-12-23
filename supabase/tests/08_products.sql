-- =============================================================================
-- LIBARA OS — Fase 3, parte 2: produtos. Roda depois de 07_suppliers.sql.
-- =============================================================================
\set QUIET on
insert into public.categories (name) values ('T8 Moda');
insert into public.categories (name, parent_id) select 'T8 Calçados', id from public.categories where name = 'T8 Moda';
insert into public.suppliers (legal_name) values ('T8 Forn Um'), ('T8 Forn Dois');
insert into public.products (sku, name, slug, base_price) values ('LIB-0001', 'Ocupa o código', 't8-ocupa', 1);

select tests.login('coo@libara.test');
create temp table t8 as select public.save_product(null, jsonb_build_object('name', 'Tênis Ação', 'base_price', 100, 'cost', 60, 'unit', 'par',
  'category_id', (select id from public.categories where name = 'T8 Calçados'), 'stock_quantity', 50, 'active', false),
  (select id from public.suppliers where legal_name = 'T8 Forn Um')) as id;
select tests.ok((select sku = 'LIB-0002' and active and stock_quantity = 0 from public.v_products join t8 using (id)), 'código automático pula o ocupado; estoque e situação não vêm de fora');
select tests.ok((select cost = 60 and margin = 40.0 and not cost_from_purchases and supplier_name = 'T8 Forn Um' and parent_category_name = 'T8 Moda' from public.v_products join t8 using (id)), 'custo, margem, fornecedor e categoria');
select tests.ok((select count(*) from public.v_products where search like '%tenis acao%') = 1 and (select count(*) from public.v_products where search like '%t8 forn um%') = 1, 'busca sem acento e por fornecedor');
select tests.ok((select slug from public.products p join t8 using (id)) = 'tenis-acao', 'endereço gerado do nome');
select public.save_product(null, '{"name":"Tênis Ação","base_price":1,"unit":"un"}');
select tests.ok((select count(distinct slug) = 2 from public.products where name = 'Tênis Ação'), 'nome repetido ganha outro endereço');
select tests.fails($$select public.save_product(null, '{"name":"X","sku":"lib-0002","base_price":1,"unit":"un"}')$$, 'código repetido é recusado, sem diferenciar maiúsculas', 'duplicate');

select public.save_product((select id from t8), '{"name":"Tênis Ação","base_price":100,"cost":70,"unit":"par"}');
select tests.ok((select p.cost = 70 and p.sku = 'LIB-0002' and sp.cost_price = 70 from public.v_products p join t8 using (id) join public.supplier_products sp on sp.product_id = p.id), 'novo custo acompanha o fornecedor principal; código em branco mantém o atual');
select public.save_product((select id from t8), '{"name":"Tênis Ação","base_price":100,"unit":"par"}');
select tests.ok((select cost = 70 from public.v_products join t8 using (id)), 'sem o campo custo, o custo não muda');

select public.save_product_supplier((select id from t8), (select id from public.suppliers where legal_name = 'T8 Forn Dois'), '{"cost_price":55,"lead_time_days":5}');
select tests.ok((select cost = 70 and supplier_name = 'T8 Forn Um' from public.v_products join t8 using (id)), 'segundo fornecedor não muda o custo');
select public.save_product_supplier((select id from t8), (select id from public.suppliers where legal_name = 'T8 Forn Dois'), '{"cost_price":55,"is_preferred":true}');
select tests.ok((select cost = 55 and supplier_name = 'T8 Forn Dois' from public.v_products join t8 using (id))
  and (select count(*) from public.supplier_products sp join t8 on t8.id = sp.product_id where is_preferred) = 1, 'trocar o principal atualiza o custo; só um principal');
select public.save_product_supplier((select id from t8), (select id from public.suppliers where legal_name = 'T8 Forn Dois'), '{"cost_price":55,"is_preferred":false}');
select tests.ok((select count(*) from public.supplier_products sp join t8 on t8.id = sp.product_id where is_preferred) = 1, 'produto com fornecedor nunca fica sem principal ao salvar');

insert into public.stock_movements (product_id, type, quantity, unit_cost) select id, 'purchase_in', 10, 50 from t8;
select tests.ok((select cost = 50 and cost_from_purchases and available_quantity = 10 from public.v_products join t8 using (id)), 'primeira compra substitui o custo informado');
select tests.fails($$select public.save_product((select id from t8), '{"name":"Tênis Ação","base_price":100,"cost":1,"unit":"par"}')$$, 'depois da compra o custo não se edita à mão', 'entradas de compra');
select public.save_product_supplier((select id from t8), (select id from public.suppliers where legal_name = 'T8 Forn Dois'), '{"cost_price":45,"is_preferred":true}');
select tests.ok((select cost = 50 from public.v_products join t8 using (id)), 'preço novo do fornecedor não altera o custo das compras');
select tests.fails($$update public.product_costs set average_cost = 1$$, 'custo não muda por fora da função', 'permission denied');

select tests.fails($$select public.save_product(null, '{"name":"X","base_price":1,"unit":"un","min_order_qty":1.5}')$$, 'unidade inteira recusa fração', 'integer_quantities');
create temp table t8k as select public.save_product(null, '{"name":"Tecido","base_price":20,"unit":"m","allow_fraction":true,"min_order_qty":0.5}') as id;
insert into public.stock_movements (product_id, type, quantity, unit_cost) select id, 'purchase_in', 2.5, 5 from t8k;
select tests.fails($$select public.save_product((select id from t8k), '{"name":"Tecido","base_price":20,"unit":"un"}')$$, 'não vira unidade com estoque fracionado', 'fracionado');
select public.save_product(null, '{"name":"Sem custo","base_price":9,"unit":"un"}');
select tests.ok((select cost is null and margin is null from public.v_products where name = 'Sem custo'), 'sem custo, sem margem (nada inventado)');

insert into public.product_images (product_id, storage_path) select id, id || '/a.jpg' from t8;
select tests.fails($$insert into public.product_images (product_id, storage_path) select id, 'outra/a.jpg' from t8$$, 'foto só na pasta do produto', 'own_folder');
insert into storage.objects (bucket_id, name) select 'products', id || '/a.jpg' from t8;
select tests.ok((select count(*) from storage.objects where bucket_id = 'products') = 1, 'equipe lê os arquivos das fotos');
select tests.logout();

select tests.login('cco@libara.test');
select tests.ok((select cost = 50 from public.v_products join t8 using (id)), 'CCO vê custo e margem');
select tests.fails($$select public.save_product(null, '{"name":"X","base_price":1,"unit":"un"}')$$, 'CCO não cadastra produto', 'permissão');
select tests.fails($$select public.set_product_cost((select id from t8), 1)$$, 'CCO não altera custo', 'permissão');
select tests.fails($$insert into storage.objects (bucket_id, name) values ('products', 'x/b.jpg')$$, 'CCO não envia foto', 'row-level security');
select tests.logout();
select tests.login('vendas@libara.test');
select tests.ok((select base_price = 100 and cost is null and margin is null from public.v_products join t8 using (id)), 'comercial vê o preço, sem custo nem margem');
select tests.logout();
select tests.login('estoque@libara.test');
select tests.ok((select public.save_product(null, '{"name":"Do estoque","base_price":5,"cost":2,"unit":"un"}')) is not null, 'estoque cadastra produto com custo');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.v_products) = 0, 'lojista não vê a lista interna');
select tests.fails($$select public.set_product_cost((select id from t8), 1)$$, 'lojista não altera custo', 'permissão');
select tests.fails($$select public.next_product_sku()$$, 'lojista não gera código', 'permissão');
select tests.logout();
select tests.ok(not has_table_privilege('anon', 'public.v_products', 'select') and not has_function_privilege('anon', 'public.save_product(uuid,jsonb,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_product_cost(uuid,numeric)', 'execute'), 'visitante não acessa');
drop table t8, t8k;
