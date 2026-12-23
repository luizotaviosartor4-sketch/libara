-- =============================================================================
-- LIBARA OS — 0016 FUNIL VISUAL E CONVERSÃO DE LEAD EM CLIENTE (Fase 2, parte 2)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Quadro do funil: cartões por etapa + total e soma da etapa inteira, em uma consulta.
-- security invoker (padrão): valem as políticas de quem consulta.
-- p_limit corta os cartões exibidos, nunca os totais.
-- -----------------------------------------------------------------------------
create or replace function public.pipeline_board(
  p_owner uuid default null, p_segment uuid default null, p_search text default null, p_limit int default 30
) returns table (
  id uuid, stage_id uuid, title text, estimated_value numeric, stage_changed_at timestamptz, lost_reason text,
  lead_id uuid, customer_id uuid, company_name text, contact_name text, city text, state text, rating public.lead_rating,
  segment_name text, owner_id uuid, owner_name text, next_contact_at timestamptz, stage_count bigint, stage_value numeric
) language sql stable set search_path = public as $$
  with found as (
    select o.id, o.stage_id, o.title, o.estimated_value, o.stage_changed_at, o.lost_reason, o.lead_id, o.customer_id,
      coalesce(c.trade_name, c.legal_name, l.company_name, o.title) as company_name,
      coalesce(c.contact_name, l.contact_name) as contact_name,
      l.city, l.state::text as state, l.rating, sg.name::text as segment_name,
      o.owner_id, p.full_name as owner_name, l.next_contact_at,
      count(*) over w as stage_count, coalesce(sum(o.estimated_value) over w, 0) as stage_value,
      -- Em aberto: quem tem contato mais próximo primeiro. Encerradas: as mais recentes primeiro.
      row_number() over (partition by o.stage_id order by
        case when o.closed_at is null then l.next_contact_at end nulls last, o.stage_changed_at desc, o.id) as position
    from public.opportunities o
    left join public.leads l on l.id = o.lead_id
    left join public.customers c on c.id = o.customer_id
    left join public.segments sg on sg.id = coalesce(l.segment_id, c.segment_id)
    left join public.profiles p on p.id = o.owner_id
    where (p_owner is null or o.owner_id = p_owner)
      and (p_segment is null or coalesce(l.segment_id, c.segment_id) = p_segment)
      and (coalesce(trim(p_search), '') = '' or strpos(
        lower(public.f_unaccent(concat_ws(' ', o.title, l.company_name, l.contact_name, l.city, l.phone, l.whatsapp, c.trade_name, c.legal_name))),
        lower(public.f_unaccent(trim(p_search)))) > 0)
    window w as (partition by o.stage_id)
  )
  select f.id, f.stage_id, f.title, f.estimated_value, f.stage_changed_at, f.lost_reason, f.lead_id, f.customer_id,
    f.company_name, f.contact_name, f.city, f.state, f.rating, f.segment_name, f.owner_id, f.owner_name,
    f.next_contact_at, f.stage_count, f.stage_value
  from found f where f.position <= greatest(1, least(coalesce(p_limit, 30), 100))
  order by f.stage_id, f.position
$$;

-- -----------------------------------------------------------------------------
-- Lead → cliente
-- Quem pode aprovar cadastros já cria o cliente aprovado; os demais criam aguardando aprovação.
-- Se o documento já é de um cliente, o lead é ligado a ele e nada do cadastro é alterado.
-- -----------------------------------------------------------------------------
create or replace function public.convert_lead(
  p_lead uuid, p_customer_type public.customer_type, p_person_type public.person_type, p_document text,
  p_legal_name text, p_trade_name text, p_contact_name text, p_email text, p_phone text,
  p_state_registration text default null
) returns table (customer_id uuid, customer_status public.customer_status, already_existed boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_lead public.leads;
  v_customer public.customers;
  v_doc text := public.normalize_document(coalesce(p_document, ''));
  v_existed boolean := false;
begin
  if not (public.has_permission('crm.write') and public.has_permission('customers.write')) then
    raise exception 'Você não tem permissão para transformar leads em clientes' using errcode = '42501';
  end if;
  select * into v_lead from public.leads where id = p_lead for update;
  if not found then raise exception 'Lead não encontrado'; end if;
  if v_lead.converted_customer_id is not null then raise exception 'Este lead já virou cliente'; end if;
  if v_lead.status = 'discarded' then raise exception 'Este lead está perdido. Retome-o no funil antes de transformar em cliente'; end if;
  if not (case when p_person_type = 'PF' then public.is_valid_cpf(v_doc) else public.is_valid_cnpj(v_doc) end) then
    raise exception '% inválido', case when p_person_type = 'PF' then 'CPF' else 'CNPJ' end;
  end if;

  select * into v_customer from public.customers where document = v_doc;
  if found then
    v_existed := true;
  else
    if coalesce(trim(p_legal_name), '') = '' or coalesce(trim(p_contact_name), '') = ''
       or coalesce(trim(p_email), '') = '' or coalesce(trim(p_phone), '') = '' then
      raise exception 'Preencha razão social, responsável, e-mail e telefone';
    end if;
    insert into public.customers (customer_type, person_type, document, legal_name, trade_name, contact_name, email, phone,
      state_registration, monthly_volume_estimate, segment_id, assigned_seller_id)
    values (p_customer_type, p_person_type, v_doc, trim(p_legal_name), nullif(trim(p_trade_name), ''), trim(p_contact_name),
      trim(p_email), regexp_replace(p_phone, '\D', '', 'g'), nullif(trim(p_state_registration), ''),
      v_lead.purchase_potential, v_lead.segment_id, v_lead.owner_id)
    returning * into v_customer;

    if public.has_permission('customers.approve') then
      v_customer := public.set_customer_status(v_customer.id, 'approved');
    else
      perform public.notify_staff('customers.approve', 'customer.created', 'Novo cadastro aguardando aprovação',
        v_customer.legal_name || ' (' || v_doc || ')', '/admin/clientes?status=pending');
    end if;
  end if;

  update public.leads set status = 'converted', converted_customer_id = v_customer.id, converted_at = now(), next_contact_at = null
  where id = p_lead;
  update public.opportunities o set customer_id = v_customer.id where o.lead_id = p_lead and o.customer_id is null;
  -- O histórico de contatos acompanha o cliente.
  update public.crm_activities a set customer_id = v_customer.id where a.lead_id = p_lead and a.customer_id is null;

  perform public.log_action('lead.converted', 'leads', p_lead::text,
    jsonb_build_object('customer_id', v_customer.id, 'already_existed', v_existed));
  return query select v_customer.id, v_customer.status, v_existed;
end $$;

-- A conversão só acontece pela função acima.
create or replace function public.leads_conversion_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.converted_customer_id is distinct from old.converted_customer_id
       or (new.status is distinct from old.status and 'converted' in (new.status::text, old.status::text))) then
    raise exception 'Use a opção "Transformar em cliente"' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger leads_conversion_guard before update on public.leads
  for each row execute function public.leads_conversion_guard();

revoke execute on function public.leads_conversion_guard() from public, anon, authenticated;
revoke execute on function public.pipeline_board(uuid, uuid, text, int) from public, anon;
revoke execute on function public.convert_lead(uuid, public.customer_type, public.person_type, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.pipeline_board(uuid, uuid, text, int) to authenticated;
grant execute on function public.convert_lead(uuid, public.customer_type, public.person_type, text, text, text, text, text, text, text) to authenticated;
grant execute on all functions in schema public to service_role;
