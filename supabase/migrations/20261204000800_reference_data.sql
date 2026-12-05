-- =============================================================================
-- LIBARA — 0008 DADOS DE REFERÊNCIA (configuração, não dados fictícios)
-- Permissões, perfis, níveis comerciais, etapas do funil, configurações iniciais,
-- categorias do segmento e plano de contas básico. Tudo editável pelo admin.
-- Os percentuais dos níveis começam em 0%: o administrador define as condições reais.
-- =============================================================================

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

insert into public.permissions (code, module, description) values
  ('dashboard.view',     'dashboard',   'Ver dashboard e indicadores'),
  ('products.read',      'produtos',    'Ver produtos (inclui inativos)'),
  ('products.write',     'produtos',    'Cadastrar e editar produtos, categorias e marcas'),
  ('inventory.read',     'estoque',     'Ver estoque, movimentações e custos'),
  ('inventory.write',    'estoque',     'Lançar entradas, saídas, ajustes e inventários'),
  ('customers.read',     'clientes',    'Ver clientes'),
  ('customers.write',    'clientes',    'Editar clientes'),
  ('customers.approve',  'clientes',    'Aprovar, reprovar e bloquear clientes'),
  ('pricing.write',      'precos',      'Gerenciar níveis, tabelas de preço, descontos e promoções'),
  ('orders.read',        'pedidos',     'Ver pedidos'),
  ('orders.write',       'pedidos',     'Alterar status, cancelar e anotar pedidos'),
  ('finance.read',       'financeiro',  'Ver contas, fluxo de caixa e resultados'),
  ('finance.write',      'financeiro',  'Lançar e baixar contas a pagar/receber'),
  ('crm.read',           'crm',         'Ver leads, oportunidades e metas'),
  ('crm.write',          'crm',         'Gerenciar leads, oportunidades, atividades e propostas'),
  ('crm.manage_goals',   'crm',         'Definir metas individuais e da equipe'),
  ('suppliers.read',     'fornecedores','Ver fornecedores e compras'),
  ('suppliers.write',    'fornecedores','Gerenciar fornecedores e ordens de compra'),
  ('reports.view',       'relatorios',  'Ver relatórios comerciais, de vendas e de estoque'),
  ('reports.finance',    'relatorios',  'Ver relatórios financeiros'),
  ('ai.use',             'ia',          'Usar o assistente de IA (respeita as demais permissões)'),
  ('settings.write',     'sistema',     'Alterar configurações gerais e integrações'),
  ('staff.manage',       'sistema',     'Gerenciar funcionários e permissões'),
  ('audit.read',         'sistema',     'Ver logs de auditoria');

-- admin tem acesso total por definição (has_permission) e não precisa de linhas aqui.
insert into public.role_permissions (role, permission_code)
select 'manager', code from public.permissions
where code not in ('settings.write', 'staff.manage', 'audit.read');

insert into public.role_permissions (role, permission_code) values
  ('sales', 'dashboard.view'), ('sales', 'products.read'), ('sales', 'customers.read'),
  ('sales', 'customers.write'), ('sales', 'orders.read'), ('sales', 'crm.read'),
  ('sales', 'crm.write'), ('sales', 'reports.view'), ('sales', 'ai.use'),

  ('inventory', 'dashboard.view'), ('inventory', 'products.read'), ('inventory', 'products.write'),
  ('inventory', 'inventory.read'), ('inventory', 'inventory.write'), ('inventory', 'orders.read'),
  ('inventory', 'orders.write'), ('inventory', 'suppliers.read'), ('inventory', 'reports.view'),
  ('inventory', 'ai.use'),

  ('finance', 'dashboard.view'), ('finance', 'finance.read'), ('finance', 'finance.write'),
  ('finance', 'orders.read'), ('finance', 'customers.read'), ('finance', 'suppliers.read'),
  ('finance', 'reports.view'), ('finance', 'reports.finance'), ('finance', 'ai.use');

insert into public.customer_tiers (code, name, description, sort_order) values
  ('bronze', 'Bronze', 'Nível inicial', 1),
  ('prata',  'Prata',  'Clientes recorrentes', 2),
  ('ouro',   'Ouro',   'Alto volume', 3),
  ('vip',    'VIP',    'Condições especiais', 4);

insert into public.settings (key, value, description, is_public) values
  ('company',                     '{"name":"LIBARA","legal_name":"","document":"","email":"","phone":"","whatsapp":"","address":""}',
                                  'Dados da empresa exibidos na loja e nos comprovantes', true),
  ('min_order_amount',            '0',     'Pedido mínimo geral (R$). Níveis podem sobrescrever.', true),
  ('show_prices_public',          'false', 'Exibir preços para visitantes não aprovados', true),
  ('default_tier_code',           '"bronze"', 'Nível atribuído na aprovação do cliente', false),
  ('max_total_discount_percent',  '60',    'Teto do desconto acumulado (%)', false),
  ('allow_negative_stock',        'false', 'Permitir vender sem saldo em estoque', false),
  ('order_cancel_allowed_statuses','["awaiting_payment","payment_approved"]', 'Status em que o CLIENTE pode cancelar', true),
  ('new_product_days',            '45',    'Dias em que um produto aparece como lançamento', true),
  ('shipping',                    '{"mode":"not_configured"}', 'Configuração de frete (ver docs/INTEGRACOES.md)', false);

insert into public.pipeline_stages (name, sort_order, is_won, is_after_sale) values
  ('Lead identificado', 1, false, false),
  ('Primeiro contato',  2, false, false),
  ('Cliente interessado', 3, false, false),
  ('Negociação',        4, false, false),
  ('Proposta enviada',  5, false, false),
  ('Venda fechada',     6, true,  false),
  ('Pós-venda',         7, true,  true);

insert into public.categories (name, slug, sort_order) values
  ('Fones de ouvido',           'fones-de-ouvido', 1),
  ('Carregadores',              'carregadores', 2),
  ('Cabos',                     'cabos', 3),
  ('Caixas de som',             'caixas-de-som', 4),
  ('Acessórios para celular',   'acessorios-para-celular', 5),
  ('Tecnologia em geral',       'tecnologia', 6);

insert into public.brands (name, slug, is_own_brand) values ('LIBARA', 'libara', true);

insert into public.finance_categories (name, kind, dre_group) values
  ('Venda de mercadorias',        'income',  'revenue'),
  ('Receitas financeiras',        'income',  'financial'),
  ('Outras receitas',             'income',  'other'),
  ('Impostos sobre vendas',       'expense', 'deductions'),
  ('Compra de mercadorias',       'expense', 'cogs'),
  ('Frete sobre vendas',          'expense', 'variable_expense'),
  ('Taxas de pagamento/gateway',  'expense', 'variable_expense'),
  ('Comissões',                   'expense', 'variable_expense'),
  ('Salários e encargos',         'expense', 'fixed_expense'),
  ('Aluguel',                     'expense', 'fixed_expense'),
  ('Sistemas e software',         'expense', 'fixed_expense'),
  ('Marketing',                   'expense', 'fixed_expense'),
  ('Despesas bancárias',          'expense', 'financial'),
  ('Outras despesas',             'expense', 'other');
