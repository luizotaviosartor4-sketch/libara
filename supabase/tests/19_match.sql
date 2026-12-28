-- =============================================================================
-- LIBARA OS — Oferta × demanda: perfil do comprador, preços de mercado, importação. Roda depois de 18_lots.sql.
-- =============================================================================
\set QUIET on
insert into public.leads (company_name, city, state) values ('T19 Loja Lead', 'Itu', 'SP'), ('T19 Loja Perdida', 'Itu', 'SP');
update public.leads set status = 'discarded', discard_reason = 'x' where company_name = 'T19 Loja Perdida';
insert into public.customers (customer_type, person_type, document, legal_name, contact_name, email, phone, status)
  values ('reseller', 'PJ', '19191919000138', 'T19 Cliente', 'Ana', 't19@libara.test', '11999990019', 'approved');
create temp table t19 (k text primary key, id uuid); grant all on t19 to authenticated;
insert into t19 select 'lead', id from public.leads where company_name = 'T19 Loja Lead'
  union all select 'lost', id from public.leads where company_name = 'T19 Loja Perdida'
  union all select 'customer', id from public.customers where legal_name = 'T19 Cliente';
insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 't19-sdr@libara.test', '{"staff_role":"sdr"}');

create or replace function tests.t19_price(p jsonb default '{}') returns void language sql as $$
  insert into public.market_prices (lot_id, audience, equivalent, seller, url, price, condition, observed_on, note, pack_qty, created_by)
  select (select id from t19 where k = 'lot'), 'consumer', true, coalesce(p->>'seller', 'Loja X'), case when p ? 'url' then p->>'url' else 'https://loja.example/x' end, coalesce((p->>'price')::numeric, 30), 'new',
    public.today_br() + coalesce((p->>'days')::int, 0), p->>'note', coalesce((p->>'pack')::numeric, 1), coalesce((p->>'by')::uuid, auth.uid()) $$;
grant execute on function tests.t19_price(jsonb) to authenticated;

-- Perfil do comprador
select tests.login('t19-sdr@libara.test');
insert into public.buyer_profiles (lead_id, budget, conditions, states) select id, 5000, '{new}', '{SP,PR}' from t19 where k = 'lead';
insert into public.buyer_profiles (lead_id, budget) select id, 9000 from t19 where k = 'lost';
insert into public.buyer_profiles (customer_id, budget, channels) select id, 7000, '{store,site}' from t19 where k = 'customer';
select tests.ok((select name = 'T19 Loja Lead' and city = 'Itu' and state = 'SP' and available from public.v_buyers join t19 on lead_id = t19.id where k = 'lead'), 'perfil do lead mostra nome, cidade e disponibilidade');
select tests.ok((select not available from public.v_buyers join t19 on lead_id = t19.id where k = 'lost'), 'lead perdido não recebe oferta');
select tests.fails($$insert into public.buyer_profiles (lead_id) select id from t19 where k = 'lead'$$, 'um perfil por loja', 'unique');
select tests.fails($$insert into public.buyer_profiles (budget) values (10)$$, 'perfil precisa de uma loja', 'one_owner');
select tests.fails($$insert into public.buyer_profiles (lead_id, customer_id) select (select id from t19 where k = 'lead'), (select id from t19 where k = 'customer')$$, 'perfil não é de duas lojas', 'one_owner');
select tests.fails($$update public.buyer_profiles set conditions = '{novo}', updated_by = auth.uid()$$, 'condição desconhecida', 'check');
select tests.fails($$update public.buyer_profiles set states = '{sp}', updated_by = auth.uid()$$, 'estado inválido', 'check');
select tests.fails($$update public.buyer_profiles set updated_by = (select id from public.profiles where email = 'cco@libara.test')$$, 'ninguém assina por outra pessoa', 'row-level security');
select tests.ok((select count(*) from public.buyer_demand()) = 2, 'demanda conta só quem pode comprar');
select tests.logout();

select tests.login('estoque@libara.test');
select tests.ok((select count(*) from public.v_buyers) = 0 and (select count(*) from public.buyer_demand()) = 2, 'estoque vê a demanda, mas não quem é a loja');
select tests.logout();
select tests.login('coo@libara.test');
select tests.ok((select count(*) from public.v_buyers where lead_id is not null) = 0 and (select count(*) from public.v_buyers where customer_id is not null) = 1, 'operações vê clientes, não leads');
select tests.fails($$insert into public.buyer_profiles (lead_id) select id from t19 where k = 'lead'$$, 'sem CRM não grava perfil', 'row-level security');
select tests.logout();
select tests.login('t18-fin@libara.test');
select tests.ok((select count(*) from public.buyer_demand()) = 0, 'sem acesso a lotes, sem demanda');
select tests.logout();

update public.customers set status = 'blocked' where legal_name = 'T19 Cliente';
select tests.login('cco@libara.test');
select tests.ok((select not available from public.v_buyers join t19 on customer_id = t19.id), 'cliente bloqueado não recebe oferta');
update public.buyer_profiles set looking = false, updated_by = auth.uid() where lead_id = (select id from t19 where k = 'lead');
select tests.ok((select count(*) from public.buyer_demand()) = 0, 'loja pausada sai da demanda');
update public.buyer_profiles set looking = true, updated_by = auth.uid() where lead_id = (select id from t19 where k = 'lead');
insert into t19 select 'novo', customer_id from public.convert_lead((select id from t19 where k = 'lead'), 'reseller', 'PJ', '19191920000162', 'T19 Loja Lead', 'T19 Loja Lead', 'Bia', 't19b@libara.test', '11988880019');
select tests.ok((select customer_id = (select id from t19 where k = 'novo') and lead_id is null and budget = 5000 from public.buyer_profiles where budget = 5000), 'lead que vira cliente leva o perfil');

-- Preços de mercado
insert into t19 select 'lot', public.save_lot(null, tests.t18_full('{"title":"T19 Lote"}'));
select tests.t19_price();
select tests.fails($$select tests.t19_price('{"url":null}')$$, 'preço sem origem', 'origin');
select tests.t19_price('{"url":null,"note":"Visto na vitrine"}');
select tests.fails($$select tests.t19_price('{"url":"javascript:alert(1)"}')$$, 'link perigoso', 'url');
select tests.fails($$select tests.t19_price('{"days":1}')$$, 'preço do futuro', 'futuro');
select tests.fails($$select tests.t19_price('{"price":0}')$$, 'preço zero', 'price');
select tests.fails($$select tests.t19_price('{"pack":0}')$$, 'embalagem zero', 'pack_qty');
select tests.fails($$update public.market_prices set price = 1$$, 'preço anotado não se altera', 'permission denied');
select tests.logout();
select tests.login('t19-sdr@libara.test');
select tests.t19_price('{"seller":"Loja SDR"}');
select tests.fails(format('select tests.t19_price(%L)', jsonb_build_object('by', (select id from public.profiles where email = 'cco@libara.test' ))), 'preço em nome de outra pessoa', 'row-level security');
with d as (delete from public.market_prices returning 1) select count(*) as n into temp t19d from d;
select tests.ok((select n from t19d) = 1, 'cada um apaga só o que anotou');
select tests.logout();
select tests.login('t18-fin@libara.test');
select tests.ok((select count(*) from public.market_prices) = 0, 'financeiro não vê preços de mercado');
select tests.fails($$select tests.t19_price()$$, 'nem anota', 'row-level security');
select tests.logout();

-- Impedimento legal
select tests.login('cco@libara.test');
select public.save_lot((select id from t19 where k = 'lot'), tests.t18_full('{"title":"T19 Lote","legal_issue":"Falta registro"}'));
select tests.ok((select blockers = array['Há um impedimento legal'] and legal_issue = 'Falta registro' from public.v_lots join t19 using (id)), 'impedimento legal bloqueia a venda');
select public.save_lot((select id from t19 where k = 'lot'), tests.t18_full('{"title":"T19 Lote"}'));
select tests.ok((select blockers = '{}' from public.v_lots join t19 using (id)), 'resolvido, libera');

-- Importação
select tests.ok(public.import_lots(jsonb_build_array(tests.t18('{"title":"T19 Imp 1","evidence":"confirmed"}'), tests.t18('{"title":"T19 Imp 2"}'))) = 2, 'importa as linhas');
select tests.ok((select bool_and(evidence = 'unverified' and status = 'draft') and count(*) = 2 from public.lots where title like 'T19 Imp%'), 'planilha não confirma estoque');
select tests.fails($$select public.import_lots(jsonb_build_array(tests.t18('{"title":"T19 Imp 3"}'), tests.t18('{"title":"x"}')))$$, 'linha errada recusa todas', 'title');
select tests.ok((select count(*) = 0 from public.lots where title = 'T19 Imp 3'), 'e nada entra pela metade');
select tests.fails($$select public.import_lots('[]')$$, 'planilha vazia', '1 a 500');
select tests.logout();
select tests.login('t19-sdr@libara.test');
select tests.fails($$select public.import_lots(jsonb_build_array(tests.t18()))$$, 'vendas não importa lotes', 'permissão');
select tests.logout();

-- Anônimo e lojista
set role anon;
select tests.fails($$select * from public.buyer_profiles$$, 'anônimo não vê perfis', 'permission denied');
select tests.fails($$select * from public.v_buyers$$, 'nem a lista de compradores', 'permission denied');
select tests.fails($$select * from public.market_prices$$, 'nem preços', 'permission denied');
select tests.fails($$select * from public.buyer_demand()$$, 'nem demanda', 'permission denied');
select tests.fails($$select public.import_lots('[]')$$, 'nem importa', 'permission denied');
reset role;
select tests.ok((select not is_public and value ->> 'contribution' = '25' from public.settings where key = 'lot_score'), 'pesos da nota são internos');
