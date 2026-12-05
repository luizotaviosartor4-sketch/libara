-- =============================================================================
-- LIBARA — 0007 SEGURANÇA: GRANTS, VIEWS PÚBLICAS E ROW LEVEL SECURITY
--
-- Princípios:
--   • Visitante (anon) não acessa tabelas, apenas views/tabelas públicas de vitrine.
--   • Cliente acessa somente linhas do próprio cliente (current_customer_id()).
--   • Funcionário acessa conforme permissões (has_permission('modulo.acao')).
--   • Custos, margens e anotações internas ficam em tabelas que clientes não leem.
-- Nas políticas, "(select fn())" faz o Postgres avaliar a função uma vez por consulta.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Grants base
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Notificações: o usuário só pode marcar como lida
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Trilhas imutáveis / tabelas de sistema: sem escrita direta por usuários
revoke insert, update, delete on public.audit_logs, public.order_status_history,
  public.payment_webhook_events, public.notification_deliveries, public.product_costs,
  public.order_item_costs
  from authenticated;
revoke update, delete on public.stock_movements from authenticated;

-- -----------------------------------------------------------------------------
-- Habilita RLS em TODAS as tabelas do schema public
-- (sem FORCE: funções SECURITY DEFINER, de propriedade do dono das tabelas,
--  executam regras de negócio controladas e checam permissões explicitamente)
-- -----------------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Perfis e permissões
-- -----------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (kind = 'staff' and (select public.is_staff()))
  or (select public.has_permission('customers.read'))
  or (select public.has_permission('staff.manage'))
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_update_admin on public.profiles for update to authenticated
  using ((select public.has_permission('staff.manage')))
  with check ((select public.has_permission('staff.manage')));

-- Usuário comum não altera o próprio tipo, papel ou status
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not public.has_permission('staff.manage') and (
       new.kind is distinct from old.kind
    or new.staff_role is distinct from old.staff_role
    or new.is_active is distinct from old.is_active
    or new.email is distinct from old.email
  ) then
    raise exception 'Alteração não permitida' using errcode = '42501';
  end if;
  -- Ninguém rebaixa/desativa o próprio acesso de administrador (evita ficar sem admin)
  if auth.uid() = old.id and old.staff_role = 'admin'
     and (new.staff_role is distinct from old.staff_role or not new.is_active) then
    raise exception 'Você não pode remover seu próprio acesso de administrador' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();
create trigger profiles_audit after update on public.profiles
  for each row when (old.staff_role is distinct from new.staff_role or old.is_active is distinct from new.is_active)
  execute function public.audit_trigger();

create policy permissions_select on public.permissions for select to authenticated using (true);

create policy role_permissions_select on public.role_permissions for select to authenticated
  using ((select public.is_staff()));
create policy role_permissions_write on public.role_permissions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy user_permissions_select on public.user_permissions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('staff.manage')));
create policy user_permissions_write on public.user_permissions for all to authenticated
  using ((select public.has_permission('staff.manage'))) with check ((select public.has_permission('staff.manage')));
create trigger user_permissions_audit after insert or update or delete on public.user_permissions
  for each row execute function public.audit_trigger();
create trigger role_permissions_audit after insert or update or delete on public.role_permissions
  for each row execute function public.audit_trigger();

-- -----------------------------------------------------------------------------
-- Configurações, auditoria e notificações
-- -----------------------------------------------------------------------------
grant select on public.settings to anon;
create policy settings_select on public.settings for select to anon, authenticated
  using (is_public or (select public.is_staff()));
create policy settings_write on public.settings for all to authenticated
  using ((select public.has_permission('settings.write'))) with check ((select public.has_permission('settings.write')));
create trigger settings_audit after insert or update or delete on public.settings
  for each row execute function public.audit_trigger();

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_permission('audit.read')));

create policy notifications_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy notification_deliveries_select on public.notification_deliveries for select to authenticated
  using ((select public.has_permission('settings.write')));

-- -----------------------------------------------------------------------------
-- Clientes
-- -----------------------------------------------------------------------------
create policy customer_tiers_select on public.customer_tiers for select to authenticated using (true);
create policy customer_tiers_write on public.customer_tiers for all to authenticated
  using ((select public.has_permission('pricing.write'))) with check ((select public.has_permission('pricing.write')));

create policy customers_select on public.customers for select to authenticated using (
  id = (select public.current_customer_id()) or (select public.has_permission('customers.read'))
);
create policy customers_update_self on public.customers for update to authenticated
  using (id = (select public.current_customer_id())) with check (id = (select public.current_customer_id()));
create policy customers_staff_insert on public.customers for insert to authenticated
  with check ((select public.has_permission('customers.write')));
create policy customers_staff_update on public.customers for update to authenticated
  using ((select public.has_permission('customers.write'))) with check ((select public.has_permission('customers.write')));
create policy customers_admin_delete on public.customers for delete to authenticated
  using ((select public.is_admin()));

create policy customer_notes_staff on public.customer_notes for select to authenticated
  using ((select public.has_permission('customers.read')));
create policy customer_notes_insert on public.customer_notes for insert to authenticated
  with check ((select public.has_permission('customers.write')) and created_by = (select auth.uid()));

create policy customer_users_select on public.customer_users for select to authenticated using (
  user_id = (select auth.uid())
  or customer_id = (select public.current_customer_id())
  or (select public.has_permission('customers.read'))
);
create policy customer_users_write on public.customer_users for all to authenticated
  using ((select public.has_permission('customers.write'))) with check ((select public.has_permission('customers.write')));

create policy customer_addresses_own on public.customer_addresses for all to authenticated
  using (customer_id = (select public.current_customer_id()))
  with check (customer_id = (select public.current_customer_id()));
create policy customer_addresses_staff_read on public.customer_addresses for select to authenticated
  using ((select public.has_permission('customers.read')));
create policy customer_addresses_staff_write on public.customer_addresses for all to authenticated
  using ((select public.has_permission('customers.write'))) with check ((select public.has_permission('customers.write')));

-- -----------------------------------------------------------------------------
-- Catálogo
-- -----------------------------------------------------------------------------
grant select on public.categories, public.brands, public.product_images to anon;

create policy categories_public on public.categories for select to anon, authenticated
  using (active or (select public.has_permission('products.read')));
create policy categories_write on public.categories for all to authenticated
  using ((select public.has_permission('products.write'))) with check ((select public.has_permission('products.write')));

create policy brands_public on public.brands for select to anon, authenticated
  using (active or (select public.has_permission('products.read')));
create policy brands_write on public.brands for all to authenticated
  using ((select public.has_permission('products.write'))) with check ((select public.has_permission('products.write')));

-- Produtos (com preço de tabela): clientes aprovados e equipe. Visitantes usam v_catalog.
create policy products_customer on public.products for select to authenticated
  using (active and (select public.current_customer_is_approved()));
create policy products_staff on public.products for select to authenticated
  using ((select public.has_permission('products.read')));
create policy products_insert on public.products for insert to authenticated
  with check ((select public.has_permission('products.write')));
create policy products_update on public.products for update to authenticated
  using ((select public.has_permission('products.write'))) with check ((select public.has_permission('products.write')));
create policy products_delete on public.products for delete to authenticated
  using ((select public.is_admin()));

create policy product_costs_select on public.product_costs for select to authenticated using (
  (select public.has_permission('inventory.read')) or (select public.has_permission('finance.read'))
  or (select public.has_permission('pricing.write'))
);

create policy product_images_public on public.product_images for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and p.active)
  or (select public.has_permission('products.read'))
);
create policy product_images_write on public.product_images for all to authenticated
  using ((select public.has_permission('products.write'))) with check ((select public.has_permission('products.write')));

create policy favorites_own on public.favorites for all to authenticated
  using (customer_id = (select public.current_customer_id()))
  with check (customer_id = (select public.current_customer_id()));

-- Configuração pública (somente chaves marcadas is_public)
create or replace function public.public_setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.settings where key = p_key and is_public
$$;

create or replace function public.my_min_order_amount()
returns numeric language sql stable security definer set search_path = public as $$
  select public.min_order_amount_for(public.current_customer_id())
$$;

-- Vitrine pública: sem custo; preço só se a configuração permitir; disponibilidade por faixa.
create or replace view public.v_catalog
with (security_barrier = true) as
select
  p.id, p.sku::text as sku, p.name, p.slug, p.short_description, p.description,
  p.category_id, c.name as category_name, c.slug as category_slug,
  p.brand_id, b.name as brand_name, b.slug as brand_slug,
  p.specs, p.unit, p.min_order_qty, p.order_multiple, p.is_featured, p.launched_at,
  case when coalesce((public.public_setting('show_prices_public') #>> '{}')::boolean, false)
       then p.base_price end as public_price,
  case when coalesce((public.public_setting('show_prices_public') #>> '{}')::boolean, false)
       then p.suggested_retail_price end as public_suggested_retail_price,
  case
    when p.stock_quantity - p.reserved_quantity <= 0 then 'out_of_stock'
    when p.stock_quantity - p.reserved_quantity <= p.min_stock then 'low_stock'
    else 'in_stock'
  end as availability,
  (select pi.storage_path from public.product_images pi
     where pi.product_id = p.id order by pi.sort_order limit 1) as cover_image,
  p.search, p.created_at
from public.products p
left join public.categories c on c.id = p.category_id
left join public.brands b on b.id = p.brand_id
where p.active;
grant select on public.v_catalog to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Preços
-- -----------------------------------------------------------------------------
create policy price_lists_select on public.price_lists for select to authenticated using (
  (select public.has_permission('pricing.write')) or (select public.has_permission('customers.read'))
);
create policy price_lists_write on public.price_lists for all to authenticated
  using ((select public.has_permission('pricing.write'))) with check ((select public.has_permission('pricing.write')));
create policy price_list_items_select on public.price_list_items for select to authenticated using (
  (select public.has_permission('pricing.write')) or (select public.has_permission('customers.read'))
);
create policy price_list_items_write on public.price_list_items for all to authenticated
  using ((select public.has_permission('pricing.write'))) with check ((select public.has_permission('pricing.write')));

-- Cliente aprovado vê as regras ativas que se aplicam a ele (para exibir ofertas/condições).
create policy discount_rules_customer on public.discount_rules for select to authenticated using (
  active and (select public.current_customer_is_approved()) and (
    target = 'all'
    or (target = 'customer' and customer_id = (select public.current_customer_id()))
    or (target = 'tier' and tier_id = (select c.tier_id from public.customers c where c.id = (select public.current_customer_id())))
  )
);
create policy discount_rules_staff on public.discount_rules for select to authenticated using (
  (select public.has_permission('pricing.write')) or (select public.has_permission('customers.read'))
);
create policy discount_rules_write on public.discount_rules for all to authenticated
  using ((select public.has_permission('pricing.write'))) with check ((select public.has_permission('pricing.write')));

create policy quantity_breaks_select on public.quantity_breaks for select to authenticated
  using (active or (select public.has_permission('pricing.write')));
create policy quantity_breaks_write on public.quantity_breaks for all to authenticated
  using ((select public.has_permission('pricing.write'))) with check ((select public.has_permission('pricing.write')));

-- -----------------------------------------------------------------------------
-- Carrinho e pedidos
-- -----------------------------------------------------------------------------
create policy carts_own on public.carts for all to authenticated
  using (customer_id = (select public.current_customer_id()))
  with check (customer_id = (select public.current_customer_id()) and (select public.current_customer_is_approved()));
create policy cart_items_own on public.cart_items for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.customer_id = (select public.current_customer_id())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.customer_id = (select public.current_customer_id()))
              and (select public.current_customer_is_approved()));

-- Pedidos são criados apenas pela função place_order (Etapa 3); sem INSERT direto.
create policy orders_select on public.orders for select to authenticated using (
  customer_id = (select public.current_customer_id()) or (select public.has_permission('orders.read'))
);
create policy orders_update on public.orders for update to authenticated
  using ((select public.has_permission('orders.write'))) with check ((select public.has_permission('orders.write')));

create policy order_items_select on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id
          and (o.customer_id = (select public.current_customer_id()) or (select public.has_permission('orders.read'))))
);
create policy order_item_costs_select on public.order_item_costs for select to authenticated using (
  (select public.has_permission('finance.read')) or (select public.has_permission('reports.view'))
);
create policy order_notes_select on public.order_notes for select to authenticated
  using ((select public.has_permission('orders.read')));
create policy order_notes_insert on public.order_notes for insert to authenticated
  with check ((select public.has_permission('orders.write')) and created_by = (select auth.uid()));

create policy order_status_transitions_select on public.order_status_transitions for select to authenticated using (true);
create policy order_status_history_select on public.order_status_history for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id
          and (o.customer_id = (select public.current_customer_id()) or (select public.has_permission('orders.read'))))
);

create policy payments_select on public.payments for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id
          and (o.customer_id = (select public.current_customer_id()) or (select public.has_permission('orders.read'))))
  or (select public.has_permission('finance.read'))
);
-- payments e payment_webhook_events: escrita somente pelo servidor (service role).
revoke insert, update, delete on public.payments from authenticated;

-- -----------------------------------------------------------------------------
-- Estoque
-- -----------------------------------------------------------------------------
create policy stock_movements_select on public.stock_movements for select to authenticated
  using ((select public.has_permission('inventory.read')));
-- Lançamentos manuais. Saída por venda e estorno vêm das funções de pedido.
create policy stock_movements_insert on public.stock_movements for insert to authenticated
  with check ((select public.has_permission('inventory.write'))
              and type in ('purchase_in','return_in','adjustment_in','adjustment_out','inventory'));

create policy inventory_counts_select on public.inventory_counts for select to authenticated
  using ((select public.has_permission('inventory.read')));
create policy inventory_counts_write on public.inventory_counts for all to authenticated
  using ((select public.has_permission('inventory.write'))) with check ((select public.has_permission('inventory.write')));
create policy inventory_count_items_select on public.inventory_count_items for select to authenticated
  using ((select public.has_permission('inventory.read')));
create policy inventory_count_items_write on public.inventory_count_items for all to authenticated
  using ((select public.has_permission('inventory.write'))) with check ((select public.has_permission('inventory.write')));

-- -----------------------------------------------------------------------------
-- Fornecedores e compras
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['suppliers','supplier_products','supplier_evaluations','purchase_orders','purchase_order_items'] loop
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using ((select public.has_permission(''suppliers.read'')))', t);
    execute format('create policy %1$s_write on public.%1$I for all to authenticated using ((select public.has_permission(''suppliers.write''))) with check ((select public.has_permission(''suppliers.write'')))', t);
  end loop;

  -- Financeiro
  foreach t in array array['finance_categories','bank_accounts','receivables','payables','cash_transactions'] loop
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using ((select public.has_permission(''finance.read'')))', t);
    execute format('create policy %1$s_write on public.%1$I for all to authenticated using ((select public.has_permission(''finance.write''))) with check ((select public.has_permission(''finance.write'')))', t);
  end loop;

  -- CRM
  foreach t in array array['leads','opportunities','crm_activities','proposals','proposal_items'] loop
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using ((select public.has_permission(''crm.read'')))', t);
    execute format('create policy %1$s_write on public.%1$I for all to authenticated using ((select public.has_permission(''crm.write''))) with check ((select public.has_permission(''crm.write'')))', t);
  end loop;
end $$;

-- Cliente vê seus próprios títulos a receber (boletos/faturas)
create policy receivables_customer on public.receivables for select to authenticated
  using (customer_id = (select public.current_customer_id()));

create policy pipeline_stages_select on public.pipeline_stages for select to authenticated
  using ((select public.has_permission('crm.read')));
create policy pipeline_stages_write on public.pipeline_stages for all to authenticated
  using ((select public.has_permission('settings.write'))) with check ((select public.has_permission('settings.write')));

create policy sales_goals_select on public.sales_goals for select to authenticated
  using ((select public.has_permission('crm.read')));
create policy sales_goals_write on public.sales_goals for all to authenticated
  using ((select public.has_permission('crm.manage_goals'))) with check ((select public.has_permission('crm.manage_goals')));

-- -----------------------------------------------------------------------------
-- Execução de funções
-- O Postgres concede EXECUTE a PUBLIC por padrão: revogamos tudo e liberamos
-- explicitamente apenas o necessário. Funções de trigger não exigem EXECUTE.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- Usadas pelas políticas RLS e pela vitrine (anon também precisa)
grant execute on function
  public.is_staff(), public.is_admin(), public.has_permission(text),
  public.current_customer_id(), public.current_customer_is_approved(),
  public.public_setting(text), public.f_unaccent(text), public.slugify(text),
  public.normalize_document(text), public.is_valid_cpf(text), public.is_valid_cnpj(text),
  public.category_ancestors(uuid)
to anon, authenticated;

-- Somente usuários autenticados (cada função checa permissão internamente)
grant execute on function
  public.my_permissions(), public.my_price(uuid, int), public.my_prices(uuid[]),
  public.quote_for_customer(uuid, uuid, int), public.my_min_order_amount(),
  public.set_customer_status(uuid, public.customer_status, text, uuid),
  public.log_action(text, text, text, jsonb)
to authenticated;

-- O servidor (service_role) usa tudo
grant execute on all functions in schema public to service_role;
