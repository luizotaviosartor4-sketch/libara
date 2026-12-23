-- =============================================================================
-- LIBARA OS — Fase 3, parte 1: fornecedores. Roda depois de 06_dashboard.sql.
-- =============================================================================
\set QUIET on
insert into public.segments (name) values ('Forn A'), ('Forn B');

select tests.login('coo@libara.test');
create temp table f as select public.save_supplier(null, '{"legal_name":"Fábrica São João","contact_name":"Ana","city":"Itu","state":"SP","whatsapp":"11999990000","lead_time_days":7,"active":false,"id":"00000000-0000-0000-0000-000000000001"}',
  (select array_agg(id) from public.segments where name like 'Forn %')) as id;
select tests.ok((select active and s.id <> '00000000-0000-0000-0000-000000000001' and segment_names = '{"Forn A","Forn B"}' from public.v_suppliers s join f using (id)), 'fornecedor criado com segmentos; id e situação não vêm de fora');
select tests.ok((select count(*) from public.v_suppliers where search like '%fabrica sao joao%') = 1, 'busca sem acento');
select public.save_supplier((select id from f), '{"legal_name":"Fábrica São João 2"}', (select array_agg(id) from public.segments where name = 'Forn B'));
select tests.ok((select legal_name = 'Fábrica São João 2' and segment_names = '{"Forn B"}' from public.v_suppliers join f using (id)), 'edição troca os segmentos');
select tests.fails($$select public.save_supplier((select id from f), '{"legal_name":"X"}', array[gen_random_uuid()])$$, 'segmento inexistente é recusado', 'foreign key');
select tests.ok((select legal_name from public.v_suppliers join f using (id)) = 'Fábrica São João 2', 'e nada é gravado pela metade');
select tests.fails($$select public.save_supplier(gen_random_uuid(), '{"legal_name":"X"}', '{}')$$, 'fornecedor inexistente', 'não encontrado');
insert into public.supplier_negotiations (supplier_id, subject, next_action_at, created_by) select id, 'Prazo 60 dias', now() + interval '2 days', null from f;
insert into public.supplier_negotiations (supplier_id, subject, status, next_action_at) select id, 'Antiga', 'agreed', now() - interval '9 days' from f;
insert into public.supplier_evaluations (supplier_id, quality, delivery, price, service, evaluated_by)
  select id, 5, 4, 4, 4, (select id from public.profiles where email = 'cco@libara.test') from f;
select tests.ok((select open_negotiations = 1 and next_action_at > now() and score = 4.3 and evaluations = 1 from public.v_suppliers join f using (id)), 'só negociação aberta conta no próximo contato; média das notas');
select tests.ok((select evaluated_by = auth.uid() from public.supplier_evaluations e join f on f.id = e.supplier_id)
  and (select bool_and(created_by = auth.uid()) from public.supplier_negotiations n join f on f.id = n.supplier_id), 'autoria é sempre de quem está logado');
insert into public.tasks (title, related_type, related_id) select 'Pedir tabela', 'supplier', id from f;
select tests.logout();

select tests.login('cco@libara.test');
select tests.ok((select count(*) from public.v_suppliers join f using (id)) = 1, 'CCO consulta fornecedores');
select tests.fails($$select public.save_supplier(null, '{"legal_name":"Y"}', '{}')$$, 'CCO não cadastra', 'permissão');
select tests.fails($$insert into public.supplier_evaluations (supplier_id, quality, delivery, price, service) select id, 5, 5, 5, 5 from f$$, 'CCO não avalia');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) from public.v_suppliers) = 0, 'lojista não vê fornecedores');
select tests.logout();
select tests.ok(not has_table_privilege('anon', 'public.v_suppliers', 'select') and not has_function_privilege('anon', 'public.save_supplier(uuid,jsonb,uuid[])', 'execute'), 'visitante não acessa');
drop table f;
