-- =============================================================================
-- LIBARA OS — divisão do SDR e do closer. Roda depois de 16_store.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
insert into auth.users (email, raw_app_meta_data, raw_user_meta_data) values
  ('t17sdr@libara.test', '{"staff_role":"sdr"}', '{"full_name":"Sofia SDR"}'),
  ('t17clo@libara.test', '{"staff_role":"closer"}', '{"full_name":"Caio Closer"}');
create temp table k17 as select (select id from auth.users where email = 't17sdr@libara.test') as sdr, (select id from auth.users where email = 't17clo@libara.test') as clo,
  (select id from public.products where sku = 'T10-A') as prod, null::uuid as a, null::uuid as b, null::uuid as c, null::uuid as p;
grant all on k17 to authenticated;
create or replace function tests.stage(p_code text) returns uuid language sql security definer as $$ select id from public.pipeline_stages where code = p_code $$;
create or replace function tests.opp(p_name text) returns uuid language sql security definer as $$ select id from public.opportunities where title = p_name $$;
create or replace function tests.stage_of(p_opp uuid) returns text language sql security definer as $$ select s.code from public.opportunities o join public.pipeline_stages s on s.id = o.stage_id where o.id = p_opp $$;
grant execute on all functions in schema tests to authenticated;
delete from public.notifications;

select tests.ok((select string_agg(code, ',' order by sort_order) = 'negotiating,proposal,won' from public.pipeline_stages where closing), 'fechamento vai de Em negociação a Venda fechada');
select tests.ok(not exists (select 1 from public.opportunities o join public.pipeline_stages s on s.id = o.stage_id where not s.is_lost and s.closing <> o.closing), 'todo o funil sabe em que parte está');
select tests.ok((select bool_and(public.has_permission_for(p.id, 'crm.write') = public.has_permission_for(p.id, 'sales.write')) from public.profiles p where p.kind = 'staff' and p.staff_role <> 'sdr'), 'quem já vendia continua vendendo');

-- SDR
select tests.login('t17sdr@libara.test');
select tests.ok(public.has_permission('crm.write') and not public.has_permission('sales.write') and not public.has_permission('orders.read') and not public.has_permission('customers.write'), 'SDR prospecta, não vende');
insert into public.leads (company_name, contact_name, whatsapp, purchase_potential, owner_id) select 'T17 Loja ' || n, 'Ana', '1199999170' || n, 1000, auth.uid() from generate_series(1, 5) n;
update k17 set a = tests.opp('T17 Loja 1'), b = tests.opp('T17 Loja 2'), c = tests.opp('T17 Loja 3');
update public.opportunities set stage_id = tests.stage('contacted') where id = (select a from k17);
select tests.ok(tests.stage_of((select a from k17)) = 'contacted', 'SDR anda pelas etapas da prospecção');
select tests.fails($$update public.opportunities set stage_id = tests.stage('negotiating') where id = (select a from k17)$$, 'mas não entra no fechamento sozinho', 'Passar para o closer');
select tests.fails($$update public.opportunities set stage_id = tests.stage('won') where id = (select a from k17)$$, 'nem fecha venda', 'Passar para o closer');
select tests.fails($$insert into public.opportunities (title, lead_id, stage_id) select 'T17 x', lead_id, tests.stage('proposal') from public.opportunities where id = (select a from k17)$$, 'nem cria direto no fechamento', 'são do closer');
select tests.fails($$select public.save_proposal(null, (select jsonb_build_object('opportunity_id', a, 'items', jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 1))) from k17))$$, 'SDR não faz proposta', 'permissão');
select tests.fails($$select public.confirm_order(gen_random_uuid(), 'pix', '[]')$$, 'nem pedido', 'permissão');
update public.opportunities set handed_at = now(), sdr_id = auth.uid(), closing = true, handoff_note = 'x' where id = (select a from k17);
select tests.ok((select handed_at is null and sdr_id is null and not closing and handoff_note is null from public.opportunities where id = (select a from k17)), 'passagem não é marcada por fora');
select tests.fails($$insert into public.opportunity_handoffs (opportunity_id, kind, note) select a, 'passed', 'x' from k17$$, 'nem o histórico', 'permission denied');
select tests.ok((select count(*) from public.closers() where id = (select clo from k17)) = 1 and not exists (select 1 from public.closers() where id = (select sdr from k17)), 'lista de closers só com quem fecha vendas');
select tests.ok((select role = 'closer' from public.closers() limit 1), 'closers primeiro');

select tests.fails($$select public.pass_to_closer((select a from k17), (select clo from k17), '  ')$$, 'passar exige resumo', 'resumo');
select tests.fails($$select public.pass_to_closer((select a from k17), (select sdr from k17), 'Quer comprar')$$, 'só para quem fecha vendas', 'fecha vendas');
select tests.fails($$select public.pass_to_closer(gen_random_uuid(), (select clo from k17), 'Quer comprar')$$, 'loja que não existe', 'não encontrada');
select public.pass_to_closer(a, clo, ' Quer 50 batons por mês ') from k17;
select tests.ok(tests.stage_of((select a from k17)) = 'negotiating', 'a loja vai para Em negociação');
select tests.ok((select o.owner_id = clo and o.sdr_id = sdr and o.handed_at is not null and o.closing and o.handoff_note = 'Quer 50 batons por mês' from public.opportunities o, k17 where o.id = k17.a), 'guarda SDR, closer e resumo');
select tests.ok((select l.owner_id = clo and l.sdr_name = 'Sofia SDR' and l.owner_name = 'Caio Closer' from public.v_leads l, k17 where l.company_name = 'T17 Loja 1'), 'o lead passa para o closer com os dois nomes');
select tests.fails($$select public.pass_to_closer((select a from k17), (select clo from k17), 'Quer comprar')$$, 'segundo toque não passa de novo', 'já está no fechamento');
select tests.fails($$update public.opportunities set stage_id = tests.stage('contacted') where id = (select a from k17)$$, 'depois de passar, o SDR não mexe na etapa', 'já está com o closer');
select tests.fails($$update public.opportunities set stage_id = tests.stage('lost'), lost_reason = 'x' where id = (select a from k17)$$, 'nem marca como perdida', 'já está com o closer');
select tests.fails($$update public.leads set owner_id = auth.uid() where company_name = 'T17 Loja 1'$$, 'nem pega a loja de volta', 'já está com o closer');
update public.leads set notes = 'Atende até 18h' where company_name = 'T17 Loja 1';
insert into public.crm_activities (lead_id, type, description) select id, 'note', 'Aviso do SDR' from public.leads where company_name = 'T17 Loja 1';
select tests.ok(true, 'mas ainda completa dados e anota');
select tests.fails($$select public.return_to_sdr((select a from k17), 'Quero de volta')$$, 'SDR não devolve para si', 'permissão');
update public.opportunities set stage_id = tests.stage('lost'), lost_reason = 'Fechou a loja' where id = (select c from k17);
select tests.ok((select lost and not closing from public.opportunities where id = (select c from k17)), 'SDR marca perdida na prospecção');
select tests.fails($$select public.pass_to_closer((select c from k17), (select clo from k17), 'Quer comprar')$$, 'loja perdida não é passada', 'perdida');
update public.opportunities set stage_id = tests.stage('qualified') where id = (select c from k17);
select tests.ok((select count(*) = 5 and count(*) filter (where closing and not owner_sells is true) = 0 and count(*) filter (where not closing and not owner_sells) = 4 from public.pipeline_board(p_owner => (select sdr from k17))), 'quadro do SDR mostra também as que passou');
select tests.logout();
select tests.ok((select count(*) = 1 and bool_and(title = 'Loja pronta para fechar: T17 Loja 1' and body = 'Sofia SDR passou para você: Quer 50 batons por mês' and link like '/admin/aquisicao/%') from public.notifications where type = 'lead.passed' and user_id = (select clo from k17)), 'o closer recebe o aviso com o resumo');

-- Closer
select tests.login('t17clo@libara.test');
select tests.ok(public.has_permission('sales.write') and public.has_permission('orders.read') and public.has_permission('customers.write'), 'closer vende');
select tests.fails($$update public.opportunities set stage_id = tests.stage('negotiating') where id = (select b from k17)$$, 'closer não puxa loja do SDR sem passagem', 'Passar para o closer');
select tests.fails($$update public.opportunities set stage_id = tests.stage('contacted') where id = (select a from k17)$$, 'para voltar, só devolvendo', 'Devolver para o SDR');
select tests.fails($$update public.leads set owner_id = (select sdr from k17) where company_name = 'T17 Loja 1'$$, 'nem trocando o responsável', 'Devolver para o SDR');
select tests.fails($$select public.return_to_sdr((select a from k17), '')$$, 'devolver exige motivo', 'motivo');
select tests.fails($$select public.return_to_sdr((select b from k17), 'Não é comigo')$$, 'só devolve o que foi passado', 'não veio de um SDR');
select public.return_to_sdr(a, 'Falta falar com quem decide') from k17;
select tests.ok(tests.stage_of((select a from k17)) = 'contacted' and (select o.owner_id = sdr and o.sdr_id is null and o.handed_at is null and not o.closing and o.handoff_note = 'Falta falar com quem decide' from public.opportunities o, k17 where o.id = k17.a), 'devolvida volta para o SDR em Contato realizado');
select tests.ok((select owner_id = (select sdr from k17) from public.leads where company_name = 'T17 Loja 1'), 'o lead também');
select tests.ok((select count(*) = 0 from public.v_handoffs h, k17 where h.opportunity_id = k17.a) and (select count(*) = 2 from public.opportunity_handoffs h, k17 where h.opportunity_id = k17.a), 'devolvida não conta, mas fica no histórico');
select tests.logout();
select tests.ok((select count(*) = 1 from public.notifications where type = 'lead.returned' and user_id = (select sdr from k17) and body like '%Falta falar com quem decide'), 'o SDR recebe o aviso com o motivo');

select tests.login('t17sdr@libara.test');
select public.pass_to_closer(a, clo, 'Agora falei com a dona') from k17;
select tests.logout();
select tests.login('t17clo@libara.test');
update public.opportunities set stage_id = tests.stage('lost'), lost_reason = 'Preço' where id = (select a from k17);
select tests.ok((select closing and lost and sdr_id is not null from public.opportunities where id = (select a from k17)), 'perdida no fechamento continua do closer');
select tests.logout();
select tests.login('t17sdr@libara.test');
select tests.fails($$update public.opportunities set stage_id = tests.stage('identified') where id = (select a from k17)$$, 'SDR não reabre perdida do closer', 'já está com o closer');
select tests.ok((select count(*) filter (where closing) = 1 from public.pipeline_board(p_search => 't17 loja') where lost_reason is not null), 'Perdido separado por parte do funil');
select tests.logout();
select tests.login('t17clo@libara.test');
update public.opportunities set stage_id = tests.stage('negotiating') where id = (select a from k17);

-- O closer envia proposta de uma loja que ainda estava com o SDR: ele assume e o SDR fica registrado.
update k17 set p = public.save_proposal(null, (select jsonb_build_object('opportunity_id', b, 'valid_until', public.today_br() + 7, 'payment_terms', 'Pix', 'items', jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 1))) from k17));
select public.send_proposal(p) from k17;
select tests.ok(tests.stage_of((select b from k17)) = 'proposal' and (select o.owner_id = clo and o.sdr_id = sdr and o.closing from public.opportunities o, k17 where o.id = k17.b), 'proposta enviada antes da passagem não apaga o SDR');
select tests.ok((select count(*) = 1 from public.v_handoffs h, k17 where h.opportunity_id = k17.b and h.closer_id = clo), 'e conta como passagem');
select count(*) from public.convert_lead((select id from public.leads where company_name = 'T17 Loja 4'), 'reseller', 'PJ', '61.186.888/0001-93', 'T17 Quatro Ltda', '', 'Ana', 't17@x.test', '11999990017');
select tests.ok((select c.assigned_seller_id = (select clo from k17) from public.leads l join public.customers c on c.id = l.converted_customer_id where l.company_name = 'T17 Loja 4'), 'cliente convertido fica com quem vende');
update public.opportunities set stage_id = tests.stage('won') where id = (select a from k17);

-- Números separados
create temp table d17 as select x from jsonb_array_elements(public.dashboard_commercial('7d') -> 'people') x;
select tests.ok((select (x ->> 'leads')::int = 5 and (x ->> 'passed')::int = 2 and (x ->> 'won')::int = 0 from d17 where x ->> 'id' = (select sdr::text from k17)), 'SDR: lojas que trouxe e que passou');
select tests.ok((select (x ->> 'leads')::int = 0 and (x ->> 'received')::int = 2 and (x ->> 'won')::int = 1 from d17 where x ->> 'id' = (select clo::text from k17)), 'closer: lojas que recebeu e que fechou');
select tests.ok((public.dashboard_commercial('7d', (select sdr from k17)) -> 'leads' ->> 'now')::int = 5, 'filtro pelo SDR mantém os leads que ele trouxe');
create temp table r17 as select x from jsonb_array_elements(public.report_team(public.today_br(), public.today_br()) -> 'rows') x;
select tests.ok((select (x ->> 'passed')::int = 2 and (x ->> 'leads')::int = 5 from r17 where x ->> 'id' = (select sdr::text from k17)) and (select (x ->> 'received')::int = 2 and (x ->> 'won')::int = 1 from r17 where x ->> 'id' = (select clo::text from k17)), 'relatório da equipe separado');
select tests.ok(not exists (select 1 from jsonb_array_elements(public.goals_overview() -> 'people') x where x ->> 'id' = (select sdr::text from k17) and (x ->> 'sells')::boolean), 'SDR não entra na meta de vendas');
select tests.logout();

-- Comercial: funil inteiro com as próprias lojas, sem passagem
select tests.login('cco@libara.test');
insert into public.leads (company_name, owner_id) values ('T17 Própria', auth.uid());
update public.opportunities set stage_id = tests.stage('negotiating') where id = tests.opp('T17 Própria');
update public.opportunities set stage_id = tests.stage('contacted') where id = tests.opp('T17 Própria');
select tests.ok((select not closing and handed_at is null from public.opportunities where id = tests.opp('T17 Própria')), 'quem cuida do funil inteiro anda e volta livremente');
select tests.logout();

-- SDR que saiu: a devolução vai para quem coordena
update public.profiles set is_active = false where id = (select sdr from k17);
select tests.login('t17clo@libara.test');
select public.return_to_sdr(b, 'Loja sem estoque próprio') from k17;
select tests.logout();
select tests.ok((select owner_id is null from public.opportunities where id = (select b from k17)) and exists (select 1 from public.notifications n join auth.users u on u.id = n.user_id where n.type = 'lead.returned' and u.email = 'cco@libara.test'), 'SDR inativo: fica sem responsável e a coordenação é avisada');
select tests.login('loja1@cliente.test');
select tests.ok(not public.sells((select clo from k17)) and (select count(*) = 0 from public.closers()) and (select count(*) = 0 from public.opportunity_handoffs), 'lojista não enxerga nada disso');
select tests.logout();
