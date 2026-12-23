-- =============================================================================
-- LIBARA OS — 0027 INTELIGÊNCIA ARTIFICIAL (Fase 5, parte 3)
-- Perguntas à IA: histórico de cada pessoa, limites por dia e consumo. A IA só lê o que a pessoa já pode ver (as
-- consultas usam a sessão dela); nada aqui dá acesso a dados do sistema.
-- =============================================================================
create table public.ai_questions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  question text check (char_length(question) between 2 and 1000), -- nulo: conversa apagada
  answer text check (char_length(answer) <= 20000),
  sources jsonb not null default '[]' check (jsonb_typeof(sources) = 'array'),
  status text not null default 'running' check (status in ('running', 'done', 'refused', 'failed')),
  model text,
  tokens_in int not null default 0 check (tokens_in >= 0),
  tokens_out int not null default 0 check (tokens_out >= 0),
  cost_usd numeric(10, 6) check (cost_usd >= 0),
  -- Só o servidor que abriu a pergunta conhece: sem ela não dá para encerrar nem mudar o consumo.
  ticket uuid not null default gen_random_uuid(),
  asked_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ai_questions_user_idx on public.ai_questions (user_id, asked_at desc);
create index ai_questions_conversation_idx on public.ai_questions (conversation_id, asked_at);
create index ai_questions_asked_idx on public.ai_questions (asked_at);

alter table public.ai_questions enable row level security;
create policy ai_questions_select on public.ai_questions for select to authenticated using (user_id = (select auth.uid()) and (select public.has_permission('ai.use')));
revoke all on public.ai_questions from anon, authenticated;
grant select (id, conversation_id, user_id, question, answer, sources, status, asked_at, finished_at) on public.ai_questions to authenticated;

insert into public.settings (key, value, description, is_public) values ('ai', '{"on": true, "person": 20, "company": 60}', 'Inteligência artificial: ligada e limites de perguntas por dia', false) on conflict (key) do nothing;

-- Situação de hoje para quem pergunta. Pergunta que falhou não gasta o limite.
create or replace function public.ai_status() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_from timestamptz := public.today_br()::timestamp at time zone 'America/Sao_Paulo'; v_person int; v_company int; v_mine int; v_all int;
begin
  if not public.has_permission('ai.use') then raise exception 'Você não tem permissão para usar a inteligência artificial' using errcode = '42501'; end if;
  select value into v from public.settings where key = 'ai';
  v_person := greatest(1, least(500, coalesce((v ->> 'person')::int, 20)));
  v_company := greatest(1, least(5000, coalesce((v ->> 'company')::int, 60)));
  select count(*) filter (where user_id = auth.uid()), count(*) into v_mine, v_all from public.ai_questions where asked_at >= v_from and status <> 'failed';
  return jsonb_build_object('on', coalesce((v ->> 'on')::boolean, true), 'person', v_person, 'company', v_company, 'left', greatest(0, least(v_person - v_mine, v_company - v_all)), 'mine_left', greatest(0, v_person - v_mine));
end $$;

-- Abre a pergunta: confere permissão e limites e devolve o que já foi conversado.
create or replace function public.ai_ask(p_conversation uuid, p_question text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb; q public.ai_questions; v_text text := btrim(p_question);
begin
  if not public.has_permission('ai.use') then raise exception 'Você não tem permissão para usar a inteligência artificial' using errcode = '42501'; end if;
  if v_text is null or char_length(v_text) not between 2 and 1000 then raise exception 'Escreva uma pergunta de até 1.000 letras'; end if;
  if p_conversation is not null and not exists (select 1 from public.ai_questions where conversation_id = p_conversation and user_id = auth.uid() and question is not null) then raise exception 'Conversa não encontrada'; end if;
  perform pg_advisory_xact_lock(hashtext('ai_ask')); -- uma por vez, para o limite valer mesmo com pedidos juntos
  s := public.ai_status();
  if not (s ->> 'on')::boolean then raise exception 'A inteligência artificial está desligada nas Configurações'; end if;
  if exists (select 1 from public.ai_questions where user_id = auth.uid() and status = 'running' and asked_at > now() - interval '90 seconds') then raise exception 'Espere a resposta anterior terminar'; end if;
  if (s ->> 'mine_left')::int = 0 then raise exception 'Você já fez as % perguntas de hoje. Amanhã tem mais', s ->> 'person'; end if;
  if (s ->> 'left')::int = 0 then raise exception 'A empresa já fez as % perguntas de hoje. Amanhã tem mais', s ->> 'company'; end if;
  insert into public.ai_questions (conversation_id, user_id, question) values (coalesce(p_conversation, gen_random_uuid()), auth.uid(), v_text) returning * into q;
  return jsonb_build_object('id', q.id, 'ticket', q.ticket, 'conversation', q.conversation_id, 'left', (s ->> 'left')::int - 1,
    'history', (select coalesce(jsonb_agg(jsonb_build_object('question', h.question, 'answer', h.answer) order by h.asked_at), '[]') from (
      select question, answer, asked_at from public.ai_questions where conversation_id = q.conversation_id and user_id = auth.uid() and status = 'done' and question is not null and answer is not null
      order by asked_at desc limit 6) h));
end $$;

create or replace function public.ai_finish(p_id uuid, p_ticket uuid, p_status text, p_answer text, p_sources jsonb, p_model text, p_in int, p_out int, p_cost numeric) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('done', 'refused', 'failed') then raise exception 'Situação inválida'; end if;
  -- Apagada enquanto respondia: guarda só o consumo.
  update public.ai_questions set status = p_status, answer = case when question is not null then left(p_answer, 20000) end, sources = case when question is not null then coalesce(p_sources, '[]') else '[]' end,
    model = left(p_model, 80), tokens_in = greatest(coalesce(p_in, 0), 0), tokens_out = greatest(coalesce(p_out, 0), 0), cost_usd = p_cost, finished_at = now()
  where id = p_id and ticket = p_ticket and user_id = auth.uid() and status = 'running';
  if not found then raise exception 'Pergunta não encontrada'; end if;
end $$;

-- Apaga o texto da conversa. A contagem e o consumo ficam.
create or replace function public.ai_forget(p_conversation uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ai_questions set question = null, answer = null, sources = '[]' where conversation_id = p_conversation and user_id = auth.uid() and question is not null;
  if not found then raise exception 'Conversa não encontrada'; end if;
end $$;

-- Consumo do mês para quem administra: quantidades e custo, nunca o que foi perguntado.
create or replace function public.ai_usage() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_from timestamptz := date_trunc('month', public.today_br()::timestamp) at time zone 'America/Sao_Paulo';
begin
  if not public.has_permission('settings.write') then raise exception 'Você não tem permissão para ver o consumo' using errcode = '42501'; end if;
  return (with q as (select user_id, status, cost_usd from public.ai_questions where asked_at >= v_from)
    select jsonb_build_object('questions', (select count(*) from q), 'failed', (select count(*) from q where status = 'failed'), 'cost', (select coalesce(sum(cost_usd), 0) from q),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'questions', x.n, 'cost', x.cost) order by x.n desc, x.name), '[]') from (
        select coalesce(nullif(p.full_name, ''), p.email::text) as name, count(*) as n, coalesce(sum(q.cost_usd), 0) as cost from q join public.profiles p on p.id = q.user_id group by p.id) x)));
end $$;

do $$
declare f text;
begin
  foreach f in array array['ai_status()', 'ai_ask(uuid, text)', 'ai_finish(uuid, uuid, text, text, jsonb, text, int, int, numeric)', 'ai_forget(uuid)', 'ai_usage()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
