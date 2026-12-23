-- =============================================================================
-- LIBARA OS — Fase 3, parte 4: propostas. Roda depois de 09_stock.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
update public.quantity_breaks set active = false;
update public.discount_rules set active = false;
insert into public.leads (company_name, contact_name, whatsapp) values ('T10 Loja Ágata', 'Ana', '11999990010');
insert into public.products (sku, name, slug, base_price) values ('T10-A', 'T10 Batom', 't10-a', 100), ('T10-B', 'T10 Creme', 't10-b', 50), ('T10-C', 'T10 Inativo', 't10-c', 10);
insert into public.opportunities (title, lead_id, stage_id) select 'T10 Loja Ágata', id, (select id from public.pipeline_stages where code = 'qualified') from public.leads where company_name = 'T10 Loja Ágata'
  and not exists (select 1 from public.opportunities o where o.lead_id = leads.id);
create temp table k10 as select (select o.id from public.opportunities o join public.leads l on l.id = o.lead_id where l.company_name = 'T10 Loja Ágata') as opp,
  (select id from public.products where sku = 'T10-A') as a, (select id from public.products where sku = 'T10-B') as b, (select id from public.products where sku = 'T10-C') as c, null::uuid as p, null::uuid as p2;
grant all on k10 to authenticated;
create or replace function tests.data10(p_price numeric, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('opportunity_id', opp, 'valid_until', public.today_br() + 7, 'payment_terms', '28 dias', 'shipping_amount', 20,
    'items', jsonb_build_array(jsonb_build_object('product_id', a, 'quantity', 10, 'unit_price', p_price), jsonb_build_object('product_id', b, 'quantity', 4))) || p_extra from k10 $$;
create temp view v10 with (security_invoker = true) as select v.* from public.v_proposals v join k10 on v.id = k10.p;
grant select on v10 to authenticated;
grant execute on all functions in schema tests to authenticated;
delete from public.notifications;

select tests.login('vendas@libara.test');
update k10 set p = public.save_proposal(null, tests.data10(90));
select tests.ok((select status = 'draft' and total = 1120 and items_total = 1100 and list_total = 1200 and max_discount = 10 and discount = 8.33 and party_name = 'T10 Loja Ágata' and phone = '11999990010' from v10), 'rascunho soma itens, frete e desconto');
select tests.ok((select unit_price = 50 and list_price = 50 from public.proposal_items where proposal_id = (select p from k10) and product_id = (select b from k10)), 'sem preço informado vale o do cliente');
select tests.fails($$select public.save_proposal(null, tests.data10(90, '{"items":[]}'))$$, 'proposta sem produto', 'pelo menos um');
select tests.fails($$select public.save_proposal(null, '{"items":[]}')$$, 'proposta sem destinatário', 'para quem');
select tests.fails($$select public.save_proposal(null, tests.data10(90, (select jsonb_build_object('items', jsonb_build_array(jsonb_build_object('product_id', a, 'quantity', 1), jsonb_build_object('product_id', a, 'quantity', 2))) from k10)))$$, 'produto repetido', 'duas vezes');
select tests.fails($$select public.save_proposal(null, tests.data10(90, (select jsonb_build_object('items', jsonb_build_array(jsonb_build_object('product_id', a, 'quantity', 1.5))) from k10)))$$, 'unidade não aceita fração', 'fracionada');
select tests.fails($$update public.proposals set total = 1 where id = (select p from k10)$$, 'ninguém altera proposta por fora', 'permission denied');
select tests.fails($$insert into public.proposal_items (proposal_id, product_id, quantity, unit_price) select p, c, 1, 1 from k10$$, 'nem os itens', 'permission denied');
select tests.ok((select price = 100 from public.quote_items((select opp from k10), null, (select jsonb_build_array(jsonb_build_object('product_id', a, 'quantity', 1)) from k10))), 'consulta de preço');

-- Sem limite definido, envia direto.
select tests.ok(public.send_proposal((select p from k10)) = 'sent', 'sem limite, o desconto não trava');
select tests.ok((select status = 'sent' and sent_at is not null from v10), 'enviada');
select tests.ok((select s.code = 'proposal' from public.opportunities o join public.pipeline_stages s on s.id = o.stage_id where o.id = (select opp from k10)), 'a negociação anda para Proposta enviada');
select tests.ok(exists (select 1 from public.crm_activities where opportunity_id = (select opp from k10) and description like '%enviada: R$ 1.120,00'), 'registro no histórico, em reais');
select public.send_proposal((select p from k10));
select tests.ok((select count(*) = 1 from public.crm_activities where opportunity_id = (select opp from k10) and description like '%enviada%'), 'toque repetido não registra duas vezes');
select tests.fails($$select public.save_proposal((select p from k10), tests.data10(1))$$, 'proposta enviada não muda', 'nova versão');
select tests.fails($$select public.delete_proposal((select p from k10))$$, 'nem é excluída', 'rascunhos');
select tests.fails($$select public.close_proposal((select p from k10), false)$$, 'recusa exige motivo', 'motivo');

-- Limite de 5%: vendedor pede aprovação, gestor decide.
select tests.logout();
update public.settings set value = '{"max_discount": 5, "valid_days": 10}' where key = 'proposals';
select tests.logout();
select tests.login('vendas@libara.test');
update k10 set p2 = public.revise_proposal(p);
select tests.ok(public.revise_proposal((select p from k10)) = (select p2 from k10), 'uma nova versão por vez');
select tests.ok((select total = 1120 and needs_approval and valid_until = public.today_br() + 10 from public.v_proposals where id = (select p2 from k10)), 'nova versão copia itens e avisa que precisa de aprovação');
select tests.ok(public.send_proposal((select p2 from k10)) = 'pending' and public.send_proposal((select p2 from k10)) = 'pending', 'desconto acima do limite pede aprovação');
select tests.ok((select situation = 'pending' from public.v_proposals where id = (select p2 from k10)) and (select status = 'sent' from v10), 'aguardando; a versão anterior continua valendo');
select tests.fails($$select public.review_proposal((select p2 from k10), true)$$, 'vendedor não aprova', 'permissão');
select tests.logout();
select tests.ok((select count(*) >= 1 and count(*) = count(distinct user_id) from public.notifications where type = 'proposal.approval'), 'quem aprova é avisado uma vez');
select tests.logout();
select tests.login('admin@libara.test');
select tests.fails($$select public.review_proposal((select p2 from k10), false)$$, 'recusar exige explicação', 'mudar');
select public.review_proposal((select p2 from k10), false, 'Máximo 5%');
select tests.logout();
select tests.login('vendas@libara.test');
select tests.ok(exists (select 1 from public.notifications where type = 'proposal.reviewed' and body = 'Máximo 5%'), 'vendedor avisado da recusa');
select public.save_proposal((select p2 from k10), tests.data10(92));
select tests.ok(public.send_proposal((select p2 from k10)) = 'pending', 'mudou, mas segue acima: pede de novo');
select tests.logout();
select tests.login('admin@libara.test');
select public.review_proposal((select p2 from k10), true);
select tests.logout();
select tests.login('vendas@libara.test');
select tests.ok(public.send_proposal((select p2 from k10)) = 'sent', 'aprovada, pode enviar');
select tests.ok((select status = 'rejected' and closed_reason like 'Substituída pela PR-%' from v10), 'a versão antiga sai de cena');
select tests.ok(public.send_proposal(public.save_proposal(null, tests.data10(95))) = 'sent', 'dentro do limite envia direto');

select public.close_proposal((select p2 from k10), true);
select tests.ok((select status = 'accepted' and closed_at is not null from public.v_proposals where id = (select p2 from k10))
  and (select count(*) = 0 from public.v_proposals where opportunity_id = (select opp from k10) and status = 'sent'), 'aceita encerra as outras da mesma negociação');
select tests.ok((select not s.is_won from public.opportunities o join public.pipeline_stages s on s.id = o.stage_id where o.id = (select opp from k10)), 'proposta aceita não vira venda sozinha');
select tests.fails($$select public.reopen_proposal((select p from k10))$$, 'substituída não volta', 'tomou o lugar');
select public.reopen_proposal((select p2 from k10));
select tests.ok((select status = 'sent' and closed_at is null from public.v_proposals where id = (select p2 from k10)), 'aceita por engano pode voltar');
select tests.ok((select (s ->> 'open')::int = 1 and (s ->> 'open_value')::numeric = 1140 and (s ->> 'accepted_month')::int = 0 from public.proposals_summary() s), 'resumo');

-- Vencida, produto inativo e cliente sem negociação
select tests.logout();
update public.proposals set valid_until = public.today_br() - 1 where id = (select p2 from k10);
update public.products set active = false where sku = 'T10-C';
insert into public.customers (customer_type, person_type, document, legal_name, contact_name, email, phone, status) values ('retailer', 'PJ', '11444777000161', 'T10 Cliente', 'Bia', 't10@x.test', '11999990011', 'approved');
select tests.logout();
select tests.login('vendas@libara.test');
select tests.ok((select situation = 'expired' from public.v_proposals where id = (select p2 from k10)), 'validade passada aparece como vencida');
select tests.fails($$select public.save_proposal(null, tests.data10(90, (select jsonb_build_object('items', jsonb_build_array(jsonb_build_object('product_id', c, 'quantity', 1))) from k10)))$$, 'produto inativo', 'não está mais ativo');
select public.save_proposal(null, tests.data10(98, (select jsonb_build_object('opportunity_id', '', 'customer_id', id) from public.customers where legal_name = 'T10 Cliente')));
select tests.ok((select s.code = 'negotiating' from public.opportunities o join public.customers c on c.id = o.customer_id join public.pipeline_stages s on s.id = o.stage_id where c.legal_name = 'T10 Cliente'), 'cliente sem negociação ganha uma');
select public.delete_proposal((select id from public.v_proposals where party_name = 'T10 Cliente'));
select tests.ok(not exists (select 1 from public.v_proposals where party_name = 'T10 Cliente'), 'rascunho pode ser excluído');

select tests.logout();
select tests.login('coo@libara.test');
select tests.ok((select count(*) = 0 from public.v_proposals), 'sem acesso comercial não vê propostas');
select tests.fails($$select public.send_proposal((select p2 from k10))$$, 'nem envia', 'permissão');
select tests.logout();
select tests.login('loja1@cliente.test');
select tests.ok((select count(*) = 0 from public.v_proposals), 'cliente não vê propostas pela API');
select tests.logout();
update public.settings set value = '{"max_discount": null, "valid_days": 7}' where key = 'proposals';
