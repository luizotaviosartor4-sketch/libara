-- =============================================================================
-- LIBARA — 0005 CARRINHO, PEDIDOS, PAGAMENTOS E ESTOQUE
-- As funções de fechamento de pedido (place_order) entram na Etapa 3;
-- aqui ficam as estruturas e as garantias de integridade do estoque.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Carrinho (persistido no banco: o lojista monta em um aparelho e fecha em outro)
-- -----------------------------------------------------------------------------
create table public.carts (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references public.customers (id) on delete cascade,
  updated_at  timestamptz not null default now()
);

create table public.cart_items (
  cart_id    uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity   int not null check (quantity > 0),
  added_at   timestamptz not null default now(),
  primary key (cart_id, product_id)
);

-- -----------------------------------------------------------------------------
-- Pedidos
-- -----------------------------------------------------------------------------
create type public.order_status as enum (
  'awaiting_payment',   -- Aguardando pagamento
  'payment_approved',   -- Pagamento aprovado
  'picking',            -- Em separação
  'preparing_shipment', -- Preparando envio
  'shipped',            -- Enviado
  'delivered',          -- Entregue
  'cancelled'           -- Cancelado
);
create type public.payment_method as enum ('pix', 'credit_card', 'boleto', 'bank_transfer');
create type public.payment_status as enum ('pending', 'authorized', 'paid', 'failed', 'refunded', 'cancelled', 'expired');

create sequence public.order_number_seq;

create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  number            text not null unique default (
                      'LB' || to_char(now() at time zone 'America/Sao_Paulo', 'YYMM') || '-' ||
                      lpad(nextval('public.order_number_seq')::text, 6, '0')),
  customer_id       uuid not null references public.customers (id),
  placed_by         uuid references public.profiles (id),
  seller_id         uuid references public.profiles (id),
  status            public.order_status not null default 'awaiting_payment',
  payment_method    public.payment_method not null,
  subtotal          numeric(14,2) not null check (subtotal >= 0),         -- soma a preço de lista
  discount_total    numeric(14,2) not null default 0 check (discount_total >= 0),
  shipping_total    numeric(14,2) not null default 0 check (shipping_total >= 0),
  total             numeric(14,2) not null check (total >= 0),
  shipping_address  jsonb not null,  -- cópia do endereço no momento do pedido
  shipping_method   text,
  carrier           text,
  tracking_code     text,
  customer_notes    text,
  cancel_reason     text,
  paid_at           timestamptz,
  shipped_at        timestamptz,
  delivered_at      timestamptz,
  cancelled_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (total = subtotal - discount_total + shipping_total)
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_created_idx on public.orders (created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders (id) on delete cascade,
  product_id        uuid not null references public.products (id),
  sku               text not null,      -- cópias no momento da compra
  product_name      text not null,
  quantity          int not null check (quantity > 0),
  unit_list_price   numeric(12,2) not null,
  unit_price        numeric(12,2) not null,
  discount_percent  numeric(7,4) not null default 0,
  line_total        numeric(14,2) not null,
  applied_rule      text
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

-- Custos e observações internas em tabelas separadas: o cliente lê o próprio
-- pedido, mas nunca pode ver custo/margem nem anotações da equipe.
create table public.order_item_costs (
  order_item_id uuid primary key references public.order_items (id) on delete cascade,
  unit_cost     numeric(12,4) not null  -- custo médio no momento da venda (margem bruta)
);

create table public.order_notes (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  note       text not null,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index order_notes_order_idx on public.order_notes (order_id, created_at desc);

-- Transições de status permitidas
create table public.order_status_transitions (
  from_status public.order_status not null,
  to_status   public.order_status not null,
  primary key (from_status, to_status)
);
insert into public.order_status_transitions values
  ('awaiting_payment',   'payment_approved'),
  ('awaiting_payment',   'cancelled'),
  ('payment_approved',   'picking'),
  ('payment_approved',   'cancelled'),
  ('picking',            'preparing_shipment'),
  ('picking',            'cancelled'),
  ('preparing_shipment', 'shipped'),
  ('preparing_shipment', 'cancelled'),
  ('shipped',            'delivered');

create table public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status   public.order_status not null,
  changed_by  uuid,
  note        text,
  created_at  timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);
create trigger order_status_history_immutable before update or delete on public.order_status_history
  for each row execute function public.forbid_mutation();

create or replace function public.orders_status_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by)
    values (new.id, null, new.status, auth.uid());
    return new;
  end if;
  if new.status is distinct from old.status then
    if not exists (select 1 from public.order_status_transitions
                   where from_status = old.status and to_status = new.status) then
      raise exception 'Transição de status inválida: % → %', old.status, new.status;
    end if;
    case new.status
      when 'payment_approved' then new.paid_at := coalesce(new.paid_at, now());
      when 'shipped'          then new.shipped_at := coalesce(new.shipped_at, now());
      when 'delivered'        then new.delivered_at := coalesce(new.delivered_at, now());
      when 'cancelled'        then new.cancelled_at := coalesce(new.cancelled_at, now());
      else null;
    end case;
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(),
            case when new.status = 'cancelled' then new.cancel_reason end);
  end if;
  return new;
end $$;
create trigger orders_status_guard_ins after insert on public.orders
  for each row execute function public.orders_status_guard();
create trigger orders_status_guard_upd before update on public.orders
  for each row execute function public.orders_status_guard();

-- -----------------------------------------------------------------------------
-- Pagamentos (registro de cobranças nos gateways — sem simulação)
-- -----------------------------------------------------------------------------
create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  method          public.payment_method not null,
  provider        text,                -- ex.: mercadopago, pagarme, asaas, manual
  provider_ref    text,                -- id da cobrança no gateway
  status          public.payment_status not null default 'pending',
  amount          numeric(14,2) not null check (amount > 0),
  installments    int not null default 1 check (installments between 1 and 24),
  pix_qr_code     text,
  pix_copy_paste  text,
  boleto_url      text,
  boleto_barcode  text,
  expires_at      timestamptz,
  paid_at         timestamptz,
  raw_response    jsonb,              -- última resposta do gateway (auditoria)
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index payments_order_idx on public.payments (order_id);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
create trigger payments_audit after insert or update on public.payments
  for each row execute function public.audit_trigger();

-- Eventos de webhook recebidos (idempotência)
create table public.payment_webhook_events (
  id          uuid primary key default gen_random_uuid(),
  provider    text not null,
  event_id    text not null,
  payload     jsonb not null,
  processed_at timestamptz,
  error       text,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- -----------------------------------------------------------------------------
-- Estoque: toda movimentação registrada, saldo atualizado atomicamente
-- -----------------------------------------------------------------------------
create type public.stock_movement_type as enum (
  'purchase_in',     -- entrada de mercadoria (compra)
  'return_in',       -- devolução de cliente
  'adjustment_in',   -- ajuste positivo
  'adjustment_out',  -- ajuste negativo (perda, avaria)
  'sale_out',        -- saída por venda
  'cancel_in',       -- estorno de venda cancelada
  'inventory'        -- acerto de inventário (quantity = diferença)
);

create table public.stock_movements (
  id              bigint generated always as identity primary key,
  product_id      uuid not null references public.products (id),
  type            public.stock_movement_type not null,
  quantity        int not null check (quantity <> 0),  -- positivo = entrada; negativo = saída
  unit_cost       numeric(12,4) check (unit_cost >= 0), -- obrigatório em purchase_in
  balance_after   int not null default 0,
  reference_type  text,  -- order / purchase_order / inventory_count / manual
  reference_id    text,
  note            text,
  created_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now(),
  check (
    (type in ('purchase_in','return_in','adjustment_in','cancel_in') and quantity > 0) or
    (type in ('adjustment_out','sale_out') and quantity < 0) or
    (type = 'inventory')
  ),
  check (type <> 'purchase_in' or unit_cost is not null)
);
create index stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
create index stock_movements_created_idx on public.stock_movements (created_at desc);
create index stock_movements_ref_idx on public.stock_movements (reference_type, reference_id);
create trigger stock_movements_immutable before update or delete on public.stock_movements
  for each row execute function public.forbid_mutation();

create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_prod   public.products;
  v_cost   public.product_costs;
  v_new    int;
  v_allow_negative boolean := coalesce((public.setting('allow_negative_stock') #>> '{}')::boolean, false);
begin
  select * into v_prod from public.products where id = new.product_id for update;
  if not found then raise exception 'Produto inexistente'; end if;

  v_new := v_prod.stock_quantity + new.quantity;
  if v_new < 0 and not v_allow_negative then
    raise exception 'Estoque insuficiente para % (saldo %, movimento %)', v_prod.sku, v_prod.stock_quantity, new.quantity
      using errcode = 'P0001';
  end if;

  -- Custo médio ponderado em entradas de compra
  if new.type = 'purchase_in' then
    select * into v_cost from public.product_costs where product_id = new.product_id for update;
    if not found then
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
  new.created_by := coalesce(new.created_by, auth.uid());

  -- Alerta de estoque baixo ao cruzar o mínimo
  if v_prod.stock_quantity > v_prod.min_stock and v_new <= v_prod.min_stock then
    perform public.notify_staff('inventory.read', 'stock.low', 'Estoque baixo: ' || v_prod.name,
      'SKU ' || v_prod.sku::text || ' — saldo ' || v_new || ' (mínimo ' || v_prod.min_stock || ')',
      '/admin/estoque/' || v_prod.id::text);
  end if;
  return new;
end $$;
create trigger stock_movements_apply before insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- Inventário (contagem física)
create type public.inventory_status as enum ('open', 'closed', 'cancelled');

create table public.inventory_counts (
  id          uuid primary key default gen_random_uuid(),
  description text not null,
  status      public.inventory_status not null default 'open',
  started_by  uuid references public.profiles (id),
  closed_by   uuid references public.profiles (id),
  started_at  timestamptz not null default now(),
  closed_at   timestamptz
);

create table public.inventory_count_items (
  inventory_id uuid not null references public.inventory_counts (id) on delete cascade,
  product_id   uuid not null references public.products (id),
  expected_qty int not null,        -- saldo no sistema ao incluir o item
  counted_qty  int check (counted_qty >= 0),
  counted_by   uuid references public.profiles (id),
  counted_at   timestamptz,
  primary key (inventory_id, product_id)
);
