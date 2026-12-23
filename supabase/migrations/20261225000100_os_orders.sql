-- =============================================================================
-- LIBARA OS — 0024 PEDIDOS, VENDAS E DISTRIBUIÇÃO (Fase 4)
-- Proposta aceita → pedido (reserva o estoque) → venda CONFIRMADA (conta no faturamento) → separação → envio → entrega.
-- O pagamento anda à parte, em parcelas (receivables): vender a prazo não trava a entrega.
-- =============================================================================
alter type public.order_status rename value 'awaiting_payment' to 'pending';          -- aguardando confirmação
alter type public.order_status rename value 'payment_approved' to 'confirmed';        -- venda feita, aguardando separação
alter type public.order_status rename value 'preparing_shipment' to 'ready';          -- pronto para envio
alter type public.payment_method add value if not exists 'cash';

insert into public.order_status_transitions (from_status, to_status) values
  ('picking', 'confirmed'), ('ready', 'picking'), ('shipped', 'ready'), ('delivered', 'shipped'),  -- voltar uma etapa
  ('shipped', 'cancelled'), ('delivered', 'cancelled')                                             -- mercadoria devolvida
on conflict do nothing;

alter table public.orders
  alter column payment_method drop not null,             -- escolhido na confirmação
  alter column shipping_address set default '{}',
  add column proposal_id uuid references public.proposals (id),
  add column opportunity_id uuid references public.opportunities (id) on delete set null,
  add column customer_name text not null default '',     -- cópia: quem separa não precisa ver o cadastro do cliente
  add column contact_name text,
  add column customer_phone text,
  add column payment_terms text,
  add column delivery_terms text,
  add column pickup boolean not null default false,
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references public.profiles (id),
  add column issue_at timestamptz;                       -- com ocorrência em aberto; o motivo fica em order_notes (só equipe)
create unique index orders_one_per_proposal on public.orders (proposal_id) where status <> 'cancelled';
create index orders_opportunity_idx on public.orders (opportunity_id);
create index orders_confirmed_idx on public.orders (confirmed_at desc) where status <> 'cancelled';
create index receivables_order_idx on public.receivables (order_id) where order_id is not null;
create trigger orders_audit after insert or update or delete on public.orders for each row execute function public.audit_trigger();

alter table public.order_notes add column kind text not null default 'note' check (kind in ('note', 'issue', 'solved'));
alter table public.stock_reservations add column order_id uuid references public.orders (id);
create index stock_reservations_order_idx on public.stock_reservations (order_id) where order_id is not null;

-- Gravação só pelas funções abaixo.
drop policy orders_update on public.orders;
revoke insert, update, delete on public.orders, public.order_items from anon, authenticated;
drop policy order_notes_insert on public.order_notes;
revoke insert, update, delete on public.order_notes from anon, authenticated;
-- Quem vê o pedido vê as parcelas e as reservas dele. Custo, só quem vê custo de produto.
create policy receivables_order on public.receivables for select to authenticated
  using (order_id is not null and (select public.has_permission('orders.read')));
create policy stock_reservations_order on public.stock_reservations for select to authenticated
  using (order_id is not null and (select public.has_permission('orders.read')));
drop policy order_item_costs_select on public.order_item_costs;
create policy order_item_costs_select on public.order_item_costs for select to authenticated using (
  (select public.has_permission('inventory.read')) or (select public.has_permission('finance.read')) or (select public.has_permission('pricing.write')));

create or replace function public.orders_status_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by) values (new.id, null, new.status, auth.uid());
    return new;
  end if;
  if new.status is distinct from old.status then
    if not exists (select 1 from public.order_status_transitions where from_status = old.status and to_status = new.status) then
      raise exception 'Transição de status inválida: % → %', old.status, new.status;
    end if;
    case new.status
      when 'confirmed' then new.confirmed_at := coalesce(new.confirmed_at, now());
      when 'ready'     then new.shipped_at := null;
      when 'shipped'   then new.shipped_at := coalesce(new.shipped_at, now()); new.delivered_at := null;
      when 'delivered' then new.delivered_at := coalesce(new.delivered_at, now());
      when 'cancelled' then new.cancelled_at := coalesce(new.cancelled_at, now());
      else null;
    end case;
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), case when new.status = 'cancelled' then new.cancel_reason end);
  end if;
  return new;
end $$;

-- Uma venda com pedido não volta no funil por fora: cancela-se o pedido.
create or replace function public.opportunities_order_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.order_id is not null and new.stage_id is distinct from old.stage_id
     and not (select is_won from public.pipeline_stages where id = new.stage_id) then
    raise exception 'Esta venda tem o pedido %. Cancele o pedido antes de mudar a etapa.', (select number from public.orders where id = new.order_id);
  end if;
  return new;
end $$;
revoke execute on function public.opportunities_order_guard() from public, anon, authenticated;
create trigger opportunities_order_guard before update on public.opportunities for each row execute function public.opportunities_order_guard();

-- -----------------------------------------------------------------------------
-- Consulta
-- -----------------------------------------------------------------------------
create view public.v_orders with (security_invoker = true) as
select o.id, o.number, o.customer_id, o.customer_name, o.contact_name, o.customer_phone, o.seller_id, o.placed_by, o.proposal_id, p.number as proposal_number,
  o.opportunity_id, o.status, case when o.issue_at is not null then 'issue' else o.status::text end as situation,
  o.payment_method, o.payment_terms, o.delivery_terms, o.customer_notes, o.subtotal, o.discount_total, o.shipping_total, o.total,
  o.shipping_address, o.pickup, o.carrier, o.tracking_code, o.cancel_reason, o.issue_at,
  (select n.note from public.order_notes n where o.issue_at is not null and n.order_id = o.id and n.kind = 'issue' order by n.created_at desc limit 1) as issue_reason,
  o.created_at, o.confirmed_at, o.confirmed_by, o.shipped_at, o.delivered_at, o.cancelled_at,
  i.items_count, i.missing_count,
  r.paid_total, r.next_due, r.overdue_total,
  case when o.status in ('pending', 'cancelled') then 'none' when r.open_total = 0 then 'paid' when r.overdue_total > 0 then 'overdue' else 'open' end as payment,
  case when o.status in ('pending', 'cancelled') then 0 else r.open_total end as open_total,
  lower(public.f_unaccent(concat_ws(' ', o.number, o.customer_name, o.contact_name, p.number, o.tracking_code))) as search
from public.orders o
left join public.proposals p on p.id = o.proposal_id
cross join lateral (
  select count(*)::int as items_count,
    -- Falta mercadoria: ainda não saiu e a reserva não cobre a quantidade.
    count(*) filter (where o.status in ('pending', 'confirmed', 'picking', 'ready') and x.quantity > coalesce(
      (select sum(s.quantity) from public.stock_reservations s where s.order_id = o.id and s.product_id = x.product_id and s.status = 'active'), 0))::int as missing_count
  from public.order_items x where x.order_id = o.id
) i
cross join lateral (
  select coalesce(sum(v.paid_amount), 0) as paid_total, coalesce(sum(v.amount - v.paid_amount) filter (where v.status in ('open', 'partial')), 0) as open_total,
    min(v.due_date) filter (where v.status in ('open', 'partial')) as next_due,
    coalesce(sum(v.amount - v.paid_amount) filter (where v.status in ('open', 'partial') and v.due_date < public.today_br()), 0) as overdue_total
  from public.receivables v where v.order_id = o.id
) r;
revoke all on public.v_orders from anon, authenticated;
grant select on public.v_orders to authenticated, service_role;

create or replace function public.orders_summary() returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('total', count(*),
    'stages', (select coalesce(jsonb_object_agg(situation, n), '{}') from (select situation, count(*) as n from public.v_orders group by 1) s),
    'pending_value', coalesce(sum(total) filter (where status = 'pending'), 0),
    'sales_month', count(*) filter (where confirmed_at is not null and status <> 'cancelled' and date_trunc('month', confirmed_at at time zone 'America/Sao_Paulo') = date_trunc('month', public.today_br())),
    'sales_month_value', coalesce(sum(total) filter (where confirmed_at is not null and status <> 'cancelled' and date_trunc('month', confirmed_at at time zone 'America/Sao_Paulo') = date_trunc('month', public.today_br())), 0),
    'open_value', coalesce(sum(open_total), 0), 'overdue_value', coalesce(sum(overdue_total) filter (where payment = 'overdue'), 0),
    'overdue', count(*) filter (where payment = 'overdue'), 'missing', count(*) filter (where missing_count > 0))
  from public.v_orders
$$;

-- -----------------------------------------------------------------------------
-- Funções internas
-- -----------------------------------------------------------------------------
create or replace function public.log_order(p_id uuid, p_text text) returns void language sql security definer set search_path = public as $$
  insert into public.crm_activities (type, lead_id, customer_id, opportunity_id, description, user_id)
  select 'note', p.lead_id, o.customer_id, o.opportunity_id, p_text, auth.uid() from public.orders o left join public.opportunities p on p.id = o.opportunity_id where o.id = p_id
$$;

-- Reserva o que houver de cada produto, até completar o pedido. Devolve quantos produtos ainda faltam.
create or replace function public.fill_order_stock(p_id uuid) returns int language plpgsql security definer set search_path = public as $$
declare i record; v_need numeric; v_free numeric; v_take numeric; v_fraction boolean; v_missing int := 0;
begin
  for i in select x.product_id, sum(x.quantity) as quantity, o.customer_id, o.number from public.order_items x join public.orders o on o.id = x.order_id
           where x.order_id = p_id group by 1, 3, 4 order by 1 loop  -- sempre na mesma ordem: dois pedidos não se travam
    select stock_quantity - reserved_quantity, allow_fraction into v_free, v_fraction from public.products where id = i.product_id for update;
    v_need := i.quantity - coalesce((select sum(quantity) from public.stock_reservations where order_id = p_id and product_id = i.product_id and status = 'active'), 0);
    v_take := least(v_need, greatest(v_free, 0));
    if not v_fraction then v_take := trunc(v_take); end if;
    if v_take > 0 then
      insert into public.stock_reservations (product_id, quantity, customer_id, order_id, note, created_by)
      values (i.product_id, v_take, i.customer_id, p_id, 'Pedido ' || i.number, auth.uid());
    end if;
    if v_need > v_take then v_missing := v_missing + 1; end if;
  end loop;
  return v_missing;
end $$;

create or replace function public.release_order_stock(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.products where id in (select product_id from public.stock_reservations where order_id = p_id and status = 'active') order by id for update;
  update public.stock_reservations set status = p_status, closed_by = auth.uid(), closed_at = now() where order_id = p_id and status = 'active';
end $$;

-- A mercadoria sai do estoque quando o pedido sai da LIBARA.
create or replace function public.ship_order_stock(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if public.fill_order_stock(p_id) > 0 then raise exception 'Ainda falta mercadoria no estoque para este pedido'; end if;
  perform public.release_order_stock(p_id, 'consumed');
  insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id, note)
  select x.product_id, 'sale_out', -sum(x.quantity), 'order', o.id, 'Pedido ' || o.number
  from public.order_items x join public.orders o on o.id = x.order_id where o.id = p_id group by x.product_id, o.id order by x.product_id;
end $$;

create or replace function public.lock_order(p_id uuid) returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Pedido não encontrado'; end if;
  return o;
end $$;

-- -----------------------------------------------------------------------------
-- Ações
-- -----------------------------------------------------------------------------
create or replace function public.create_order(p_proposal uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.proposals; v public.v_proposals; c public.customers; v_id uuid; v_subtotal numeric; v_items numeric;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para gerar pedidos' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_proposal for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  select id into v_id from public.orders where proposal_id = p_proposal and status <> 'cancelled';
  if found then return v_id; end if;  -- toque repetido
  if p.status = 'draft' then raise exception 'Envie a proposta antes de gerar o pedido'; end if;
  if p.status = 'rejected' then raise exception 'Esta proposta foi recusada. Crie uma nova versão.'; end if;
  select * into v from public.v_proposals where id = p_proposal;
  if v.customer_id is null then raise exception 'Transforme o lead em cliente antes de gerar o pedido'; end if;
  select * into c from public.customers where id = v.customer_id;
  if c.status in ('blocked', 'rejected') then raise exception 'Este cliente está bloqueado ou reprovado'; end if;
  if p.status = 'sent' then perform public.close_proposal(p_proposal, true); end if;

  select coalesce(sum(round(greatest(list_price, unit_price) * quantity, 2)), 0), coalesce(sum(round(unit_price * quantity, 2)), 0) into v_subtotal, v_items
  from public.proposal_items where proposal_id = p_proposal;
  insert into public.orders (customer_id, customer_name, contact_name, customer_phone, placed_by, seller_id, proposal_id, opportunity_id, subtotal, discount_total,
    shipping_total, total, payment_terms, delivery_terms, customer_notes, shipping_address)
  values (c.id, coalesce(nullif(c.trade_name, ''), c.legal_name), c.contact_name, c.phone, auth.uid(),
    coalesce((select owner_id from public.opportunities where id = p.opportunity_id), p.created_by), p_proposal, p.opportunity_id, v_subtotal, v_subtotal - v_items,
    p.shipping_amount, v_items + p.shipping_amount, p.payment_terms, p.delivery_terms, p.conditions,
    coalesce((select to_jsonb(a) - '{id,customer_id,label,is_default_shipping,is_billing,created_at,updated_at}'::text[] from public.customer_addresses a
      where a.customer_id = c.id order by a.is_default_shipping desc, a.created_at limit 1), '{}'))
  returning id into v_id;
  insert into public.order_items (order_id, product_id, sku, product_name, quantity, unit_list_price, unit_price, discount_percent, line_total)
  select v_id, i.product_id, x.sku, x.name, i.quantity, greatest(i.list_price, i.unit_price), i.unit_price,
    case when i.list_price > i.unit_price then round((1 - i.unit_price / i.list_price) * 100, 4) else 0 end, round(i.unit_price * i.quantity, 2)
  from public.proposal_items i join public.products x on x.id = i.product_id where i.proposal_id = p_proposal order by i.position;
  perform public.fill_order_stock(v_id);
  perform public.log_order(v_id, 'Pedido ' || (select number from public.orders where id = v_id) || ' criado: ' || public.format_brl(v_items + p.shipping_amount));
  return v_id;
end $$;

-- Confirmar = VENDA. Guarda o custo do dia, cria as parcelas e fecha a negociação no funil.
create or replace function public.confirm_order(p_id uuid, p_method public.payment_method, p_installments jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; e jsonb; v_count int := coalesce(jsonb_array_length(p_installments), 0); v_n int := 0; v_sum numeric := 0; v_status public.customer_status;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para confirmar vendas' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.status <> 'pending' then raise exception 'Este pedido não está mais aguardando confirmação'; end if;
  select status into v_status from public.customers where id = o.customer_id;
  if v_status = 'pending' then raise exception 'O cadastro deste cliente ainda não foi aprovado. Aprove em CRM antes de confirmar a venda.'; end if;
  if v_status <> 'approved' then raise exception 'Este cliente está bloqueado ou reprovado'; end if;
  if p_method is null then raise exception 'Escolha a forma de pagamento'; end if;
  if o.total > 0 then
    if v_count not between 1 and 24 then raise exception 'Use de 1 a 24 parcelas'; end if;
    for e in select * from jsonb_array_elements(p_installments) loop
      v_n := v_n + 1; v_sum := v_sum + round((e ->> 'amount')::numeric, 2);
      if (e ->> 'due_date') is null then raise exception 'Informe o vencimento de cada parcela'; end if;
      insert into public.receivables (customer_id, order_id, description, amount, due_date, installment, installments, created_by)
      values (o.customer_id, p_id, 'Pedido ' || o.number, round((e ->> 'amount')::numeric, 2), (e ->> 'due_date')::date, v_n, v_count, auth.uid());
    end loop;
    if v_sum <> o.total then raise exception 'As parcelas somam %, mas o pedido é de %', public.format_brl(v_sum), public.format_brl(o.total); end if;
  end if;
  insert into public.order_item_costs (order_item_id, unit_cost)
  select i.id, k.average_cost from public.order_items i join public.product_costs k on k.product_id = i.product_id where i.order_id = p_id;
  update public.orders set status = 'confirmed', payment_method = p_method, confirmed_by = auth.uid() where id = p_id;
  update public.opportunities set stage_id = (select id from public.pipeline_stages where is_won order by sort_order limit 1), order_id = p_id where id = o.opportunity_id;
  update public.customers set last_order_at = now() where id = o.customer_id;
  perform public.fill_order_stock(p_id);
  perform public.log_order(p_id, 'Venda confirmada: pedido ' || o.number || ', ' || public.format_brl(o.total));
  perform public.notify_staff('inventory.write', 'order.confirmed', 'Pedido para separar: ' || o.number, o.customer_name, '/admin/pedidos/' || p_id);
end $$;

create or replace function public.reserve_order(p_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not (public.has_permission('crm.write') or public.has_permission('orders.write')) then raise exception 'Você não tem permissão para reservar estoque' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.status not in ('pending', 'confirmed', 'picking', 'ready') then raise exception 'Este pedido não precisa mais de reserva'; end if;
  return public.fill_order_stock(p_id);
end $$;

-- Leva o pedido de uma etapa a outra. p_from é a etapa que a pessoa via: evita andar duas vezes.
create or replace function public.advance_order(p_id uuid, p_from public.order_status, p_to public.order_status, p_carrier text default null, p_tracking text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; v_missing int;
begin
  if not public.has_permission('orders.write') then raise exception 'Você não tem permissão para movimentar pedidos' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.status = p_to then return; end if;  -- toque repetido
  if o.status <> p_from then raise exception 'Este pedido já mudou de etapa. Atualize a tela.'; end if;
  if o.issue_at is not null then raise exception 'Resolva a ocorrência antes de continuar'; end if;
  if p_from = 'pending' or p_to in ('pending', 'cancelled') then raise exception 'Etapa inválida'; end if;

  if p_from in ('confirmed', 'picking') and p_to in ('picking', 'ready') then
    v_missing := public.fill_order_stock(p_id);
    if p_to = 'ready' and v_missing > 0 then
      raise exception '%', case when v_missing = 1 then 'Falta mercadoria de 1 produto. Dê entrada no estoque antes de fechar a separação.'
        else 'Falta mercadoria de ' || v_missing || ' produtos. Dê entrada no estoque antes de fechar a separação.' end;
    end if;
  elsif p_from = 'ready' and (p_to = 'shipped' or (p_to = 'delivered' and o.pickup)) then
    if not o.pickup and coalesce(o.shipping_address ->> 'street', '') = '' then raise exception 'Informe o endereço de entrega ou marque que o cliente retira'; end if;
    perform public.ship_order_stock(p_id);
    update public.orders set status = 'shipped', carrier = nullif(trim(p_carrier), ''), tracking_code = nullif(trim(p_tracking), '') where id = p_id;
  elsif p_to = 'ready' and (p_from = 'shipped' or (p_from = 'delivered' and o.pickup)) then
    if p_from = 'delivered' then update public.orders set status = 'shipped' where id = p_id; end if;
    -- Marcado por engano: a mercadoria volta e fica reservada de novo para o pedido.
    insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id, note, reversal_of)
    select m.product_id, 'cancel_in', -m.quantity, 'order', p_id, 'Envio desfeito: pedido ' || o.number, m.id from public.stock_movements m
    where m.reference_type = 'order' and m.reference_id = p_id::text and m.type = 'sale_out' and not exists (select 1 from public.stock_movements r where r.reversal_of = m.id) order by m.product_id;
    perform public.fill_order_stock(p_id);
  end if;
  update public.orders set status = p_to where id = p_id and status <> p_to;
end $$;

create or replace function public.finish_order(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  update public.orders set status = 'cancelled', cancel_reason = p_reason, issue_at = null where id = p_id returning * into o;
  perform public.release_order_stock(p_id, 'released');
  -- O que já foi recebido continua registrado: a devolução do dinheiro é combinada com o cliente.
  update public.receivables set status = 'cancelled' where order_id = p_id and status in ('open', 'partial');
  update public.opportunities set order_id = null, stage_id = (select id from public.pipeline_stages where code = 'negotiating') where id = o.opportunity_id and order_id = p_id;
  update public.customers set last_order_at = (select max(confirmed_at) from public.orders where customer_id = o.customer_id and status <> 'cancelled') where id = o.customer_id and o.confirmed_at is not null;
  perform public.log_order(p_id, 'Pedido ' || o.number || ' cancelado: ' || p_reason);
end $$;

create or replace function public.cancel_order(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  o := public.lock_order(p_id);
  if not (public.has_permission('orders.write') or (o.status = 'pending' and public.has_permission('crm.write'))) then
    raise exception 'Você não tem permissão para cancelar este pedido' using errcode = '42501';
  end if;
  if o.status = 'cancelled' then return; end if;
  if o.status in ('shipped', 'delivered') then raise exception 'Este pedido já saiu. Registre uma ocorrência e marque a devolução.'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Informe o motivo do cancelamento'; end if;
  perform public.finish_order(p_id, trim(p_reason));
end $$;

create or replace function public.open_order_issue(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.has_permission('orders.write') then raise exception 'Você não tem permissão para registrar ocorrências' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.status in ('pending', 'cancelled') then raise exception 'Só um pedido confirmado pode ter ocorrência'; end if;
  if o.issue_at is not null then raise exception 'Este pedido já tem uma ocorrência em aberto'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Conte o que aconteceu'; end if;
  update public.orders set issue_at = now() where id = p_id;
  insert into public.order_notes (order_id, kind, note, created_by) values (p_id, 'issue', trim(p_reason), auth.uid());
  if o.seller_id is distinct from auth.uid() and o.seller_id is not null then
    insert into public.notifications (user_id, type, title, body, link) values (o.seller_id, 'order.issue', 'Ocorrência no pedido ' || o.number, trim(p_reason), '/admin/pedidos/' || p_id);
  end if;
end $$;

-- p_returned: a mercadoria voltou inteira. Entra no estoque e a venda é cancelada.
create or replace function public.resolve_order_issue(p_id uuid, p_note text, p_returned boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.has_permission('orders.write') then raise exception 'Você não tem permissão para resolver ocorrências' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.issue_at is null then raise exception 'Este pedido não tem ocorrência em aberto'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Conte como foi resolvido'; end if;
  insert into public.order_notes (order_id, kind, note, created_by) values (p_id, 'solved', trim(p_note), auth.uid());
  if not p_returned then update public.orders set issue_at = null where id = p_id; return; end if;
  if o.status not in ('shipped', 'delivered') then raise exception 'A mercadoria ainda não saiu. Cancele o pedido.'; end if;
  insert into public.stock_movements (product_id, type, quantity, reference_type, reference_id, note)
  select product_id, 'return_in', sum(quantity), 'order', p_id, 'Devolução do pedido ' || o.number from public.order_items where order_id = p_id group by product_id order by product_id;
  perform public.finish_order(p_id, 'Mercadoria devolvida: ' || trim(p_note));
end $$;

create or replace function public.set_order_delivery(p_id uuid, p_pickup boolean, p_address jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; a jsonb; k text;
begin
  if not (public.has_permission('crm.write') or public.has_permission('orders.write')) then raise exception 'Você não tem permissão para mudar a entrega' using errcode = '42501'; end if;
  o := public.lock_order(p_id);
  if o.status not in ('pending', 'confirmed', 'picking', 'ready') then raise exception 'Este pedido já saiu: a entrega não muda mais'; end if;
  if p_pickup then update public.orders set pickup = true where id = p_id; return; end if;
  foreach k in array array['recipient', 'zip_code', 'street', 'number', 'district', 'city', 'state'] loop
    if coalesce(trim(p_address ->> k), '') = '' then raise exception 'Preencha o endereço completo'; end if;
  end loop;
  if p_address ->> 'zip_code' !~ '^\d{8}$' or p_address ->> 'state' !~ '^[A-Z]{2}$' then raise exception 'CEP ou estado inválido'; end if;
  select jsonb_object_agg(x, nullif(trim(p_address ->> x), '')) into a from unnest(array['recipient', 'zip_code', 'street', 'number', 'complement', 'district', 'city', 'state']) x;
  update public.orders set pickup = false, shipping_address = a where id = p_id;
  -- O primeiro endereço fica guardado no cadastro do cliente, para os próximos pedidos.
  if not exists (select 1 from public.customer_addresses where customer_id = o.customer_id) then
    insert into public.customer_addresses (customer_id, recipient, zip_code, street, number, complement, district, city, state, is_default_shipping)
    values (o.customer_id, a ->> 'recipient', a ->> 'zip_code', a ->> 'street', a ->> 'number', a ->> 'complement', a ->> 'district', a ->> 'city', a ->> 'state', true);
  end if;
end $$;

create or replace function public.add_order_note(p_id uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.has_permission('crm.write') or public.has_permission('orders.write') or public.has_permission('finance.write')) then raise exception 'Você não tem permissão para anotar no pedido' using errcode = '42501'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Escreva a anotação'; end if;
  perform public.lock_order(p_id);
  insert into public.order_notes (order_id, note, created_by) values (p_id, trim(p_note), auth.uid());
end $$;

create or replace function public.receive_payment(p_receivable uuid, p_amount numeric, p_date date default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.receivables; v_date date := coalesce(p_date, public.today_br());
begin
  if not public.has_permission('finance.write') then raise exception 'Você não tem permissão para registrar pagamentos' using errcode = '42501'; end if;
  perform public.lock_order((select order_id from public.receivables where id = p_receivable));
  select * into r from public.receivables where id = p_receivable for update;
  if r.status not in ('open', 'partial') then raise exception 'Esta parcela não está em aberto'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Informe quanto foi recebido'; end if;
  if p_amount > r.amount - r.paid_amount then raise exception 'Faltam só % nesta parcela', public.format_brl(r.amount - r.paid_amount); end if;
  if v_date > public.today_br() then raise exception 'A data do recebimento não pode ser futura'; end if;
  update public.receivables set paid_amount = r.paid_amount + p_amount, status = case when r.paid_amount + p_amount = r.amount then 'paid' else 'partial' end::public.bill_status,
    paid_at = v_date::timestamp at time zone 'America/Sao_Paulo' where id = p_receivable;
  update public.orders set paid_at = case when exists (select 1 from public.receivables where order_id = r.order_id and status in ('open', 'partial')) then null else now() end where id = r.order_id;
end $$;

create or replace function public.undo_payment(p_receivable uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.has_permission('finance.write') then raise exception 'Você não tem permissão para registrar pagamentos' using errcode = '42501'; end if;
  o := public.lock_order((select order_id from public.receivables where id = p_receivable));
  if o.status = 'cancelled' then raise exception 'Este pedido foi cancelado'; end if;
  update public.receivables set paid_amount = 0, status = 'open', paid_at = null where id = p_receivable and paid_amount > 0;
  if not found then raise exception 'Nada foi recebido nesta parcela'; end if;
  update public.orders set paid_at = null where id = o.id;
end $$;

-- Reserva de pedido se libera cancelando o pedido; proposta com pedido não reabre.
create or replace function public.release_reservation(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.stock_reservations;
begin
  if not (public.has_permission('inventory.write') or (public.has_permission('inventory.read') and public.has_permission('orders.write'))) then
    raise exception 'Você não tem permissão para liberar reservas' using errcode = '42501';
  end if;
  select * into r from public.stock_reservations where id = p_id;
  if r.order_id is not null then raise exception 'Esta reserva é de um pedido. Para liberar, cancele o pedido.'; end if;
  perform 1 from public.products where id = r.product_id for update;
  update public.stock_reservations set status = 'released', closed_by = auth.uid(), closed_at = now() where id = p_id and status = 'active';
  if not found then raise exception 'Esta reserva já foi encerrada'; end if;
end $$;

create or replace function public.reopen_proposal(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.proposals;
begin
  if not public.has_permission('crm.write') then raise exception 'Você não tem permissão para alterar propostas' using errcode = '42501'; end if;
  select * into p from public.proposals where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada'; end if;
  if p.status not in ('accepted', 'rejected') then raise exception 'Esta proposta não está encerrada'; end if;
  if exists (select 1 from public.orders where proposal_id = p_id and status <> 'cancelled') then
    raise exception 'Esta proposta já virou pedido. Cancele o pedido antes.';
  end if;
  if exists (select 1 from public.proposals r where r.replaces_id = p_id and r.status <> 'draft')
     or exists (select 1 from public.proposals a where a.opportunity_id = p.opportunity_id and a.id <> p_id and a.status = 'accepted') then
    raise exception 'Outra proposta já tomou o lugar desta';
  end if;
  update public.proposals set status = 'sent', closed_at = null, closed_reason = null where id = p_id;
  perform public.log_proposal(p, 'Proposta ' || p.number || ' voltou a aguardar resposta');
end $$;

-- -----------------------------------------------------------------------------
-- Vendas no Dashboard: contam no dia da confirmação; pedido cancelado sai da conta.
-- -----------------------------------------------------------------------------
create or replace function public.dashboard_sales(p_period text default '30d', p_owner uuid default null, p_segment uuid default null)
returns jsonb language sql stable set search_path = public as $$
  with today as (select public.today_br() as d),
  p as (
    select d as last, case p_period when '7d' then d - 6 when '13w' then date_trunc('week', d)::date - 84
        when '12m' then (date_trunc('month', d) - interval '11 months')::date else d - 29 end as first,
      case p_period when '13w' then 'week' when '12m' then 'month' else 'day' end as unit from today
  ),
  b as (select p.*, p.first - (p.last - p.first + 1) as before from p),
  s as (
    select o.id, o.customer_id, o.customer_name, o.seller_id, o.total, x.day, x.day >= b.first as current
    from b cross join public.orders o cross join lateral (select (o.confirmed_at at time zone 'America/Sao_Paulo')::date as day) x
    where o.status <> 'cancelled' and x.day >= b.before and (p_owner is null or o.seller_id = p_owner)
      and (p_segment is null or exists (select 1 from public.customers c where c.id = o.customer_id and c.segment_id = p_segment))
  ),
  i as (select i.*, k.unit_cost from s join public.order_items i on i.order_id = s.id left join public.order_item_costs k on k.order_item_id = i.id where s.current),
  buckets as (
    select g::date as start from b, generate_series(b.first::timestamp, b.last::timestamp, case b.unit when 'week' then interval '7 days' when 'month' then interval '1 month' else interval '1 day' end) g
  )
  select jsonb_build_object('unit', (select unit from b), 'first', (select first from b), 'last', (select last from b),
    'revenue', (select jsonb_build_object('now', coalesce(sum(total) filter (where current), 0), 'before', coalesce(sum(total) filter (where not current), 0)) from s),
    'sales', (select jsonb_build_object('now', count(*) filter (where current), 'before', count(*) filter (where not current)) from s),
    'customers', (select count(distinct customer_id) from s where current),
    -- Lucro bruto só com o custo de todos os itens; sem isso, nulo.
    'profit', (select case when count(*) > 0 and count(*) = count(unit_cost) then sum(line_total - round(unit_cost * quantity, 2)) end from i),
    'items_total', (select coalesce(sum(line_total), 0) from i),
    'series', (select jsonb_agg(jsonb_build_object('start', k.start,
        'revenue', (select coalesce(sum(total), 0) from s where current and date_trunc(b.unit, day)::date = k.start),
        'revenue_before', (select coalesce(sum(total), 0) from s where not current and date_trunc(b.unit, day + (b.first - b.before))::date = k.start),
        'sales', (select count(*) from s where current and date_trunc(b.unit, day)::date = k.start),
        'sales_before', (select count(*) from s where not current and date_trunc(b.unit, day + (b.first - b.before))::date = k.start)) order by k.start) from buckets k, b),
    'products', (select coalesce(jsonb_agg(to_jsonb(x) order by x.value desc, x.name), '[]') from (
        select i.product_id as id, max(i.product_name) as name, sum(i.line_total) as value, sum(i.quantity) as quantity, max(q.unit) as unit
        from i left join public.products q on q.id = i.product_id group by 1 order by 3 desc, 2 limit 6) x),
    'top_customers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.value desc, x.name), '[]') from (
        select customer_id as id, max(customer_name) as name, sum(total) as value, count(*) as sales from s where current group by 1 order by 3 desc, 2 limit 6) x),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.value desc, x.name), '[]') from (
        select s.seller_id as id, coalesce(nullif(max(r.full_name), ''), max(r.email::text), 'Sem responsável') as name, sum(s.total) as value, count(*) as sales
        from s left join public.profiles r on r.id = s.seller_id where s.current group by 1) x))
$$;

revoke execute on function public.log_order(uuid, text), public.fill_order_stock(uuid), public.release_order_stock(uuid, text), public.ship_order_stock(uuid),
  public.lock_order(uuid), public.finish_order(uuid, text) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['orders_summary()', 'create_order(uuid)', 'confirm_order(uuid, public.payment_method, jsonb)', 'reserve_order(uuid)',
    'advance_order(uuid, public.order_status, public.order_status, text, text)', 'cancel_order(uuid, text)', 'open_order_issue(uuid, text)',
    'resolve_order_issue(uuid, text, boolean)', 'set_order_delivery(uuid, boolean, jsonb)', 'add_order_note(uuid, text)', 'receive_payment(uuid, numeric, date)',
    'undo_payment(uuid)', 'dashboard_sales(text, uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
