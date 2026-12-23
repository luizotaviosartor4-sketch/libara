-- =============================================================================
-- LIBARA OS — 0020 FORNECEDORES (Fase 3, parte 1)
-- As tabelas já existiam. Aqui: lista com busca, segmentos, próximo contato e notas; gravação
-- do fornecedor junto com os segmentos (tudo ou nada); autoria das avaliações e negociações.
-- =============================================================================
create view public.v_suppliers with (security_invoker = true) as
select s.id, s.document, s.legal_name, s.trade_name, s.contact_name, s.email::text as email, s.phone, s.whatsapp, s.website,
  s.city, s.state, s.products_available, s.lead_time_days, s.payment_terms, s.commercial_conditions, s.notes, s.active,
  s.created_at, s.updated_at,
  coalesce(nullif(s.trade_name, ''), s.legal_name) as name,
  coalesce((select array_agg(ss.segment_id) from public.supplier_segments ss where ss.supplier_id = s.id), '{}') as segment_ids,
  coalesce((select array_agg(g.name::text order by g.name) from public.supplier_segments ss join public.segments g on g.id = ss.segment_id where ss.supplier_id = s.id), '{}') as segment_names,
  (select count(*) from public.supplier_negotiations n where n.supplier_id = s.id and n.status = 'open') as open_negotiations,
  (select min(n.next_action_at) from public.supplier_negotiations n where n.supplier_id = s.id and n.status = 'open') as next_action_at,
  (select count(*) from public.supplier_evaluations e where e.supplier_id = s.id) as evaluations,
  (select round(avg((e.quality + e.delivery + e.price + e.service) / 4.0), 1) from public.supplier_evaluations e where e.supplier_id = s.id) as score,
  lower(public.f_unaccent(concat_ws(' ', s.legal_name, s.trade_name, s.contact_name, s.email::text, s.phone, s.whatsapp, s.document, s.city, s.products_available))) as search
from public.suppliers s;
revoke all on public.v_suppliers from anon, authenticated;
grant select on public.v_suppliers to authenticated, service_role;

-- Security invoker (padrão): quem grava precisa passar pelas políticas de suppliers e supplier_segments.
create or replace function public.save_supplier(p_id uuid, p_data jsonb, p_segments uuid[])
returns uuid language plpgsql set search_path = public, extensions as $$
declare v_id uuid; r public.suppliers;
begin
  if not public.has_permission('suppliers.write') then
    raise exception 'Você não tem permissão para gerenciar fornecedores' using errcode = '42501';
  end if;
  r := jsonb_populate_record(null::public.suppliers, p_data);
  if p_id is null then
    insert into public.suppliers (document, legal_name, trade_name, contact_name, email, phone, whatsapp, website, city, state,
      products_available, lead_time_days, payment_terms, commercial_conditions, notes)
    values (r.document, r.legal_name, r.trade_name, r.contact_name, r.email, r.phone, r.whatsapp, r.website, r.city, r.state,
      r.products_available, r.lead_time_days, r.payment_terms, r.commercial_conditions, r.notes)
    returning id into v_id;
  else
    update public.suppliers set document = r.document, legal_name = r.legal_name, trade_name = r.trade_name, contact_name = r.contact_name,
      email = r.email, phone = r.phone, whatsapp = r.whatsapp, website = r.website, city = r.city, state = r.state,
      products_available = r.products_available, lead_time_days = r.lead_time_days, payment_terms = r.payment_terms,
      commercial_conditions = r.commercial_conditions, notes = r.notes
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Fornecedor não encontrado'; end if;
  end if;
  delete from public.supplier_segments where supplier_id = v_id and segment_id <> all (coalesce(p_segments, '{}'));
  insert into public.supplier_segments (supplier_id, segment_id)
    select v_id, x from unnest(coalesce(p_segments, '{}')) x on conflict do nothing;
  return v_id;
end $$;
revoke execute on function public.save_supplier(uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.save_supplier(uuid, jsonb, uuid[]) to authenticated, service_role;

-- Ninguém registra avaliação ou negociação em nome de outra pessoa, nem troca o autor depois.
create or replace function public.supplier_author_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_table_name = 'supplier_evaluations' then
    new.evaluated_by := case when tg_op = 'INSERT' then auth.uid() else old.evaluated_by end;
  else
    new.created_by := case when tg_op = 'INSERT' then auth.uid() else old.created_by end;
  end if;
  if tg_op = 'UPDATE' then new.supplier_id := old.supplier_id; end if;
  return new;
end $$;
revoke execute on function public.supplier_author_guard() from public, anon, authenticated;
create trigger supplier_evaluations_author before insert or update on public.supplier_evaluations
  for each row execute function public.supplier_author_guard();
create trigger supplier_negotiations_author before insert or update on public.supplier_negotiations
  for each row execute function public.supplier_author_guard();
create trigger supplier_negotiations_audit after insert or update or delete on public.supplier_negotiations
  for each row execute function public.audit_trigger();
