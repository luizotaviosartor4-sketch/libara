-- =============================================================================
-- LIBARA OS — Fase 5: inteligência artificial (histórico, limites e consumo). Roda depois de 13_intelligence.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.settings set value = '{"on":true,"person":3,"company":4}' where key = 'ai';
create temp table k14 (n int primary key, r jsonb);
grant all on k14 to authenticated;
create or replace function tests.ask(p_n int, p_q text, p_conversation uuid default null) returns void language sql as $$ insert into k14 values (p_n, public.ai_ask(p_conversation, p_q)) on conflict (n) do update set r = excluded.r $$;
create or replace function tests.finish(p_n int, p_status text default 'done', p_answer text default 'Resposta', p_cost numeric default 0.02) returns void language sql as $$
  select public.ai_finish((r ->> 'id')::uuid, (r ->> 'ticket')::uuid, p_status, p_answer, '[{"label":"Vendas","href":"/admin"}]', 'x', 1000, 200, p_cost) from k14 where n = p_n $$;
create or replace function tests.conv(p_n int) returns uuid language sql as $$ select (r ->> 'conversation')::uuid from k14 where n = p_n $$;
grant execute on all functions in schema tests to authenticated;

select tests.login('vendas@libara.test');
select tests.ok((select public.ai_status()) @> '{"on":true,"left":3,"mine_left":3}', 'começa o dia com o limite inteiro');
select tests.fails($$select public.ai_ask(null, ' a ')$$, 'pergunta curta demais', 'Escreva uma pergunta');
select tests.fails($$select public.ai_ask(null, repeat('a', 1001))$$, 'pergunta longa demais', 'até 1.000');
select tests.fails($$select public.ai_ask(gen_random_uuid(), 'Quem devo procurar?')$$, 'conversa que não existe', 'não encontrada');
select tests.ask(1, '  Quem devo procurar hoje?  ');
select tests.ok((select r ->> 'left' = '2' and r -> 'history' = '[]' from k14 where n = 1), 'primeira pergunta sem histórico, restam 2');
select tests.fails($$select public.ai_ask(null, 'Outra pergunta')$$, 'uma de cada vez', 'anterior terminar');
select tests.fails($$select public.ai_finish((r ->> 'id')::uuid, gen_random_uuid(), 'done', 'x', '[]', 'x', 1, 1, 0) from k14 where n = 1$$, 'sem a senha da pergunta não encerra', 'não encontrada');
select tests.fails($$select ticket from public.ai_questions$$, 'a senha da pergunta não aparece', 'permission denied');
select tests.fails($$select cost_usd from public.ai_questions$$, 'nem o custo', 'permission denied');
select tests.fails($$insert into public.ai_questions (conversation_id, user_id, question) values (gen_random_uuid(), auth.uid(), 'oi oi')$$, 'não grava direto', 'permission denied');
select tests.fails($$update public.ai_questions set answer = 'x'$$, 'nem muda a resposta', 'permission denied');
select tests.fails($$delete from public.ai_questions$$, 'nem apaga a linha', 'permission denied');
select tests.fails($$select tests.finish(1, 'running')$$, 'situação inválida', 'inválida');
select tests.finish(1, 'done', 'Procure a Loja A.');
select tests.ok((select question = 'Quem devo procurar hoje?' and answer = 'Procure a Loja A.' and status = 'done' and finished_at is not null from public.ai_questions where id = (select (r ->> 'id')::uuid from k14 where n = 1)), 'guarda pergunta e resposta');
select tests.fails($$select tests.finish(1)$$, 'não encerra duas vezes', 'não encontrada');
select tests.ask(2, 'E depois dela?', tests.conv(1));
select tests.ok((select r -> 'history' = '[{"question":"Quem devo procurar hoje?","answer":"Procure a Loja A."}]' from k14 where n = 2), 'a conversa continua de onde parou');
select tests.finish(2, 'failed', null);
select tests.ok((select public.ai_status()) @> '{"left":2}', 'pergunta que falhou não gasta o limite');
select tests.ask(3, 'De novo', tests.conv(1));
select tests.ok((select jsonb_array_length(r -> 'history') = 1 from k14 where n = 3), 'a que falhou não entra no histórico');
select tests.finish(3, 'refused', 'Não posso.');
select tests.ask(4, 'Última de hoje');
select tests.finish(4);
select tests.fails($$select public.ai_ask(null, 'Mais uma')$$, 'limite da pessoa', 'Você já fez as 3');
select tests.logout();

select tests.login('estoque@libara.test');
select tests.ok((select count(*) = 0 from public.ai_questions), 'ninguém lê a conversa dos outros');
select tests.fails($$select public.ai_ask(tests.conv(1), 'Continuando')$$, 'nem continua', 'não encontrada');
select tests.fails($$select public.ai_forget(tests.conv(1))$$, 'nem apaga', 'não encontrada');
select tests.fails($$select public.ai_usage()$$, 'consumo só para quem administra', 'permissão');
select tests.ok((select public.ai_status()) @> '{"left":1,"mine_left":3}', 'o limite da empresa também conta');
select tests.ask(5, 'O que está acabando?');
select tests.fails($$select tests.finish(5); select public.ai_ask(null, 'Mais uma')$$, 'limite da empresa', 'A empresa já fez as 4');
select tests.finish(5);
select tests.logout();

select tests.login('admin@libara.test');
select tests.ok((select count(*) = 0 from public.ai_questions), 'nem quem administra lê as conversas');
select tests.ok((select u @> '{"questions":5,"failed":1,"cost":0.10}' and jsonb_array_length(u -> 'people') = 2 and u::text not like '%procurar%' from public.ai_usage() u), 'vê só quantidade e custo do mês');
select tests.logout();
select tests.login('vendas@libara.test');
select public.ai_forget(tests.conv(1));
select tests.ok((select count(*) = 0 from public.ai_questions where conversation_id = tests.conv(1) and (question is not null or answer is not null or sources <> '[]')), 'apagar conversa apaga os textos');
select tests.ok((select public.ai_status()) @> '{"mine_left":0}', 'apagar não devolve perguntas do dia');
select tests.fails($$select public.ai_ask(tests.conv(1), 'Continuando')$$, 'conversa apagada não continua', 'não encontrada');
select tests.logout();
update public.ai_questions set asked_at = asked_at - interval '1 day';
select tests.login('vendas@libara.test');
select tests.ok((select public.ai_status()) @> '{"left":3}', 'no dia seguinte o limite volta');
select tests.ask(6, 'Bom dia');
select public.ai_forget(tests.conv(6));
select tests.finish(6, 'done', 'Texto que não pode voltar');
select tests.ok((select answer is null and status = 'done' from public.ai_questions where conversation_id = tests.conv(6)), 'apagada enquanto respondia: o texto não volta');
select tests.logout();
update public.settings set value = '{"on":false,"person":3,"company":4}' where key = 'ai';
select tests.login('vendas@libara.test');
select tests.fails($$select public.ai_ask(null, 'Está ligada?')$$, 'desligada nas Configurações', 'desligada');
select tests.logout();
insert into public.user_permissions (user_id, permission_code, granted) select id, 'ai.use', false from public.profiles where email = 'vendas@libara.test' on conflict (user_id, permission_code) do update set granted = false;
select tests.login('vendas@libara.test');
select tests.fails($$select public.ai_status()$$, 'sem permissão não usa', 'permissão');
select tests.ok((select count(*) = 0 from public.ai_questions), 'nem lê o histórico');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.fails($$select public.ai_ask(null, 'Quero ver tudo')$$, 'cliente não usa', 'permissão');
select tests.logout();
