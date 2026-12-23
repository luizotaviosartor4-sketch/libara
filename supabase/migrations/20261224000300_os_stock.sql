-- =============================================================================
-- LIBARA OS — 0022 ESTOQUE (Fase 3, parte 3)
-- Movimentações manuais por uma única função, reservas, desfazer o último lançamento,
-- alerta pelo saldo disponível (estoque menos reservas) e mercadorias paradas.
-- =============================================================================
alter table public.stock_movements
  add column reason text check (reason in ('loss', 'internal', 'sample', 'supplier_return', 'other')),
  add column supplier_id uuid references public.suppliers (id),
  add column reversal_of bigint unique references public.stock_movements (id),  -- lançamento que este desfaz
  add column request_id uuid unique,                                            -- envio repetido não lança duas vezes
  add column average_cost_before numeric(12,4),
  add column last_cost_before numeric(12,4);
create index stock_movements_supplier_idx on public.stock_movements (supplier_id) where supplier_id is not null;

-- -----------------------------------------------------------------------------
-- Reservas: products.reserved_quantity é a soma das reservas ativas
-- -----------------------------------------------------------------------------
create table public.stock_reservations (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id),
  quantity    numeric(14,3) not null check (quantity > 0),
  customer_id uuid references public.customers (id) on delete set null,
  note        text,
  until       date,  -- vencida continua reservada até alguém liberar
  status      text not null default 'active' check (status in ('active', 'released', 'consumed')),
  created_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  closed_by   uuid references public.profiles (id),
  closed_at   timestamptz
);
create index stock_reservations_active_idx on public.stock_reservations (product_id) where status = 'active';
create index stock_reservations_customer_idx on public.stock_reservations (customer_id) where customer_id is not null;
alter table public.stock_reservations enable row level security;
revoke all on public.stock_reservations from anon, authenticated;
grant select on public.stock_reservations to authenticated;
grant all on public.stock_reservations to service_role;
create policy stock_reservations_select on public.stock_reservations for select to authenticated
  using ((select public.has_permission('inventory.read')));
create trigger stock_reservations_audit after insert or update or delete on public.stock_reservations
  for each row execute function public.audit_trigger();
create trigger a_check_quantity before insert or update on public.stock_reservations
  for each row execute function public.check_item_quantity();

create or replace function public.sync_reserved_quantity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product uuid := coalesce(new.product_id, old.product_id);
begin
  perform set_config('libara.stock_trigger', 'on', true);
  update public.products set reserved_quantity = coalesce(
    (select sum(quantity) from public.stock_reservations where product_id = v_product and status = 'active'), 0)
  where id = v_product;
  perform set_config('libara.stock_trigger', 'off', true);
  return null;
end $$;
revoke execute on function public.sync_reserved_quantity() from public, anon, authenticated;
create trigger stock_reservations_sync after insert or update or delete on public.stock_reservations
  for each row execute function public.sync_reserved_quantity();

-- Saldo e reserva só mudam pelas funções de estoque.
create or replace function public.products_guard_stock()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.stock_quantity is distinct from old.stock_quantity or new.reserved_quantity is distinct from old.reserved_quantity)
     and coalesce(current_setting('libara.stock_trigger', true), '') <> 'on' then
    raise exception 'Estoque só pode ser alterado por uma movimentação de estoque' using errcode = '42501';
  end if;
  return new;
end $$;
create or replace function public.products_guard_insert_stock()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.stock_quantity <> 0 or new.reserved_quantity <> 0 then
    raise exception 'Cadastre o produto com estoque zero e registre uma entrada de mercadoria';
  end if;
  return new;
end $$;

-- Aviso quando o DISPONÍVEL cruza o mínimo, seja por saída ou por reserva.
create or replace function public.products_low_stock_alert()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_old numeric := old.stock_quantity - old.reserved_quantity; v_new numeric := new.stock_quantity - new.reserved_quantity;
begin
  if new.active and v_new < v_old and v_new <= new.min_stock and (v_old > old.min_stock or (v_new <= 0 and v_old > 0)) then
    perform public.notify_staff('inventory.read', 'stock.low',
      case when v_new <= 0 then 'Acabou o estoque: ' else 'Estoque baixo: ' end || new.name,
      'SKU ' || new.sku::text || ' — disponível ' || replace(trim_scale(v_new)::text, '.', ',') || ' ' || new.unit
        || ' (mínimo ' || replace(trim_scale(new.min_stock)::text, '.', ',') || ')',
      '/admin/estoque/' || new.id::text);
  end if;
  return null;
end $$;
revoke execute on function public.products_low_stock_alert() from public, anon, authenticated;
create trigger products_low_stock_alert after update of stock_quantity, reserved_quantity on public.products
  for each row execute function public.products_low_stock_alert();

-- Mesma regra da migration 0011, mais: autoria e data definidas pelo banco, custo anterior guardado
-- (para desfazer) e saída que não consome o que está reservado. O aviso passou para o trigger acima.
create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_prod   public.products;
  v_cost   public.product_costs;
  v_new    numeric(14,3);
  v_allow_negative boolean := coalesce((public.setting('allow_negative_stock') #>> '{}')::boolean, false);
begin
  select * into v_prod from public.products where id = new.product_id for update;
  if not found then raise exception 'Produto inexistente'; end if;

  v_new := v_prod.stock_quantity + new.quantity;
  if v_new < 0 and not v_allow_negative then
    raise exception 'Estoque insuficiente: só há % de %', replace(trim_scale(v_prod.stock_quantity)::text, '.', ','), v_prod.name;
  end if;
  if new.type in ('adjustment_out', 'sale_out') and v_prod.reserved_quantity > 0 and v_new < v_prod.reserved_quantity then
    raise exception 'Só há % disponível de %: o restante está reservado. Libere a reserva antes.',
      replace(trim_scale(greatest(v_prod.stock_quantity - v_prod.reserved_quantity, 0))::text, '.', ','), v_prod.name;
  end if;

  select * into v_cost from public.product_costs where product_id = new.product_id for update;
  new.average_cost_before := v_cost.average_cost;
  new.last_cost_before := v_cost.last_cost;

  -- Custo médio ponderado em entradas de compra
  if new.type = 'purchase_in' then
    if v_cost.product_id is null then
      insert into public.product_costs (product_id, average_cost, last_cost)
      values (new.product_id, new.unit_cost, new.unit_cost);
    else
      update public.product_costs set
        average_cost = case
          when greatest(v_prod.stock_quantity, 0) + new.quantity = 0 then new.unit_cost
          else round((greatest(v_prod.stock_quantity, 0) * v_cost.average_cost + new.quantity * new.unit_cost)
                     / (greatest(v_prod.stock_quantity, 0) + new.quantity), 4)
        end,
        last_cost = new.unit_cost,
        updated_at = now()
      where product_id = new.product_id;
    end if;
  end if;

  perform set_config('libara.stock_trigger', 'on', true);
  update public.products set stock_quantity = v_new where id = new.product_id;
  perform set_config('libara.stock_trigger', 'off', true);

  new.balance_after := v_new;
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_at := now();
  end if;
  return new;
end $$;

-- A equipe lança pelas funções abaixo; a gravação direta deixa de ser permitida.
drop policy stock_movements_insert on public.stock_movements;
revoke insert on public.stock_movements from authenticated;

-- -----------------------------------------------------------------------------
-- Lançar: compra, devolução, outra entrada, saída ou contagem. Devolve o saldo novo.
-- -----------------------------------------------------------------------------
create or replace function public.register_stock(p_product uuid, p_kind text, p_quantity numeric, p_unit_cost numeric default null,
  p_reason text default null, p_note text default null, p_supplier uuid default null, p_request uuid default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_stock numeric; v_type public.stock_movement_type; v_quantity numeric := p_quantity; v_fraction boolean;
begin
  if not public.has_permission('inventory.write') then
    raise exception 'Você não tem permissão para lançar estoque' using errcode = '42501';
  end if;
  v_type := case p_kind when 'purchase' then 'purchase_in' when 'return' then 'return_in' when 'other_in' then 'adjustment_in'
                        when 'out' then 'adjustment_out' when 'count' then 'inventory' end;
  if v_type is null then raise exception 'Tipo de lançamento inválido'; end if;
  if p_quantity is null or p_quantity < 0 or (p_quantity = 0 and p_kind <> 'count') then raise exception 'Informe a quantidade'; end if;
  if p_kind = 'purchase' and p_unit_cost is null then raise exception 'Informe quanto custou cada unidade'; end if;
  if p_kind = 'out' and p_reason is null then raise exception 'Escolha o motivo da saída'; end if;

  -- O bloqueio do produto põe em fila lançamentos simultâneos.
  select stock_quantity, allow_fraction into v_stock, v_fraction from public.products where id = p_product for update;
  if not found then raise exception 'Produto não encontrado'; end if;
  if p_request is not null and exists (select 1 from public.stock_movements where request_id = p_request) then return v_stock; end if;

  if p_kind = 'out' then v_quantity := -p_quantity; end if;
  if p_kind = 'count' then
    if not v_fraction and p_quantity <> trunc(p_quantity) then raise exception 'Este produto não aceita quantidade fracionada'; end if;
    v_quantity := p_quantity - v_stock;
    if v_quantity = 0 then return v_stock; end if;  -- a contagem confere: nada a lançar
  end if;
  insert into public.stock_movements (product_id, type, quantity, unit_cost, reason, note, supplier_id, request_id, reference_type)
  values (p_product, v_type, v_quantity, case when p_kind = 'purchase' then p_unit_cost end, case when p_kind = 'out' then p_reason end,
    nullif(trim(p_note), ''), case when p_kind = 'purchase' then p_supplier end, p_request, 'manual')
  returning balance_after into v_stock;
  return v_stock;
end $$;

-- Desfaz o ÚLTIMO lançamento manual do produto, devolvendo saldo e custo ao que eram.
create or replace function public.undo_stock_movement(p_id bigint)
returns numeric language plpgsql security definer set search_path = public as $$
declare m public.stock_movements; v_reserved numeric; v_stock numeric;
begin
  if not public.has_permission('inventory.write') then
    raise exception 'Você não tem permissão para lançar estoque' using errcode = '42501';
  end if;
  select * into m from public.stock_movements where id = p_id;
  if not found then raise exception 'Lançamento não encontrado'; end if;
  select reserved_quantity, stock_quantity into v_reserved, v_stock from public.products where id = m.product_id for update;
  if m.reference_type is distinct from 'manual' or m.reversal_of is not null then
    raise exception 'Este lançamento não pode ser desfeito';
  end if;
  if exists (select 1 from public.stock_movements where product_id = m.product_id and id > m.id) then
    raise exception 'Só o último lançamento pode ser desfeito. Use a contagem para acertar o saldo.';
  end if;
  if v_stock - m.quantity < v_reserved then
    raise exception 'Parte desta quantidade está reservada. Libere a reserva antes de desfazer.';
  end if;
  insert into public.stock_movements (product_id, type, quantity, note, reference_type, reversal_of)
  values (m.product_id, 'inventory', -m.quantity, 'Lançamento desfeito', 'manual', m.id) returning balance_after into v_stock;
  if m.type = 'purchase_in' then
    if m.average_cost_before is null then
      delete from public.product_costs where product_id = m.product_id;
    else
      update public.product_costs set average_cost = m.average_cost_before, last_cost = m.last_cost_before, updated_at = now() where product_id = m.product_id;
    end if;
  end if;
  return v_stock;
end $$;

create or replace function public.reserve_stock(p_product uuid, p_quantity numeric, p_customer uuid default null, p_note text default null, p_until date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_free numeric;
begin
  if not (public.has_permission('inventory.write') or (public.has_permission('inventory.read') and public.has_permission('orders.write'))) then
    raise exception 'Você não tem permissão para reservar estoque' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Informe a quantidade'; end if;
  select stock_quantity - reserved_quantity into v_free from public.products where id = p_product and active for update;
  if not found then raise exception 'Produto não encontrado ou inativo'; end if;
  if p_quantity > v_free then raise exception 'Só há % disponível para reservar', replace(trim_scale(greatest(v_free, 0))::text, '.', ','); end if;
  insert into public.stock_reservations (product_id, quantity, customer_id, note, until, created_by)
  values (p_product, p_quantity, p_customer, nullif(trim(p_note), ''), p_until, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.release_reservation(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_product uuid;
begin
  if not (public.has_permission('inventory.write') or (public.has_permission('inventory.read') and public.has_permission('orders.write'))) then
    raise exception 'Você não tem permissão para liberar reservas' using errcode = '42501';
  end if;
  select product_id into v_product from public.stock_reservations where id = p_id;
  perform 1 from public.products where id = v_product for update;
  update public.stock_reservations set status = 'released', closed_by = auth.uid(), closed_at = now() where id = p_id and status = 'active';
  if not found then raise exception 'Esta reserva já foi encerrada'; end if;
end $$;

-- -----------------------------------------------------------------------------
-- Posição do estoque. "idle_since": última saída ou, se depois dela o estoque zerou e voltou,
-- a entrada que o repôs. Lançamento desfeito não conta.
-- -----------------------------------------------------------------------------
create view public.v_stock with (security_invoker = true) as
select v.id, v.sku, v.name, v.category_id, v.category_name, v.unit, v.allow_fraction, v.active, v.cover, v.search, v.min_stock,
  v.stock_quantity, v.reserved_quantity, v.available_quantity, v.cost, v.cost_from_purchases,
  round(greatest(v.stock_quantity, 0) * v.cost, 2) as stock_value,
  case when v.available_quantity <= 0 then 'out' when v.available_quantity <= v.min_stock then 'low' else 'ok' end as situation,
  o.last_out_at,
  case when v.stock_quantity > 0 then greatest(o.last_out_at, (
    select min(m.created_at) from public.stock_movements m where m.product_id = v.id and m.id > coalesce(
      (select max(z.id) from public.stock_movements z where z.product_id = v.id and z.balance_after <= 0), 0))) end as idle_since
from public.v_products v
left join lateral (
  select max(m.created_at) as last_out_at from public.stock_movements m
  where m.product_id = v.id and m.type in ('adjustment_out', 'sale_out')
    and not exists (select 1 from public.stock_movements r where r.reversal_of = m.id)
) o on true
where (v.active or v.stock_quantity <> 0) and (select public.has_permission('inventory.read'));
revoke all on public.v_stock from anon, authenticated;
grant select on public.v_stock to authenticated, service_role;

create or replace function public.stock_summary(p_idle_days int default 60)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('products', count(*), 'value', coalesce(sum(stock_value), 0),
    'without_cost', count(*) filter (where stock_quantity > 0 and cost is null),
    'low', count(*) filter (where situation = 'low' and active), 'out', count(*) filter (where situation = 'out' and active),
    'idle', count(*) filter (where idle_since < now() - make_interval(days => p_idle_days)),
    'reserved', count(*) filter (where reserved_quantity > 0))
  from public.v_stock
$$;

revoke execute on function public.register_stock(uuid, text, numeric, numeric, text, text, uuid, uuid), public.undo_stock_movement(bigint),
  public.reserve_stock(uuid, numeric, uuid, text, date), public.release_reservation(uuid), public.stock_summary(int) from public, anon;
grant execute on function public.register_stock(uuid, text, numeric, numeric, text, text, uuid, uuid), public.undo_stock_movement(bigint),
  public.reserve_stock(uuid, numeric, uuid, text, date), public.release_reservation(uuid), public.stock_summary(int) to authenticated, service_role;
