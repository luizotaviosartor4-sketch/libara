-- =============================================================================
-- LIBARA OS — Fase 2, parte 1: aquisição de lojistas.
-- Roda depois de 02_libara_os.sql, no mesmo banco.
-- =============================================================================
\set QUIET on

select tests.login('cco@libara.test');
insert into public.leads (company_name, contact_name, whatsapp, city, state, purchase_potential, rating, owner_id)
  select 'Loja Lead Três', 'Compradora', '11999990003', 'São Paulo', 'SP', 5000, 'A', auth.uid();
select tests.ok((select stage_code = 'identified' and status = 'open' and owner_name = 'Pessoa CCO' from public.v_leads where company_name = 'Loja Lead Três'),
  'lead novo entra no funil em "Lead identificado"');
select tests.ok((select count(*) from public.opportunity_stage_history h join public.opportunities o on o.id = h.opportunity_id where o.title = 'Loja Lead Três') = 1,
  'entrada no funil fica no histórico');
select tests.ok((select estimated_value from public.opportunities where title = 'Loja Lead Três') = 5000, 'potencial de compra vira valor estimado');

update public.leads set company_name = 'Loja Lead 3', purchase_potential = 8000 where company_name = 'Loja Lead Três';
select tests.ok(exists (select 1 from public.opportunities where title = 'Loja Lead 3' and estimated_value = 8000), 'edição do lead acompanha no funil');
select tests.fails($$update public.leads set owner_id = (select id from public.profiles where email = 'loja1@cliente.test') where company_name = 'Loja Lead 3'$$,
  'responsável precisa ser da equipe');

-- Contatos
insert into public.crm_activities (lead_id, type, description, next_action_at, user_id)
  select id, 'whatsapp', 'Pediu tabela', now() + interval '3 days', (select id from public.profiles where email = 'ceo@libara.test') from public.leads where company_name = 'Loja Lead 3';
select tests.ok((select last_contact_at is not null and next_contact_at > now() + interval '2 days' from public.leads where company_name = 'Loja Lead 3'),
  'contato registrado atualiza último e próximo contato');
select tests.ok((select user_id = auth.uid() from public.crm_activities where description = 'Pediu tabela'), 'autoria do contato não pode ser atribuída a outra pessoa');
insert into public.crm_activities (lead_id, type, description) select id, 'note', 'Só uma anotação' from public.leads where company_name = 'Loja Lead 3';
select tests.ok((select next_contact_at is not null from public.leads where company_name = 'Loja Lead 3'), 'anotação não apaga o próximo contato');
update public.leads set next_contact_at = now() - interval '1 day' where company_name = 'Loja Lead 3';
insert into public.crm_activities (lead_id, type, description) select id, 'call', 'Retorno feito' from public.leads where company_name = 'Loja Lead 3';
select tests.ok((select next_contact_at is null from public.leads where company_name = 'Loja Lead 3'), 'contato feito cumpre o agendamento vencido');
select tests.fails($$insert into public.crm_activities (lead_id, type, description, occurred_at) select id, 'call', 'x', now() + interval '1 day' from public.leads where company_name = 'Loja Lead 3'$$, 'contato no futuro é recusado');
select tests.fails($$insert into public.crm_activities (lead_id, type, description) select id, 'call', '  ' from public.leads where company_name = 'Loja Lead 3'$$, 'contato sem descrição é recusado');

-- Etapa manda na situação do lead
select tests.fails($$update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'lost') where title = 'Loja Lead 3'$$, 'perda exige motivo');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'lost'), lost_reason = 'Sem interesse' where title = 'Loja Lead 3';
select tests.ok((select status = 'discarded' and discard_reason = 'Sem interesse' and stage_code = 'lost' from public.v_leads where company_name = 'Loja Lead 3'), 'perdido no funil descarta o lead com o motivo');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'qualified') where title = 'Loja Lead 3';
select tests.ok((select status = 'open' and discard_reason is null and stage_code = 'qualified' from public.v_leads where company_name = 'Loja Lead 3'), 'voltar ao funil reabre o lead');
select tests.ok((select count(*) from public.v_leads where search like '%lead 3%sao paulo%') = 1, 'busca ignora acentos');
select tests.logout();

select tests.login('coo@libara.test');
select tests.ok((select count(*) from public.v_leads) = 0, 'COO sem acesso ao comercial não vê leads');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.v_leads) = 0, 'lojista não vê leads');
select tests.logout();
select tests.ok(not has_table_privilege('anon', 'public.v_leads', 'select'), 'visitante não consulta leads');
