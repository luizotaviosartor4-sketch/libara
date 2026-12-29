-- =============================================================================
-- LIBARA OS — SCRIPTS DE WHATSAPP
-- O script da empresa, as perguntas de qualificação e a biblioteca de mensagens, em uma tabela só.
-- Nada aqui envia mensagem: a pessoa escolhe o texto, confere e envia pelo WhatsApp dela.
-- =============================================================================
create table public.message_scripts (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('main', 'question', 'library')),
  -- Com quem se fala: loja ainda não cliente, cliente ou quem tem estoque. Vazio na biblioteca = serve para todos.
  audience   text check (audience in ('buyer', 'customer', 'supplier')),
  title      text not null check (length(trim(title)) between 2 and 80),
  body       text not null check (length(trim(body)) between 2 and 1500),
  -- Pergunta ligada a um campo do cadastro: a resposta é guardada nele. Sem campo, vira anotação no histórico.
  field      text,
  position   int not null default 0 check (position between 0 and 999),
  active     boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint message_scripts_audience_chk check (kind = 'library' or audience is not null),
  constraint message_scripts_field_chk check (field is null or (kind = 'question' and (
    (audience = 'buyer' and field in ('contact_name', 'document', 'products_sold', 'purchase_potential', 'city'))
    or (audience = 'supplier' and field in ('contact_name', 'document', 'products', 'quantity', 'asked_value', 'condition', 'idle_time', 'city')))))
);
create unique index message_scripts_title_key on public.message_scripts (kind, coalesce(audience, ''), lower(public.f_unaccent(trim(title)))) where active;
create unique index message_scripts_field_key on public.message_scripts (audience, field) where active and field is not null;
create index message_scripts_created_by_idx on public.message_scripts (created_by);
create trigger message_scripts_updated_at before update on public.message_scripts for each row execute function public.set_updated_at();
create trigger message_scripts_audit after insert or update or delete on public.message_scripts for each row execute function public.audit_trigger();

-- O tipo não muda, e a autoria é sempre de quem criou.
create or replace function public.message_scripts_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid();
  elsif new.kind is distinct from old.kind or new.created_by is distinct from old.created_by and current_user in ('authenticated', 'anon') then
    raise exception 'O tipo e o autor do script não mudam';
  end if;
  return new;
end $$;
create trigger message_scripts_guard before insert or update on public.message_scripts for each row execute function public.message_scripts_guard();
revoke execute on function public.message_scripts_guard() from public, anon, authenticated;

alter table public.message_scripts enable row level security;
revoke all on public.message_scripts from anon, authenticated;
grant select, insert, update on public.message_scripts to authenticated;
grant all on public.message_scripts to service_role;
create policy message_scripts_select on public.message_scripts for select to authenticated using ((select public.is_staff()));
-- A liderança comercial cuida de tudo; quem vende guarda e corrige as próprias mensagens da biblioteca.
create policy message_scripts_insert on public.message_scripts for insert to authenticated
  with check ((select public.has_permission('crm.manage_goals')) or (kind = 'library' and (select public.has_permission('crm.write'))));
create policy message_scripts_update on public.message_scripts for update to authenticated
  using ((select public.has_permission('crm.manage_goals')) or (kind = 'library' and created_by = (select auth.uid()) and (select public.has_permission('crm.write'))))
  with check ((select public.has_permission('crm.manage_goals')) or (kind = 'library' and created_by = (select auth.uid()) and (select public.has_permission('crm.write'))));

-- Modelos iniciais, para editar em WhatsApp → Nossos scripts. Trechos entre chaves são preenchidos pelo sistema.
insert into public.message_scripts (kind, audience, position, title, body) values
  ('main', 'buyer', 1, 'Abertura', E'Olá, {nome}! Aqui é {eu}, da LIBARA, distribuidora para lojas e revendedores.\n\nFalo com quem cuida das compras da {empresa}?\n\nSe preferir não receber mensagens, é só me avisar.'),
  ('main', 'buyer', 2, 'Entender a loja', E'Obrigado! Para eu mandar só o que faz sentido para vocês: quais produtos mais saem hoje e o que está difícil de repor?'),
  ('main', 'buyer', 3, 'Apresentar produtos', E'Com o que você me contou, separei algumas opções. Posso mandar os produtos com preço e quantidade mínima?'),
  ('main', 'buyer', 4, 'Combinar o próximo passo', E'Combinado! Para montar a proposta, preciso do CNPJ da loja e das quantidades.\n\nQual o melhor horário para fecharmos os detalhes?'),
  ('main', 'supplier', 1, 'Abertura', E'Olá, {nome}! Aqui é {eu}, da LIBARA. Trabalhamos com estoques para lojistas e revendedores.\n\nA {empresa} tem hoje alguma mercadoria parada ou fora de linha?\n\nSe preferir não receber mensagens, é só me avisar.'),
  ('main', 'supplier', 2, 'Entender o estoque', E'Obrigado por responder! Que mercadoria é, quantas unidades e em que condição está: nova, fora de linha ou com a caixa aberta?'),
  ('main', 'supplier', 3, 'Pedir fotos e lista', E'Pode me mandar fotos, a lista dos itens e a cidade onde o estoque está? Assim conseguimos avaliar.'),
  ('main', 'supplier', 4, 'Falar de valor', E'Recebi, obrigado! Quanto você espera pelo estoque e em quanto tempo gostaria de vender?\n\nCom isso, preparo uma proposta para você analisar.'),
  ('main', 'customer', 1, 'Reposição', E'Olá, {nome}! Aqui é {eu}, da LIBARA.\n\nComo está a saída dos produtos que você levou? Quer que eu separe uma reposição?'),
  ('main', 'customer', 2, 'Depois da entrega', E'Olá, {nome}! Aqui é {eu}, da LIBARA.\n\nO pedido chegou certinho? Ficou alguma dúvida?'),
  ('library', null, 1, 'Sem resposta', E'Olá, {nome}! Conseguiu ver minha mensagem?\n\nSe agora não for um bom momento, me diga quando posso falar com você.'),
  ('library', null, 2, 'Agradecer e encerrar', E'Tudo bem, {nome}! Obrigado pela atenção. Se mudar de ideia, é só me chamar por aqui.'),
  ('library', null, 3, 'Marcar uma ligação', E'{nome}, prefere resolver por ligação? São uns 10 minutos. Qual horário fica bom para você?'),
  ('library', 'buyer', 1, 'Achou caro', E'Entendo, {nome}. Que preço e que quantidade fariam sentido para vocês? Assim vejo o que é possível com a equipe.'),
  ('library', 'buyer', 2, 'Vai pensar', E'Claro, {nome}! O que você ainda precisa saber para decidir: preço, prazo ou os produtos?'),
  ('library', 'buyer', 3, 'Proposta enviada', E'{nome}, acabei de enviar a proposta. Conseguiu abrir? Qualquer ajuste, me fale por aqui.'),
  ('library', 'supplier', 1, 'Pedir a nota ou a lista', E'{nome}, para avançar, consegue me mandar a nota de compra ou a lista do estoque com as quantidades?'),
  ('library', 'customer', 1, 'Oferecer ajuda', E'Olá, {nome}! Tem algum produto que seus clientes pedem e você ainda não encontrou com a gente?');
insert into public.message_scripts (kind, audience, position, title, body, field) values
  ('question', 'buyer', 1, 'O que vende', 'Quais produtos vocês mais vendem hoje?', 'products_sold'),
  ('question', 'buyer', 2, 'Quanto compra por mês', 'Em média, quanto a loja compra de mercadoria por mês?', 'purchase_potential'),
  ('question', 'buyer', 3, 'CNPJ', 'Qual é o CNPJ da loja?', 'document'),
  ('question', 'buyer', 4, 'Quem decide', 'Quem decide as compras aí na loja?', 'contact_name'),
  ('question', 'buyer', 5, 'Onde vende', 'Vocês vendem em loja física, pela internet ou nos dois?', null),
  ('question', 'buyer', 6, 'O que falta no fornecedor atual', 'O que poderia ser melhor com quem fornece para vocês hoje?', null),
  ('question', 'supplier', 1, 'Que mercadoria é', 'Que mercadoria vocês têm em estoque?', 'products'),
  ('question', 'supplier', 2, 'Quantidade', 'Quantas unidades são, mais ou menos?', 'quantity'),
  ('question', 'supplier', 3, 'Condição', 'Os produtos são novos, fora de linha ou têm caixa aberta?', 'condition'),
  ('question', 'supplier', 4, 'Há quanto tempo está parado', 'Há quanto tempo essa mercadoria está parada?', 'idle_time'),
  ('question', 'supplier', 5, 'Valor esperado', 'Quanto você espera receber pelo estoque inteiro?', 'asked_value'),
  ('question', 'supplier', 6, 'CNPJ', 'Qual é o CNPJ da empresa?', 'document'),
  ('question', 'supplier', 7, 'Quem decide', 'Quem decide a venda do estoque aí na empresa?', 'contact_name'),
  ('question', 'customer', 1, 'O que mais sai', 'O que está vendendo mais na sua loja agora?', null),
  ('question', 'customer', 2, 'O que falta', 'Falta algum produto que você gostaria de comprar com a gente?', null);
