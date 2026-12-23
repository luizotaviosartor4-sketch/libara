-- =============================================================================
-- LIBARA OS — 0017 APROVAÇÃO DE CLIENTES SÓ POR QUEM PODE APROVAR (Fase 2, parte 3)
-- Antes, quem tinha apenas customers.write conseguia gravar status, nível e limite de
-- crédito direto na tabela, sem passar por set_customer_status().
-- =============================================================================
create or replace function public.customers_approval_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  -- Funções do sistema (set_customer_status, convert_lead, cadastro) já conferem a permissão.
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.approved_at is not null or new.approved_by is not null then
      raise exception 'O cadastro começa aguardando aprovação' using errcode = '42501';
    end if;
    if (new.credit_limit <> 0 or new.tier_id is not null or new.price_list_id is not null)
       and not (public.has_permission('customers.approve') or public.has_permission('pricing.write')) then
      raise exception 'Você não tem permissão para definir nível, tabela de preço ou limite de crédito' using errcode = '42501';
    end if;
    return new;
  end if;

  -- O próprio cliente (não é da equipe) já é barrado por customers_guard_self_update.
  if not public.is_staff() then return new; end if;
  -- Sempre pela função, que exige motivo, audita e avisa o cliente.
  if (new.status, new.status_reason, new.approved_at, new.approved_by)
     is distinct from (old.status, old.status_reason, old.approved_at, old.approved_by) then
    raise exception 'A situação do cliente muda somente em Aprovar, Reprovar ou Bloquear' using errcode = '42501';
  end if;
  if (new.credit_limit, new.tier_id, new.price_list_id) is distinct from (old.credit_limit, old.tier_id, old.price_list_id)
     and not (public.has_permission('customers.approve') or public.has_permission('pricing.write')) then
    raise exception 'Você não tem permissão para mudar nível, tabela de preço ou limite de crédito' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger customers_approval_guard before insert or update on public.customers
  for each row execute function public.customers_approval_guard();
revoke execute on function public.customers_approval_guard() from public, anon, authenticated;
