-- =============================================================================
-- Testes de integração do banco LIBARA (rodar após 00_supabase_stub + migrations)
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/01_security_and_rules.sql
-- Cada verificação imprime "ok - ..." ou interrompe com erro.
-- =============================================================================
\set QUIET on
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALHOU: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- Executa SQL e confirma que dá erro (opcionalmente contendo um trecho)
create or replace function tests.fails(sql text, msg text, expect text default null) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if expect is not null and position(expect in sqlerrm) = 0 then
      raise exception 'FALHOU: % (erro inesperado: %)', msg, sqlerrm;
    end if;
    raise notice 'ok - % [%]', msg, sqlerrm;
    return;
  end;
  raise exception 'FALHOU: % (não gerou erro)', msg;
end $$;
grant execute on all functions in schema tests to anon, authenticated;

create or replace function tests.login(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from auth.users where email = p_email), false);
  execute 'set role authenticated';
end $$;
create or replace function tests.logout() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;
grant execute on all functions in schema tests to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Documentos
-- -----------------------------------------------------------------------------
select tests.ok(public.is_valid_cpf('529.982.247-25'), 'CPF válido aceito');
select tests.ok(not public.is_valid_cpf('529.982.247-24'), 'CPF com DV errado rejeitado');
select tests.ok(not public.is_valid_cpf('111.111.111-11'), 'CPF com dígitos repetidos rejeitado');
select tests.ok(public.is_valid_cnpj('11.222.333/0001-81'), 'CNPJ numérico válido aceito');
select tests.ok(not public.is_valid_cnpj('11.222.333/0001-80'), 'CNPJ numérico inválido rejeitado');
select tests.ok(public.is_valid_cnpj('12.ABC.345/01DE-35'), 'CNPJ alfanumérico (exemplo oficial RFB) aceito');
select tests.ok(not public.is_valid_cnpj('12.ABC.345/01DE-36'), 'CNPJ alfanumérico inválido rejeitado');

-- -----------------------------------------------------------------------------
-- 2. Usuários: funcionários (app_metadata) e cadastro de clientes (user_metadata)
-- -----------------------------------------------------------------------------
insert into auth.users (email, raw_app_meta_data, raw_user_meta_data) values
  ('admin@libara.test',   '{"staff_role":"admin"}',     '{"full_name":"Admin"}'),
  ('vendas@libara.test',  '{"staff_role":"sales"}',     '{"full_name":"Vendedor"}'),
  ('estoque@libara.test', '{"staff_role":"inventory"}', '{"full_name":"Estoquista"}'),
  ('fin@libara.test',     '{"staff_role":"finance"}',   '{"full_name":"Financeiro"}');

insert into auth.users (email, raw_user_meta_data) values
  ('loja1@cliente.test', '{"customer_type":"retailer","person_type":"PJ","document":"11.222.333/0001-81",
    "legal_name":"Loja Um LTDA","trade_name":"Loja Um","contact_name":"Ana","phone":"11999990000",
    "address":{"zip_code":"01310-100","street":"Av. Paulista","number":"1000","district":"Bela Vista","city":"São Paulo","state":"sp"}}'),
  ('loja2@cliente.test', '{"customer_type":"reseller","person_type":"PF","document":"529.982.247-25",
    "legal_name":"Bruno Revenda","contact_name":"Bruno","phone":"21988880000"}'),
  -- Tentativa de se cadastrar como admin pelo user_metadata (deve virar cliente comum)
  ('golpe@cliente.test', '{"staff_role":"admin","customer_type":"retailer","person_type":"PJ","document":"12ABC34501DE35",
    "legal_name":"Teste Alfa","contact_name":"X","phone":"1"}');

select tests.ok((select kind from public.profiles p join auth.users u on u.id=p.id where u.email='admin@libara.test') = 'staff',
  'funcionário criado via app_metadata');
select tests.ok((select kind from public.profiles p join auth.users u on u.id=p.id where u.email='golpe@cliente.test') = 'customer',
  'staff_role em user_metadata é ignorado (vira cliente)');
select tests.ok((select status from public.customers where document='11222333000181') = 'pending', 'cliente nasce pendente');
select tests.ok((select count(*) from public.customer_addresses a join public.customers c on c.id=a.customer_id
                 where c.document='11222333000181' and a.state='SP' and a.zip_code='01310100') = 1, 'endereço salvo e normalizado');
select tests.ok((select count(*) from public.notifications n join auth.users u on u.id=n.user_id
                 where n.type='customer.created' and u.email='admin@libara.test') = 3, 'admin notificado de 3 novos cadastros');
select tests.ok((select count(*) from public.notifications n join auth.users u on u.id=n.user_id
                 where n.type='customer.created' and u.email='vendas@libara.test') = 0, 'vendedor sem customers.approve não é notificado');

select tests.fails($$insert into auth.users (email, raw_user_meta_data) values ('dup@x.test',
  '{"person_type":"PJ","document":"11222333000181","legal_name":"Dup","contact_name":"D","phone":"1"}')$$,
  'documento duplicado bloqueia o cadastro', 'Documento já cadastrado');
select tests.fails($$insert into auth.users (email, raw_user_meta_data) values ('inv@x.test',
  '{"person_type":"PJ","document":"11222333000180","legal_name":"Inv","contact_name":"I","phone":"1"}')$$,
  'CNPJ inválido bloqueia o cadastro', 'customers_document_chk');

-- -----------------------------------------------------------------------------
-- 3. Visitante (anon)
-- -----------------------------------------------------------------------------
select tests.ok((select count(*) from public.categories) = 0, 'sistema nasce sem categorias fixas (multissetorial)');
insert into public.categories (name, active) values ('Cabos', true), ('Bebidas', true), ('Inativa', false);
set role anon;
select tests.fails('select * from public.customers', 'anon não lê clientes', 'permission denied');
select tests.fails('select * from public.products', 'anon não lê tabela de produtos (preço)', 'permission denied');
select tests.ok((select count(*) from public.categories) = 2, 'anon lê somente categorias ativas');
select tests.ok((select count(*) from public.settings where key='max_total_discount_percent') = 0, 'anon não lê configuração privada');
select tests.fails($$select public.setting('max_total_discount_percent')$$, 'anon não executa setting() interno', 'permission denied');
reset role;

-- -----------------------------------------------------------------------------
-- 4. Isolamento entre clientes + cliente pendente
-- -----------------------------------------------------------------------------
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.customers) = 1, 'cliente vê apenas o próprio cadastro');
select tests.ok((select count(*) from public.customer_addresses) = 1, 'cliente vê apenas os próprios endereços');
select tests.ok((select count(*) from public.profiles) = 1, 'cliente vê apenas o próprio perfil');
select tests.ok((select count(*) from public.products) = 0, 'cliente pendente não vê tabela de preços');
select tests.fails($$update public.customers set status='approved'$$, 'cliente não se autoaprova', 'Somente a equipe');
select tests.fails($$update public.customers set tier_id=(select id from public.customer_tiers where code='vip')$$,
  'cliente não muda o próprio nível', 'Somente a equipe');
update public.customers set trade_name = 'Loja Um Centro';
select tests.ok((select trade_name from public.customers) = 'Loja Um Centro', 'cliente edita dados permitidos');
select tests.fails($$update public.profiles set kind='staff', staff_role='admin' where id = auth.uid()$$,
  'cliente não se promove a funcionário', 'Alteração não permitida');
select tests.fails($$select public.set_customer_status((select id from public.customers limit 1), 'approved')$$,
  'cliente não chama aprovação', 'Sem permissão');
select tests.fails($$select * from public.my_price((select id from public.categories limit 1))$$,
  'pendente não consulta preço', 'não aprovado');
select tests.ok((select count(*) from public.audit_logs) = 0, 'cliente não lê auditoria');
select tests.logout();

select tests.login('loja2@cliente.test');
select tests.ok((select count(*) from public.customers where document='11222333000181') = 0, 'outro cliente não enxerga a Loja Um');
select tests.ok((select count(*) from public.customer_addresses) = 0, 'outro cliente não enxerga endereços alheios');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 5. Permissões da equipe e aprovação
-- -----------------------------------------------------------------------------
select tests.login('vendas@libara.test');
select tests.ok((select count(*) from public.customers) = 3, 'comercial vê todos os clientes');
select tests.ok((select count(*) from public.product_costs) = 0 and not public.has_permission('inventory.read'), 'comercial não tem acesso a custos');
select tests.fails($$select public.set_customer_status((select id from public.customers where document='11222333000181'), 'approved')$$,
  'comercial sem customers.approve não aprova', 'Sem permissão');
select tests.ok((select count(*) from public.payables) = 0, 'comercial não vê contas a pagar');
select tests.logout();

select tests.login('admin@libara.test');
select public.set_customer_status(id, 'approved') from public.customers where document='11222333000181';
select tests.ok((select c.status = 'approved' and t.code = 'bronze' from public.customers c join public.customer_tiers t on t.id=c.tier_id
                 where c.document='11222333000181'), 'admin aprova e nível padrão Bronze é atribuído');
select tests.fails($$select public.set_customer_status((select id from public.customers where document='52998224725'), 'blocked')$$,
  'bloqueio exige motivo', 'Informe o motivo');
select public.set_customer_status(id, 'blocked', 'Inadimplência') from public.customers where document='52998224725';
select tests.ok((select count(*) from public.audit_logs where action like 'customer.status.%') = 2, 'aprovação e bloqueio auditados');
-- Exceção individual: tirar customers.write de um vendedor
insert into public.user_permissions (user_id, permission_code, granted)
select id, 'customers.write', false from public.profiles where email='vendas@libara.test';
select tests.fails($$update public.profiles set staff_role='sales' where id = auth.uid()$$,
  'admin não remove o próprio acesso', 'próprio acesso');
select tests.logout();
select tests.ok(not public.has_permission_for((select id from auth.users where email='vendas@libara.test'), 'customers.write'),
  'revogação individual sobrepõe o padrão do perfil');

select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.notifications where type='customer.approved') = 1, 'cliente recebe notificação de aprovação');
select tests.fails($$update public.notifications set title='x'$$, 'cliente não edita conteúdo da notificação', 'permission denied');
update public.notifications set read_at = now();
select tests.ok((select count(*) from public.notifications where read_at is null) = 0, 'cliente marca notificação como lida');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 6. Catálogo, estoque e custo médio
-- -----------------------------------------------------------------------------
select tests.login('estoque@libara.test');
insert into public.products (sku, name, slug, category_id, brand_id, base_price, min_stock)
values ('LB-CB-001', 'Cabo USB-C 1m', 'cabo-usb-c-1m',
        (select id from public.categories where slug='cabos'), (select id from public.brands where slug='libara'), 20.00, 5);
select tests.fails($$insert into public.products (sku, name, slug, base_price, stock_quantity) values ('X','X','x',1,10)$$,
  'produto não nasce com estoque', 'estoque zero');
insert into public.stock_movements (product_id, type, quantity, unit_cost, reference_type)
  select id, 'purchase_in', 100, 8.00, 'manual' from public.products where sku='LB-CB-001';
insert into public.stock_movements (product_id, type, quantity, unit_cost, reference_type)
  select id, 'purchase_in', 100, 10.00, 'manual' from public.products where sku='LB-CB-001';
select tests.ok((select stock_quantity from public.products where sku='LB-CB-001') = 200, 'entradas atualizam o saldo');
select tests.ok((select average_cost from public.product_costs c join public.products p on p.id=c.product_id where p.sku='LB-CB-001') = 9.00,
  'custo médio ponderado = 9,00');
select tests.fails($$update public.products set stock_quantity = 999 where sku='LB-CB-001'$$,
  'saldo não pode ser editado diretamente', 'movimentação');
select tests.fails($$insert into public.stock_movements (product_id, type, quantity) select id, 'adjustment_out', -500 from public.products where sku='LB-CB-001'$$,
  'saída maior que o saldo é bloqueada', 'Estoque insuficiente');
select tests.fails($$insert into public.stock_movements (product_id, type, quantity) select id, 'sale_out', -1 from public.products where sku='LB-CB-001'$$,
  'saída por venda não pode ser lançada manualmente', 'row-level security');
insert into public.stock_movements (product_id, type, quantity, note)
  select id, 'adjustment_out', -196, 'Avaria' from public.products where sku='LB-CB-001';
select tests.fails($$delete from public.stock_movements$$, 'movimentações são imutáveis', 'permission denied');
select tests.logout();
select tests.ok((select count(*) from public.notifications n join auth.users u on u.id = n.user_id
                 where n.type='stock.low' and u.email='estoque@libara.test') = 1, 'alerta de estoque baixo enviado ao estoque');

-- Repor saldo (superusuário, fora de RLS) para os testes de preço/vitrine
insert into public.stock_movements (product_id, type, quantity, unit_cost)
  select id, 'purchase_in', 96, 9.00 from public.products where sku='LB-CB-001';

-- -----------------------------------------------------------------------------
-- 7. Motor de preços
-- -----------------------------------------------------------------------------
update public.customer_tiers set discount_percent = 5 where code = 'bronze';
insert into public.discount_rules (name, scope, category_id, discount_percent, is_promotion)
  values ('Semana dos cabos', 'category', (select id from public.categories where slug='cabos'), 10, true);
insert into public.discount_rules (name, scope, discount_percent) values ('Geral 3%', 'all', 3);
insert into public.quantity_breaks (category_id, min_quantity, discount_percent)
  values ((select id from public.categories where slug='cabos'), 50, 4);

select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.products) = 1, 'cliente aprovado vê produtos com preço');
-- 20,00 × 0,95 × 0,90 = 17,10
select tests.ok((select unit_price from public.my_price((select id from public.products where sku='LB-CB-001'), 1)) = 17.10,
  'nível 5% + melhor regra 10% (não acumula com 3%) = 17,10');
-- 20,00 × 0,95 × 0,90 × 0,96 = 16,416 → 16,42
select tests.ok((select unit_price from public.my_price((select id from public.products where sku='LB-CB-001'), 50)) = 16.42,
  'faixa de quantidade 50+ (4%) aplicada = 16,42');
select tests.ok((select rule_name from public.my_price((select id from public.products where sku='LB-CB-001'), 1)) = 'Semana dos cabos',
  'regra aplicada é identificada');
select tests.ok((select count(*) from public.discount_rules) = 2, 'cliente vê as promoções que valem para ele');
select tests.fails($$select public.compute_price(null, (select id from public.products limit 1), 1)$$,
  'cliente não chama o motor interno para outro cliente', 'permission denied');
select tests.ok((select count(*) from public.product_costs) = 0, 'cliente não vê custos');
select tests.logout();

-- Teto de desconto
update public.settings set value = '15' where key = 'max_total_discount_percent';
select tests.login('loja1@cliente.test');
select tests.ok((select unit_price from public.my_price((select id from public.products where sku='LB-CB-001'), 50)) = 17.00,
  'teto de desconto (15%) respeitado = 17,00');
select tests.logout();
update public.settings set value = '60' where key = 'max_total_discount_percent';

-- Tabela de preço personalizada
insert into public.price_lists (name) values ('Especial Loja Um');
insert into public.price_list_items select pl.id, p.id, 18.00 from public.price_lists pl, public.products p where p.sku='LB-CB-001';
update public.customers set price_list_id = (select id from public.price_lists where name='Especial Loja Um') where document='11222333000181';
select tests.login('loja1@cliente.test');
select tests.ok((select list_price from public.my_price((select id from public.products where sku='LB-CB-001'), 1)) = 18.00,
  'tabela personalizada substitui o preço base');
select tests.logout();

-- Vitrine pública
set role anon;
select tests.ok((select public_price is null and availability = 'in_stock' from public.v_catalog where sku='LB-CB-001'),
  'vitrine pública sem preço por padrão, com disponibilidade');
reset role;
update public.settings set value='true' where key='show_prices_public';
set role anon;
select tests.ok((select public_price from public.v_catalog where sku='LB-CB-001') = 20.00, 'preço público quando configurado');
reset role;
update public.settings set value='false' where key='show_prices_public';

-- Busca
select tests.ok((select count(*) from public.products where search @@ websearch_to_tsquery('portuguese', public.f_unaccent('cabo'))) = 1,
  'busca textual encontra o produto');

-- -----------------------------------------------------------------------------
-- 8. Pedidos: fluxo de status e visibilidade
-- -----------------------------------------------------------------------------
insert into public.orders (customer_id, payment_method, subtotal, discount_total, shipping_total, total, shipping_address)
select id, 'pix', 100, 10, 5, 95, '{}' from public.customers where document='11222333000181';
select tests.ok((select number ~ '^LB\d{4}-\d{6}$' from public.orders limit 1), 'número do pedido gerado');
select tests.ok((select count(*) from public.order_status_history) = 1, 'histórico registra status inicial');
select tests.fails($$update public.orders set status='shipped'$$, 'não pula etapas de status', 'Transição de status inválida');
update public.orders set status = 'payment_approved';
select tests.ok((select paid_at is not null from public.orders limit 1), 'data de pagamento preenchida automaticamente');

select tests.login('loja2@cliente.test');
select tests.ok((select count(*) from public.orders) = 0, 'outro cliente não vê o pedido');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.orders) = 1 and (select count(*) from public.order_status_history) = 2,
  'cliente vê o próprio pedido e o histórico');
update public.orders set status='cancelled';
select tests.ok((select status from public.orders limit 1) = 'payment_approved', 'cliente não altera status diretamente (RLS ignora)');
select tests.logout();
