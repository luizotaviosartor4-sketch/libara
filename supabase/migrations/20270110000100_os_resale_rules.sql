-- =============================================================================
-- LIBARA OS — Regra de revenda: o fornecedor diz onde a mercadoria do lote não pode ser vendida.
-- Vale no carrinho, na oferta, no pedido da loja e no pedido feito pela equipe. O lojista lê e aceita.
-- =============================================================================

alter table public.lots
  add column blocked_channels text[] not null default '{}' check (blocked_channels <@ array['store', 'site', 'marketplace', 'social', 'wholesale'] and cardinality(blocked_channels) <= 4),
  add column blocked_states text[] not null default '{}' check (cardinality(blocked_states) <= 26 and array_to_string(blocked_states, '') ~ '^([A-Z]{2})*$'),
  add column blocked_cities text[] not null default '{}' check (cardinality(blocked_cities) <= 60 and array_to_string(blocked_cities, '|') ~ '^([^/|]{2,100}/[A-Z]{2}(\||$))*$');
comment on column public.lots.blocked_cities is 'Cidade/UF. Comparada sem acento e sem diferença de maiúsculas';

-- O pedido guarda a regra como ela era e quando o lojista aceitou.
alter table public.order_items add column resale_rule text;
alter table public.orders add column resale_accepted_at timestamptz;
-- O que a empresa contou no formulário, com as palavras dela.
alter table public.supplier_leads add column resale_note text check (length(resale_note) <= 300);

-- O texto que o lojista lê. Nulo: sem regra.
create function public.resale_text(l public.lots) returns text language sql immutable set search_path = public as $$
  with c as (
    select array_agg(x.label order by x.n) filter (where x.code = any (l.blocked_channels)) as no, array_agg(x.label order by x.n) filter (where x.code <> all (l.blocked_channels)) as yes
    from (values (1, 'store', 'em loja física'), (2, 'site', 'em site próprio'), (3, 'marketplace', 'em marketplace (Mercado Livre, Shopee e outros)'),
      (4, 'social', 'em redes sociais e WhatsApp'), (5, 'wholesale', 'no atacado, para outros lojistas')) x (n, code, label)
  )
  select nullif(concat_ws(' ',
    case when cardinality(l.blocked_channels) between 1 and 2 then 'Não pode ser revendido ' || array_to_string(c.no, ' nem ') || '.'
      when cardinality(l.blocked_channels) > 2 then 'Só pode ser revendido ' || array_to_string(c.yes, ' ou ') || '.' end,
    case when cardinality(l.blocked_states || l.blocked_cities) > 0 then 'Não pode ser vendido em: ' || array_to_string(l.blocked_states || l.blocked_cities, ', ') || '.' end), '')
  from c
$$;

create function public.resale_place_blocked(l public.lots, p_city text, p_state text) returns boolean language sql stable set search_path = public as $$
  select coalesce(upper(trim(p_state)) = any (l.blocked_states), false)
    or exists (select 1 from unnest(l.blocked_cities) x where lower(public.f_unaccent(x)) = lower(public.f_unaccent(trim(p_city))) || '/' || lower(trim(p_state)))
$$;

-- Por que esta empresa não pode comprar este lote. Sem endereço do pedido, só impede quando nenhum endereço dela serve.
create function public.resale_block(p_customer uuid, p_lot uuid, p_address jsonb default null) returns text language plpgsql stable security definer set search_path = public as $$
declare l public.lots; a record; v_channels text[];
begin
  if p_lot is null or p_customer is null then return null; end if;
  select * into l from public.lots where id = p_lot;
  if public.resale_text(l) is null then return null; end if;
  if nullif(trim(p_address ->> 'state'), '') is not null then
    if public.resale_place_blocked(l, p_address ->> 'city', p_address ->> 'state') then return 'O fornecedor não permite vender em ' || concat_ws('/', nullif(trim(p_address ->> 'city'), ''), trim(p_address ->> 'state')); end if;
  else
    select count(*) as n, count(*) filter (where public.resale_place_blocked(l, city, state)) as bad, (array_agg(trim(city) || '/' || state order by is_default_shipping desc, created_at))[1] as place
      into a from public.customer_addresses where customer_id = p_customer;
    if a.n > 0 and a.n = a.bad then return 'O fornecedor não permite vender em ' || a.place; end if;
  end if;
  select channels into v_channels from public.buyer_profiles where customer_id = p_customer;
  if cardinality(v_channels) > 0 and v_channels <@ l.blocked_channels then return 'O fornecedor não permite revender onde esta loja vende. Se isso mudou, fale com a LIBARA'; end if;
  return null;
end $$;

-- A regra de cada produto para quem está olhando: o lojista aprovado, ou a equipe por um cliente.
create function public.resale_rules(p_products uuid[], p_customer uuid default null) returns table (product_id uuid, rule text, blocked text)
language plpgsql stable security definer set search_path = public as $$
declare v_customer uuid;
begin
  if public.has_permission('products.read') or public.has_permission('sales.write') then v_customer := case when public.has_permission('sales.write') then p_customer end;
  elsif public.current_customer_is_approved() then v_customer := public.current_customer_id();
  else return; end if;
  return query select p.id, public.resale_text(l), public.resale_block(v_customer, l.id) from public.products p join public.lots l on l.id = p.lot_id
    where p.id = any (p_products) and public.resale_text(l) is not null;
end $$;

-- Todo item de pedido passa por aqui, venha da loja, da oferta ou da equipe.
create function public.order_items_resale() returns trigger language plpgsql security definer set search_path = public as $$
declare l public.lots; o public.orders; v_bad text;
begin
  select x.* into l from public.lots x join public.products p on p.lot_id = x.id where p.id = new.product_id;
  if not found then return new; end if;
  new.resale_rule := public.resale_text(l);
  if new.resale_rule is null then return new; end if;
  select * into o from public.orders where id = new.order_id;
  if cardinality(l.blocked_states || l.blocked_cities) > 0 and nullif(trim(o.shipping_address ->> 'state'), '') is null and not exists (select 1 from public.customer_addresses where customer_id = o.customer_id) then
    raise exception '%: a venda tem regra por região. Cadastre o endereço da loja antes', new.product_name;
  end if;
  v_bad := public.resale_block(o.customer_id, l.id, o.shipping_address);
  if v_bad is not null then raise exception '%: %', new.product_name, lower(left(v_bad, 1)) || substr(v_bad, 2); end if;
  return new;
end $$;
create trigger b_resale_rule before insert on public.order_items for each row execute function public.order_items_resale();

-- Trocar o endereço de entrega depois também respeita a regra.
create function public.orders_resale_address() returns trigger language plpgsql security definer set search_path = public as $$
declare v_bad text;
begin
  select i.product_name || ': ' || lower(left(b.text, 1)) || substr(b.text, 2) into v_bad
  from public.order_items i join public.products p on p.id = i.product_id cross join lateral (select public.resale_block(new.customer_id, p.lot_id, new.shipping_address) as text) b
  where i.order_id = new.id and i.resale_rule is not null and b.text is not null limit 1;
  if v_bad is not null then raise exception '%', v_bad; end if;
  return new;
end $$;
create trigger orders_resale_address before update of shipping_address on public.orders for each row
  when (new.shipping_address is distinct from old.shipping_address) execute function public.orders_resale_address();

-- O aceite vale para o texto que o lojista leu: se a regra mudou no meio do caminho, ele lê de novo.
create function public.accept_resale(p_order uuid, p_rules text[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.order_items where order_id = p_order and resale_rule is not null) then return; end if;
  if exists (select 1 from public.order_items where order_id = p_order and resale_rule is not null and resale_rule <> all (coalesce(p_rules, '{}'))) then
    raise exception 'Leia e aceite a regra de revenda antes de enviar o pedido';
  end if;
  update public.orders set resale_accepted_at = now() where id = p_order;
end $$;

-- -----------------------------------------------------------------------------
-- Funções que já existem: troca só o trecho necessário e para se ele não estiver lá.
-- -----------------------------------------------------------------------------
create function pg_temp.patch(p_def text, p_old text, p_new text) returns text language plpgsql as $$
begin
  if (length(p_def) - length(replace(p_def, p_old, ''))) / length(p_old) <> 1 then raise exception 'Trecho não encontrado: %', p_old; end if;
  return replace(p_def, p_old, p_new);
end $$;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public.save_lot(uuid, jsonb)'::regprocedure);
  d := pg_temp.patch(d, 'warranty, restrictions, legal_issue, notes, evidence)', 'warranty, restrictions, legal_issue, notes, evidence, blocked_channels, blocked_states, blocked_cities)');
  d := pg_temp.patch(d, 'coalesce(r.evidence, ''unverified''))', 'coalesce(r.evidence, ''unverified''), coalesce(r.blocked_channels, ''{}''), coalesce(r.blocked_states, ''{}''), coalesce(r.blocked_cities, ''{}''))');
  d := pg_temp.patch(d, 'evidence = coalesce(r.evidence, o.evidence)', 'evidence = coalesce(r.evidence, o.evidence),
    blocked_channels = coalesce(r.blocked_channels, o.blocked_channels), blocked_states = coalesce(r.blocked_states, o.blocked_states), blocked_cities = coalesce(r.blocked_cities, o.blocked_cities)');
  execute d;

  d := pg_get_functiondef('public.my_cart()'::regprocedure);
  d := pg_temp.patch(d, 'public.store_problem(p, c.quantity, q.unit_price) as problem', 'coalesce(public.resale_block(me.id, p.lot_id), public.store_problem(p, c.quantity, q.unit_price)) as problem,
      (select public.resale_text(l) from public.lots l where l.id = p.lot_id) as resale_rule');
  execute d;

  d := pg_get_functiondef('public.set_cart_item(uuid, numeric)'::regprocedure);
  d := pg_temp.patch(d, 'v_problem := public.store_problem(p, p_quantity, (public.compute_price(v_customer, p_product, p_quantity)).unit_price);',
    'v_problem := coalesce(public.resale_block(v_customer, p.lot_id), public.store_problem(p, p_quantity, (public.compute_price(v_customer, p_product, p_quantity)).unit_price));');
  execute d;

  d := pg_get_functiondef('public.make_offer(uuid, numeric, numeric, text)'::regprocedure);
  d := pg_temp.patch(d, 'v_bad := public.store_problem(p, p_quantity, q.unit_price);', 'v_bad := coalesce(public.resale_block(v_customer, p.lot_id), public.store_problem(p, p_quantity, q.unit_price));');
  execute d;

  d := pg_get_functiondef('public.answer_offer(uuid, text, numeric, numeric, int, text)'::regprocedure);
  d := pg_temp.patch(d, 'v_bad := public.store_problem(p, p_quantity, v_price);', 'v_bad := coalesce(public.resale_block(o.customer_id, p.lot_id), public.store_problem(p, p_quantity, v_price));');
  execute d;

  -- Pedido da loja e oferta fechada recebem as regras que o lojista aceitou.
  d := pg_get_functiondef('public.place_order(numeric, boolean, uuid, text)'::regprocedure);
  d := pg_temp.patch(d, 'p_notes text DEFAULT NULL::text)', 'p_notes text DEFAULT NULL::text, p_rules text[] DEFAULT NULL::text[])');
  d := pg_temp.patch(d, 'perform public.fill_order_stock(v_id);', 'perform public.accept_resale(v_id, p_rules);
  perform public.fill_order_stock(v_id);');
  drop function public.place_order(numeric, boolean, uuid, text);
  execute d;

  d := pg_get_functiondef('public.close_offer(uuid, numeric, numeric, boolean, uuid, text)'::regprocedure);
  d := pg_temp.patch(d, 'p_notes text DEFAULT NULL::text)', 'p_notes text DEFAULT NULL::text, p_rules text[] DEFAULT NULL::text[])');
  d := pg_temp.patch(d, 'perform public.fill_order_stock(v_id);', 'perform public.accept_resale(v_id, p_rules);
  perform public.fill_order_stock(v_id);');
  drop function public.close_offer(uuid, numeric, numeric, boolean, uuid, text);
  execute d;

  -- O que o fornecedor escreveu no site acompanha o cadastro e vira observação do lote, só para a equipe.
  d := pg_get_functiondef('public.public_capture(text, jsonb, jsonb, text)'::regprocedure);
  d := pg_temp.patch(d, 'evidence, evidence_note, source, legal_basis)', 'evidence, evidence_note, source, legal_basis, resale_note)');
  d := pg_temp.patch(d, '''Declarado pela empresa no site'', v_source, ''consent'')', '''Declarado pela empresa no site'', v_source, ''consent'', public.public_text(p_data, ''resale_note'', 300))');
  d := pg_temp.patch(d, '''Cidade: '' || concat_ws('' / '', v_city, v_state));', '''Cidade: '' || concat_ws('' / '', v_city, v_state), ''Onde não pode ser vendido: '' || public.public_text(p_data, ''resale_note'', 300));');
  execute d;

  d := pg_get_functiondef('public.convert_supplier_lead(uuid, text, text, boolean)'::regprocedure);
  d := pg_temp.patch(d, '''notes'', case l.idle_time', '''notes'', nullif(concat_ws(E''\n'', case l.idle_time');
  d := pg_temp.patch(d, '''Parado há mais de 1 ano, segundo a empresa.'' end)));', '''Parado há mais de 1 ano, segundo a empresa.'' end, ''Onde não pode ser vendido, segundo a empresa: '' || nullif(trim(l.resale_note), '''')), ''''))));');
  execute d;

  d := pg_get_functiondef('public.switch_side(text, uuid)'::regprocedure);
  d := pg_temp.patch(d, '''Como o estoque foi conferido: '' || s.evidence_note);', '''Como o estoque foi conferido: '' || s.evidence_note, ''Onde não pode ser vendido: '' || s.resale_note);');
  execute d;

  d := pg_get_functiondef('public.erase_contact(text, uuid, text)'::regprocedure);
  d := pg_temp.patch(d, '''evidence_note'', ''outcome'']', '''evidence_note'', ''outcome'', ''resale_note'']');
  d := pg_temp.patch(d, 'whatsapp = null, notes = null, next_contact_at = null', 'whatsapp = null, notes = null, resale_note = null, next_contact_at = null');
  execute d;

  d := pg_get_viewdef('public.v_lots'::regclass, true);
  d := pg_temp.patch(d, ' AS search
   FROM lots l', ' AS search,
    l.blocked_channels, l.blocked_states, l.blocked_cities, public.resale_text(l.*) AS resale_rule
   FROM lots l');
  execute 'create or replace view public.v_lots with (security_invoker = true) as ' || d;

  d := pg_get_viewdef('public.v_orders'::regclass, true);
  d := pg_temp.patch(d, ' AS search
   FROM orders o', ' AS search,
    o.resale_accepted_at
   FROM orders o');
  execute 'create or replace view public.v_orders with (security_invoker = true) as ' || d;

  d := pg_get_viewdef('public.v_supplier_leads'::regclass, true);
  d := pg_temp.patch(d, ' AS search
   FROM supplier_leads l', ' AS search,
    l.resale_note
   FROM supplier_leads l');
  execute 'create or replace view public.v_supplier_leads with (security_invoker = true) as ' || d;
end $do$;

-- Quem procura mercadoria: agora com onde a loja vende e onde fica, para a regra valer na contagem.
drop function public.buyer_demand();
create function public.buyer_demand() returns table (category_ids uuid[], conditions text[], states text[], budget numeric, min_quantity numeric, channels text[], city text, state text)
language sql stable security definer set search_path = public as $$
  select b.category_ids, b.conditions, b.states, b.budget, b.min_quantity, b.channels, coalesce(l.city, a.city), coalesce(l.state, a.state)::text from public.buyer_profiles b
  left join public.leads l on l.id = b.lead_id left join public.customers c on c.id = b.customer_id
  left join lateral (select x.city, x.state from public.customer_addresses x where x.customer_id = b.customer_id order by x.is_default_shipping desc, x.created_at limit 1) a on true
  where public.has_permission('lots.read') and b.looking and coalesce(l.status = 'open', c.status in ('pending', 'approved'), false)
$$;

revoke execute on function public.resale_block(uuid, uuid, jsonb), public.order_items_resale(), public.orders_resale_address(), public.accept_resale(uuid, text[]) from public, anon, authenticated;
revoke execute on function public.resale_text(public.lots), public.resale_place_blocked(public.lots, text, text), public.resale_rules(uuid[], uuid), public.buyer_demand(),
  public.place_order(numeric, boolean, uuid, text, text[]), public.close_offer(uuid, numeric, numeric, boolean, uuid, text, text[]) from public, anon;
grant execute on function public.resale_text(public.lots), public.resale_place_blocked(public.lots, text, text), public.resale_rules(uuid[], uuid), public.buyer_demand(),
  public.place_order(numeric, boolean, uuid, text, text[]), public.close_offer(uuid, numeric, numeric, boolean, uuid, text, text[]) to authenticated, service_role;
