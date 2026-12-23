-- =============================================================================
-- LIBARA OS — 0015 AQUISIÇÃO DE LOJISTAS (Fase 2, parte 1)
-- Todo lead entra no funil ao ser cadastrado. A etapa do funil é a situação do lead:
-- existe um único lugar para mudá-la, e a tela de Aquisição e o Funil nunca divergem.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Lead novo → oportunidade em "Lead identificado"
-- -----------------------------------------------------------------------------
create or replace function public.leads_open_pipeline()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.opportunities (title, lead_id, stage_id, estimated_value, owner_id)
  select new.company_name, new.id, s.id, new.purchase_potential, new.owner_id
  from public.pipeline_stages s where s.code = 'identified';
  return new;
end $$;
create trigger leads_open_pipeline after insert on public.leads
  for each row when (new.status = 'open') execute function public.leads_open_pipeline();

-- Leads que já existiam entram no funil também.
insert into public.opportunities (title, lead_id, stage_id, estimated_value, owner_id)
select l.company_name, l.id, s.id, l.purchase_potential, l.owner_id
from public.leads l cross join public.pipeline_stages s
where s.code = 'identified' and l.status = 'open'
  and not exists (select 1 from public.opportunities o where o.lead_id = l.id);

-- Nome, responsável e potencial acompanham o lead enquanto a oportunidade estiver aberta
-- e não tiver sido alterada separadamente.
create or replace function public.leads_sync_pipeline()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.opportunities o set
    title           = case when o.title = old.company_name then new.company_name else o.title end,
    owner_id        = case when o.owner_id is not distinct from old.owner_id then new.owner_id else o.owner_id end,
    estimated_value = case when o.estimated_value is not distinct from old.purchase_potential
                           then new.purchase_potential else o.estimated_value end
  where o.lead_id = new.id and o.closed_at is null;
  return new;
end $$;
create trigger leads_sync_pipeline after update of company_name, owner_id, purchase_potential on public.leads
  for each row execute function public.leads_sync_pipeline();

-- Responsável pela prospecção: precisa ser alguém ativo da equipe.
create or replace function public.leads_owner_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is not null and not exists (
    select 1 from public.profiles where id = new.owner_id and kind = 'staff' and is_active
  ) then
    raise exception 'O responsável precisa ser uma pessoa ativa da equipe';
  end if;
  return new;
end $$;
create trigger leads_owner_guard_ins before insert on public.leads
  for each row execute function public.leads_owner_guard();
create trigger leads_owner_guard_upd before update of owner_id on public.leads
  for each row when (new.owner_id is distinct from old.owner_id) execute function public.leads_owner_guard();

-- -----------------------------------------------------------------------------
-- Etapa → situação do lead ("Perdido" descarta; voltar ao funil reabre)
-- -----------------------------------------------------------------------------
create or replace function public.opportunities_sync_lead()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.lead_id is null or new.stage_id is not distinct from old.stage_id then return new; end if;
  -- Vale a oportunidade mais recente do lead.
  if exists (select 1 from public.opportunities o where o.lead_id = new.lead_id
             and (o.created_at, o.id) > (new.created_at, new.id)) then return new; end if;

  if new.lost then
    update public.leads set status = 'discarded', discard_reason = new.lost_reason, next_contact_at = null
    where id = new.lead_id and status = 'open';
  else
    update public.leads set status = 'open', discard_reason = null
    where id = new.lead_id and status = 'discarded';
  end if;
  return new;
end $$;
create trigger opportunities_sync_lead after update on public.opportunities
  for each row execute function public.opportunities_sync_lead();

-- -----------------------------------------------------------------------------
-- Controle de contatos
-- O histórico é a fonte: último e próximo contato do lead vêm do que foi registrado.
-- -----------------------------------------------------------------------------
create or replace function public.crm_activities_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.description := trim(new.description);
  if new.description = '' then raise exception 'Descreva o que aconteceu no contato'; end if;
  -- Autoria não pode ser atribuída a outra pessoa.
  if auth.uid() is not null then new.user_id := auth.uid(); end if;
  if new.occurred_at > now() + interval '5 minutes' then
    raise exception 'A data do contato não pode estar no futuro. Para agendar, use o próximo contato.';
  end if;
  if new.next_action_at is not null and new.next_action_at <= new.occurred_at then
    raise exception 'O próximo contato precisa ser depois deste';
  end if;
  return new;
end $$;
create trigger crm_activities_guard before insert on public.crm_activities
  for each row execute function public.crm_activities_guard();

create or replace function public.crm_activities_touch_lead()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_contact boolean := new.type in ('call', 'whatsapp', 'email', 'visit', 'meeting');
begin
  update public.leads l set
    last_contact_at = case when v_contact then greatest(l.last_contact_at, new.occurred_at) else l.last_contact_at end,
    next_contact_at = case
      when l.status <> 'open' then null
      when new.next_action_at is not null then new.next_action_at
      -- Contato feito cumpre o agendamento que já tinha vencido (ou era para hoje).
      when v_contact and l.next_contact_at < now() + interval '1 day' then null
      else l.next_contact_at end
  where l.id = new.lead_id;
  return new;
end $$;
create trigger crm_activities_touch_lead after insert on public.crm_activities
  for each row when (new.lead_id is not null) execute function public.crm_activities_touch_lead();

-- -----------------------------------------------------------------------------
-- Leitura para as telas. security_invoker: valem as políticas de quem consulta.
-- -----------------------------------------------------------------------------
create view public.v_leads with (security_invoker = true) as
select
  l.id, l.company_name, l.contact_name, l.email::text as email, l.phone, l.whatsapp, l.city, l.state,
  l.segment_id, sg.name::text as segment_name, l.products_sold, l.purchase_potential, l.rating, l.source,
  l.owner_id, p.full_name as owner_name, l.status, l.discard_reason, l.notes,
  l.last_contact_at, l.next_contact_at, l.converted_customer_id, l.created_at, l.updated_at,
  o.id as opportunity_id, o.stage_changed_at, s.code as stage_code, s.name as stage_name, s.sort_order as stage_order,
  lower(public.f_unaccent(concat_ws(' ', l.company_name, l.contact_name, l.email::text, l.phone, l.whatsapp, l.city, l.products_sold))) as search
from public.leads l
left join public.segments sg on sg.id = l.segment_id
left join public.profiles p on p.id = l.owner_id
left join lateral (
  select o.id, o.stage_id, o.stage_changed_at from public.opportunities o
  where o.lead_id = l.id order by o.created_at desc, o.id desc limit 1
) o on true
left join public.pipeline_stages s on s.id = o.stage_id;
revoke all on public.v_leads from anon, authenticated;
grant select on public.v_leads to authenticated, service_role;

revoke execute on function
  public.leads_open_pipeline(), public.leads_sync_pipeline(), public.leads_owner_guard(),
  public.opportunities_sync_lead(), public.crm_activities_guard(), public.crm_activities_touch_lead()
from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
