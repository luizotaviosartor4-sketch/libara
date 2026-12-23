# LIBARA OS — andamento por fases

Regra do projeto: uma fase só começa depois que a anterior for validada. Módulos ainda não entregues
aparecem no menu identificados com a fase, sem link. Nenhuma tela usa dados fictícios.

## ✔ Fase 1 — Arquitetura, autenticação, banco de dados e layout

**Entregue**

- Perfis **CEO, COO e CCO** com permissões próprias, além de perfis operacionais (Gestor, Comercial,
  Estoque, Financeiro). O CEO ajusta permissões por pessoa.
- **Equipe:** criar acesso com senha provisória, mudar perfil, desativar (efeito imediato) e exceções
  de permissão.
- **Configurações:** dados da empresa, segmentos, categorias e subcategorias (árvore livre) e situação
  das integrações.
- **Multissetorial:** nenhuma categoria ou segmento vem imposto; quantidades fracionadas (kg, m, L) por
  produto; textos públicos sem referência a um setor específico.
- **Layout:** menu com os 15 módulos conforme a permissão, versão para celular, notificações internas.
- **PWA:** instalável no computador e no celular; sem internet, mostra um aviso (nunca dados antigos).
- **CRM (base):** consulta e aprovação de cadastros de lojistas, preservada da versão anterior.
- Estrutura no banco para as fases seguintes: funil com 7 etapas e histórico, campos de lead e
  classificação A/B/C, segmentos e negociações de fornecedores, tarefas.

**Problemas herdados que foram corrigidos**

- Nenhum acesso de equipe podia ser criado: o gatilho não considerava a ordem em que o Supabase Auth
  grava o `staff_role`.
- O script `staff:create` não executava e a checagem de tipos falhava (o que impediria o build).
- Quem tivesse só "gerenciar equipe" podia se promover a administrador.
- Um login sem perfil entrava em redirecionamento infinito.

**Testes:** 126 verificações SQL, 12 testes unitários e um roteiro de 52 verificações no navegador contra
um Supabase local real (três perfis, lojista, celular e modo sem internet).

## ✅ Fase 2 — Dashboard, aquisição, CRM e funil (concluída)

**Parte 1, aquisição de lojistas (pronta):**

- Cadastro e edição de leads com todos os campos pedidos, classificação A/B/C e aviso de telefone repetido.
- Controle de contatos: registro no histórico, próximo contato, atrasados, de hoje e sem agendamento.
- Busca sem acento e filtros por etapa, classe, segmento, responsável, estado e próximo contato.
- Todo lead entra no funil ao ser cadastrado. A etapa do funil é a situação do lead: "Perdido" exige motivo
  e cancela o próximo contato; mudar a etapa de novo retoma o lead.
- WhatsApp e ligação apenas abrem o aplicativo; o sistema não envia nada sozinho.

**Parte 2, funil visual e conversão (pronta):**

- Quadro com as 7 etapas, quantidade e potencial de cada uma: etapas que abrem no toque (celular) ou
  colunas com arrastar e soltar (computador). Busca e filtros por responsável e segmento.
- A mudança aparece na hora, pode ser desfeita e volta ao lugar se o servidor recusar. Perda exige motivo.
- "Transformar em cliente" cria o cadastro a partir do lead, com o histórico de contatos. Quem aprova
  cadastros já cria aprovado; os demais, aguardando aprovação. Documento já cadastrado liga ao cliente existente.
- Tela de Clientes refeita: situações em cartões, busca enquanto digita e atalhos de contato.

**Pendência conhecida:** com o processador muito sobrecarregado, o React às vezes refaz a tela ao abrir
(erro 418, cerca de 5% dos carregamentos no teste de carga; já ocorria antes da parte 2). Não perde dados.

**Parte 3, ficha do cliente e tarefas (pronta):**

- Ficha com atalhos de contato, histórico completo (contatos, etapas e aprovação), último e próximo contato,
  negociações (entram no funil), tarefas, edição dos dados e situação do cadastro.
- Tarefas com prazo, prioridade, responsável e situação, agrupadas em atrasadas, de hoje e próximas. Podem
  ser ligadas a um lead ou cliente. Quem gerencia tarefas vê e distribui as da equipe; o responsável é avisado.
- Segurança: situação, nível e limite de crédito do cliente não podem mais ser gravados direto na tabela
  por quem só tem `customers.write`.

**Parte 4, Dashboard e importação (pronta):**

- Curva de evolução de leads novos, contatos feitos e vendas fechadas por dia, semana ou mês, sobre o período
  anterior; funil, segmentos, aproveitamento, motivos de perda e resultado por pessoa. Filtros por período,
  segmento e responsável. Tudo sai de uma consulta (`dashboard_commercial`), no horário de Brasília.
- "Vendas fechadas" são negociações que chegaram a essa etapa do funil. O faturamento entra na Fase 4.
- Importação de .xlsx e .csv (até 500 por vez): reconhece as colunas, confere antes e aponta por linha o que
  tem erro ou é repetido (telefone, ou nome e cidade). Grava todas as lojas certas ou nenhuma.

## ☑ Fase 3 — Fornecedores, produtos, estoque e negociações

**Parte 1, fornecedores (pronta):**

- Cadastro com contato, segmentos atendidos, produtos disponíveis, prazo de entrega, pagamento, condições e
  observações. Documento é opcional e não se repete. Busca sem acento, filtro por segmento e situação.
- Ficha com histórico de negociações (condições, valor, situação e próximo retorno), avaliação de qualidade,
  entrega, preço e atendimento, e tarefas ligadas ao fornecedor. Inativar guarda o histórico.
- COO, CEO e administrador alteram; CCO consulta. A autoria de negociações e avaliações é definida pelo banco.

**Parte 2, produtos (pronta):**

- Cadastro com código automático, categoria e subcategoria, custo, preço, preço sugerido ao lojista, unidade,
  quantidade mínima, aviso de estoque, código de barras e NCM. A margem aparece ao digitar.
- Até 8 fotos por produto, reduzidas no aparelho antes do envio; capa e remoção.
- Vários fornecedores por produto, com comparação de preço e um principal. Produtos aparecem na ficha do fornecedor.
- Custo: informado ou vindo do fornecedor principal até a primeira compra; depois é a média das entradas e não se
  edita. Quem não tem acesso a custos vê só o preço.

**Parte 3, estoque (pronta):**

- Entrada (compra, devolução ou outra), saída com motivo, contagem que lança só a diferença, e reserva para cliente.
  Antes de salvar, a tela mostra o saldo novo, o total da compra e o custo médio.
- O último lançamento manual pode ser desfeito, devolvendo saldo e custo. Nada é apagado do histórico.
- Aviso ao ficar baixo e ao acabar, pelo saldo disponível (estoque menos reservas). Mercadoria parada: dias sem saída.
- Todo lançamento passa por `register_stock`; envio repetido não lança duas vezes. Reserva vencida é marcada, não
  liberada sozinha. A saída por venda será registrada pelos pedidos, na Fase 4.
- COO, Gestor e Estoque lançam; CCO consulta e reserva.

**Parte 4, negociações (pronta):**

- Proposta com produtos, quantidades, desconto por item ou em tudo, frete, pagamento, entrega e validade. O preço de
  partida é o do cliente (nível, promoções e faixas de quantidade), recalculado pelo banco ao salvar.
- Situações: rascunho, aguardando aprovação, aguardando resposta, vencida, aceita e recusada (com motivo).
- Envio pelo WhatsApp (o sistema só abre a conversa com o texto; quem envia é a pessoa) ou em PDF. Enviada, não muda:
  cria-se uma nova versão, que encerra a anterior quando for enviada.
- Limite de desconto sem aprovação em Configurações → Propostas, por produto. Começa sem limite, até a LIBARA decidir.
- Proposta aceita não é venda nem muda a etapa do funil para "Venda fechada": isso fica para o pedido, na Fase 4.
- Gravação só por funções do banco; margem só aparece para quem pode ver custo.

## ☐ Fase 4 — Vendas, pedidos e distribuição

Proposta aceita → pedido → venda. Decisões previstas para esta fase:

- **Separar pagamento de distribuição.** Hoje `orders.status` mistura os dois e só libera a separação
  depois do pagamento, o que não atende venda a prazo. A distribuição terá situação própria: aguardando
  separação, em separação, pronto para envio, enviado, entregue, com ocorrência.
- Definir com a empresa **quando um pedido conta como venda realizada** (confirmação, pagamento ou
  entrega), porque isso muda faturamento e ticket médio.

## ☐ Fase 5 — LIBARA Intelligence e automações

Assistente com OpenAI limitado aos dados que a pessoa já pode ver, recomendações com a fonte dos números,
lembretes e alertas. Toda ação externa, como enviar mensagem, exigirá autorização. Requer `OPENAI_API_KEY`.

## ☐ Fase 6 — Relatórios, testes e melhorias
