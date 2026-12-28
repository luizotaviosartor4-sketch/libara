-- =============================================================================
-- LIBARA OS — Lotes de fornecedores e simulações. Roda depois de 17_sdr_closer.sql.
-- =============================================================================
\set QUIET on
insert into public.suppliers (legal_name) values ('T18 Fornecedor');
insert into public.suppliers (legal_name, active) values ('T18 Inativo', false);
insert into public.categories (name) values ('T18 Categoria');
create or replace function tests.t18(p jsonb default '{}') returns jsonb language sql security definer as $$
  select jsonb_build_object('supplier_id', (select id from public.suppliers where legal_name = 'T18 Fornecedor'), 'title', 'T18 Lote', 'unit', 'un', 'evidence', 'unverified') || p $$;
create or replace function tests.t18_full(p jsonb default '{}') returns jsonb language sql security definer as $$
  select tests.t18(jsonb_build_object('category_id', (select id from public.categories where name = 'T18 Categoria'), 'quantity', 100, 'asking_price', 10, 'min_price', 8, 'min_order_qty', 10,
    'condition', 'new', 'city', 'Itu', 'state', 'SP', 'available_until', public.today_br() + 30, 'evidence', 'confirmed') || p) $$;
grant execute on function tests.t18(jsonb), tests.t18_full(jsonb) to authenticated;
create temp table t18 (k text primary key, id uuid); grant all on t18 to authenticated;

-- Quem cadastra (CCO: cadastra, não aprova)
select tests.login('cco@libara.test');
insert into t18 select 'a', public.save_lot(null, tests.t18());
select tests.ok((select status = 'draft' and number like 'LT-%' and supplier_name = 'T18 Fornecedor' and created_by = auth.uid() and total_value is null and cardinality(missing) = 6 from public.v_lots join t18 using (id)), 'rascunho aceita só fornecedor e nome');
select tests.fails($$select public.save_lot(null, tests.t18('{"supplier_id":null}'))$$, 'lote sem fornecedor', 'fornecedor ativo');
select tests.fails($$select public.save_lot(null, tests.t18(jsonb_build_object('supplier_id', (select id from public.suppliers where legal_name = 'T18 Inativo'))))$$, 'fornecedor inativo', 'fornecedor ativo');
select tests.fails($$select public.save_lot(null, tests.t18('{"asking_price":10,"min_price":11}'))$$, 'mínimo acima do pedido', 'min_price');
select tests.fails($$select public.save_lot(null, tests.t18('{"quantity":10,"min_order_qty":11}'))$$, 'pedido mínimo acima da quantidade', 'min_order');
select tests.fails($$select public.set_lot_status((select id from t18 where k = 'a'), 'draft', 'review')$$, 'análise exige os dados principais', 'categoria, quantidade, preço pedido, condição, cidade e estado, disponível até');
select tests.fails($$insert into public.lots (supplier_id, title) select id, 'x' from public.suppliers limit 1$$, 'não se cria lote por fora da função', 'permission denied');
select tests.fails($$update public.lots set status = 'published'$$, 'não se muda situação por fora da função', 'permission denied');
select tests.fails($$select public.lot_to((select id from t18 where k = 'a'), 'sold', null)$$, 'função interna é fechada', 'permission denied');

select public.save_lot((select id from t18 where k = 'a'), tests.t18_full('{"evidence":"possible","status":"published","number":"X","created_by":null}'));
select tests.ok((select status = 'draft' and number <> 'X' and created_by = auth.uid() and total_value = 1000 and missing = '{}' and blockers = array['O estoque ainda não foi confirmado'] from public.v_lots join t18 using (id)), 'situação, número e autor não vêm de fora');
select tests.ok((select changes -> 'asking_price' = '[null, 10]' and not changes ? 'updated_at' and not changes ? 'title' from public.lot_events where lot_id = (select id from t18) order by id desc limit 1), 'revisão guarda antes e depois');
select public.save_lot((select id from t18 where k = 'a'), tests.t18_full('{"evidence":"possible"}'));
select tests.ok((select count(*) = 2 from public.lot_events where lot_id = (select id from t18)), 'salvar sem mudar nada não vira revisão');
select public.set_lot_status((select id from t18 where k = 'a'), 'draft', 'review');
select tests.fails($$select public.set_lot_status((select id from t18 where k = 'a'), 'review', 'approved')$$, 'quem só cadastra não aprova', 'permissão');
select tests.fails($$select public.set_lot_status((select id from t18 where k = 'a'), 'draft', 'review')$$, 'situação que já mudou', 'Outra pessoa');
select tests.fails($$select public.set_lot_status((select id from t18 where k = 'a'), 'review', 'sold')$$, 'não pula etapas', 'não é possível');
select tests.fails($$select public.delete_lot((select id from t18 where k = 'a'))$$, 'só rascunho se apaga', 'Só rascunho');
select tests.logout();

-- Quem aprova
select tests.login('coo@libara.test');
select tests.ok((select count(*) from public.notifications where type = 'lot.review') = 1, 'quem aprova recebe aviso');
select tests.fails($$select public.set_lot_status((select id from t18), 'review', 'rejected', ' ')$$, 'devolver exige motivo', 'motivo');
select public.set_lot_status((select id from t18), 'review', 'rejected', 'Falta foto da mercadoria');
select tests.logout();
select tests.login('cco@libara.test');
select tests.ok((select count(*) from public.notifications where type = 'lot.rejected' and body = 'Falta foto da mercadoria') = 1, 'quem cadastrou recebe o motivo');
select tests.ok((select status_note = 'Falta foto da mercadoria' and reviewed_by is not null from public.lots join t18 using (id)), 'motivo e analista ficam no lote');
select public.set_lot_status((select id from t18), 'rejected', 'review');
select tests.logout();
select tests.login('coo@libara.test');
select public.set_lot_status((select id from t18), 'review', 'approved');
select tests.fails($$select public.set_lot_status((select id from t18), 'approved', 'published')$$, 'não publica sem estoque confirmado', 'não foi confirmado');
select public.save_lot((select id from t18), tests.t18_full());
select tests.ok((select status = 'approved' and blockers = '{}' from public.v_lots join t18 using (id)), 'quem aprova corrige sem voltar para análise');
select public.set_lot_status((select id from t18), 'approved', 'published');
select public.save_lot((select id from t18), tests.t18_full('{"expires_on":"2020-01-01"}'));
select tests.ok((select status = 'approved' and status_note like 'Saiu do ar%vencido%' from public.lots join t18 using (id)), 'produto vencido sai do ar sozinho');
select tests.fails($$select public.set_lot_status((select id from t18), 'approved', 'published')$$, 'vencido não publica', 'vencido');
select public.save_lot((select id from t18), tests.t18_full(jsonb_build_object('available_until', public.today_br() - 1)));
select tests.fails($$select public.set_lot_status((select id from t18), 'approved', 'published')$$, 'prazo passado não publica', 'já passou');
select public.save_lot((select id from t18), tests.t18_full('{"evidence":"discarded"}'));
select tests.fails($$select public.set_lot_status((select id from t18), 'approved', 'published')$$, 'descartado não publica', 'descartado');
select public.save_lot((select id from t18), tests.t18_full());
select public.set_lot_status((select id from t18), 'approved', 'published');
select tests.logout();

select tests.login('cco@libara.test');
select tests.ok((select count(*) from public.notifications where type = 'lot.approved') = 1, 'aviso de aprovação só na análise, não ao tirar do ar');
select public.save_lot((select id from t18), tests.t18_full('{"notes":"ligar cedo"}'));
select tests.ok((select status = 'published' from public.lots join t18 using (id)), 'observação interna não tira do ar');
select public.save_lot((select id from t18), tests.t18_full('{"asking_price":12}'));
select tests.ok((select status = 'review' from public.lots join t18 using (id)), 'preço mudou depois de publicado: volta para análise');
select tests.logout();
select tests.login('coo@libara.test');
select public.set_lot_status((select id from t18), 'review', 'approved');
select public.set_lot_status((select id from t18), 'approved', 'published');
select tests.logout();

-- Comercial: vê e reserva; não cadastra, não vê o fornecedor
insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 't18-closer@libara.test', '{"staff_role":"closer"}'), (gen_random_uuid(), 't18-fin@libara.test', '{"staff_role":"finance"}');
select tests.login('t18-closer@libara.test');
select tests.ok((select title = 'T18 Lote' and supplier_name is null from public.v_lots join t18 using (id)), 'closer vê o lote, sem o nome do fornecedor');
select tests.fails($$select public.save_lot(null, tests.t18())$$, 'closer não cadastra lote', 'permissão');
select tests.fails($$select public.set_lot_status((select id from t18), 'published', 'reserved')$$, 'reserva diz para quem é', 'para quem');
select public.set_lot_status((select id from t18), 'published', 'reserved', 'Loja da Ana');
select tests.fails($$select public.set_lot_status((select id from t18), 'reserved', 'closed', 'motivo')$$, 'closer não encerra lote', 'permissão');
insert into public.lot_simulations (lot_id, title, version, inputs, results) select id, 'Conta da Ana', 1, '{}', '{}' from t18;
select tests.fails($$insert into public.lot_simulations (title, version, inputs, results, created_by) select 'Falsa', 1, '{}', '{}', id from public.profiles where email = 'cco@libara.test'$$, 'simulação não sai em nome de outra pessoa', 'row-level security');
select tests.fails($$insert into public.lot_files (lot_id, kind, name, storage_path) select id, 'photo', 'x', id || '/x.jpg' from t18$$, 'closer não anexa arquivo', 'row-level security');
select tests.logout();

select tests.login('coo@libara.test');
select tests.fails($$select public.save_lot((select id from t18), tests.t18_full())$$, 'reservado não se edita', 'reservado');
delete from public.lot_simulations;
select tests.ok((select count(*) from public.lot_simulations) = 1, 'ninguém apaga a simulação de outra pessoa');
insert into public.lot_files (lot_id, kind, name, storage_path) select id, 'photo', 'foto.jpg', id || '/a.jpg' from t18;
select tests.fails($$insert into public.lot_files (lot_id, kind, name, storage_path) select id, 'photo', 'x', 'outro/a.jpg' from t18$$, 'arquivo só na pasta do lote', 'own_folder');
insert into storage.objects (bucket_id, name) select 'lots', id || '/a.jpg' from t18;
select public.set_lot_status((select id from t18), 'reserved', 'sold');
select tests.fails($$select public.set_lot_status((select id from t18), 'sold', 'closed', 'motivo')$$, 'vendido é o fim', 'não é possível');
select tests.ok((select status = 'sold' and cover like '%a.jpg' from public.v_lots join t18 using (id)), 'vendido, com foto de capa');
insert into t18 select 'b', public.save_lot(null, tests.t18());
select tests.ok((select public.delete_lot(id) = '{}' from t18 where k = 'b'), 'rascunho apagado devolve os arquivos a remover');
select tests.ok(not exists (select 1 from public.lots join t18 using (id) where k = 'b'), 'rascunho apagado de verdade');
select tests.ok((public.lots_summary() ->> 'total')::int = 1, 'resumo');
select tests.logout();

-- Prazo passou com o lote reservado: aparece em "atenção" e a reserva ainda pode ser desfeita
select tests.login('coo@libara.test');
insert into t18 select 'c', public.save_lot(null, tests.t18_full());
select public.set_lot_status(id, 'draft', 'review'), public.set_lot_status(id, 'review', 'approved'), public.set_lot_status(id, 'approved', 'published'), public.set_lot_status(id, 'published', 'reserved', 'Loja do Beto') from t18 where k = 'c';
select tests.logout();
update public.lots set available_until = public.today_br() - 1 where id = (select id from t18 where k = 'c');
select tests.login('coo@libara.test');
select tests.ok((public.lots_summary() ->> 'attention')::int = 1, 'reservado com prazo vencido pede atenção');
select public.set_lot_status((select id from t18 where k = 'c'), 'reserved', 'published');
select tests.fails($$select public.set_lot_status((select id from t18 where k = 'c'), 'published', 'reserved', 'Outra loja')$$, 'publicado com prazo vencido não se reserva', 'já passou');
select public.set_lot_status((select id from t18 where k = 'c'), 'published', 'approved');
select public.set_lot_status((select id from t18 where k = 'c'), 'approved', 'closed', 'Prazo acabou');
select tests.logout();

-- Quem não tem acesso
select tests.login('t18-fin@libara.test');
select tests.ok((select count(*) from public.v_lots) = 0 and (select count(*) from public.lot_events) = 0 and (select count(*) from public.lot_files) = 0 and (select count(*) from public.lot_simulations) = 0
  and (select count(*) from storage.objects where bucket_id = 'lots') = 0, 'financeiro não vê lotes, arquivos nem simulações');
select tests.fails($$select public.set_lot_status((select id from t18 where k = 'a'), 'sold', 'closed', 'motivo')$$, 'sem acesso, o lote nem existe', 'não encontrado');
select tests.logout();
select tests.ok((select count(*) from public.audit_logs where entity = 'lots') > 5, 'auditoria registra os lotes');
select tests.ok(not has_function_privilege('anon', 'public.save_lot(uuid,jsonb)', 'execute') and not has_table_privilege('anon', 'public.lots', 'select') and not has_table_privilege('anon', 'public.v_lots', 'select'), 'visitante não alcança nada');
