-- =============================================================================
-- LIBARA OS — Fase 2, parte 3: ficha do cliente e tarefas.
-- Roda depois de 04_pipeline.sql, no mesmo banco (04 cria "Funil Quatro Ltda", aguardando aprovação).
-- =============================================================================
\set QUIET on

select tests.login('vendas@libara.test');
select tests.fails($$update public.customers set status = 'approved' where document = '19131243000197'$$, 'comercial não aprova cadastro por fora', 'Aprovar');
select tests.fails($$update public.customers set credit_limit = 9999 where document = '19131243000197'$$, 'comercial não muda limite de crédito', 'permissão');
select tests.fails($$insert into public.customers (customer_type, person_type, document, legal_name, contact_name, email, phone, status)
  values ('retailer', 'PJ', '60746948000112', 'X', 'X', 'x@x.com', '11999990000', 'approved')$$, 'cadastro novo não nasce aprovado por fora', 'aguardando');
update public.customers set trade_name = 'Funil Quatro', phone = '11988887777' where document = '19131243000197';
select tests.ok((select trade_name from public.customers where document = '19131243000197') = 'Funil Quatro', 'comercial edita os dados de contato');
insert into public.crm_activities (customer_id, type, description, next_action_at)
  select id, 'whatsapp', 'Pediu tabela', now() + interval '1 day' from public.customers where document = '19131243000197';
insert into public.opportunities (title, customer_id, stage_id, estimated_value, owner_id)
  select 'Reposição de janeiro', c.id, s.id, 700, auth.uid() from public.customers c, public.pipeline_stages s where c.document = '19131243000197' and s.code = 'negotiating';
select tests.ok((select company_name = 'Funil Quatro' and lead_id is null from public.pipeline_board(p_search => 'reposicao')), 'negociação de cliente aparece no funil');
insert into public.tasks (title, related_type, related_id) select 'Enviar tabela', 'customer', id from public.customers where document = '19131243000197';
select tests.ok((select count(*) from public.tasks where related_type = 'customer') = 1, 'tarefa ligada ao cliente');
select tests.logout();

select tests.login('cco@libara.test');
select tests.fails($$update public.customers set status = 'approved' where document = '19131243000197'$$, 'nem quem aprova muda a situação sem passar pela função', 'Aprovar');
select tests.ok((select status from public.set_customer_status((select id from public.customers where document = '19131243000197'), 'approved')) = 'approved', 'aprovação pela função continua funcionando');
select tests.logout();
