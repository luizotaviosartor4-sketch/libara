-- =============================================================================
-- Etapa 2 — catálogo, busca, vitrines e favoritos
-- Parte do estado deixado por 01_security_and_rules.sql (Loja Um aprovada no
-- nível Bronze, produto LB-CB-001 na categoria "cabos" com promoção ativa).
-- =============================================================================
\set QUIET on

-- -----------------------------------------------------------------------------
-- 1. Slugs, SKU e categorias
-- -----------------------------------------------------------------------------
select tests.login('estoque@libara.test');
insert into public.categories (name, slug) values ('Áudio', '');
select tests.ok((select slug from public.categories where name='Áudio') = 'audio', 'slug de categoria gerado sem acento');
update public.categories set parent_id = (select id from public.categories where slug='audio') where slug='fones-de-ouvido';
insert into public.products (sku, name, slug, category_id, brand_id, base_price, is_featured, launched_at)
values ('  lb-fn-010 ', 'Fone Bluetooth Pro', '',
        (select id from public.categories where slug='audio'), (select id from public.brands where slug='libara'),
        89.90, true, current_date);
select tests.ok((select sku::text from public.products where name='Fone Bluetooth Pro') = 'LB-FN-010', 'SKU normalizado em maiúsculas');
select tests.ok((select slug from public.products where sku='LB-FN-010') = 'fone-bluetooth-pro', 'slug gerado a partir do nome');

insert into public.products (sku, name, slug, category_id, base_price)
values ('LB-FN-011', 'Fone Bluetooth Pro', 'fone-bluetooth-pro', (select id from public.categories where slug='audio'), 99.90);
select tests.ok((select slug from public.products where sku='LB-FN-011') = 'fone-bluetooth-pro-2', 'slug repetido recebe sufixo');

insert into public.stock_movements (product_id, type, quantity, unit_cost)
  select id, 'purchase_in', 30, 40 from public.products where sku='LB-FN-010';

insert into public.categories (name, slug) values ('Cabos', 'cabos');
select tests.ok((select count(*) from public.categories where slug='cabos-2') = 1, 'slug de categoria repetido recebe sufixo');
delete from public.categories where slug='cabos-2';
update public.products set category_id = (select id from public.categories where slug='fones-de-ouvido') where sku='LB-FN-011';
select tests.fails($$update public.categories set parent_id = (select id from public.categories where slug='fones-de-ouvido') where slug='audio'$$,
  'categoria não pode ficar dentro da própria subcategoria', 'dentro dela mesma');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 2. Busca (visitante)
-- -----------------------------------------------------------------------------
set role anon;
select tests.ok((select count(*) from public.search_catalog()) = 3, 'catálogo lista todos os produtos ativos');
select tests.ok((select total_count from public.search_catalog(p_limit => 1) limit 1) = 3, 'total vem junto com a página');
select tests.ok((select count(*) from public.search_catalog('fon')) = 2, 'busca por prefixo ("fon" → fone)');
select tests.ok((select count(*) from public.search_catalog('bluetooth fone')) = 2, 'busca com várias palavras em qualquer ordem');
select tests.ok((select count(*) from public.search_catalog('CABOS')) = 1, 'busca ignora maiúsculas e plural');
select tests.ok((select sku from public.search_catalog('lb-fn-010') limit 1) = 'LB-FN-010', 'busca por SKU exato vem primeiro');
select tests.ok((select count(*) from public.search_catalog('100%_x')) = 0, 'caracteres curinga não quebram a busca');
select tests.ok((select count(*) from public.search_catalog(p_category => 'audio')) = 2, 'filtro de categoria inclui subcategorias');
select tests.ok((select count(*) from public.search_catalog(p_category => 'nao-existe')) = 0, 'categoria inexistente não retorna nada');
select tests.ok((select count(*) from public.search_catalog(p_brand => 'libara')) = 2, 'filtro por marca');
select tests.ok((select count(*) from public.search_catalog(p_availability => 'in_stock')) = 2, 'filtro "em estoque" exclui esgotados');
select tests.ok((select count(*) from public.search_catalog(p_new => true)) = 1, 'filtro de lançamentos');
select tests.ok((select count(*) from public.search_catalog(p_featured => true)) = 1, 'filtro de destaques');
select tests.ok((select sku from public.search_catalog() limit 1) = 'LB-FN-010', 'ordem padrão começa pelos destaques');
select tests.ok((select count(*) from public.search_catalog(p_offers => true)) = 1
  and (select sku from public.search_catalog(p_offers => true) limit 1) = 'LB-CB-001', 'ofertas mostram só produtos em promoção');
select tests.ok((select public_price from public.search_catalog('cabo') limit 1) is null, 'visitante não recebe preço');
select tests.fails($$select public.recommended_for_me()$$, 'visitante não chama recomendados', 'permission denied');
select tests.fails($$select * from public.discount_rules$$, 'visitante não lê regras de desconto', 'permission denied');
reset role;

-- Promoção exclusiva de nível: só quem é do nível vê a oferta
insert into public.discount_rules (name, scope, product_id, target, tier_id, discount_percent, is_promotion)
values ('Fone Bronze', 'product', (select id from public.products where sku='LB-FN-010'),
        'tier', (select id from public.customer_tiers where code='bronze'), 7, true);
set role anon;
select tests.ok(not public.product_on_promotion((select id from public.v_catalog where sku='LB-FN-010')),
  'visitante não vê promoção exclusiva de nível');
reset role;
select tests.login('loja1@cliente.test');
select tests.ok(public.product_on_promotion((select id from public.products where sku='LB-FN-010')),
  'cliente do nível vê a promoção exclusiva');
select tests.ok((select count(*) from public.search_catalog(p_offers => true)) = 2, 'ofertas do cliente incluem as do nível');
select tests.logout();
select tests.login('loja2@cliente.test');
select tests.ok(not public.product_on_promotion((select id from public.categories limit 1)), 'id que não é produto não está em promoção');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 3. Mais vendidos e recomendados
-- -----------------------------------------------------------------------------
insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, line_total)
select o.id, p.id, p.sku, p.name, 10, 20, 17.10, 171 from public.orders o, public.products p where p.sku = 'LB-CB-001' limit 1;
set role anon;
select tests.ok((select product_id from public.catalog_best_sellers(5)) = (select id from public.v_catalog where sku='LB-CB-001'),
  'mais vendidos considera pedidos não cancelados');
select tests.ok((select sku from public.search_catalog(p_sort => 'best_selling') limit 1) = 'LB-CB-001', 'ordenação por mais vendidos');
reset role;

select id as other_customer from public.customers where document='52998224725' \gset
select tests.login('loja1@cliente.test');
insert into public.favorites (customer_id, product_id)
  select public.current_customer_id(), id from public.products where sku='LB-FN-011';
select tests.ok((select count(*) from public.favorites) = 1, 'cliente favorita produto');
-- Interesse em áudio (favorito) → recomenda o fone com estoque que ele ainda não favoritou
select tests.ok((select count(*) from public.recommended_for_me()) = 1
  and (select p.sku::text from public.products p where p.id = (select public.recommended_for_me() limit 1)) = 'LB-FN-010',
  'recomendados vêm das categorias de interesse, com estoque');
select tests.fails(format($$insert into public.favorites (customer_id, product_id)
  select %L, id from public.products where sku='LB-FN-010'$$, :'other_customer'),
  'cliente não cria favorito para outra empresa', 'row-level security');
select tests.logout();

select tests.login('loja2@cliente.test');
select tests.ok((select count(*) from public.favorites) = 0, 'outro cliente não vê os favoritos');
select tests.ok((select count(*) from public.recommended_for_me()) = 0, 'cliente pendente não recebe recomendados');
select tests.logout();

select tests.login('vendas@libara.test');
select tests.ok((select count(*) from public.favorites) = 1, 'comercial consulta favoritos dos clientes');
select tests.fails($$insert into public.products (sku, name, slug, base_price) values ('Z1','Z','',1)$$,
  'comercial não cadastra produto', 'row-level security');
select tests.logout();

select tests.login('admin@libara.test');
insert into public.customer_notes (customer_id, note)
  select id, 'Prefere entregas às terças' from public.customers where document='11222333000181';
delete from public.customer_notes where note like 'Prefere%';
select tests.ok((select count(*) from public.customer_notes where note like 'Prefere%') = 0, 'autor apaga a própria nota');
select tests.logout();

select tests.login('fin@libara.test');
select tests.ok((select count(*) from public.favorites) = 1, 'financeiro (customers.read) consulta favoritos');
select tests.logout();
