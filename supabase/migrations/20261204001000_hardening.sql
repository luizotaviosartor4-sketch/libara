-- =============================================================================
-- LIBARA — 0010 REFORÇOS (apontados pelo Security Advisor do Supabase)
-- =============================================================================
alter function public.set_updated_at() set search_path = public;
alter function public.forbid_mutation() set search_path = public;
alter function public.products_guard_stock() set search_path = public;
alter function public.products_guard_insert_stock() set search_path = public;
alter function public.customers_guard_self_update() set search_path = public;
alter function public.profiles_guard() set search_path = public;
alter function public.slugify(text) set search_path = public;
alter function public.normalize_document(text) set search_path = public;
alter function public.is_valid_cpf(text) set search_path = public;
alter function public.is_valid_cnpj(text) set search_path = public;
alter function public.category_ancestors(uuid) set search_path = public;

-- Somente funcionários registram ações de negócio pela API (evita poluir a auditoria).
create or replace function public.log_action(p_action text, p_entity text, p_entity_id text, p_metadata jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_staff() then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_metadata);
end $$;

comment on view public.v_catalog is 'Vitrine pública intencionalmente SECURITY DEFINER: expõe só colunas seguras (sem custo; preço apenas se show_prices_public).';
