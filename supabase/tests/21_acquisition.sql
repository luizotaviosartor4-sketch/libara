-- =============================================================================
-- LIBARA OS — Captação e campanhas. Roda depois de 20_kpis.sql.
-- =============================================================================
\set QUIET on
create temp table t21 (k text primary key, id uuid); grant all on t21 to authenticated;
insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 't21-cco@libara.test', '{"staff_role":"cco"}'), (gen_random_uuid(), 't21-sdr@libara.test', '{"staff_role":"sdr"}'),
  (gen_random_uuid(), 't21-ceo@libara.test', '{"staff_role":"ceo"}'), (gen_random_uuid(), 't21-est@libara.test', '{"staff_role":"inventory"}');
insert into public.categories (name, slug) values ('T21 Cadernos', 't21-cadernos'), ('T21 Oculta', 't21-oculta');
update public.categories set active = false where slug = 't21-oculta';
insert into t21 select slug, id from public.categories where slug like 't21-%';

create or replace function tests.cap(p_audience text, p jsonb default '{}', t jsonb default '{}', v text default null) returns text language sql as $$
  select public.public_capture(p_audience, '{"company_name":"T21 Loja","contact_name":"Ana Teste","phone":"(51) 99100-0001","consent":true}'::jsonb || p, t, coalesce(v, gen_random_uuid()::text)) $$;
grant execute on function tests.cap(text, jsonb, jsonb, text) to anon, authenticated;

-- 1. Campanhas ------------------------------------------------------------------
select tests.login('t21-sdr@libara.test');
select tests.fails($$insert into public.campaigns (name, audience, channel, code) values ('T21 X', 'buyer', 'google', 't21-x')$$, 'SDR não cria campanha', 'row-level security');
select tests.fails($$select public.campaign_report('2026-01-01', '2026-01-31')$$, 'SDR não vê o resultado das campanhas', 'permissão');
select tests.logout();
select tests.login('t21-cco@libara.test');
insert into public.campaigns (name, audience, channel, code) values ('T21 Volta às Aulas', 'buyer', 'instagram', 't21-volta'), ('T21 Galpão', 'supplier', 'google', 't21-galpao'), ('T21 Feira', 'buyer', 'event', 't21-feira');
insert into t21 select code, id from public.campaigns where code like 't21-%';
select tests.fails($$insert into public.campaigns (name, audience, channel, code) values ('t21 volta as aulas', 'buyer', 'google', 't21-y')$$, 'nome repetido, sem ligar para acento, é recusado', 'campaigns_name_key');
select tests.fails($$insert into public.campaigns (name, audience, channel, code) values ('T21 Z', 'buyer', 'google', 'Com Espaço')$$, 'código do link só aceita letras, números e traço', 'code');
select tests.fails($$update public.campaigns set audience = 'supplier' where code = 't21-volta'$$, 'público da campanha não muda', 'público');
select tests.fails($$delete from public.campaigns where code = 't21-volta'$$, 'campanha não é apagada', 'permission denied');
select tests.logout();

-- 2. Formulários públicos ---------------------------------------------------------
set role anon;
select tests.fails($$select * from public.leads$$, 'visitante não lê leads', 'permission denied') where not has_table_privilege('anon', 'public.leads', 'select');
select tests.fails($$select * from public.captures$$, 'visitante não lê captações', 'permission denied');
select tests.fails($$select * from public.contact_blocks$$, 'visitante não lê a lista de não contatar', 'permission denied');
select tests.fails($$select * from public.privacy_requests$$, 'visitante não lê pedidos de privacidade', 'permission denied');
select tests.fails($$insert into public.captures (audience, is_new) values ('buyer', true)$$, 'visitante não grava captação direto', 'permission denied');
select tests.ok(exists (select 1 from public.public_categories() where name = 'T21 Cadernos') and not exists (select 1 from public.public_categories() where name = 'T21 Oculta'), 'visitante vê só categorias ativas');
select tests.fails($$select tests.cap('buyer', '{"consent":false}')$$, 'sem autorização de contato não envia', 'Autorize');
select tests.fails($$select tests.cap('buyer', '{"phone":"123"}')$$, 'telefone sem DDD é recusado', 'DDD');
select tests.fails($$select tests.cap('buyer', '{"phone":""}')$$, 'precisa de telefone ou e-mail', 'telefone ou e-mail');
select tests.fails($$select tests.cap('buyer', '{"document":"20202020000153"}')$$, 'CNPJ errado é recusado', 'CNPJ');
select tests.fails($$select tests.cap('buyer', '{"state":"9X"}')$$, 'estado inválido é recusado', 'Estado');
select tests.fails($$select tests.cap('supplier')$$, 'fornecedor precisa dizer o que tem', 'estoque');
select tests.fails($$select tests.cap('outro')$$, 'público desconhecido é recusado', 'inválido');
select tests.ok(tests.cap('buyer', jsonb_build_object('company_name', 'T21 Papelaria', 'budget', '3000', 'products', 'cadernos', 'alerts', true, 'channel', 'store', 'state', 'rs', 'category_id', (select id from public.public_categories() where name = 'T21 Cadernos')),
  '{"utm_campaign":"T21-VOLTA","utm_source":"instagram","utm_medium":"story"}') = 'ok', 'lojista envia o formulário');
select tests.ok(tests.cap('buyer', '{"company_name":"T21 Papelaria"}') = 'ok', 'envio repetido responde igual, sem dizer que já existe');
select tests.ok(tests.cap('supplier', '{"company_name":"T21 Fábrica","phone":"51991000002","products":"Mochilas","quantity":"500","asked_value":"20000","condition":"discontinued","idle_time":"12"}', '{"utm_campaign":"t21-galpao"}') = 'ok', 'fornecedor envia o formulário');
reset role;
insert into t21 select company_name, id from public.leads where company_name = 'T21 Papelaria';
insert into t21 select company_name, id from public.supplier_leads where company_name = 'T21 Fábrica';
select tests.ok((select count(*) = 1 from public.leads where whatsapp = '51991000001'), 'envio repetido não cria outro lead');
select tests.ok((select count(*) = 1 from public.captures where lead_id = (select id from t21 where k = 'T21 Papelaria')), 'envio repetido em 10 minutos conta uma vez');
select tests.ok((select source = 'T21 Volta às Aulas' and legal_basis = 'consent' and alerts_at is not null and state = 'RS' and obtained_on = public.today_br() from public.leads where company_name = 'T21 Papelaria'), 'lead do site guarda campanha, base legal, data e alertas');
select tests.ok((select budget = 3000 and channels = '{store}' and cardinality(category_ids) = 1 from public.buyer_profiles where lead_id = (select id from t21 where k = 'T21 Papelaria')), 'perfil de compra vem do formulário');
select tests.ok(exists (select 1 from public.v_buyers where lead_id = (select id from t21 where k = 'T21 Papelaria') and available and alerts), 'quem aceitou alertas aparece nas combinações');
select tests.ok(exists (select 1 from public.opportunities where lead_id = (select id from t21 where k = 'T21 Papelaria')), 'lojista do site entra no funil de lojistas');
select tests.ok((select stage = 'new' and evidence = 'possible' and quantity = 500 and source = 'T21 Galpão' from public.supplier_leads where company_name = 'T21 Fábrica'), 'fornecedor do site entra como possível, nunca confirmado');
select tests.ok((select count(*) = 2 from public.contact_consents where lead_id = (select id from t21 where k = 'T21 Papelaria')), 'autorização de contato e de alertas ficam registradas à parte');
select tests.ok((select count(*) >= 2 from public.notifications where type = 'site_capture' and title like '%T21%'), 'a equipe é avisada dentro do sistema');
select tests.ok((select campaign_id = (select id from t21 where k = 't21-volta') and utm_medium = 'story' from public.captures where lead_id = (select id from t21 where k = 'T21 Papelaria')), 'a captação guarda campanha e UTM');

update public.captures set created_at = created_at - interval '1 hour' where lead_id = (select id from t21 where k = 'T21 Papelaria');
set role anon;
select tests.ok(tests.cap('buyer', '{"company_name":"Outro Nome","contact_name":"Beto"}', '{"utm_campaign":"t21-feira"}') = 'ok', 'a mesma loja volta por outra campanha');
reset role;
select tests.ok((select company_name = 'T21 Papelaria' and contact_name = 'Ana Teste' and source = 'T21 Volta às Aulas' from public.leads where whatsapp = '51991000001'), 'formulário público nunca altera um cadastro que já existe');
select tests.ok(exists (select 1 from public.crm_activities where lead_id = (select id from t21 where k = 'T21 Papelaria') and type = 'note' and description like 'Enviou o formulário%'), 'o novo envio fica no histórico');

-- Limites
delete from public.public_attempts;
set role anon;
select tests.cap('buyer', jsonb_build_object('phone', '5199200000' || i), '{}', 'mesmo-visitante') from generate_series(1, 6) i;
select tests.ok(tests.cap('buyer', '{"phone":"51992000008"}', '{}', 'mesmo-visitante') = 'limit', 'o mesmo visitante para no sétimo envio em uma hora');
select tests.ok(tests.cap('buyer', '{"phone":"51992000009"}', '{}', 'outro-visitante') = 'ok', 'outro visitante continua');
reset role;
insert into public.public_attempts (visitor) select 'x' || i from generate_series(1, 500) i;
set role anon;
select tests.ok(tests.cap('buyer', '{"phone":"51992000010"}') = 'limit', 'limite do dia para todos');
reset role;
delete from public.public_attempts;
update public.settings set value = '{"supplier": false, "buyer": true}' where key = 'capture';
set role anon;
select tests.ok(tests.cap('supplier', '{"products":"x"}') = 'closed', 'formulário desligado não recebe');
reset role;
update public.settings set value = '{"supplier": true, "buyer": true}' where key = 'capture';

-- 3. Funil do fornecedor --------------------------------------------------------------
select tests.login('t21-est@libara.test');
select tests.ok((select count(*) = 0 from public.supplier_leads), 'estoque não vê a captação de fornecedores');
select tests.logout();
select tests.login('t21-sdr@libara.test');
select tests.fails($$insert into public.supplier_leads (company_name, stage) values ('T21 Y', 'proposal')$$, 'fornecedor novo entra na primeira etapa', 'primeira etapa');
select tests.fails($$insert into public.supplier_leads (company_name, evidence) values ('T21 Y', 'confirmed')$$, 'estoque confirmado exige dizer como', 'confirmado');
insert into public.supplier_leads (company_name, phone) values ('T21 Atacado', '51991000003');
insert into t21 select company_name, id from public.supplier_leads where company_name = 'T21 Atacado';
select tests.ok((select evidence = 'unverified' from public.supplier_leads where company_name = 'T21 Atacado'), 'cadastro da equipe começa como não verificado');
select tests.fails($$update public.supplier_leads set stage = 'won' where company_name = 'T21 Atacado'$$, 'ganho só pela conversão', 'Transformar em fornecedor');
select tests.fails($$update public.supplier_leads set stage = 'lost' where company_name = 'T21 Atacado'$$, 'perda exige motivo', 'motivo');
update public.supplier_leads set stage = 'diagnosis' where company_name = 'T21 Atacado';
update public.supplier_leads set stage = 'lost', lost_reason = 'Vendeu para outro' where company_name = 'T21 Atacado';
select tests.ok((select count(*) = 3 from public.supplier_lead_history where supplier_lead_id = (select id from t21 where k = 'T21 Atacado')), 'cada etapa fica no histórico');
update public.supplier_leads set stage = 'contacted' where company_name = 'T21 Atacado';
select tests.ok((select lost_reason is null from public.supplier_leads where company_name = 'T21 Atacado'), 'retomar limpa o motivo da perda');
insert into public.crm_activities (supplier_lead_id, type, description, next_action_at) select id, 'meeting', 'reunião', now() + interval '3 days' from t21 where k = 'T21 Atacado';
select tests.ok((select last_contact_at is not null and next_contact_at is not null from public.supplier_leads where company_name = 'T21 Atacado'), 'contato atualiza o último e o próximo');
insert into public.tasks (title, related_type, related_id) select 'T21 tarefa', 'supplier_lead', id from t21 where k = 'T21 Atacado';
select tests.fails($$select public.convert_supplier_lead((select id from t21 where k = 'T21 Fábrica'), null, 'T21 Fábrica', false)$$, 'SDR não cadastra fornecedor', 'permissão');
select tests.logout();
update public.supplier_leads set next_contact_at = now() - interval '2 days' where company_name = 'T21 Atacado';
select tests.ok(exists (select 1 from public.reminder_items(public.today_br()) where kind = 'lead_due' and name = 'T21 Atacado' and link like '/admin/captacao/%'), 'contato atrasado com fornecedor vira lembrete');
select tests.login('t21-ceo@libara.test');
select tests.fails($$select public.convert_supplier_lead((select id from t21 where k = 'T21 Fábrica'), '20202020000153', 'T21 Fábrica', false)$$, 'CNPJ errado não vira fornecedor', 'CNPJ');
insert into t21 select 'lote', (public.convert_supplier_lead((select id from t21 where k = 'T21 Fábrica'), '', 'T21 Fábrica Ltda', true) ->> 'lot_id')::uuid;
select tests.ok((select status = 'draft' and quantity = 500 and asking_price = 40 and evidence = 'possible' and condition = 'discontinued' from public.lots where id = (select id from t21 where k = 'lote')), 'o estoque vira lote em rascunho, com o preço por unidade');
select tests.ok((select stage = 'won' and supplier_id is not null from public.supplier_leads where company_name = 'T21 Fábrica'), 'o contato fica como ganho e ligado ao fornecedor');
select tests.fails($$select public.convert_supplier_lead((select id from t21 where k = 'T21 Fábrica'), '', 'T21 Fábrica Ltda', false)$$, 'não converte duas vezes', 'já virou');
select tests.logout();

-- 4. Não contatar ----------------------------------------------------------------------
select tests.login('t21-sdr@libara.test');
insert into public.leads (company_name, whatsapp, email, next_contact_at) values ('T21 Pare', '51993000001', 't21pare@libara.test', now() + interval '1 day'), ('T21 Pare Filial', '51993000001', null, null);
insert into t21 select company_name, id from public.leads where company_name like 'T21 Pare%';
select tests.fails($$update public.leads set blocked_at = now() where company_name = 'T21 Pare'$$, 'o bloqueio não é editado direto', 'Não contatar');
select tests.fails($$select public.set_contact_block('lead', (select id from t21 where k = 'T21 Pare'), true, '')$$, 'bloqueio pede o motivo', 'pediu');
select tests.ok(public.set_contact_block('lead', (select id from t21 where k = 'T21 Pare'), true, 'Pediu por WhatsApp') = 2, 'o pedido vale para todos os cadastros com o mesmo telefone');
select tests.ok((select bool_and(blocked_at is not null and next_contact_at is null) from public.leads where company_name like 'T21 Pare%'), 'bloqueado perde o próximo contato marcado');
select tests.fails($$insert into public.crm_activities (lead_id, type, description) select id, 'whatsapp', 'oi' from t21 where k = 'T21 Pare'$$, 'não dá para registrar contato com quem pediu para parar', 'não ser contatada');
insert into public.crm_activities (lead_id, type, description) select id, 'note', 'anotação interna' from t21 where k = 'T21 Pare';
insert into public.supplier_leads (company_name, email) values ('T21 Pare Fornecedor', 'T21PARE@libara.test');
select tests.ok((select blocked_at is not null from public.supplier_leads where company_name = 'T21 Pare Fornecedor'), 'cadastro novo com o mesmo e-mail já nasce bloqueado');
select tests.fails($$select * from public.contact_blocks$$, 'a equipe não lê a lista de não contatar', 'permission denied');
select tests.fails($$select public.contact_hash('51993000001')$$, 'nem consulta a lista por telefone', 'permission denied');
select tests.ok(public.set_contact_block('lead', (select id from t21 where k = 'T21 Pare'), false, 'Voltou a nos procurar') >= 2, 'liberar vale para os mesmos cadastros');
insert into public.crm_activities (lead_id, type, description) select id, 'call', 'ligou para nós' from t21 where k = 'T21 Pare';
select tests.logout();
select tests.ok(not exists (select 1 from public.contact_blocks where hash like '%51993000001%'), 'a lista não guarda o telefone');

-- 5. Pedidos de privacidade ---------------------------------------------------------------
set role anon;
select tests.fails($$select public.public_privacy_request('{"kind":"deletion","contact":"abc","name":"Ana"}', 'v')$$, 'pedido precisa de contato válido', 'e-mail');
select tests.fails($$select public.public_privacy_request('{"kind":"x","contact":"a@b.co"}', 'v')$$, 'tipo de pedido desconhecido é recusado', 'pedido');
select tests.ok(public.public_privacy_request('{"kind":"opt_out","contact":"(51) 99300-0001"}', 'v1') = 'ok', 'descadastro sem login');
select tests.ok(public.public_privacy_request('{"kind":"opt_out","contact":"ninguem@libara.test"}', 'v2') = 'ok', 'contato desconhecido recebe a mesma resposta');
select tests.ok(public.public_privacy_request('{"kind":"deletion","contact":"(51) 99300-0001","name":"Ana"}', 'v3') = 'ok', 'pedido para apagar os dados');
reset role;
select tests.ok((select blocked_at is not null from public.leads where company_name = 'T21 Pare'), 'descadastro pelo site vale na hora');
insert into t21 select 'pedido', id from public.privacy_requests where kind = 'deletion';
select tests.ok((select due_on = public.today_br() + 15 and status = 'open' from public.privacy_requests where kind = 'deletion'), 'pedido para apagar tem 15 dias');
select tests.login('t21-cco@libara.test');
select tests.ok((select count(*) = 0 from public.privacy_requests), 'só quem cuida das configurações vê os pedidos');
select tests.fails($$select * from public.privacy_matches((select id from t21 where k = 'pedido'))$$, 'nem procura pelo contato', 'permissão');
select tests.fails($$select public.erase_contact('lead', (select id from t21 where k = 'T21 Pare'), 'teste')$$, 'nem apaga', 'permissão');
select tests.logout();
select tests.login('t21-ceo@libara.test');
select tests.ok((select count(*) = 2 from public.privacy_matches((select id from t21 where k = 'pedido'))), 'encontra os cadastros de quem pediu');
select public.erase_contact('lead', (select id from t21 where k = 'T21 Pare'), 'Pedido pelo site');
select tests.ok((select contact_name is null and email is null and phone is null and whatsapp is null and blocked_at is not null and company_name = 'T21 Pare' from public.leads where id = (select id from t21 where k = 'T21 Pare')), 'apaga os dados da pessoa e mantém o nome da empresa');
select tests.ok((select bool_and(description = 'Apagado a pedido da pessoa') from public.crm_activities where lead_id = (select id from t21 where k = 'T21 Pare')), 'apaga o texto dos contatos');
select tests.ok(not exists (select 1 from public.audit_logs where entity = 'leads' and entity_id = (select id::text from t21 where k = 'T21 Pare') and (old_data::text like '%51993000001%' or new_data::text like '%51993000001%' or new_data::text like '%t21pare%')), 'o telefone também sai da auditoria');
select tests.ok(not exists (select 1 from public.audit_logs where entity = 'crm_activities' and (old_data::text like '%ligou para nós%' or new_data::text like '%ligou para nós%' or old_data::text like '%anotação interna%')), 'nem o texto dos contatos fica na auditoria');
select tests.ok(exists (select 1 from public.audit_logs where action = 'contact.erased' and entity_id = (select id::text from t21 where k = 'T21 Pare')), 'fica registrado quem apagou');
select tests.fails($$select public.erase_contact('supplier_lead', (select id from t21 where k = 'T21 Fábrica'), 'teste')$$, 'quem já virou fornecedor não é apagado por aqui', 'prazo legal');
select public.answer_privacy_request((select id from t21 where k = 'pedido'), 'done', 'Dados apagados');
select tests.fails($$select public.answer_privacy_request((select id from t21 where k = 'pedido'), 'done', 'de novo')$$, 'pedido respondido não muda', 'já foi respondido');
select tests.fails($$update public.audit_logs set action = 'x'$$, 'auditoria continua imutável para a equipe');
select tests.logout();
select tests.fails($$update public.audit_logs set action = 'x' where id = (select max(id) from public.audit_logs)$$, 'e também por fora', 'imutáveis');
select tests.fails($$delete from public.audit_logs$$, 'e não pode ser apagada', 'imutáveis');
insert into public.leads (company_name, whatsapp) values ('T21 Pare de novo', '51993000001');
select tests.ok((select blocked_at is not null from public.leads where company_name = 'T21 Pare de novo'), 'depois de apagado, o contato não volta por outra lista');

-- 6. Importação e exportação --------------------------------------------------------------
select tests.login('t21-sdr@libara.test');
create or replace function pg_temp.run21(p_id uuid, p_audience text) returns int language sql as $$ select public.import_contacts(jsonb_build_object('id', p_id, 'audience', p_audience, 'file_name', 'lista.csv', 'file_hash', repeat('a', 64), 'total', 3, 'issues', '[{"line":4,"name":"x","reason":"CNPJ inválido"}]'::jsonb),
  '[{"company_name":"T21 Imp 1","whatsapp":"51994000001","tags":["feira"],"legal_basis":"legitimate_interest","obtained_on":"2026-12-01"},{"company_name":"T21 Imp 2"}]') $$;
insert into t21 values ('run', gen_random_uuid());
select tests.ok(pg_temp.run21((select id from t21 where k = 'run'), 'buyer') = 2, 'importa as linhas certas');
select tests.ok(pg_temp.run21((select id from t21 where k = 'run'), 'buyer') = 2 and (select count(*) = 2 from public.leads where company_name like 'T21 Imp %'), 'repetir o envio não cadastra de novo');
select tests.ok((select imported = 2 and total = 3 and jsonb_array_length(issues) = 1 from public.import_runs where id = (select id from t21 where k = 'run')), 'o que ficou de fora fica registrado');
select tests.ok((select tags = '{feira}' and legal_basis = 'legitimate_interest' and obtained_on = '2026-12-01' from public.leads where company_name = 'T21 Imp 1'), 'fonte, base legal e etiquetas entram junto');
select tests.ok(pg_temp.run21(gen_random_uuid(), 'supplier') = 2, 'a mesma planilha entra como fornecedores');
select tests.ok((select count(*) = 2 from public.supplier_leads where company_name like 'T21 Imp %' and stage = 'new'), 'e cai no funil de fornecedores');
select tests.ok((public.supplier_funnel() -> 'stages' ->> 'new')::int = (select count(*) from public.supplier_leads where stage = 'new') and (public.supplier_funnel() ->> 'none')::int >= 2, 'números do topo da captação');
select tests.fails($$delete from public.import_runs$$, 'o registro da importação não é apagado', 'permission denied');
select tests.fails($$insert into public.data_exports (audience, rows, reason) values ('buyer', 1, 'motivo qualquer')$$, 'SDR não exporta', 'row-level security');
select tests.logout();
select tests.login('t21-cco@libara.test');
select tests.fails($$insert into public.data_exports (audience, rows, reason) values ('buyer', 1, 'oi')$$, 'exportar exige motivo', 'reason');
insert into public.data_exports (audience, rows, reason) values ('buyer', 1, 'Reunião de planejamento');
select tests.fails($$update public.data_exports set reason = 'outro'$$, 'o motivo da exportação não muda', 'permission denied');
select tests.logout();

-- 7. Resultado das campanhas: duas passagens, uma venda dentro da janela e outra fora ------------------
update public.captures set created_at = '2023-05-10 12:00-03' where lead_id = (select id from t21 where k = 'T21 Papelaria') and campaign_id = (select id from t21 where k = 't21-volta');
update public.captures set created_at = '2023-06-05 12:00-03' where lead_id = (select id from t21 where k = 'T21 Papelaria') and campaign_id = (select id from t21 where k = 't21-feira');
insert into public.customers (customer_type, person_type, document, legal_name, contact_name, email, phone, status) values ('reseller', 'PJ', '21212121000177', 'T21 Cliente', 'Ana', 't21c@libara.test', '11999990021', 'approved');
update public.leads set created_at = '2023-05-10 12:00-03', converted_customer_id = (select id from public.customers where legal_name = 'T21 Cliente'), status = 'converted' where id = (select id from t21 where k = 'T21 Papelaria');
insert into public.orders (customer_id, customer_name, status, total, subtotal, confirmed_at) select id, 'T21 Cliente', 'confirmed', v, v, d from public.customers, (values (1000, '2023-06-20 12:00-03'::timestamptz), (500, '2023-12-20 12:00-03'), (70, '2023-06-21 12:00-03')) x(v, d) where legal_name = 'T21 Cliente';
update public.orders set status = 'cancelled' where customer_name = 'T21 Cliente' and total = 70;
create or replace function tests.c21(p_from date, p_to date, p_code text, p_key text) returns text language sql as $$ select x ->> p_key from jsonb_array_elements(public.campaign_report(p_from, p_to) -> 'campaigns') x where x ->> 'code' = p_code $$;
grant execute on function tests.c21(date, date, text, text) to authenticated;
select tests.login('t21-cco@libara.test');
insert into public.marketing_spend (month, source, amount) values ('2023-06-01', 't21 feira', 200), ('2023-05-01', 'T21 Volta as Aulas', 100), ('2023-06-01', 'T21 Galpão', 900);
select tests.ok(tests.c21('2023-06-01', '2023-06-30', 't21-feira', 'leads') = '1' and tests.c21('2023-05-01', '2023-05-31', 't21-volta', 'leads') = '0', 'última campanha leva o crédito');
select tests.ok(tests.c21('2023-06-01', '2023-06-30', 't21-feira', 'revenue')::numeric = 1000, 'só a venda dentro dos 90 dias conta, sem a cancelada');
select tests.ok(tests.c21('2023-06-01', '2023-06-30', 't21-feira', 'won') = '1' and tests.c21('2023-06-01', '2023-06-30', 't21-feira', 'spend')::numeric = 200, 'fechamento e gasto da campanha');
select tests.ok((public.kpi_leads('2023-06-01', '2023-06-30') ->> 'spend')::numeric = 200, 'gasto para achar fornecedor não entra no custo por lojista');
select tests.logout();
update public.settings set value = '{"model": "first", "window_days": 365}' where key = 'attribution';
select tests.login('t21-cco@libara.test');
select tests.ok(tests.c21('2023-05-01', '2023-05-31', 't21-volta', 'leads') = '1' and tests.c21('2023-05-01', '2023-05-31', 't21-volta', 'revenue')::numeric = 1500, 'trocar o critério e a janela muda o crédito e a receita');
select tests.ok(tests.c21('2023-06-01', '2023-06-30', 't21-feira', 'leads') = '0' and tests.c21('2023-06-01', '2023-06-30', 't21-feira', 'captures') = '1', 'a captação continua contada na campanha certa');
select tests.ok(tests.c21(public.today_br() - 1, public.today_br(), 't21-galpao', 'won') = '1' and tests.c21(public.today_br() - 1, public.today_br(), 't21-galpao', 'qualified') = '1', 'campanha de fornecedor conta quem virou fornecedor');
update public.campaigns set name = 'T21 Aulas 2027' where code = 't21-volta';
select tests.ok((select source = 'T21 Aulas 2027' from public.leads where id = (select id from t21 where k = 'T21 Papelaria')) and tests.c21('2023-05-01', '2023-05-31', 't21-volta', 'spend')::numeric = 100, 'mudar o nome leva junto os leads e o gasto');
select tests.logout();
update public.settings set value = '{"model": "last", "window_days": 90}' where key = 'attribution';
