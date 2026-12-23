-- =============================================================================
-- LIBARA OS — Fase 2, parte 4: indicadores do Dashboard.
-- Roda depois de 05_customer_page.sql. Usa um segmento próprio para números previsíveis.
-- =============================================================================
\set QUIET on

insert into public.segments (name) values ('Painel Teste');
select tests.login('cco@libara.test');
insert into public.leads (company_name, segment_id, owner_id, purchase_potential)
  select 'Painel '||n, (select id from public.segments where name = 'Painel Teste'), auth.uid(), 1000 from generate_series(1, 6) n;
insert into public.crm_activities (lead_id, type, description, occurred_at)
  select id, t::public.activity_type, 'x', now() from public.leads, unnest(array['call', 'note']) t where company_name in ('Painel 1', 'Painel 2');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'won') where title = 'Painel 1';
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'lost'), lost_reason = case title when 'Painel 2' then 'Preço' else ' preco ' end where title in ('Painel 2', 'Painel 3');
select tests.logout();
-- Datas no passado só como administrador do banco. 02h UTC do dia seguinte ainda é o dia anterior em Brasília.
update public.leads set created_at = ((now() at time zone 'America/Sao_Paulo')::date - 40)::timestamp at time zone 'America/Sao_Paulo' where company_name = 'Painel 4';
update public.leads set created_at = (((now() at time zone 'America/Sao_Paulo')::date - 7)::timestamp + interval '23 hours') at time zone 'America/Sao_Paulo' where company_name = 'Painel 5';

select tests.login('cco@libara.test');
create temp table r as select p, public.dashboard_commercial(p, null, (select id from public.segments where name = 'Painel Teste')) as d from unnest(array['7d', '30d', '13w', '12m']) p;
select tests.ok((select d->'leads' = '{"now": 5, "before": 1}' from r where p = '30d'), 'leads do período e do período anterior');
select tests.ok((select d->'leads' = '{"now": 4, "before": 1}' from r where p = '7d'), 'o dia é o de Brasília, não o UTC');
select tests.ok((select bool_and(d->'contacts'->>'now' = '2') from r), 'anotação não conta como contato');
select tests.ok((select d->'won' = '{"now": 1, "value": 1000.00, "before": 0}' and d->'lost'->>'now' = '2' from r where p = '30d'), 'vendas fechadas e perdidas');
select tests.ok((select jsonb_array_length(d->'lost_reasons') = 1 and d->'lost_reasons'->0->>'count' = '2' from r where p = '30d'), 'motivos iguais são somados mesmo com acento diferente');
select tests.ok((select string_agg(jsonb_array_length(d->'series')::text, ',' order by p) from r) = '12,13,30,7', 'número de colunas de cada período');
select tests.ok((select bool_and((select sum((x->>'leads')::int) from jsonb_array_elements(d->'series') x) = (d->'leads'->>'now')::int
  and (select sum((x->>'contacts')::int) from jsonb_array_elements(d->'series') x) = (d->'contacts'->>'now')::int) from r), 'a soma do gráfico bate com o indicador em todos os períodos');
select tests.ok((select bool_and((select sum((x->>'leads_before')::int) from jsonb_array_elements(d->'series') x) = (d->'leads'->>'before')::int
  and (select sum((x->>'contacts_before')::int) from jsonb_array_elements(d->'series') x) = (d->'contacts'->>'before')::int
  and (select sum((x->>'won')::int) from jsonb_array_elements(d->'series') x) = (d->'won'->>'now')::int
  and (select sum((x->>'won_before')::int) from jsonb_array_elements(d->'series') x) = (d->'won'->>'before')::int) from r), 'a linha do período anterior e a de vendas batem com os indicadores');
select tests.ok((select x->>'leads_before' = '1' from r, jsonb_array_elements(d->'series') with ordinality e(x, n) where p = '7d' and n = 7), 'o dia anterior equivalente cai na mesma coluna');
select tests.ok((select sum((x->>'count')::int) from r, jsonb_array_elements(d->'stages') x where p = '30d') = 3, 'funil conta só o que está em aberto');
select tests.ok((select public.dashboard_commercial('30d', gen_random_uuid(), null)->'leads'->>'now') = '0', 'filtro por responsável');
drop table r;
select tests.logout();
select tests.login('coo@libara.test');
select tests.ok((select d->'leads'->>'now' = '0' and d->'contacts'->>'now' = '0' and d->'won'->>'now' = '0' from public.dashboard_commercial() d), 'quem não vê o comercial recebe tudo zerado');
select tests.logout();
select tests.ok(not has_function_privilege('anon', 'public.dashboard_commercial(text,uuid,uuid)', 'execute'), 'visitante não consulta indicadores');
