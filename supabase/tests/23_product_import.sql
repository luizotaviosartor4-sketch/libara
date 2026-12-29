-- =============================================================================
-- LIBARA OS — Importação de produtos e marca. Roda depois de 22_scripts.sql.
-- =============================================================================
\set QUIET on
insert into public.suppliers (legal_name) values ('T23 Forn');
insert into public.brands (name, slug) values ('T23 Marca', 't23-marca');
select tests.login('coo@libara.test');
select tests.ok(public.import_products('[
  {"name":"T23 Copo","sku":"T23-1","base_price":15,"cost":10,"unit":"un","new_category":"T23 Casa","brand":"t23 marca","stock":12},
  {"name":"T23 Prato","sku":"","base_price":9.9,"cost":null,"unit":"cx","new_category":"t23 casa","brand":"T23 Nova","stock":0},
  {"name":"T23 Arroz","base_price":5,"unit":"kg","allow_fraction":true,"stock":2.5}]', (select id from public.suppliers where legal_name = 'T23 Forn')) = 3, 'importa as linhas');
select tests.ok((select base_price = 15 and cost = 10 and available_quantity = 12 and category_name = 'T23 Casa' and supplier_name = 'T23 Forn' and not cost_from_purchases from public.v_products where sku = 'T23-1'),
  'preço, custo, estoque, categoria e fornecedor');
select tests.ok((select count(*) = 1 from public.categories where lower(name) = 't23 casa') and (select category_name = 'T23 Casa' from public.v_products where name = 'T23 Prato'), 'a categoria nova é criada uma vez');
select tests.ok((select b.name = 'T23 Marca' from public.products p join public.brands b on b.id = p.brand_id where p.sku = 'T23-1') and (select count(*) = 1 from public.brands where name = 'T23 Nova'), 'usa a marca que existe e cria a que falta');
select tests.ok((select available_quantity = 0 and sku like 'LIB-%' and cost is null from public.v_products where name = 'T23 Prato') and (select available_quantity = 2.5 from public.v_products where name = 'T23 Arroz'), 'código automático, sem estoque nem custo inventado');
select tests.ok((select count(*) = 1 and bool_and(type = 'inventory' and unit_cost is null) from public.stock_movements m join public.products p on p.id = m.product_id where p.sku = 'T23-1'), 'estoque entra como contagem, não como compra');
select tests.fails($$select public.import_products('[{"name":"T23 Novo","base_price":1,"unit":"un"},{"name":"T23 X","sku":"t23-1","base_price":1,"unit":"un"}]')$$, 'código repetido recusa todas', 'duplicate');
select tests.fails($$select public.import_products('[{"name":"T23 Novo","base_price":1,"unit":"un"},{"name":"t23 prato","base_price":1,"unit":"un"}]')$$, 'nome repetido sem código recusa todas', 'já está cadastrado');
select tests.fails($$select public.import_products('[{"name":"T23 Dois","base_price":1,"unit":"un"},{"name":"t23 dois","base_price":1,"unit":"un"}]')$$, 'nome repetido na própria lista', 'repetido');
select tests.ok((select count(*) = 0 from public.products where name = 'T23 Novo'), 'e nada entra pela metade');
select tests.fails($$select public.import_products('[]')$$, 'lista vazia', '1 a 500');
select public.set_product_brand((select id from public.products where sku = 'T23-1'), '  ');
select tests.ok((select brand_id is null from public.products where sku = 'T23-1'), 'marca em branco tira a marca');
select tests.logout();
-- Cadastra produtos, mas não gerencia fornecedores: ligar um é recusado.
select tests.login('estoque@libara.test');
select tests.fails($$select public.import_products('[{"name":"T23 E","base_price":1,"unit":"un"}]', '00000000-0000-0000-0000-000000000001')$$, 'sem permissão de fornecedor', 'fornecedores');
select tests.ok(public.import_products('[{"name":"T23 E","base_price":1,"unit":"un","stock":1}]') = 1, 'estoque importa produtos');
select tests.logout();
select tests.login('vendas@libara.test');
select tests.fails($$select public.import_products('[{"name":"T23 V","base_price":1,"unit":"un"}]')$$, 'vendas não importa', 'permissão');
select tests.fails($$select public.set_product_brand((select id from public.products limit 1), 'X')$$, 'nem muda a marca', 'permissão');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.fails($$select public.import_products('[{"name":"T23 L","base_price":1,"unit":"un"}]')$$, 'lojista não importa', 'permissão');
select tests.logout();
select tests.ok(not has_function_privilege('anon', 'public.import_products(jsonb,uuid)', 'execute') and not has_function_privilege('anon', 'public.set_product_brand(uuid,text)', 'execute'), 'visitante não acessa');
