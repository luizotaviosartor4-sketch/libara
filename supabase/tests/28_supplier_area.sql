-- =============================================================================
-- LIBARA OS — Área do fornecedor. Roda depois de 27_resale_rules.sql.
-- =============================================================================
\set QUIET on
select tests.logout();
create temp table t28 (k text primary key, id uuid); grant all on t28 to authenticated, anon;
create or replace function tests.t28(k text) returns uuid language sql security definer as $$ select id from t28 where t28.k = $1 $$;
create or replace function tests.t28_lot(k text) returns jsonb language sql as $$ select public.supplier_lot(tests.t28(k)) $$;
grant execute on all functions in schema tests to authenticated, anon;
with a as (insert into public.suppliers (legal_name, trade_name, city, state) values ('T28 Fábrica Ltda', 'T28 Fábrica', 'Criciúma', 'SC') returning id) insert into t28 select 'f', id from a;
with a as (insert into public.suppliers (legal_name) values ('T28 Outra Ltda') returning id) insert into t28 select 'g', id from a;

-- O login nasce pela service role: primeiro o usuário, depois o app_metadata, como no Supabase
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values (gen_random_uuid(), 't28f@x.test', '{}', '{"contact_name":"Fabi"}'), (gen_random_uuid(), 't28solto@x.test', '{}', '{}');
update auth.users set raw_app_meta_data = jsonb_build_object('invite_supplier_id', tests.t28('f')) where email = 't28f@x.test';
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values (gen_random_uuid(), 't28g@x.test', jsonb_build_object('invite_supplier_id', tests.t28('g')), '{}');
select tests.ok((select kind = 'supplier' and staff_role is null and full_name = 'Fabi' from public.profiles where email = 't28f@x.test'), 'login do fornecedor criado');
select tests.ok((select count(*) = 2 from public.supplier_users where supplier_id in (tests.t28('f'), tests.t28('g'))), 'cada um ligado ao seu fornecedor');
select tests.ok(not exists (select 1 from public.profiles where email = 't28solto@x.test'), 'login sem convite não ganha nada');
select tests.fails($$insert into public.supplier_users select tests.t28('f'), id from public.profiles where email = 't16a@x.test'$$, 'lojista não vira fornecedor', 'não é de fornecedor');
select tests.fails($$insert into public.profiles (id, kind, staff_role, email) select id, 'supplier', 'ceo', 'x@x.test' from auth.users where email = 't28solto@x.test'$$, 'fornecedor nunca tem cargo', 'profiles_staff_role_chk');

-- Quem libera
select tests.login('coo@libara.test');
select tests.ok((select count(*) = 1 from public.supplier_users u join public.profiles p on p.id = u.user_id where u.supplier_id = tests.t28('f')), 'COO vê quem tem acesso');
insert into t28 select 'l', tests.t24_lot(jsonb_build_object('supplier_id', tests.t28('f'), 'title', 'T28 Lote', 'quantity', 100, 'asking_price', 10, 'min_price', 8, 'min_order_qty', 1, 'notes', 'SEGREDO da equipe', 'blocked_channels', '["marketplace"]'::jsonb));
insert into t28 select 'g1', tests.t24_lot(jsonb_build_object('supplier_id', tests.t28('g'), 'title', 'T28 Alheio', 'quantity', 5, 'asking_price', 10, 'min_price', 8, 'min_order_qty', 1));
insert into t28 select 'p', public.lot_to_store(tests.t28('l'), '{"name":"T28 Produto","base_price":33.77,"min_order_qty":1}');
insert into public.lot_files (lot_id, kind, name, storage_path) values (tests.t28('l'), 'photo', 'Foto', tests.t28('l') || '/a.jpg'), (tests.t28('l'), 'document', 'Nota', tests.t28('l') || '/n.pdf'), (tests.t28('g1'), 'photo', 'Foto', tests.t28('g1') || '/a.jpg');
insert into storage.objects (bucket_id, name) values ('lots', tests.t28('l') || '/a.jpg'), ('lots', tests.t28('l') || '/n.pdf'), ('lots', tests.t28('g1') || '/a.jpg');
select tests.logout();
select tests.login('t16a@x.test');
select tests.ok(public.current_supplier_id() is null and public.my_supplier() is null and public.supplier_lots() = '[]' and tests.t28_lot('l') is null, 'lojista não vê a área do fornecedor');
select tests.fails($$insert into public.supplier_users values (tests.t28('f'), auth.uid())$$, 'lojista não se liga sozinho', 'não é de fornecedor');
select tests.fails($$select public.supplier_offer_lot('{"title":"X"}')$$, 'lojista não oferece por aqui', 'não está ativo');
select tests.logout();

-- Pedidos: um confirmado, um em conversa, um cancelado
insert into public.orders (customer_id, customer_name, status, subtotal, total, confirmed_at)
  select (select customer_id from public.customer_users u join public.profiles p on p.id = u.user_id where p.email = 't16a@x.test'), 'COMPRADOR SIGILOSO', v.s::public.order_status, 1, 1, case when v.s <> 'pending' then now() end from (values ('confirmed'), ('pending'), ('cancelled')) v (s);
insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, line_total)
  select o.id, tests.t28('p'), 'S', 'T28 Produto', case o.status when 'confirmed' then 24 when 'pending' then 6 else 50 end, 33.77, 33.77, 1 from public.orders o where o.customer_name = 'COMPRADOR SIGILOSO';

-- O que ele vê
select tests.login('t28f@x.test');
select tests.ok(public.my_supplier() ->> 'name' = 'T28 Fábrica', 'vê a própria empresa');
select tests.ok(jsonb_array_length(public.supplier_lots()) = 1 and public.supplier_lots() -> 0 ->> 'title' = 'T28 Lote', 'só os lotes dele');
select tests.ok((select (j ->> 'left')::numeric = 70 and (j ->> 'hold')::numeric = 6 and (j ->> 'prepare')::numeric = 24 and (j ->> 'sold')::numeric = 24 and j ->> 'stage' = 'selling' from tests.t28_lot('l') j), 'contas: 100 = 70 + 6 em conversa + 24 para separar');
select tests.ok((select jsonb_array_length(j -> 'sales') = 1 and (j -> 'sales' -> 0 ->> 'quantity')::numeric = 24 and j -> 'sales' -> 0 ->> 'step' = 'confirmed' and not (j -> 'sales' -> 0) ?| array['customer', 'price', 'total', 'city'] from tests.t28_lot('l') j), 'venda sem comprador e sem preço');
select tests.ok((select j::text !~ '33.77|SEGREDO|SIGILOSO|n\.pdf|min_price|notes|status_note' from tests.t28_lot('l') j), 'nada do preço da loja, da equipe ou do comprador');
select tests.ok((select j ->> 'rule' like 'Não pode%' and jsonb_array_length(j -> 'photos') = 1 from tests.t28_lot('l') j), 'vê a regra e as fotos');
select tests.ok(tests.t28_lot('g1') is null, 'lote de outro fornecedor não abre');
select tests.ok((select count(*) = 0 from public.lots) and (select count(*) = 0 from public.v_lots) and (select count(*) = 0 from public.lot_events) and (select count(*) = 0 from public.orders) and (select count(*) = 0 from public.order_items)
  and (select count(*) = 0 from public.customers) and (select count(*) = 0 from public.suppliers) and (select count(*) = 0 from public.product_costs) and (select count(*) = 0 from public.lot_offers) and (select count(*) = 0 from public.supplier_leads) and (select count(*) = 0 from public.leads), 'nenhuma tabela aberta');
select tests.ok((select count(*) = 1 from public.profiles) and (select count(*) = 1 from public.supplier_users), 'só o próprio cadastro');
select tests.ok(not exists (select 1 from public.my_permissions()), 'nenhuma permissão da equipe');
select tests.ok((select count(*) = 1 from public.lot_files) and (select count(*) = 1 from storage.objects where bucket_id = 'lots'), 'foto sim, documento não');
select tests.fails($$insert into public.lot_files (lot_id, kind, name, storage_path) values (tests.t28('l'), 'photo', 'F', tests.t28('l') || '/b.jpg')$$, 'lote já à venda não recebe foto dele', 'policy');
select tests.fails($$insert into public.supplier_users values (tests.t28('g'), auth.uid())$$, 'não muda de fornecedor', 'policy');
select tests.fails($$update public.profiles set kind = 'staff', staff_role = 'ceo' where id = auth.uid()$$, 'não vira equipe', 'não permitida');
select tests.fails($$select public.save_lot(null, '{"title":"X"}')$$, 'não usa as funções da equipe', 'permissão');
select tests.fails($$select public.supplier_lot_json(l) from public.lots l$$, 'função interna fechada', 'permission denied');

-- Oferecer
select tests.fails($$select public.supplier_offer_lot('{"title":"Mochilas","quantity":10,"asking_price":5}')$$, 'precisa autorizar', 'Autorize');
select tests.fails($$select public.supplier_offer_lot('{"title":"Mochilas","quantity":0,"asking_price":5,"authorized":true}')$$, 'precisa da quantidade', 'quantidade');
select tests.fails($$select public.supplier_offer_lot('{"title":"Mochilas","quantity":10,"authorized":true}')$$, 'precisa do preço', 'quanto quer');
select tests.fails($$select public.supplier_offer_lot('{"title":"Mochilas","quantity":10,"asking_price":5,"authorized":true,"available_until":"2020-01-01"}')$$, 'data no passado', 'hoje em diante');
insert into t28 select 'n', public.supplier_offer_lot(jsonb_build_object('title', 'T28 Mochilas', 'quantity', 10, 'asking_price', 5, 'authorized', true, 'resale_note', 'Não vender na internet', 'status', 'published', 'evidence', 'confirmed', 'supplier_id', tests.t28('g'), 'min_price', 1, 'notes', 'INVASOR'));
select tests.ok((select j ->> 'stage' = 'review' and (j ->> 'editable')::boolean and j -> 'missing' @> '["categoria"]' and j ->> 'place' = 'Criciúma/SC' from tests.t28_lot('n') j), 'entra em análise, com o que falta');
insert into storage.objects (bucket_id, name) values ('lots', tests.t28('n') || '/m.jpg');
insert into public.lot_files (lot_id, kind, name, storage_path) values (tests.t28('n'), 'photo', 'Foto', tests.t28('n') || '/m.jpg');
select tests.ok((select j -> 'photos' -> 0 ->> 'mine' = 'true' from tests.t28_lot('n') j), 'manda foto do lote novo');
select tests.fails($$insert into public.lot_files (lot_id, kind, name, storage_path) values (tests.t28('n'), 'document', 'D', tests.t28('n') || '/d.pdf')$$, 'só foto', 'policy');
select tests.fails($$insert into storage.objects (bucket_id, name) values ('lots', tests.t28('g1') || '/x.jpg')$$, 'não manda foto para lote alheio', 'policy');
select tests.fails($$insert into storage.objects (bucket_id, name) values ('products', 'x.jpg')$$, 'nem para a loja', 'policy');
do $$ begin for i in 1..7 loop insert into public.lot_files (lot_id, kind, name, storage_path) values (tests.t28('n'), 'photo', 'Foto', tests.t28('n') || '/m' || i || '.jpg'); end loop; end $$;
select tests.fails($$insert into public.lot_files (lot_id, kind, name, storage_path) values (tests.t28('n'), 'photo', 'F', tests.t28('n') || '/m9.jpg')$$, 'no máximo 8 fotos', 'policy');
delete from public.lot_files where storage_path = tests.t28('n') || '/m7.jpg';
select tests.ok((select jsonb_array_length(j -> 'photos') = 7 from tests.t28_lot('n') j), 'remove a própria foto');
delete from public.lot_files where lot_id = tests.t28('l');
select tests.logout();
select tests.ok((select count(*) = 2 from public.lot_files where lot_id = tests.t28('l')), 'mas não as da equipe');
select tests.ok((select status = 'draft' and evidence = 'possible' and supplier_id = tests.t28('f') and min_price is null and notes = 'Onde não pode ser vendido, segundo o fornecedor: Não vender na internet' and created_by is null from public.lots where id = tests.t28('n')), 'campos da equipe são ignorados');
select tests.ok((select count(*) > 0 and bool_and(p.kind = 'staff') from public.notifications n join public.profiles p on p.id = n.user_id where n.type = 'lot.offered' and n.link like '%' || tests.t28('n')), 'a equipe é avisada');

-- A equipe devolve com motivo: ele vê que precisa de ajuste, sem o texto interno
select tests.login('coo@libara.test');
select public.save_lot(tests.t28('n'), (select to_jsonb(l) || tests.t18_full(jsonb_build_object('supplier_id', tests.t28('f'), 'title', 'T28 Mochilas')) from public.lots l where id = tests.t28('n')));
select public.set_lot_status(tests.t28('n'), 'draft', 'review');
select public.set_lot_status(tests.t28('n'), 'review', 'rejected', 'MOTIVO INTERNO');
select tests.logout();
select tests.login('t28f@x.test');
select tests.ok((select j ->> 'stage' = 'fix' and j::text !~ 'INTERNO' from tests.t28_lot('n') j), 'devolvido: precisa de ajuste, sem o motivo da equipe');
select tests.ok((select count(*) = 0 from public.notifications), 'nenhum aviso interno chega nele');
select tests.logout();

-- Vendido fora da loja e acesso retirado
insert into public.lots (supplier_id, title, quantity, asking_price, status) select tests.t28('f'), 'T28 Fora', 40, 1, 'sold';
select tests.login('t28f@x.test');
select tests.ok((select (j ->> 'sold')::numeric = 40 and (j ->> 'left')::numeric = 0 from jsonb_array_elements(public.supplier_lots()) j where j ->> 'title' = 'T28 Fora'), 'vendido fora da loja conta inteiro');
select tests.logout();
update public.suppliers set active = false where id = tests.t28('f');
select tests.login('t28f@x.test');
select tests.ok(public.my_supplier() is null and public.supplier_lots() = '[]', 'fornecedor inativo: nada abre');
select tests.logout();
update public.suppliers set active = true where id = tests.t28('f');
select tests.login('coo@libara.test');
delete from public.supplier_users where supplier_id = tests.t28('f');
select tests.logout();
select tests.login('t28f@x.test');
select tests.ok(public.my_supplier() is null and tests.t28_lot('l') is null, 'acesso retirado vale na hora');
select tests.logout();
select tests.ok(not has_function_privilege('anon', 'public.supplier_lots()', 'execute') and not has_function_privilege('anon', 'public.supplier_offer_lot(jsonb)', 'execute') and not has_table_privilege('anon', 'public.supplier_users', 'select'), 'visitante não entra');
