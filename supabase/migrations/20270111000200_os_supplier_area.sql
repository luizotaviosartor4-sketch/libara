-- =============================================================================
-- LIBARA OS — Área do fornecedor: ele acompanha os lotes dele e oferece mais mercadoria.
-- O fornecedor não lê nenhuma tabela de lote ou pedido: só as funções daqui, que devolvem
-- o que é dele. Nunca saem: quem comprou, o preço da loja, o custo, a nota e os textos da equipe.
-- =============================================================================
alter table public.profiles drop constraint profiles_staff_role_chk;
alter table public.profiles add constraint profiles_staff_role_chk check ((kind = 'staff') = (staff_role is not null));

create table public.supplier_users (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  user_id     uuid not null unique references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (supplier_id, user_id)
);
alter table public.supplier_users enable row level security;
revoke all on public.supplier_users from anon, authenticated;
grant select, insert, delete on public.supplier_users to authenticated;
grant all on public.supplier_users to service_role;
create policy supplier_users_select on public.supplier_users for select to authenticated using (user_id = (select auth.uid()) or (select public.has_permission('suppliers.read')));
create policy supplier_users_insert on public.supplier_users for insert to authenticated with check ((select public.has_permission('suppliers.write')));
create policy supplier_users_delete on public.supplier_users for delete to authenticated using ((select public.has_permission('suppliers.write')));
create policy profiles_select_supplier on public.profiles for select to authenticated using (kind = 'supplier' and (select public.has_permission('suppliers.read')));

-- Só login de fornecedor entra aqui: lojista e equipe continuam cada um no seu lugar.
create function public.supplier_users_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = new.user_id and kind = 'supplier') then raise exception 'Este login não é de fornecedor'; end if;
  return new;
end $$;
create trigger supplier_users_guard before insert or update on public.supplier_users for each row execute function public.supplier_users_guard();

-- O login nasce pela service role, com o fornecedor no app_metadata (que a pessoa não consegue mudar).
create function public.handle_supplier_invite() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  insert into public.profiles (id, kind, full_name, email, phone) values (new.id, 'supplier', coalesce(m ->> 'contact_name', ''), new.email, m ->> 'phone');
  insert into public.supplier_users (supplier_id, user_id) values ((new.raw_app_meta_data ->> 'invite_supplier_id')::uuid, new.id);
  return new;
end $$;
create trigger on_auth_supplier_created after insert on auth.users for each row
  when (new.raw_app_meta_data ->> 'invite_supplier_id' is not null) execute function public.handle_supplier_invite();
create trigger on_auth_supplier_granted after update of raw_app_meta_data on auth.users for each row
  when (new.raw_app_meta_data ->> 'invite_supplier_id' is not null and old.raw_app_meta_data is distinct from new.raw_app_meta_data) execute function public.handle_supplier_invite();

-- Fornecedor de quem está usando. Login retirado, desativado ou fornecedor inativo: nulo, e nada abre.
create function public.current_supplier_id() returns uuid language sql stable security definer set search_path = public as $$
  select u.supplier_id from public.supplier_users u join public.profiles p on p.id = u.user_id join public.suppliers s on s.id = u.supplier_id
  where u.user_id = auth.uid() and p.kind = 'supplier' and p.is_active and s.active
$$;

-- -----------------------------------------------------------------------------
-- O que o fornecedor vê
-- -----------------------------------------------------------------------------
-- Situação do lote nas palavras dele.
create function public.supplier_stage(l public.lots) returns text language sql stable set search_path = public as $$
  select case l.status when 'draft' then 'review' when 'rejected' then 'fix'
    when 'published' then case when cardinality(public.lot_blockers(l)) > 0 then 'paused' else 'selling' end else l.status end
$$;

-- Interna. Quantidades: sobra + em conversa + separar = o que está com ele; vendido conta a partir da venda confirmada.
create function public.supplier_lot_json(l public.lots) returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select id, stock_quantity, reserved_quantity from public.products where lot_id = l.id),
  i as (
    select coalesce(sum(x.quantity) filter (where o.status = 'pending'), 0) as hold,
      coalesce(sum(x.quantity) filter (where o.status in ('confirmed', 'picking')), 0) as prepare,
      coalesce(sum(x.quantity) filter (where o.status in ('confirmed', 'picking', 'ready', 'shipped', 'delivered')), 0) as sold,
      coalesce(sum(x.quantity) filter (where o.status in ('pending', 'confirmed', 'picking', 'ready')), 0) as here
    from public.order_items x join public.orders o on o.id = x.order_id where x.product_id in (select id from p)
  )
  select jsonb_build_object('id', l.id, 'title', l.title, 'unit', l.unit, 'stage', public.supplier_stage(l), 'price', l.asking_price, 'at', l.created_at,
    'left', case when l.status = 'sold' then 0 else greatest(coalesce(l.quantity, 0) - i.here, 0) end,
    'hold', i.hold, 'prepare', i.prepare,
    -- Vendido fora da loja: o lote inteiro saiu de uma vez.
    'sold', case when l.status = 'sold' and i.sold = 0 then coalesce(l.quantity, 0) else i.sold end,
    'missing', case when l.status in ('draft', 'review', 'rejected') then to_jsonb(public.lot_missing(l)) else '[]' end,
    'cover', (select f.storage_path from public.lot_files f where f.lot_id = l.id and f.kind = 'photo' order by f.created_at, f.id limit 1))
  from i
$$;

create function public.my_supplier() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'name', coalesce(nullif(trade_name, ''), legal_name), 'legal_name', legal_name, 'document', document, 'contact', contact_name,
    'phone', phone, 'whatsapp', whatsapp, 'email', email, 'city', city, 'state', state)
  from public.suppliers where id = public.current_supplier_id()
$$;

create function public.supplier_lots() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.supplier_lot_json(l) order by l.created_at desc), '[]') from (
    select * from public.lots where supplier_id = public.current_supplier_id() order by created_at desc limit 200) l
$$;

create function public.supplier_lot(p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select public.supplier_lot_json(l) || jsonb_build_object('description', l.description, 'category', (select name from public.categories where id = l.category_id),
    'condition', l.condition, 'place', nullif(concat_ws('/', nullif(trim(l.city), ''), l.state), ''), 'until', l.available_until, 'rule', public.resale_text(l), 'editable', l.status in ('draft', 'review', 'rejected'),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'path', f.storage_path, 'mine', f.created_by = auth.uid()) order by f.created_at, f.id), '[]') from public.lot_files f where f.lot_id = l.id and f.kind = 'photo'),
    -- Só número do pedido, dia, quantidade e andamento. Quem comprou fica com a LIBARA.
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('number', s.number, 'at', s.confirmed_at, 'quantity', s.quantity, 'step', s.step) order by s.confirmed_at desc), '[]') from (
      select o.number, o.confirmed_at, sum(x.quantity) as quantity, case o.status when 'picking' then 'confirmed' else o.status::text end as step
      from public.order_items x join public.orders o on o.id = x.order_id join public.products p on p.id = x.product_id
      where p.lot_id = l.id and o.status in ('confirmed', 'picking', 'ready', 'shipped', 'delivered') group by o.id order by o.confirmed_at desc limit 100) s))
  from public.lots l where l.id = p_id and l.supplier_id = public.current_supplier_id()
$$;

-- -----------------------------------------------------------------------------
-- Oferecer mercadoria: entra como rascunho, para a equipe conferir. Nada vai para a loja sozinho.
-- -----------------------------------------------------------------------------
create function public.supplier_offer_lot(p_data jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare v_supplier uuid := public.current_supplier_id(); s public.suppliers; r public.lots; v_id uuid; v_title text := public.public_text(p_data, 'title', 200); v_rule text := public.public_text(p_data, 'resale_note', 300);
begin
  if v_supplier is null then raise exception 'Seu acesso não está ativo. Fale com a LIBARA' using errcode = '42501'; end if;
  if p_data ->> 'authorized' is distinct from 'true' then raise exception 'Autorize a LIBARA a oferecer esta mercadoria'; end if;
  select * into s from public.suppliers where id = v_supplier for update;  -- um envio por vez
  if (select count(*) from public.lots l join public.lot_events e on e.lot_id = l.id and e.kind = 'created' where l.supplier_id = v_supplier and e.created_by = auth.uid() and l.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Você já enviou 20 mercadorias hoje. Amanhã pode enviar mais';
  end if;
  r := jsonb_populate_record(null::public.lots, jsonb_build_object('quantity', p_data -> 'quantity', 'asking_price', p_data -> 'asking_price', 'category_id', p_data -> 'category_id', 'available_until', p_data -> 'available_until'));
  if length(coalesce(v_title, '')) < 2 then raise exception 'Diga o que é a mercadoria'; end if;
  if coalesce(r.quantity, 0) <= 0 then raise exception 'Informe a quantidade'; end if;
  if coalesce(r.asking_price, 0) <= 0 then raise exception 'Informe quanto quer receber'; end if;
  if r.available_until < public.today_br() then raise exception 'A data precisa ser de hoje em diante'; end if;
  if r.category_id is not null and not exists (select 1 from public.categories where id = r.category_id and active) then raise exception 'Escolha outra categoria'; end if;
  -- created_by fica vazio: os avisos de aprovação e os motivos escritos pela equipe não vão para o fornecedor.
  insert into public.lots (supplier_id, title, category_id, description, quantity, unit, asking_price, condition, available_until, city, state, evidence, notes, created_by)
  values (v_supplier, v_title, r.category_id, public.public_text(p_data, 'description', 4000), r.quantity, coalesce(public.public_text(p_data, 'unit', 10), 'un'), r.asking_price, public.public_text(p_data, 'condition', 20),
    r.available_until, s.city, s.state, 'possible', case when v_rule is not null then 'Onde não pode ser vendido, segundo o fornecedor: ' || v_rule end, null)
  returning id into v_id;
  insert into public.lot_events (lot_id, kind, status, note, created_by) values (v_id, 'created', 'draft', 'Enviado pelo fornecedor no app. Ele autorizou oferecer a lojistas a partir do preço pedido.', auth.uid());
  insert into public.notifications (user_id, type, title, body, link)
  select id, 'lot.offered', 'Mercadoria nova de fornecedor: ' || v_title, coalesce(nullif(s.trade_name, ''), s.legal_name), '/admin/lotes/' || v_id from public.profiles
  where kind = 'staff' and is_active and public.has_permission_for(id, 'lots.write');
  return v_id;
end $$;

-- Lote enviado pelo fornecedor não tem "quem cadastrou" na equipe: sem destinatário, não há aviso (antes dava erro).
create or replace function public.notify_user(p_user uuid, p_type text, p_title text, p_body text default null, p_link text default null, p_data jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, type, title, body, link, data) values (p_user, p_type, p_title, p_body, p_link, p_data);
end $$;

-- -----------------------------------------------------------------------------
-- Fotos: vê as dos lotes dele; envia e remove as próprias enquanto o lote não foi aprovado. Documento é só da equipe.
-- -----------------------------------------------------------------------------
create function public.supplier_sees_photo(p_path text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lot_files f join public.lots l on l.id = f.lot_id where f.storage_path = p_path and f.kind = 'photo' and l.supplier_id = public.current_supplier_id())
$$;
create function public.supplier_can_edit_photos(p_lot text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lots where id::text = p_lot and supplier_id = public.current_supplier_id() and status in ('draft', 'review', 'rejected'))
$$;
-- Até 8 fotos por lote; os arquivos têm folga para tentativas que falharam no meio.
create function public.supplier_photo_room(p_lot text) returns boolean language sql stable security definer set search_path = public as $$
  select public.supplier_can_edit_photos(p_lot) and (select count(*) from public.lot_files where lot_id::text = p_lot and kind = 'photo') < 8
    and (select count(*) from storage.objects where bucket_id = 'lots' and name like p_lot || '/%') < 24
$$;
create policy lot_files_supplier_select on public.lot_files for select to authenticated using (kind = 'photo' and public.supplier_sees_photo(storage_path));
create policy lot_files_supplier_insert on public.lot_files for insert to authenticated
  with check (kind = 'photo' and created_by = (select auth.uid()) and storage_path ~ '\.jpg$' and public.supplier_photo_room(lot_id::text));
create policy lot_files_supplier_delete on public.lot_files for delete to authenticated using (kind = 'photo' and created_by = (select auth.uid()) and public.supplier_can_edit_photos(lot_id::text));
create policy "lots: fornecedor vê as fotos dele" on storage.objects for select to authenticated using (bucket_id = 'lots' and (public.supplier_sees_photo(name) or (owner_id = (select auth.uid())::text and public.supplier_can_edit_photos((storage.foldername(name))[1]))));
create policy "lots: fornecedor envia foto" on storage.objects for insert to authenticated with check (bucket_id = 'lots' and name ~ '\.jpg$' and public.supplier_photo_room((storage.foldername(name))[1]));
create policy "lots: fornecedor remove a própria foto" on storage.objects for delete to authenticated using (bucket_id = 'lots' and owner_id = (select auth.uid())::text and public.supplier_can_edit_photos((storage.foldername(name))[1]));

do $$
declare f text;
begin
  foreach f in array array['supplier_users_guard()', 'handle_supplier_invite()', 'supplier_stage(public.lots)', 'supplier_lot_json(public.lots)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['current_supplier_id()', 'my_supplier()', 'supplier_lots()', 'supplier_lot(uuid)', 'supplier_offer_lot(jsonb)', 'supplier_sees_photo(text)', 'supplier_can_edit_photos(text)', 'supplier_photo_room(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
