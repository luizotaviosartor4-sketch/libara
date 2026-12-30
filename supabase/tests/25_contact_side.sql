-- =============================================================================
-- LIBARA OS — Lojista ou fornecedor. Roda depois de 24_lot_store.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
create or replace function tests.t25(p text) returns uuid language sql security definer as $$ select id from public.leads where company_name = $1 union all select id from public.supplier_leads where company_name = $1 $$;
grant execute on function tests.t25(text) to authenticated, anon;
select tests.ok(public.company_key('Comercial RM Papéis Ltda.') = public.company_key('COMERCIAL RM PAPEIS') and public.company_key('Mega Ltda') <> public.company_key('Metro'), 'nome com e sem Ltda é a mesma empresa');
select tests.ok(public.company_side('Distribuidora de Papelaria X') = 'supplier' and public.company_side('Papelaria Central') = 'buyer' and public.company_side('Indústria Y') = 'supplier' and public.company_side('Zé Comércio') is null, 'palpite pelo nome');

select tests.login('cco@libara.test');
insert into public.leads (company_name, city, state, phone, products_sold, notes, tags, source, purchase_potential, rating) values
  ('T25 Distribuidora Sul', 'Canoas', 'RS', '51990002501', 'Cadernos', 'Obs do lojista', '{feira}', 'T25', 5000, 'A'), ('T25 Papelaria Boa', 'Canoas', 'RS', '51990002502', null, null, '{}', 'T25', null, null),
  ('T25 Dupla Papéis', 'Canoas', 'RS', '51990002503', null, 'Obs A', '{a}', 'T25', null, null), ('T25 Outra Cidade', 'Canoas', 'RS', null, null, null, '{}', 'T25', null, null), ('T25 CNPJ Outro', 'Canoas', 'RS', '51990002504', null, null, '{}', 'T25', null, null);
update public.leads set document = '11222333000181' where company_name = 'T25 CNPJ Outro';
insert into public.supplier_leads (company_name, city, state, phone, products, notes, tags, quantity, asked_value) values
  ('T25 DUPLA PAPEIS LTDA', 'Canoas', 'RS', null, 'Papel', 'Obs B', '{b}', null, null), ('T25 Outra Cidade Ltda', 'Pelotas', 'RS', null, null, null, '{}', null, null), ('T25 Bazar do Zé', 'Canoas', 'RS', '51990002505', 'Bolsas', null, '{}', 30, 900),
  ('T25 Mesmo Telefone', 'Canoas', 'RS', '51990002504', null, null, '{}', null, null);
update public.supplier_leads set document = '11444777000161' where company_name = 'T25 Mesmo Telefone';

create temp table s25 as select 'buyer' as side, * from public.side_suspects('buyer') where name like 'T25%' union all select 'supplier', * from public.side_suspects('supplier') where name like 'T25%';
select tests.ok((select string_agg(name, ',' order by name) from s25 where side = 'buyer') = 'T25 Distribuidora Sul,T25 Dupla Papéis', 'lojistas suspeitos: pelo nome e repetidos');
select tests.ok((select string_agg(name, ',' order by name) from s25 where side = 'supplier') = 'T25 Bazar do Zé,T25 DUPLA PAPEIS LTDA', 'fornecedores suspeitos: pelo nome e repetidos');
select tests.ok((select other_id = tests.t25('T25 DUPLA PAPEIS LTDA') from s25 where name = 'T25 Dupla Papéis'), 'mostra qual é o repetido');
update public.leads set side_checked_at = now() where company_name = 'T25 Dupla Papéis';
select tests.ok(not exists (select 1 from public.side_suspects('buyer') where name = 'T25 Dupla Papéis') and not exists (select 1 from public.side_suspects('supplier') where name = 'T25 DUPLA PAPEIS LTDA'), 'conferido de um lado some dos dois');

-- Lojista vira fornecedor, com contato, tarefa e etapa
insert into public.crm_activities (type, lead_id, description, next_action_at) values ('call', tests.t25('T25 Distribuidora Sul'), 'T25 ligação', now() + interval '3 days');
insert into public.crm_activities (type, opportunity_id, description) select 'note', id, 'T25 anotação do funil' from public.opportunities where lead_id = tests.t25('T25 Distribuidora Sul');
insert into public.tasks (title, assignee_id, related_type, related_id) select 'T25 tarefa', auth.uid(), 'lead', tests.t25('T25 Distribuidora Sul');
create temp table r25 as select tests.t25('T25 Distribuidora Sul') as de, public.switch_side('lead', tests.t25('T25 Distribuidora Sul')) as r;
select tests.ok((select not (r ->> 'merged')::boolean and not exists (select 1 from public.leads where id = de) and not exists (select 1 from public.opportunities where lead_id = de) from r25), 'sai de lojistas e do funil');
select tests.ok((select s.company_name = 'T25 Distribuidora Sul' and s.products = 'Cadernos' and s.notes = 'Obs do lojista' and s.tags = '{feira}' and s.source = 'T25' and s.stage = 'new' and s.phone = '51990002501' and s.last_contact_at is not null
  and s.next_contact_at > now() + interval '2 days' from public.supplier_leads s, r25 where s.id = (r ->> 'id')::uuid), 'entra em fornecedores com os dados');
select tests.ok((select count(*) = 3 and bool_or(description = 'T25 ligação') and bool_or(description = 'T25 anotação do funil') and bool_or(description like 'Veio de Lojistas.%Etapa em que estava:%Classificação: A%5.000,00%') from public.crm_activities, r25 where supplier_lead_id = (r ->> 'id')::uuid), 'histórico vai junto e o que sobra vira anotação');
select tests.ok((select related_type = 'supplier_lead' and related_id = (select (r ->> 'id')::uuid from r25) from public.tasks where title = 'T25 tarefa'), 'tarefa acompanha');
select tests.ok(not exists (select 1 from public.side_suspects('supplier') where name = 'T25 Distribuidora Sul'), 'quem foi mudado não vira suspeito de novo');

-- Já existe do outro lado: vira um só
create temp table m25 as select public.switch_side('lead', tests.t25('T25 Dupla Papéis')) as r;
select tests.ok((select (r ->> 'merged')::boolean and (r ->> 'id')::uuid = tests.t25('T25 DUPLA PAPEIS LTDA') from m25) and (select count(*) = 1 from public.supplier_leads where company_name ilike 'T25 dupla%') and not exists (select 1 from public.leads where company_name like 'T25 Dupla%'), 'repetido vira um só');
select tests.ok((select products = 'Papel' and phone = '51990002503' and tags = '{a,b}' and notes = E'Obs B\nObs A' from public.supplier_leads where company_name = 'T25 DUPLA PAPEIS LTDA'), 'completa o que faltava sem apagar nada');

-- Fornecedor vira lojista e entra no funil
create temp table f25 as select public.switch_side('supplier_lead', tests.t25('T25 Bazar do Zé')) as r;
select tests.ok((select l.products_sold = 'Bolsas' and l.status = 'open' and exists (select 1 from public.opportunities where lead_id = l.id) from public.leads l, f25 where l.id = (r ->> 'id')::uuid), 'fornecedor vira lojista e entra no funil');
select tests.ok((select description like 'Veio de Fornecedores.%Etapa em que estava: Novo%30%900,00%' from public.crm_activities, f25 where lead_id = (r ->> 'id')::uuid), 'estoque oferecido vira anotação');
select tests.ok(not exists (select 1 from public.supplier_leads where company_name = 'T25 Bazar do Zé'), 'sai de fornecedores');

-- Quem pediu para não ser contatado continua protegido
select public.set_contact_block('lead', tests.t25('T25 Papelaria Boa'), true, 'T25 pediu');
select public.switch_side('lead', tests.t25('T25 Papelaria Boa'));
select tests.ok((select blocked_at is not null and blocked_reason = 'T25 pediu' from public.supplier_leads where company_name = 'T25 Papelaria Boa'), 'bloqueio de contato vai junto');

-- Travas
select tests.fails($$select public.switch_side('customer', gen_random_uuid())$$, 'tipo inválido', 'inválido');
select tests.fails($$select public.switch_side('lead', gen_random_uuid())$$, 'cadastro que não existe', 'não encontrado');
select tests.logout();
update public.supplier_leads set stage = 'won' where company_name = 'T25 DUPLA PAPEIS LTDA';
update public.opportunities set stage_id = (select id from public.pipeline_stages where closing and not is_won and not is_lost order by sort_order limit 1) where lead_id = tests.t25('T25 Outra Cidade');
select tests.login('cco@libara.test');
select tests.fails($$select public.switch_side('supplier_lead', tests.t25('T25 DUPLA PAPEIS LTDA'))$$, 'quem já virou fornecedor não muda', 'já virou fornecedor');
select tests.fails($$select public.switch_side('lead', tests.t25('T25 Outra Cidade'))$$, 'loja com o closer não muda', 'closer');
select tests.logout();
select tests.fails($$select public.switch_side('lead', tests.t25('T25 CNPJ Outro'))$$, 'sem entrar não muda', 'permiss');
select tests.ok(not has_function_privilege('anon', 'public.switch_side(text,uuid)', 'execute') and not has_table_privilege('anon', 'public.v_both_sides', 'select') and not has_function_privilege('anon', 'public.side_suspects(text)', 'execute'), 'visitante não chama');
