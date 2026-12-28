-- =============================================================================
-- LIBARA OS — OFERTA × DEMANDA (Libara Intelligence, parte 2)
-- Perfil do comprador, preços de mercado anotados à mão, pesos da nota e importação de lotes.
-- A nota e a combinação são calculadas no aplicativo (src/lib/match), com a explicação de cada ponto.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Impedimento legal: tira o lote de venda (diferente de "restrições", que só avisam)
-- -----------------------------------------------------------------------------
alter table public.lots add column legal_issue text check (length(legal_issue) <= 500);
comment on column public.lots.legal_issue is 'Impedimento legal conhecido (ex.: falta registro obrigatório). Preenchido, impede publicar';
create or replace function public.lot_blockers(l public.lots) returns text[] language sql stable set search_path = public as $$
  select array_remove(array[
    case when l.evidence = 'discarded' then 'O estoque foi descartado' when l.evidence <> 'confirmed' then 'O estoque ainda não foi confirmado' end,
    case when l.legal_issue is not null then 'Há um impedimento legal' end,
    case when coalesce(l.quantity, 0) <= 0 then 'Não há quantidade disponível' end,
    case when l.available_until < public.today_br() then 'A data de disponibilidade já passou' end,
    case when l.expires_on <= public.today_br() then 'O produto está vencido' end], null)
$$;
drop view public.v_lots; -- l.* não ganha coluna nova sozinho
create view public.v_lots with (security_invoker = true) as
select l.*, l.asking_price * l.quantity as total_value, public.lot_missing(l) as missing, public.lot_blockers(l) as blockers,
  coalesce(nullif(s.trade_name, ''), s.legal_name) as supplier_name,  -- nulo para quem não vê fornecedores
  c.name::text as category_name, coalesce(nullif(p.full_name, ''), p.email::text) as created_by_name,
  (select f.storage_path from public.lot_files f where f.lot_id = l.id and f.kind = 'photo' order by f.created_at, f.id limit 1) as cover,
  lower(public.f_unaccent(concat_ws(' ', l.number, l.title, l.brand, l.sku, l.gtin, l.batch_code, l.city, c.name, s.legal_name, s.trade_name))) as search
from public.lots l
left join public.suppliers s on s.id = l.supplier_id
left join public.categories c on c.id = l.category_id
left join public.profiles p on p.id = l.created_by;
revoke all on public.v_lots from anon, authenticated;
grant select on public.v_lots to authenticated, service_role;
create or replace function public.save_lot(p_id uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare r public.lots; o public.lots; v_id uuid; v_changes jsonb; v_back boolean;
begin
  if not public.has_permission('lots.write') then raise exception 'Você não tem permissão para cadastrar lotes' using errcode = '42501'; end if;
  r := jsonb_populate_record(null::public.lots, p_data);
  if p_id is null then
    if not exists (select 1 from public.suppliers where id = r.supplier_id and active) then raise exception 'Escolha um fornecedor ativo'; end if;
    insert into public.lots (supplier_id, title, category_id, description, brand, sku, gtin, batch_code, quantity, unit, asking_price, min_price, min_order_qty,
      condition, stock_since, city, state, freight, freight_notes, payment_terms, available_until, manufactured_on, expires_on, certification, warranty, restrictions, legal_issue, notes, evidence)
    values (r.supplier_id, trim(r.title), r.category_id, r.description, r.brand, r.sku, r.gtin, r.batch_code, r.quantity, coalesce(r.unit, 'un'), r.asking_price, r.min_price, r.min_order_qty,
      r.condition, r.stock_since, r.city, r.state, r.freight, r.freight_notes, r.payment_terms, r.available_until, r.manufactured_on, r.expires_on, r.certification, r.warranty, r.restrictions, r.legal_issue, r.notes, coalesce(r.evidence, 'unverified'))
    returning id into v_id;
    insert into public.lot_events (lot_id, kind, status, created_by) values (v_id, 'created', 'draft', auth.uid());
    return v_id;
  end if;

  select * into o from public.lots where id = p_id for update;
  if not found then raise exception 'Lote não encontrado'; end if;
  if o.status in ('reserved', 'sold', 'closed') then raise exception 'Este lote está %. Mude a situação antes de editar', case o.status when 'reserved' then 'reservado' when 'sold' then 'vendido' else 'encerrado' end; end if;
  if r.supplier_id is distinct from o.supplier_id and not exists (select 1 from public.suppliers where id = r.supplier_id and active) then raise exception 'Escolha um fornecedor ativo'; end if;
  update public.lots set supplier_id = r.supplier_id, title = trim(r.title), category_id = r.category_id, description = r.description, brand = r.brand, sku = r.sku, gtin = r.gtin,
    batch_code = r.batch_code, quantity = r.quantity, unit = coalesce(r.unit, 'un'), asking_price = r.asking_price, min_price = r.min_price, min_order_qty = r.min_order_qty,
    condition = r.condition, stock_since = r.stock_since, city = r.city, state = r.state, freight = r.freight, freight_notes = r.freight_notes, payment_terms = r.payment_terms,
    available_until = r.available_until, manufactured_on = r.manufactured_on, expires_on = r.expires_on, certification = r.certification, warranty = r.warranty,
    restrictions = r.restrictions, legal_issue = r.legal_issue, notes = r.notes, evidence = coalesce(r.evidence, o.evidence)
  where id = p_id returning * into r;
  select jsonb_object_agg(n.key, jsonb_build_array(b.value, n.value)) into v_changes
  from jsonb_each(to_jsonb(r)) n join jsonb_each(to_jsonb(o)) b using (key) where n.value is distinct from b.value and n.key <> 'updated_at';
  if v_changes is null then return p_id; end if;
  insert into public.lot_events (lot_id, kind, changes, created_by) values (p_id, 'edited', v_changes, auth.uid());

  -- Mudou depois de aprovado: volta para análise, a menos que quem mudou também possa aprovar.
  -- Se a mudança tirou uma condição de venda, o lote sai do ar de qualquer forma.
  v_back := cardinality(public.lot_missing(r)) > 0 or not public.has_permission('lots.approve');
  if o.status in ('approved', 'published') and (v_changes - 'notes') <> '{}' and (v_back or cardinality(public.lot_blockers(r)) > 0) then
    perform public.lot_to(p_id, case when v_back then 'review' else 'approved' end,
      case when v_back then 'O lote mudou depois de aprovado' else 'Saiu do ar: ' || lower(array_to_string(public.lot_blockers(r), '; ')) end);
  end if;
  return p_id;
end $$;

-- -----------------------------------------------------------------------------
-- Perfil do comprador: o que a loja procura. Um por lead ou por cliente.
-- Em branco = não informado, nunca "qualquer coisa serve".
-- -----------------------------------------------------------------------------
create table public.buyer_profiles (
  id                uuid primary key default gen_random_uuid(),
  lead_id           uuid unique references public.leads (id) on delete cascade,
  customer_id       uuid unique references public.customers (id) on delete cascade,
  looking           boolean not null default true,
  category_ids      uuid[] not null default '{}' check (cardinality(category_ids) <= 60),
  conditions        text[] not null default '{}' check (conditions <@ array['new', 'discontinued', 'open_box', 'damaged_box', 'used', 'defective']),
  states            text[] not null default '{}' check (cardinality(states) <= 27 and array_to_string(states, '') ~ '^([A-Z]{2})*$'),
  channels          text[] not null default '{}' check (channels <@ array['store', 'site', 'marketplace', 'social', 'wholesale']),
  budget            numeric(14,2) check (budget > 0),
  min_quantity      numeric(14,3) check (min_quantity > 0),
  target_margin_pct numeric(5,2) check (target_margin_pct > 0 and target_margin_pct < 100),
  max_turnover_days int check (max_turnover_days between 1 and 3650),
  freight           text check (freight in ('supplier', 'any')),
  payment_terms     text check (length(payment_terms) <= 200),
  notes             text check (length(notes) <= 2000),
  updated_by        uuid references public.profiles (id) default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint buyer_profiles_one_owner check (num_nonnulls(lead_id, customer_id) = 1)
);
comment on column public.buyer_profiles.budget is 'Quanto a loja costuma investir por compra, em R$';
comment on column public.buyer_profiles.states is 'Estados de onde aceita comprar; vazio = não informado';
create trigger buyer_profiles_updated_at before update on public.buyer_profiles for each row execute function public.set_updated_at();
create trigger buyer_profiles_audit after insert or update or delete on public.buyer_profiles for each row execute function public.audit_trigger();
alter table public.buyer_profiles enable row level security;
revoke all on public.buyer_profiles from anon, authenticated;
grant select, insert, update on public.buyer_profiles to authenticated;
grant all on public.buyer_profiles to service_role;
create policy buyer_profiles_select on public.buyer_profiles for select to authenticated using (
  (lead_id is not null and (select public.has_permission('crm.read'))) or (customer_id is not null and (select public.has_permission('customers.read'))));
create policy buyer_profiles_insert on public.buyer_profiles for insert to authenticated
  with check ((select public.has_permission('crm.write')) and updated_by = (select auth.uid()));
create policy buyer_profiles_update on public.buyer_profiles for update to authenticated
  using ((select public.has_permission('crm.write'))) with check ((select public.has_permission('crm.write')) and updated_by = (select auth.uid()));

-- O lead virou cliente: o perfil vai junto (se o cliente já tiver o dele, vale o do cliente).
create or replace function public.buyer_profile_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.buyer_profiles set lead_id = null, customer_id = new.converted_customer_id
  where lead_id = new.id and not exists (select 1 from public.buyer_profiles where customer_id = new.converted_customer_id);
  return null;
end $$;
revoke execute on function public.buyer_profile_follow() from public, anon, authenticated;
create trigger leads_buyer_profile after update of converted_customer_id on public.leads for each row
  when (new.converted_customer_id is not null and old.converted_customer_id is null) execute function public.buyer_profile_follow();

-- Lojas com perfil. "available": pode receber oferta (lead em aberto; cliente não bloqueado nem recusado).
create view public.v_buyers with (security_invoker = true) as
select b.*, coalesce(l.company_name, nullif(c.trade_name, ''), c.legal_name) as name, coalesce(l.city, a.city) as city, coalesce(l.state, a.state)::text as state,
  coalesce(l.owner_id, c.assigned_seller_id) as owner_id,
  b.looking and coalesce(l.status = 'open', c.status in ('pending', 'approved'), false) as available
from public.buyer_profiles b
left join public.leads l on l.id = b.lead_id
left join public.customers c on c.id = b.customer_id
left join lateral (select city, state from public.customer_addresses where customer_id = b.customer_id order by is_default_shipping desc, created_at limit 1) a on true;
revoke all on public.v_buyers from anon, authenticated;
grant select on public.v_buyers to authenticated, service_role;

-- Demanda sem identificar ninguém: a nota do lote precisa ser igual para toda a equipe,
-- inclusive para quem não pode ver leads ou clientes.
create or replace function public.buyer_demand()
returns table (category_ids uuid[], conditions text[], states text[], budget numeric, min_quantity numeric)
language sql stable security definer set search_path = public as $$
  select b.category_ids, b.conditions, b.states, b.budget, b.min_quantity from public.buyer_profiles b
  left join public.leads l on l.id = b.lead_id left join public.customers c on c.id = b.customer_id
  where public.has_permission('lots.read') and b.looking and coalesce(l.status = 'open', c.status in ('pending', 'approved'), false)
$$;

-- -----------------------------------------------------------------------------
-- Preços de mercado: anotados por uma pessoa, com origem e data. Sem coleta automática.
-- -----------------------------------------------------------------------------
create table public.market_prices (
  id          uuid primary key default gen_random_uuid(),
  lot_id      uuid not null references public.lots (id) on delete cascade,
  audience    text not null check (audience in ('consumer', 'reseller')),
  equivalent  boolean not null,
  seller      text not null check (length(trim(seller)) between 2 and 120),
  url         text check (url ~* '^https?://' and length(url) <= 1000),
  price       numeric(14,2) not null check (price > 0),
  pack_qty    numeric(12,3) not null default 1 check (pack_qty > 0),
  freight     numeric(14,2) check (freight >= 0),
  condition   text not null check (condition in ('new', 'discontinued', 'open_box', 'damaged_box', 'used', 'defective')),
  variant     text check (length(variant) <= 200),
  note        text check (length(note) <= 500),
  observed_on date not null check (observed_on >= '2020-01-01'),
  created_by  uuid not null references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now(),
  constraint market_prices_origin check (url is not null or length(trim(coalesce(note, ''))) >= 3)
);
comment on column public.market_prices.equivalent is 'Mesmo produto: marca, modelo, tamanho e voltagem. Só estes entram na conta';
create index market_prices_lot_idx on public.market_prices (lot_id, observed_on desc);
create trigger market_prices_audit after insert or update or delete on public.market_prices for each row execute function public.audit_trigger();
create or replace function public.market_price_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.observed_on > public.today_br() then raise exception 'A data não pode ser no futuro'; end if;
  if (select count(*) from public.market_prices where lot_id = new.lot_id) >= 100 then raise exception 'Cada lote aceita até 100 preços. Apague os antigos'; end if;
  return new;
end $$;
revoke execute on function public.market_price_guard() from public, anon, authenticated;
create trigger market_prices_guard before insert on public.market_prices for each row execute function public.market_price_guard();
alter table public.market_prices enable row level security;
revoke all on public.market_prices from anon, authenticated;
grant select, insert, delete on public.market_prices to authenticated;
grant all on public.market_prices to service_role;
create policy market_prices_select on public.market_prices for select to authenticated using ((select public.has_permission('lots.read')));
create policy market_prices_insert on public.market_prices for insert to authenticated
  with check ((select public.has_permission('lots.read')) and created_by = (select auth.uid()));
create policy market_prices_delete on public.market_prices for delete to authenticated
  using ((select public.has_permission('lots.write')) or ((select public.has_permission('lots.read')) and created_by = (select auth.uid())));

-- Pesos da nota: ponto de partida do projeto, sem validação estatística. Editáveis em Configurações → Lotes.
insert into public.settings (key, value) values
  ('lot_score', '{"contribution": 25, "price": 20, "demand": 20, "turnover": 15, "quality": 10, "logistics": 10}') on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- Importação: todas as linhas ou nenhuma. Planilha não confirma estoque.
-- -----------------------------------------------------------------------------
create or replace function public.import_lots(p_rows jsonb) returns int language plpgsql security definer set search_path = public as $$
declare v_row jsonb; v_n int := 0;
begin
  if not public.has_permission('lots.write') then raise exception 'Você não tem permissão para cadastrar lotes' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'Importe de 1 a 500 lotes por vez'; end if;
  for v_row in select value from jsonb_array_elements(p_rows) loop
    perform public.save_lot(null, v_row || '{"evidence": "unverified"}');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

do $$
declare f text;
begin
  foreach f in array array['buyer_demand()', 'import_lots(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
