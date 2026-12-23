-- =============================================================================
-- LIBARA OS — Fase 2, parte 2: funil visual e conversão de lead em cliente.
-- Roda depois de 03_leads.sql, no mesmo banco.
-- =============================================================================
\set QUIET on

select tests.login('cco@libara.test');
insert into public.leads (company_name, contact_name, city, purchase_potential, owner_id)
  select 'Funil '||n, 'Contato', case when n = 1 then 'Ribeirão Preto' else 'Santos' end, 100 * n, auth.uid() from generate_series(1, 5) n;
select tests.ok((select count(*) = 2 and min(stage_count) = 5 and min(stage_value) = 1500 from public.pipeline_board(p_search => 'funil', p_limit => 2)),
  'limite de cartões não altera o total nem a soma da etapa');
select tests.ok((select count(*) from public.pipeline_board(p_search => 'RIBEIRAO')) = 1, 'busca do funil ignora acentos e maiúsculas');
select tests.ok((select count(*) from public.pipeline_board(p_search => '%')) = 0, 'curinga na busca é tratado como texto');
select tests.ok((select count(*) from public.pipeline_board(p_owner => gen_random_uuid())) = 0, 'filtro por responsável');

-- Conversão
insert into public.crm_activities (lead_id, type, description, next_action_at) select id, 'call', 'Fechou o primeiro pedido', now() + interval '1 day' from public.leads where company_name = 'Funil 1';
select tests.fails($$select * from public.convert_lead((select id from public.leads where company_name = 'Funil 1'), 'reseller', 'PJ', '11.111.111/1111-11', 'Funil Um Ltda', 'Funil 1', 'Contato', 'f1@cliente.test', '11999990000')$$,
  'CNPJ inválido é recusado', 'CNPJ inválido');
select tests.fails($$select * from public.convert_lead((select id from public.leads where company_name = 'Funil 1'), 'reseller', 'PJ', '04.252.011/0001-10', '', '', 'Contato', 'f1@cliente.test', '11999990000')$$,
  'razão social é obrigatória', 'Preencha');
select tests.ok((select not already_existed and customer_status = 'approved' from public.convert_lead((select id from public.leads where company_name = 'Funil 1'),
  'reseller', 'PJ', '04.252.011/0001-10', 'Funil Um Ltda', 'Funil 1', 'Contato', 'f1@cliente.test', '(11) 99999-0000')), 'CCO converte e o cliente nasce aprovado');
select tests.ok((select c.phone = '11999990000' and c.tier_id is not null and c.assigned_seller_id = l.owner_id and c.monthly_volume_estimate = 100
  and l.status = 'converted' and l.converted_at is not null and l.next_contact_at is null
  from public.leads l join public.customers c on c.id = l.converted_customer_id where l.company_name = 'Funil 1'), 'cliente herda responsável, potencial e nível');
select tests.ok((select count(*) from public.crm_activities a join public.leads l on l.id = a.lead_id where l.company_name = 'Funil 1' and a.customer_id = l.converted_customer_id) = 1,
  'histórico de contatos acompanha o cliente');
select tests.ok((select customer_id is not null from public.pipeline_board(p_search => 'funil 1')), 'oportunidade fica ligada ao cliente');
select tests.fails($$select * from public.convert_lead((select id from public.leads where company_name = 'Funil 1'), 'reseller', 'PJ', '04252011000110', 'x', '', 'x', 'x@x.com', '11999990000')$$,
  'lead não é convertido duas vezes', 'já virou cliente');
select tests.ok((select already_existed from public.convert_lead((select id from public.leads where company_name = 'Funil 2'),
  'reseller', 'PJ', '04252011000110', 'Outro nome', '', 'x', 'x@x.com', '11999990000'))
  and (select legal_name from public.customers where document = '04252011000110') = 'Funil Um Ltda', 'documento já cadastrado: liga ao cliente sem alterar o cadastro');
select tests.fails($$update public.leads set status = 'converted' where company_name = 'Funil 3'$$, 'ninguém marca conversão por fora', 'Transformar em cliente');
select tests.fails($$update public.leads set converted_customer_id = null where company_name = 'Funil 1'$$, 'conversão não é desfeita por fora', 'Transformar em cliente');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'lost'), lost_reason = 'Sem interesse' where title = 'Funil 3';
select tests.fails($$select * from public.convert_lead((select id from public.leads where company_name = 'Funil 3'), 'reseller', 'PJ', '19131243000197', 'x', '', 'x', 'x@x.com', '11999990000')$$,
  'lead perdido precisa ser retomado antes', 'perdido');
select tests.logout();

-- Comercial converte, mas quem aprova é outra pessoa. (01 bloqueou customers.write para este usuário.)
delete from public.user_permissions where user_id = (select id from public.profiles where email = 'vendas@libara.test');
select tests.login('vendas@libara.test');
select tests.ok((select customer_status = 'pending' from public.convert_lead((select id from public.leads where company_name = 'Funil 4'),
  'retailer', 'PJ', '19131243000197', 'Funil Quatro Ltda', null, 'Contato', 'f4@cliente.test', '11999990004')), 'comercial converte e o cadastro aguarda aprovação');
select tests.logout();
select tests.login('coo@libara.test');
select tests.ok((select count(*) from public.pipeline_board()) = 0, 'COO sem acesso ao comercial não vê o funil');
select tests.fails($$select * from public.convert_lead((select id from public.leads limit 1), 'retailer', 'PJ', '60746948000112', 'x', '', 'x', 'x@x.com', '11999990000')$$, 'sem permissão não converte', 'permissão');
select tests.logout();
select tests.ok(not has_function_privilege('anon', 'public.pipeline_board(uuid,uuid,text,int)', 'execute'), 'visitante não consulta o funil');
