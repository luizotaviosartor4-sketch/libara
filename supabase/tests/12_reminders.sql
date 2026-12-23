-- =============================================================================
-- LIBARA OS — Fase 5: lembretes automáticos. Roda depois de 11_orders.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
-- Só o que este roteiro cria pode gerar aviso.
update public.leads set next_contact_at = null;
update public.settings set value = '{"lead_due":{"on":false},"deal_stalled":{"on":false,"days":7},"proposal_expiring":{"on":false,"days":2},"customer_inactive":{"on":false,"days":45},"bill_overdue":{"on":false},"task_due":{"on":false}}' where key = 'reminders';
delete from public.notifications;
create temp table k12 as select (select id from public.profiles where email = 'vendas@libara.test') as v, (select id from public.profiles where email = 'admin@libara.test') as a, null::uuid as d, null::uuid as c, null::uuid as o, null::uuid as p;
grant all on k12 to authenticated;
create or replace function tests.turn(p_kind text, p_days int default 7) returns void language sql as $$
  update public.settings set value = (select jsonb_object_agg(key, jsonb_build_object('on', key = p_kind, 'days', p_days)) from jsonb_each(value)) where key = 'reminders' $$;
create or replace function tests.notes(p_type text) returns bigint language sql as $$ select count(*) from public.notifications where type = 'reminder.' || p_type and user_id = (select v from k12) $$;

select tests.ok(public.run_reminders() = 0 and (select count(*) = 0 from public.notifications), 'tudo desligado: nenhum aviso');
select tests.ok((select sent = 0 and not manual from public.reminder_runs order by id desc limit 1), 'a conferência fica registrada');

-- Contato com lead
insert into public.leads (company_name, whatsapp, owner_id, next_contact_at) select 'T12 Hoje', '11999990121', v, (public.today_br() + time '23:30') at time zone 'America/Sao_Paulo' from k12;
insert into public.leads (company_name, whatsapp, owner_id, next_contact_at) select 'T12 Amanhã', '11999990122', v, (public.today_br() + 1 + time '00:10') at time zone 'America/Sao_Paulo' from k12;
select tests.turn('lead_due');
select public.run_reminders();
select tests.ok(tests.notes('lead_due') = 1 and (select title = 'Contato marcado para hoje: T12 Hoje' and link like '/admin/aquisicao/%' from public.notifications where type = 'reminder.lead_due' limit 1), 'contato de hoje avisa; o de amanhã, não');
select tests.ok(public.run_reminders() = 0, 'rodar de novo não repete');
update public.leads set next_contact_at = now() - interval '3 days' where company_name = 'T12 Hoje';
select public.run_reminders();
select tests.ok(tests.notes('lead_due') = 2 and exists (select 1 from public.notifications where title = 'Contato atrasado: T12 Hoje' and body like 'Era para %'), 'data nova, aviso novo');
insert into public.leads (company_name, whatsapp, next_contact_at) values ('T12 Sem dono', '11999990123', now() - interval '1 day');
select public.run_reminders();
select tests.ok(tests.notes('lead_due') = 2 and exists (select 1 from public.notifications where title = 'Contato atrasado: T12 Sem dono' and user_id = (select a from k12)), 'lead sem dono vai para quem coordena, não para vendas');
insert into public.leads (company_name, whatsapp, owner_id, next_contact_at) select 'T12 Lote ' || n, '1199999013' || n, v, now() - interval '2 days' from k12, generate_series(1, 7) n;
select public.run_reminders();
select tests.ok(tests.notes('lead_due') = 3 and exists (select 1 from public.notifications where title = '7 contatos para fazer' and body like 'T12 Lote 1, %e mais 2.' and link = '/admin/aquisicao?contato=today&responsavel=' || user_id), 'muitos de uma vez viram um só aviso');
update public.leads set owner_id = null, next_contact_at = now() - interval '4 days' where company_name like 'T12 Lote%';
select public.run_reminders();
select tests.ok((select link = '/admin/aquisicao?contato=today' from public.notifications where title = '7 contatos para fazer' and user_id = (select a from k12)), 'sem dono, o resumo abre a lista de todos');
update public.leads set status = 'discarded', discard_reason = 'teste' where company_name like 'T12 Lote%';
update public.leads set next_contact_at = null;

-- Negociação parada
insert into public.leads (company_name, whatsapp, owner_id) select 'T12 Parada', '11999990124', v from k12;
update k12 set d = (select o.id from public.opportunities o join public.leads l on l.id = o.lead_id where l.company_name = 'T12 Parada');
delete from public.crm_activities where opportunity_id = (select d from k12) or lead_id = (select lead_id from public.opportunities where id = (select d from k12));
create or replace function tests.age(p_days int) returns void language plpgsql as $$ begin
  set local session_replication_role = replica;
  update public.opportunities set created_at = now() - make_interval(days => p_days), stage_changed_at = now() - make_interval(days => p_days) where id = (select d from k12);
  set local session_replication_role = origin;
end $$;
select tests.turn('deal_stalled');
begin; select tests.age(30); commit;
select public.run_reminders();
select tests.ok(not exists (select 1 from public.notifications where title = 'Negociação parada: T12 Parada'), 'lead só identificado não é negociação parada');
update public.opportunities set stage_id = (select id from public.pipeline_stages where code = 'negotiating') where id = (select d from k12);
delete from public.crm_activities where lead_id = (select lead_id from public.opportunities where id = (select d from k12));
begin; select tests.age(6); commit;
select public.run_reminders();
select tests.ok(not exists (select 1 from public.notifications where title = 'Negociação parada: T12 Parada'), '6 dias: ainda não');
begin; select tests.age(7); commit;
select public.run_reminders(); select public.run_reminders();
select tests.ok((select count(*) = 1 from public.notifications where title = 'Negociação parada: T12 Parada' and body like '7 dias sem novidade. Etapa: Em negociação.'), '7 dias: avisa uma vez');
begin; select tests.age(9); commit;
delete from public.notifications;
select public.run_reminders();
select tests.ok((select count(*) = 1 from public.reminder_items(public.today_br()) where entity_id = (select d from k12)), 'continua na lista de paradas');
insert into public.crm_activities (type, lead_id, description, user_id) select 'call', o.lead_id, 'Liguei', k.v from k12 k join public.opportunities o on o.id = k.d;
select tests.ok((select count(*) = 0 from public.reminder_items(public.today_br()) where entity_id = (select d from k12)), 'um contato novo tira da lista');
delete from public.crm_activities where description = 'Liguei';
update public.leads set next_contact_at = now() + interval '5 days' where company_name = 'T12 Parada';
begin; select tests.age(20); commit;
select tests.ok((select count(*) = 0 from public.reminder_items(public.today_br()) where entity_id = (select d from k12)), 'com contato marcado, não é parada');

-- Proposta perto de vencer
select tests.login('vendas@libara.test');
update k12 set p = public.save_proposal(null, jsonb_build_object('customer_id', (select id from public.customers where trade_name = 'T11 Loja'), 'valid_until', public.today_br() + 2, 'shipping_amount', 0,
  'items', jsonb_build_array(jsonb_build_object('product_id', (select id from public.products where sku = 'T11-A'), 'quantity', 2, 'unit_price', 100))));
select public.send_proposal((select p from k12));
select tests.logout();
select tests.turn('proposal_expiring', 1);
delete from public.notifications;
select public.run_reminders();
select tests.ok(not exists (select 1 from public.notifications where link = '/admin/negociacoes/' || (select p from k12)), 'faltam 2 dias e o prazo é 1: não avisa');
select tests.turn('proposal_expiring', 2);
select public.run_reminders();
select tests.ok(exists (select 1 from public.notifications where link = '/admin/negociacoes/' || (select p from k12) and title like 'Proposta % vence em 2 dias' and body like 'T11 Loja ainda não respondeu%'), 'proposta perto de vencer');

-- Parcela atrasada: financeiro, não vendas
select tests.login('vendas@libara.test');
update k12 set o = public.create_order((select p from k12));
select tests.logout();
select tests.login('admin@libara.test');
select public.confirm_order((select o from k12), 'boleto', (select jsonb_build_array(jsonb_build_object('due_date', public.today_br() - 1, 'amount', 100), jsonb_build_object('due_date', public.today_br(), 'amount', total - 100)) from public.orders where id = (select o from k12)));
select tests.logout();
select tests.turn('bill_overdue');
delete from public.notifications;
select public.run_reminders();
select tests.ok((select count(*) = 1 from public.notifications where user_id = (select a from k12) and title = 'Parcela atrasada: T11 Loja' and body like '%100,00 do pedido LB%') and tests.notes('bill_overdue') = 0, 'parcela atrasada avisa o financeiro; a que vence hoje, não');

-- Cliente que parou de comprar
update public.customers set last_order_at = null where trade_name is distinct from 'T11 Loja';
update public.customers set last_order_at = now() - interval '44 days', assigned_seller_id = (select v from k12) where trade_name = 'T11 Loja';
select tests.turn('customer_inactive', 45);
select public.run_reminders();
select tests.ok(tests.notes('customer_inactive') = 0, '44 dias: ainda não');
update public.customers set last_order_at = now() - interval '45 days' where trade_name = 'T11 Loja';
select public.run_reminders(); select public.run_reminders();
select tests.ok(tests.notes('customer_inactive') = 1 and exists (select 1 from public.notifications where title = 'T11 Loja está há 45 dias sem comprar'), '45 dias: avisa o vendedor uma vez');

-- Tarefa
insert into public.tasks (title, assignee_id, created_by, due_at) select 'T12 Ligar', v, a, (public.today_br() + time '18:00') at time zone 'America/Sao_Paulo' from k12;
insert into public.tasks (title, assignee_id, created_by, due_at, status) select 'T12 Feita', v, a, now() - interval '1 day', 'done' from k12;
select tests.turn('task_due');
select public.run_reminders();
select tests.ok(tests.notes('task_due') = 1 and exists (select 1 from public.notifications where title = 'Tarefa para hoje: T12 Ligar'), 'tarefa no dia do prazo; concluída não');

-- Acesso
select tests.login('vendas@libara.test');
select tests.fails($$select public.check_reminders_now()$$, 'vendas não dispara a conferência', 'permissão');
select tests.fails($$select public.run_reminders()$$, 'nem chama a função interna', 'permission denied');
select tests.fails($$select * from public.reminder_items(current_date)$$, 'nem lê a lista interna', 'permission denied');
select tests.fails($$select * from public.reminder_log$$, 'nem o registro de avisos', 'permission denied');
select tests.ok((select count(*) = 0 from public.reminder_runs), 'nem vê as conferências');
select tests.logout();
select tests.login('admin@libara.test');
select tests.ok(public.check_reminders_now() = 0, 'administrador confere na hora, sem repetir avisos');
select tests.ok((select manual from public.reminder_runs order by id desc limit 1), 'e vê a última conferência');
select tests.logout();
