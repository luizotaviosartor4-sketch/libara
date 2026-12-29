-- =============================================================================
-- LIBARA OS — Scripts de WhatsApp. Roda depois de 21_acquisition.sql.
-- =============================================================================
\set QUIET on
insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 't22-cco@libara.test', '{"staff_role":"cco"}'), (gen_random_uuid(), 't22-sdr@libara.test', '{"staff_role":"sdr"}'),
  (gen_random_uuid(), 't22-sdr2@libara.test', '{"staff_role":"sdr"}'), (gen_random_uuid(), 't22-est@libara.test', '{"staff_role":"inventory"}');
select tests.ok((select count(*) filter (where kind = 'main') = 10 and count(*) filter (where kind = 'question') = 15 and count(*) filter (where kind = 'library') = 8 from public.message_scripts), 'modelos iniciais entram prontos');
select tests.login('t22-sdr@libara.test');
select tests.ok((select count(*) >= 33 from public.message_scripts), 'SDR vê os scripts');
insert into public.message_scripts (kind, title, body) values ('library', 'T22 Minha', 'Olá, {nome}!');
select tests.ok((select created_by = auth.uid() from public.message_scripts where title = 'T22 Minha'), 'SDR guarda uma mensagem na biblioteca, com autoria');
select tests.fails($$insert into public.message_scripts (kind, title, body) values ('library', 't22 minhá', 'Outra')$$, 'título repetido é recusado', 'message_scripts_title_key');
select tests.fails($$insert into public.message_scripts (kind, audience, title, body) values ('main', 'buyer', 'T22 Oficial', 'Texto')$$, 'SDR não mexe no script da empresa', 'row-level security');
select tests.fails($$insert into public.message_scripts (kind, audience, title, body) values ('question', 'buyer', 'T22 Pergunta', 'Texto')$$, 'nem nas perguntas', 'row-level security');
update public.message_scripts set body = 'Mudei' where kind = 'main';
select tests.ok(not exists (select 1 from public.message_scripts where body = 'Mudei'), 'SDR não altera o script da empresa');
update public.message_scripts set body = 'Olá de novo!' where title = 'T22 Minha';
select tests.ok((select body = 'Olá de novo!' from public.message_scripts where title = 'T22 Minha'), 'SDR corrige a própria mensagem');
select tests.fails($$delete from public.message_scripts where title = 'T22 Minha'$$, 'script não é apagado, só arquivado', 'permission denied');
select tests.logout();
select tests.login('t22-sdr2@libara.test');
update public.message_scripts set body = 'Invadi' where title = 'T22 Minha';
select tests.ok(not exists (select 1 from public.message_scripts where body = 'Invadi'), 'colega não altera a mensagem de outra pessoa');
select tests.logout();
select tests.login('t22-est@libara.test');
select tests.fails($$insert into public.message_scripts (kind, title, body) values ('library', 'T22 Estoque', 'Texto')$$, 'quem não é do comercial não cria', 'row-level security');
select tests.logout();
select tests.login('t22-cco@libara.test');
insert into public.message_scripts (kind, audience, title, body, position) values ('main', 'buyer', 'T22 Oficial', 'Texto', 5);
update public.message_scripts set active = false where title = 'T22 Minha';
select tests.ok((select not active from public.message_scripts where title = 'T22 Minha'), 'a liderança comercial cuida de todos');
select tests.fails($$update public.message_scripts set kind = 'main', audience = 'buyer' where title = 'T22 Minha'$$, 'o tipo não muda', 'não mudam');
select tests.fails($$insert into public.message_scripts (kind, audience, title, body, field) values ('question', 'buyer', 'T22 Campo', 'Texto', 'quantity')$$, 'campo precisa existir naquele cadastro', 'message_scripts_field_chk');
select tests.fails($$insert into public.message_scripts (kind, audience, title, body, field) values ('question', 'buyer', 'T22 Campo', 'Texto', 'document')$$, 'um campo tem uma pergunta só', 'message_scripts_field_key');
select tests.fails($$insert into public.message_scripts (kind, title, body) values ('main', 'T22 Sem', 'Texto')$$, 'script da empresa precisa de público', 'message_scripts_audience_chk');
select tests.logout();
select tests.ok(exists (select 1 from public.audit_logs where entity = 'message_scripts' and new_data ->> 'title' = 'T22 Oficial'), 'mudança nos scripts fica na auditoria');
set role anon; select tests.fails($$select 1 from public.message_scripts$$, 'visitante não lê os scripts', 'permission denied'); reset role;
