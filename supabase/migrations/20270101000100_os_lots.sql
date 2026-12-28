-- =============================================================================
-- LIBARA OS — LOTES (Libara Intelligence, parte 1)
-- Lote = mercadoria que um fornecedor quer vender (excedente, descontinuada, baixo giro).
-- Não é estoque da LIBARA: nada aqui mexe em products ou stock_movements.
-- Fluxo: rascunho → em análise → aprovado/devolvido → publicado → reservado → vendido/encerrado.
-- Simulações guardam as premissas, o resultado e a versão das fórmulas (src/lib/pricing/calc.ts).
-- =============================================================================
insert into public.permissions (code, module, description) values
  ('lots.read', 'lots', 'Ver lotes de fornecedores e usar a calculadora'),
  ('lots.write', 'lots', 'Cadastrar e publicar lotes de fornecedores'),
  ('lots.approve', 'lots', 'Analisar lotes: aprovar ou devolver para correção');
insert into public.role_permissions (role, permission_code)
  select r::public.staff_role, 'lots.read' from unnest(array['manager', 'coo', 'cco', 'sales', 'sdr', 'closer', 'inventory']) r
  union all select r::public.staff_role, 'lots.write' from unnest(array['manager', 'coo', 'cco']) r
  union all select r::public.staff_role, 'lots.approve' from unnest(array['manager', 'coo']) r;

create sequence public.lot_number_seq;
revoke all on sequence public.lot_number_seq from public, anon, authenticated;

create table public.lots (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique default 'LT-' || lpad(nextval('public.lot_number_seq')::text, 4, '0'),
  supplier_id     uuid not null references public.suppliers (id),
  title           text not null check (length(trim(title)) between 2 and 200),
  category_id     uuid references public.categories (id),
  description     text,
  brand           text,
  sku             text,
  gtin            text,
  batch_code      text,
  quantity        numeric(14,3) check (quantity >= 0),
  unit            text not null default 'un',
  asking_price    numeric(14,2) check (asking_price > 0),
  min_price       numeric(14,2) check (min_price > 0),
  min_order_qty   numeric(14,3) check (min_order_qty > 0),
  condition       text check (condition in ('new', 'discontinued', 'open_box', 'damaged_box', 'used', 'defective')),
  stock_since     date,
  city            text,
  state           char(2),
  freight         text check (freight in ('supplier', 'buyer', 'negotiable')),
  freight_notes   text,
  payment_terms   text,
  available_until date,
  manufactured_on date,
  expires_on      date,
  certification   text,
  warranty        text,
  restrictions    text,
  notes           text,
  evidence        text not null default 'unverified' check (evidence in ('confirmed', 'possible', 'unverified', 'discarded')),
  status          text not null default 'draft' check (status in ('draft', 'review', 'approved', 'rejected', 'published', 'reserved', 'sold', 'closed')),
  status_note     text,
  status_at       timestamptz not null default now(),
  reviewed_by     uuid references public.profiles (id),
  reviewed_at     timestamptz,
  created_by      uuid references public.profiles (id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint lots_min_price_chk check (min_price is null or asking_price is null or min_price <= asking_price),
  constraint lots_min_order_chk check (min_order_qty is null or quantity is null or min_order_qty <= quantity),
  constraint lots_dates_chk check (manufactured_on is null or expires_on is null or manufactured_on < expires_on)
);
comment on column public.lots.asking_price is 'Preço pedido pelo fornecedor, em R$ por unidade';
comment on column public.lots.min_price    is 'Menor preço que o fornecedor aceita, em R$ por unidade';
comment on column public.lots.evidence     is 'O que se sabe do estoque. O perfil da empresa, sozinho, não confirma nada';
create index lots_status_idx on public.lots (status, status_at desc);
create index lots_supplier_idx on public.lots (supplier_id);
create index lots_category_idx on public.lots (category_id);
create trigger lots_updated_at before update on public.lots for each row execute function public.set_updated_at();
create trigger lots_audit after insert or update or delete on public.lots for each row execute function public.audit_trigger();

-- Histórico: mudanças de situação e revisões ("changes": campo → [antes, depois]).
create table public.lot_events (
  id         bigint generated always as identity primary key,
  lot_id     uuid not null references public.lots (id) on delete cascade,
  kind       text not null check (kind in ('created', 'edited', 'status')),
  status     text,
  note       text,
  changes    jsonb,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index lot_events_lot_idx on public.lot_events (lot_id, id);

create table public.lot_files (
  id           uuid primary key default gen_random_uuid(),
  lot_id       uuid not null references public.lots (id) on delete cascade,
  kind         text not null check (kind in ('photo', 'document')),
  name         text not null check (length(name) between 1 and 200),
  storage_path text not null unique,
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  constraint lot_files_own_folder check (storage_path like lot_id::text || '/%')
);
create index lot_files_lot_idx on public.lot_files (lot_id, created_at);

create table public.lot_simulations (
  id         uuid primary key default gen_random_uuid(),
  lot_id     uuid references public.lots (id) on delete cascade,
  title      text not null check (length(trim(title)) between 2 and 120),
  version    int not null,
  inputs     jsonb not null check (jsonb_typeof(inputs) = 'object' and length(inputs::text) < 20000),
  results    jsonb not null check (jsonb_typeof(results) = 'object' and length(results::text) < 40000),
  created_by uuid not null references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index lot_simulations_lot_idx on public.lot_simulations (lot_id, created_at desc);
create index lot_simulations_author_idx on public.lot_simulations (created_by, created_at desc);

-- -----------------------------------------------------------------------------
-- Acesso: leitura para quem tem lots.read; lote só muda pelas funções abaixo.
-- -----------------------------------------------------------------------------
alter table public.lots enable row level security;
alter table public.lot_events enable row level security;
alter table public.lot_files enable row level security;
alter table public.lot_simulations enable row level security;
revoke all on public.lots, public.lot_events, public.lot_files, public.lot_simulations from anon, authenticated;
grant select on public.lots, public.lot_events to authenticated;
grant select, insert, delete on public.lot_files, public.lot_simulations to authenticated;
grant all on public.lots, public.lot_events, public.lot_files, public.lot_simulations to service_role;
create policy lots_select on public.lots for select to authenticated using ((select public.has_permission('lots.read')));
create policy lot_events_select on public.lot_events for select to authenticated using ((select public.has_permission('lots.read')));
create policy lot_files_select on public.lot_files for select to authenticated using ((select public.has_permission('lots.read')));
create policy lot_files_insert on public.lot_files for insert to authenticated
  with check ((select public.has_permission('lots.write')) and created_by = (select auth.uid()));
create policy lot_files_delete on public.lot_files for delete to authenticated using ((select public.has_permission('lots.write')));
create policy lot_simulations_select on public.lot_simulations for select to authenticated using ((select public.has_permission('lots.read')));
create policy lot_simulations_insert on public.lot_simulations for insert to authenticated
  with check ((select public.has_permission('lots.read')) and created_by = (select auth.uid()));
create policy lot_simulations_delete on public.lot_simulations for delete to authenticated
  using ((select public.has_permission('lots.read')) and created_by = (select auth.uid()));

-- Fotos e comprovações: arquivo privado, aberto só por link temporário.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lots', 'lots', false, 4194304, array['image/jpeg', 'application/pdf']) on conflict (id) do nothing;
create policy "lots: equipe lê" on storage.objects for select to authenticated
  using (bucket_id = 'lots' and public.has_permission('lots.read'));
create policy "lots: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'lots' and public.has_permission('lots.write'));
create policy "lots: equipe remove" on storage.objects for delete to authenticated
  using (bucket_id = 'lots' and public.has_permission('lots.write'));

-- -----------------------------------------------------------------------------
-- O que falta para analisar e o que impede de publicar
-- -----------------------------------------------------------------------------
create or replace function public.lot_missing(l public.lots) returns text[] language sql immutable set search_path = public as $$
  select array_remove(array[
    case when l.category_id is null then 'categoria' end,
    case when coalesce(l.quantity, 0) <= 0 then 'quantidade' end,
    case when l.asking_price is null then 'preço pedido' end,
    case when l.condition is null then 'condição' end,
    case when l.city is null or l.state is null then 'cidade e estado' end,
    case when l.available_until is null then 'disponível até' end], null)
$$;
create or replace function public.lot_blockers(l public.lots) returns text[] language sql stable set search_path = public as $$
  select array_remove(array[
    case when l.evidence = 'discarded' then 'O estoque foi descartado' when l.evidence <> 'confirmed' then 'O estoque ainda não foi confirmado' end,
    case when coalesce(l.quantity, 0) <= 0 then 'Não há quantidade disponível' end,
    case when l.available_until < public.today_br() then 'A data de disponibilidade já passou' end,
    case when l.expires_on <= public.today_br() then 'O produto está vencido' end], null)
$$;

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

-- -----------------------------------------------------------------------------
-- Gravar e mudar de situação
-- -----------------------------------------------------------------------------
create or replace function public.save_lot(p_id uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare r public.lots; o public.lots; v_id uuid; v_changes jsonb; v_back boolean;
begin
  if not public.has_permission('lots.write') then raise exception 'Você não tem permissão para cadastrar lotes' using errcode = '42501'; end if;
  r := jsonb_populate_record(null::public.lots, p_data);
  if p_id is null then
    if not exists (select 1 from public.suppliers where id = r.supplier_id and active) then raise exception 'Escolha um fornecedor ativo'; end if;
    insert into public.lots (supplier_id, title, category_id, description, brand, sku, gtin, batch_code, quantity, unit, asking_price, min_price, min_order_qty,
      condition, stock_since, city, state, freight, freight_notes, payment_terms, available_until, manufactured_on, expires_on, certification, warranty, restrictions, notes, evidence)
    values (r.supplier_id, trim(r.title), r.category_id, r.description, r.brand, r.sku, r.gtin, r.batch_code, r.quantity, coalesce(r.unit, 'un'), r.asking_price, r.min_price, r.min_order_qty,
      r.condition, r.stock_since, r.city, r.state, r.freight, r.freight_notes, r.payment_terms, r.available_until, r.manufactured_on, r.expires_on, r.certification, r.warranty, r.restrictions, r.notes, coalesce(r.evidence, 'unverified'))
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
    restrictions = r.restrictions, notes = r.notes, evidence = coalesce(r.evidence, o.evidence)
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

-- Interna: grava a situação, o histórico e o aviso.
create or replace function public.lot_to(p_id uuid, p_to text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare l public.lots; v_link text := '/admin/lotes/' || p_id;
begin
  update public.lots set status = p_to, status_note = p_note, status_at = now(),
    reviewed_by = case when p_to in ('approved', 'rejected') and status = 'review' then auth.uid() else reviewed_by end,
    reviewed_at = case when p_to in ('approved', 'rejected') and status = 'review' then now() else reviewed_at end
  where id = p_id returning * into l;
  insert into public.lot_events (lot_id, kind, status, note, created_by) values (p_id, 'status', p_to, p_note, auth.uid());
  if p_to = 'review' then
    insert into public.notifications (user_id, type, title, body, link)
    select id, 'lot.review', 'Lote para analisar: ' || l.title, l.number, v_link from public.profiles
    where kind = 'staff' and is_active and id is distinct from auth.uid() and public.has_permission_for(id, 'lots.approve');
  elsif p_to in ('approved', 'rejected') and l.created_by is distinct from auth.uid() and l.reviewed_at = now() then
    perform public.notify_user(l.created_by, 'lot.' || p_to, case when p_to = 'approved' then 'Lote aprovado: ' else 'Lote devolvido para correção: ' end || l.title, coalesce(p_note, l.number), v_link);
  end if;
end $$;

-- "p_from": a situação que a pessoa via na tela. Se outra pessoa já mudou, nada acontece.
create or replace function public.set_lot_status(p_id uuid, p_from text, p_to text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare l public.lots; v_note text := nullif(trim(coalesce(p_note, '')), ''); v_need text;
begin
  select * into l from public.lots where id = p_id for update;
  if not found or not public.has_permission('lots.read') then raise exception 'Lote não encontrado'; end if;
  if l.status <> p_from then raise exception 'Outra pessoa já mudou este lote. Confira a situação atual'; end if;
  v_need := case p_from || '>' || p_to
    when 'draft>review' then 'lots.write' when 'rejected>review' then 'lots.write' when 'review>draft' then 'lots.write' when 'closed>draft' then 'lots.write'
    when 'review>approved' then 'lots.approve' when 'review>rejected' then 'lots.approve'
    when 'approved>published' then 'lots.write' when 'published>approved' then 'lots.write'
    when 'published>reserved' then 'sales.write' when 'reserved>published' then 'sales.write' when 'reserved>sold' then 'sales.write'
    else case when p_to = 'closed' and p_from not in ('sold', 'closed') then 'lots.write' end end;
  if v_need is null then raise exception 'Esta mudança de situação não é possível'; end if;
  if not (public.has_permission(v_need) or (v_need = 'sales.write' and public.has_permission('lots.write'))) then
    raise exception 'Você não tem permissão para esta mudança' using errcode = '42501';
  end if;
  if length(v_note) > 1000 then raise exception 'O texto pode ter até 1.000 letras'; end if;
  if p_to in ('rejected', 'closed') and length(coalesce(v_note, '')) < 3 then raise exception 'Escreva o motivo'; end if;
  if p_to = 'reserved' and length(coalesce(v_note, '')) < 3 then raise exception 'Escreva para quem é a reserva'; end if;
  if p_to in ('review', 'approved') and p_from <> 'published' and cardinality(public.lot_missing(l)) > 0 then
    raise exception 'Falta preencher: %', array_to_string(public.lot_missing(l), ', ');
  end if;
  if p_to in ('published', 'reserved') and p_from <> 'reserved' and cardinality(public.lot_blockers(l)) > 0 then
    raise exception 'Não é possível agora. %', array_to_string(public.lot_blockers(l), '. ');
  end if;
  perform public.lot_to(p_id, p_to, v_note);
end $$;

-- Rascunho criado por engano pode ser apagado; o resto se encerra e continua no histórico.
create or replace function public.delete_lot(p_id uuid)
returns text[] language plpgsql security definer set search_path = public as $$
declare l public.lots; v_files text[];
begin
  if not public.has_permission('lots.write') then raise exception 'Você não tem permissão para apagar lotes' using errcode = '42501'; end if;
  select * into l from public.lots where id = p_id for update;
  if not found then raise exception 'Lote não encontrado'; end if;
  if l.status <> 'draft' then raise exception 'Só rascunho pode ser apagado. Encerre o lote'; end if;
  select coalesce(array_agg(storage_path), '{}') into v_files from public.lot_files where lot_id = p_id;
  delete from public.lots where id = p_id;
  return v_files;
end $$;

create or replace function public.lots_summary() returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('total', count(*), 'review', count(*) filter (where status = 'review'),
    'approved', count(*) filter (where status = 'approved'),
    'published', count(*) filter (where status = 'published'),
    'published_value', coalesce(sum(asking_price * quantity) filter (where status = 'published'), 0),
    'attention', count(*) filter (where status in ('published', 'reserved') and cardinality(public.lot_blockers(lots)) > 0),
    'reserved', count(*) filter (where status = 'reserved')) from public.lots
$$;

revoke execute on function public.lot_to(uuid, text, text) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['save_lot(uuid, jsonb)', 'set_lot_status(uuid, text, text, text)', 'delete_lot(uuid)', 'lots_summary()', 'lot_missing(public.lots)', 'lot_blockers(public.lots)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
