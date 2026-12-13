-- =============================================================================
-- Testes do CRM de inteligência comercial (rodar depois de 01_security_and_rules.sql)
-- Usa os usuários criados no teste 01: admin, vendas (sales), estoque (inventory)
-- e o lojista loja1@cliente.test.
-- =============================================================================
\set QUIET on

-- -----------------------------------------------------------------------------
-- 1. Permissões de acesso
-- -----------------------------------------------------------------------------
select tests.login('estoque@libara.test');
select tests.ok((select count(*) from public.crm_companies) = 0, 'estoque não vê o CRM');
select tests.fails($$insert into public.crm_companies (kind, legal_name) values ('retailer', 'Loja X')$$,
  'estoque não cadastra empresa no CRM');
select tests.logout();

select tests.login('loja1@cliente.test');
select tests.fails($$insert into public.crm_companies (kind, legal_name) values ('retailer', 'Loja X')$$,
  'lojista cliente da loja não acessa o CRM');
select tests.fails($$select public.crm_seed_demo()$$, 'lojista não cria dados de demonstração', 'Sem permissão');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 2. Cadastro e validação (usuário comercial)
-- -----------------------------------------------------------------------------
select tests.login('vendas@libara.test');
select tests.fails($$insert into public.crm_companies (kind, legal_name, document) values ('retailer', 'Loja CNPJ Ruim', '11.222.333/0001-80')$$,
  'CNPJ inválido é recusado');
select tests.fails($$insert into public.crm_companies (kind, legal_name, state) values ('retailer', 'Loja UF Ruim', 'XYZ')$$,
  'UF inválida é recusada');
select tests.fails($$insert into public.crm_companies (kind, legal_name) values ('retailer', ' ')$$,
  'razão social vazia é recusada');
insert into public.crm_companies (kind, legal_name, document, state, city, zip_code)
  values ('retailer', 'Loja Teste Real LTDA', '11.222.333/0001-81', 'pr', 'Curitiba', '80010-000');
select tests.ok((select document = '11222333000181' and state = 'PR' and region = 'Sul' and zip_code = '80010000'
                 from public.crm_companies where legal_name = 'Loja Teste Real LTDA'),
  'documento, UF e CEP normalizados; região calculada');
select tests.fails($$insert into public.crm_companies (kind, legal_name, document) values ('supplier', 'Duplicada', '11222333000181')$$,
  'documento duplicado é recusado');
select tests.fails($$insert into public.crm_offers (company_id, title, category, quantity) select id, 'Produto', 'Cat', 0 from public.crm_companies limit 1$$,
  'quantidade zero na mercadoria é recusada');
select tests.fails($$insert into public.crm_demands (company_id, title, category, quantity, max_unit_price, target_unit_price)
  select id, 'Produto', 'Cat', 1, 10, 20 from public.crm_companies limit 1$$,
  'preço-alvo acima do teto é recusado');
select tests.fails($$insert into public.crm_matches (offer_id, demand_id, score) values (gen_random_uuid(), gen_random_uuid(), 99)$$,
  'ninguém cria sugestão manualmente: só o motor');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 3. Dados de demonstração e motor de oportunidades (admin)
-- -----------------------------------------------------------------------------
select tests.login('admin@libara.test');
select public.crm_seed_demo();
select tests.ok((select count(*) from public.crm_companies where is_demo) = 6, 'demonstração cria 6 empresas marcadas');
select tests.ok((select bool_and(legal_name like '[DEMO]%') from public.crm_companies where is_demo), 'toda empresa de demonstração tem o prefixo [DEMO]');
select tests.fails($$select public.crm_seed_demo()$$, 'demonstração não é criada duas vezes', 'já existem');

select tests.ok((select count(*) from public.crm_matches where is_demo) >= 3, 'motor sugeriu ao menos 3 oportunidades');
select tests.ok(not exists (select 1 from public.crm_matches m join public.crm_offers o on o.id = m.offer_id
                            join public.crm_demands d on d.id = m.demand_id where o.company_id = d.company_id),
  'motor não cruza uma empresa com ela mesma');
select tests.ok(exists (select 1 from public.crm_matches m join public.crm_offers o on o.id = m.offer_id
                        join public.crm_demands d on d.id = m.demand_id
                        where o.title like '%Liquidificador%' and d.title like '%Liquidificador%' and m.score >= 60
                          and array_length(m.reasons, 1) >= 3),
  'liquidificador × liquidificador: pontuação alta e explicação');
select tests.ok(exists (select 1 from public.crm_matches m join public.crm_offers o on o.id = m.offer_id
                        where o.title like '%Caderno%' and exists (select 1 from unnest(m.warnings) w where w like '%acima do teto%')),
  'caderno acima do teto do comprador vem com alerta de preço');
select tests.ok(exists (select 1 from public.crm_matches m join public.crm_offers o on o.id = m.offer_id
                        where o.is_stagnant and m.breakdown->>'parada' = '5'),
  'mercadoria parada recebe o bônus e a explicação');
select tests.ok(not exists (select 1 from public.crm_matches m join public.crm_offers o on o.id = m.offer_id
                            join public.crm_demands d on d.id = m.demand_id
                            where o.category = 'Bebidas' and d.category = 'Eletroportáteis'),
  'categorias sem relação não geram sugestão');

-- Negociação ganha a partir da oportunidade validada → comissão sobre a margem (20%)
select tests.ok((select count(*) from public.crm_deals where is_demo and stage = 'won') = 1, 'negociação de exemplo foi ganha');
select tests.ok((select c.amount = 24.00 and c.base = 'margin' and c.status = 'pending'
                 from public.crm_commissions c join public.crm_deals d on d.id = c.deal_id where d.is_demo and d.stage = 'won'),
  'comissão calculada automaticamente: 20% de R$ 120 de margem = R$ 24');
select tests.ok((select d.status = 'fulfilled' from public.crm_demands d where d.title like '%Refrigerante%' and d.is_demo),
  'demanda atendida quando a negociação é ganha');
select tests.ok((select count(*) from public.crm_activities a join public.crm_deals d on d.id = a.deal_id
                 where d.is_demo and d.stage = 'won' and a.type = 'stage_change') >= 2,
  'mudanças de etapa ficam no histórico de atividades');

-- Reabrir a negociação ganha cancela a comissão pendente
update public.crm_deals set stage = 'negotiation' where is_demo and stage = 'won';
select tests.ok((select status = 'cancelled' from public.crm_commissions where is_demo limit 1), 'reabrir negociação cancela a comissão');
update public.crm_deals set stage = 'won' where is_demo and stage = 'negotiation' and match_id is not null;
select tests.ok((select status = 'pending' from public.crm_commissions where is_demo limit 1), 'ganhar de novo reativa a comissão');

select tests.fails($$update public.crm_deals set stage = 'lost' where is_demo and stage = 'negotiation'$$,
  'negociação perdida exige motivo');

-- Validação comercial das sugestões
select tests.fails($$select public.crm_review_match((select id from public.crm_matches where status = 'suggested' limit 1), 'discarded', null)$$,
  'descartar sugestão exige motivo');
select public.crm_review_match((select id from public.crm_matches where status = 'suggested' and offer_id in
  (select id from public.crm_offers where title like '%Caderno%') limit 1), 'discarded', 'Preço acima do que o comprador aceita');
select tests.fails($$select public.crm_convert_match((select id from public.crm_matches where status = 'discarded' limit 1))$$,
  'sugestão descartada não vira negociação', 'descartada');
select tests.ok((select count(*) from public.crm_matches where status = 'discarded') = 1, 'descarte registrado');
select public.crm_refresh_matches();
select tests.ok((select count(*) from public.crm_matches where status = 'discarded') = 1, 'recalcular não ressuscita sugestão descartada');

-- Mercadoria vendida some das sugestões ao recalcular
update public.crm_offers set status = 'sold' where title like '%Liquidificador%' and is_demo;
select public.crm_refresh_matches();
select tests.ok(not exists (select 1 from public.crm_matches m join public.crm_offers o on o.id = m.offer_id
                            where o.title like '%Liquidificador%' and m.status = 'suggested'),
  'sugestão sai quando a mercadoria é vendida');
update public.crm_offers set status = 'available' where title like '%Liquidificador%' and is_demo;
select public.crm_refresh_matches();

-- Indicadores: demonstração fica fora por padrão
select tests.ok((public.crm_dashboard(false)->>'retailers')::int = 1, 'indicadores sem demonstração contam só o cadastro real');
select tests.ok((public.crm_dashboard(true)->>'retailers')::int = 4, 'indicadores com demonstração incluem os exemplos');
select tests.ok((public.crm_dashboard(true)->>'stagnant_count')::int = 2, 'mercadorias paradas contadas');
select tests.ok((select count(*) from public.crm_market_by_category(true)) >= 4, 'inteligência por categoria retorna dados');
select tests.ok((select count(*) from public.crm_performance(true) where kind = 'member') = 3, 'desempenho por sócio/equipe');

-- Histórico de alterações
select tests.ok((select count(*) from public.crm_record_history('crm_deals',
  (select id from public.crm_deals where is_demo and match_id is not null))) >= 3, 'histórico de alterações da negociação');
select tests.fails($$select * from public.crm_record_history('customers', gen_random_uuid())$$, 'histórico só para tabelas do CRM', 'inválida');
select tests.logout();

-- -----------------------------------------------------------------------------
-- 4. Comercial: usa o motor e o pipeline, mas não vê comissões
-- -----------------------------------------------------------------------------
select tests.login('vendas@libara.test');
select tests.ok((select count(*) from public.crm_companies) = 7, 'comercial vê as empresas');
select tests.ok((select count(*) from public.crm_commissions) = 0, 'comercial não vê comissões');
select tests.ok(public.crm_refresh_matches() ? 'new', 'comercial recalcula oportunidades');
delete from public.crm_companies where legal_name = 'Loja Teste Real LTDA';
select tests.ok((select count(*) from public.crm_companies where legal_name = 'Loja Teste Real LTDA') = 1,
  'exclusão pelo comercial não remove nada (RLS)');
select tests.fails($$select public.crm_purge_demo()$$, 'comercial não apaga a demonstração', 'Sem permissão');
update public.crm_commissions set status = 'paid';
select tests.logout();

set role anon;
select tests.fails($$select public.crm_dashboard()$$, 'visitante não consulta indicadores', 'permission denied');
select tests.fails($$select * from public.crm_companies$$, 'visitante não lê empresas do CRM', 'permission denied');
reset role;

-- -----------------------------------------------------------------------------
-- 5. Remoção da demonstração
-- -----------------------------------------------------------------------------
select tests.login('admin@libara.test');
select tests.ok(not exists (select 1 from public.crm_commissions where status = 'paid'), 'comercial não consegue marcar comissão como paga (RLS)');
select public.crm_purge_demo();
select tests.ok((select count(*) from public.crm_companies where is_demo) = 0, 'demonstração removida');
select tests.ok((select count(*) from public.crm_deals where is_demo) + (select count(*) from public.crm_offers where is_demo)
              + (select count(*) from public.crm_tasks where is_demo) + (select count(*) from public.crm_team_members where is_demo) = 0,
  'nenhum registro de demonstração restou');
select tests.ok((select count(*) from public.crm_companies) = 1, 'cadastro real preservado');
select tests.ok(exists (select 1 from public.audit_logs where action = 'crm.demo_purge'), 'remoção registrada na auditoria');
select tests.logout();
