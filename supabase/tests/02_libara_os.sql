-- =============================================================================
-- LIBARA OS — Fase 1: perfis CEO/COO/CCO, multissetorial, funil e tarefas.
-- Roda depois de 01_security_and_rules.sql, no mesmo banco (reusa o schema tests).
-- =============================================================================
\set QUIET on

insert into auth.users (email, raw_app_meta_data, raw_user_meta_data) values
  ('ceo@libara.test', '{"staff_role":"ceo"}', '{"full_name":"Pessoa CEO"}'),
  ('coo@libara.test', '{"staff_role":"coo"}', '{"full_name":"Pessoa COO"}'),
  ('cco@libara.test', '{"staff_role":"cco"}', '{"full_name":"Pessoa CCO"}');

-- -----------------------------------------------------------------------------
-- 0. Ordem real do Supabase Auth: INSERT sem app_metadata, UPDATE em seguida
-- -----------------------------------------------------------------------------
insert into auth.users (email, raw_app_meta_data, raw_user_meta_data) values
  ('auth-real@libara.test', '{"provider":"email"}', '{"full_name":"Criada pelo Auth","phone":"11999990000"}');
select tests.ok(not exists (select 1 from public.profiles where email = 'auth-real@libara.test'), 'login sem documento nem perfil não ganha acesso');
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"staff_role":"sales"}' where email = 'auth-real@libara.test';
select tests.ok((select kind = 'staff' and staff_role = 'sales' and full_name = 'Criada pelo Auth' from public.profiles where email = 'auth-real@libara.test'),
  'perfil da equipe nasce quando o Auth grava o staff_role');
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"staff_role":"ceo"}' where email = 'loja2@cliente.test';
select tests.ok((select kind from public.profiles where email = 'loja2@cliente.test') = 'customer', 'lojista existente não vira equipe por app_metadata');
insert into auth.users (email, raw_app_meta_data, raw_user_meta_data) values ('comprador@cliente.test', '{}', '{"full_name":"Comprador"}');
update auth.users set raw_app_meta_data = jsonb_build_object('invite_customer_id', (select id from public.customers where document = '11222333000181'))
  where email = 'comprador@cliente.test';
select tests.ok((select count(*) from public.customer_users cu join public.customers c on c.id = cu.customer_id where c.document = '11222333000181') = 2,
  'comprador convidado é vinculado à loja');

-- -----------------------------------------------------------------------------
-- 1. Perfis e permissões
-- -----------------------------------------------------------------------------
select tests.login('ceo@libara.test');
select tests.ok((select count(*) from public.my_permissions()) = (select count(*) from public.permissions), 'CEO tem todas as permissões');
select tests.logout();

select tests.login('coo@libara.test');
select tests.ok(public.has_permission('inventory.write') and public.has_permission('suppliers.write') and public.has_permission('orders.write'),
  'COO opera estoque, fornecedores e pedidos');
select tests.ok(not public.has_permission('crm.write') and not public.has_permission('pricing.write')
  and not public.has_permission('staff.manage') and not public.has_permission('finance.read'),
  'COO não altera CRM, preços, equipe nem financeiro');
select tests.fails($$insert into public.leads (company_name) values ('X')$$, 'COO não cadastra lead', 'row-level security');
select tests.logout();

select tests.login('cco@libara.test');
select tests.ok(public.has_permission('crm.write') and public.has_permission('customers.approve') and public.has_permission('orders.write'),
  'CCO cuida de aquisição, clientes e distribuição');
select tests.ok(not public.has_permission('inventory.write') and not public.has_permission('settings.write')
  and not public.has_permission('staff.manage'), 'CCO não lança estoque nem altera configurações ou equipe');
select tests.fails($$insert into public.stock_movements (product_id, type, quantity, unit_cost)
  select id, 'purchase_in', 1, 1 from public.products limit 1$$, 'CCO não lança estoque', 'row-level security');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 2. Escalada de privilégio
-- -----------------------------------------------------------------------------
select tests.login('ceo@libara.test');
insert into public.user_permissions (user_id, permission_code, granted)
  select id, 'staff.manage', true from public.profiles where email = 'coo@libara.test';
select tests.fails($$update public.profiles set is_active = false where id = auth.uid()$$, 'CEO não desativa a si mesmo', 'próprio acesso');
select tests.fails($$update public.profiles set staff_role = 'coo' where id = auth.uid()$$, 'CEO não rebaixa a si mesmo', 'próprio acesso');
select tests.logout();

select tests.login('coo@libara.test');
select tests.ok(public.has_permission('staff.manage'), 'CEO concede gestão de equipe ao COO');
select tests.fails($$update public.profiles set staff_role = 'ceo' where id = auth.uid()$$, 'gestor de equipe não se promove a CEO', 'Somente o CEO');
select tests.fails($$update public.profiles set staff_role = 'admin' where email = 'vendas@libara.test'$$, 'gestor de equipe não cria administrador', 'Somente o CEO');
select tests.fails($$update public.profiles set is_active = false where email = 'ceo@libara.test'$$, 'gestor de equipe não desativa o CEO', 'Somente o CEO');
select tests.fails($$insert into public.user_permissions (user_id, permission_code, granted) values (auth.uid(), 'finance.read', true)$$,
  'gestor de equipe não concede permissão a si mesmo', 'próprias permissões');
select tests.fails($$insert into public.user_permissions (user_id, permission_code, granted)
  select id, 'finance.read', true from public.profiles where email = 'vendas@libara.test'$$,
  'gestor de equipe não concede o que não possui', 'também possui');
update public.profiles set staff_role = 'inventory' where email = 'vendas@libara.test';
select tests.ok((select staff_role from public.profiles where email = 'vendas@libara.test') = 'inventory', 'gestor de equipe altera perfil operacional');
select tests.fails($$update public.profiles set staff_role = 'sales' where email = 'vendas@libara.test'$$,
  'gestor de equipe não atribui perfil com permissões que não possui', 'também possui');
select tests.ok(public.can_assign_role('inventory') and not public.can_assign_role('manager') and not public.can_assign_role('ceo'),
  'can_assign_role limita os perfis oferecidos');
select tests.logout();
update public.profiles set staff_role = 'sales' where email = 'vendas@libara.test';
delete from public.user_permissions where permission_code = 'staff.manage';

-- Pessoa desativada perde o acesso na hora
update public.profiles set is_active = false where email = 'cco@libara.test';
select tests.login('cco@libara.test');
select tests.ok(not public.is_staff() and (select count(*) from public.customers) = 0, 'pessoa desativada perde acesso aos dados');
select tests.logout();
update public.profiles set is_active = true where email = 'cco@libara.test';

-- -----------------------------------------------------------------------------
-- 3. Segmentos e categorias
-- -----------------------------------------------------------------------------
select tests.ok((select count(*) from public.segments) = 0, 'nenhum segmento vem imposto pelo sistema');
select tests.login('cco@libara.test');
insert into public.segments (name) values ('Alimentos e bebidas'), ('Construção'), ('Moda');
select tests.fails($$insert into public.segments (name) values ('MODA')$$, 'segmento duplicado é recusado', 'duplicate key');
select tests.fails($$insert into public.categories (name) values ('Teste')$$, 'CCO não cria categoria de produto', 'row-level security');
select tests.logout();

select tests.login('coo@libara.test');
insert into public.categories (name, segment_id) select 'Hidráulica', id from public.segments where name = 'construção';
insert into public.categories (name, parent_id) select 'Tubos', id from public.categories where name = 'Hidráulica';
insert into public.categories (name, parent_id) select 'Tubos', id from public.categories where name = 'Bebidas';
select tests.ok((select count(distinct slug) from public.categories where name = 'Tubos') = 2, 'mesmo nome em categorias diferentes gera slugs únicos');
select tests.fails($$insert into public.categories (name, parent_id) select 'tubos', id from public.categories where name = 'Hidráulica'$$,
  'subcategoria duplicada no mesmo nível é recusada', 'duplicate key');
select tests.fails($$update public.categories set parent_id = (select id from public.categories where slug = 'tubos') where name = 'Hidráulica'$$,
  'categoria não entra em ciclo', 'dentro dela mesma');
select tests.fails($$delete from public.categories where name = 'Hidráulica'$$, 'categoria com subcategoria não é excluída', 'tem subcategorias');
select tests.fails($$delete from public.categories where name = 'Cabos'$$, 'categoria com produto não é excluída', 'tem produtos');
select tests.fails($$delete from public.segments where name = 'Construção'$$, 'segmento em uso não é excluído', 'foreign key');
select tests.logout();

select tests.login('vendas@libara.test');
select tests.fails($$insert into public.segments (name) values ('Pet')$$, 'sem segments.write não cria segmento', 'row-level security');
select tests.logout();

insert into auth.users (email, raw_user_meta_data) values ('constr@cliente.test',
  '{"person_type":"PF","document":"111.444.777-35","legal_name":"Casa da Obra","contact_name":"Lia","phone":"1","business_segment":"construcao"}');
select tests.ok((select s.name = 'Construção' from public.customers c join public.segments s on s.id = c.segment_id where c.document = '11144477735'),
  'cadastro do lojista é vinculado ao segmento (ignora acento e caixa)');

-- -----------------------------------------------------------------------------
-- 4. Quantidades fracionadas
-- -----------------------------------------------------------------------------
select tests.login('coo@libara.test');
insert into public.products (sku, name, slug, base_price, unit, allow_fraction, min_order_qty)
  values ('GR-001', 'Café em grão', 'cafe-em-grao', 40, 'kg', true, 0.5);
insert into public.stock_movements (product_id, type, quantity, unit_cost) select id, 'purchase_in', 12.5, 22 from public.products where sku = 'GR-001';
select tests.ok((select stock_quantity from public.products where sku = 'GR-001') = 12.5, 'produto por peso aceita 12,5 kg');
select tests.fails($$insert into public.stock_movements (product_id, type, quantity, unit_cost) select id, 'purchase_in', 1.5, 1 from public.products where sku = 'LB-CB-001'$$,
  'produto por unidade recusa fração', 'não aceita quantidade fracionada (1.5)');
select tests.ok((select line_total from public.quote_for_customer(null, (select id from public.products where sku = 'GR-001'), 0.75)) = 30.00,
  'preço calculado para 0,75 kg = 30,00');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 5. Funil
-- -----------------------------------------------------------------------------
select tests.ok((select string_agg(name, ' > ' order by sort_order) from public.pipeline_stages) =
  'Lead identificado > Lead qualificado > Contato realizado > Em negociação > Proposta enviada > Venda fechada > Perdido',
  'funil com as sete etapas da LIBARA');

select tests.login('cco@libara.test');
insert into public.leads (company_name, contact_name, whatsapp, city, state, segment_id, products_sold, purchase_potential, rating, source, owner_id)
  select 'Mercado Teste', 'Rui', '11999990000', 'Campinas', 'SP', id, 'Bebidas', 15000, 'A', 'Indicação', auth.uid()
  from public.segments where name = 'Alimentos e bebidas';
insert into public.opportunities (title, lead_id, stage_id, owner_id)
  select 'Primeira compra', l.id, s.id, auth.uid() from public.leads l, public.pipeline_stages s where l.company_name = 'Mercado Teste' and s.code = 'identified';
select tests.fails($$update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'lost')$$,
  'perda exige motivo', 'motivo da perda');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'lost'), lost_reason = 'Preço';
select tests.ok((select lost and closed_at is not null from public.opportunities), 'etapa Perdido marca a oportunidade como perdida');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'negotiating');
select tests.ok((select not lost and closed_at is null and lost_reason is null from public.opportunities), 'reabrir limpa o resultado');
select tests.ok((select count(*) from public.opportunity_stage_history) = 3, 'histórico do funil registra cada mudança');
select tests.fails($$delete from public.opportunity_stage_history$$, 'histórico do funil não pode ser apagado', 'permission denied');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 6. Tarefas
-- -----------------------------------------------------------------------------
select tests.login('vendas@libara.test');
insert into public.tasks (title) values ('Ligar para a loja');
select tests.fails($$insert into public.tasks (title, assignee_id) select 'Tarefa alheia', id from public.profiles where email = 'coo@libara.test'$$,
  'sem tasks.manage não atribui tarefa a outra pessoa', 'row-level security');
select tests.logout();

select tests.login('coo@libara.test');
insert into public.tasks (title, assignee_id, due_at) select 'Conferir estoque', id, now() + interval '1 day' from public.profiles where email = 'estoque@libara.test';
select tests.ok((select count(*) from public.tasks) = 2, 'COO acompanha as tarefas de todos');
select tests.logout();

select tests.login('estoque@libara.test');
select tests.ok((select count(*) from public.tasks) = 1, 'cada pessoa vê somente as próprias tarefas');
select tests.ok((select count(*) from public.notifications where type = 'task.assigned') = 1, 'responsável é notificado da nova tarefa');
update public.tasks set status = 'done';
select tests.ok((select completed_at is not null from public.tasks), 'conclusão registra a data');
select tests.logout();

select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.tasks) = 0 and (select count(*) from public.leads) = 0
  and (select count(*) from public.supplier_negotiations) = 0, 'lojista não vê tarefas, leads nem negociações');
select tests.fails($$insert into public.tasks (title) values ('Invasão')$$, 'lojista não cria tarefa');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 7. Garantias gerais
-- -----------------------------------------------------------------------------
select tests.ok(not exists (select 1 from pg_tables where schemaname = 'public' and not rowsecurity), 'RLS ligado em todas as tabelas');
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), 'toda função SECURITY DEFINER fixa o search_path');
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('compute_price','setting','notify_user','notify_staff','has_permission_for')
    and has_function_privilege('authenticated', p.oid, 'execute')), 'funções internas continuam fechadas para usuários');
