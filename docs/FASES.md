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

- Curva de evolução de leads novos, contatos feitos e negócios ganhos por dia, semana ou mês, sobre o período
  anterior; funil, segmentos, aproveitamento, motivos de perda e resultado por pessoa. Filtros por período,
  segmento e responsável. Tudo sai de uma consulta (`dashboard_commercial`), no horário de Brasília.
- "Negócios ganhos" são negociações que chegaram a "Venda fechada" no funil. O faturamento vem dos pedidos (Fase 4).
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
  liberada sozinha. A saída por venda é registrada pelo pedido, no envio.
- COO, Gestor e Estoque lançam; CCO consulta e reserva.

**Parte 4, negociações (pronta):**

- Proposta com produtos, quantidades, desconto por item ou em tudo, frete, pagamento, entrega e validade. O preço de
  partida é o do cliente (nível, promoções e faixas de quantidade), recalculado pelo banco ao salvar.
- Situações: rascunho, aguardando aprovação, aguardando resposta, vencida, aceita e recusada (com motivo).
- Envio pelo WhatsApp (o sistema só abre a conversa com o texto; quem envia é a pessoa) ou em PDF. Enviada, não muda:
  cria-se uma nova versão, que encerra a anterior quando for enviada.
- Limite de desconto sem aprovação em Configurações → Propostas, por produto. Começa sem limite, até a LIBARA decidir.
- Proposta aceita não é venda nem muda a etapa do funil para "Venda fechada": quem faz isso é o pedido confirmado.
- Gravação só por funções do banco; margem só aparece para quem pode ver custo.

## ☑ Fase 4 — Pedidos, vendas e distribuição

Decisão da empresa: **a venda conta na confirmação do pedido**, não no pagamento nem na entrega.

- Pedido gerado de uma proposta com um toque, ou direto em "Novo pedido" (que cria e aceita a proposta por trás).
  Só para quem já é cliente. O estoque disponível é reservado na hora e o que falta fica indicado.
- Confirmar a venda exige cliente aprovado e define forma de pagamento e parcelas (até 24), que viram contas a
  receber. A negociação vai para "Venda fechada" e o estoque é avisado.
- Pagamento separado da entrega: dá para vender a prazo. Financeiro e gestores registram recebimento total ou
  parcial e podem desfazer. O sistema só registra, não cobra nem movimenta banco.
- Distribuição em seis situações: aguardando separação, em separação, pronto para envio, enviado, entregue e com
  ocorrência. Só fica pronto com a mercadoria toda reservada; o estoque baixa no envio; voltar uma etapa devolve.
  Também atende retirada pelo cliente.
- Ocorrência para o pedido até alguém resolver. Mercadoria devolvida inteira volta ao estoque e cancela a venda.
- Aviso ao cliente pelo WhatsApp (o sistema só abre a conversa com o texto) e PDF com linha de assinatura.
- Dashboard com faturamento, vendas, ticket médio, clientes que compraram, lucro bruto (só para quem vê custo e
  quando todos os itens têm custo), produtos, clientes e vendedores. Faturamento é o total do pedido, com frete.

Fora desta fase: devolução de parte dos itens, nota fiscal, cálculo automático de frete e cobrança automática por
PIX, boleto ou cartão (depende de escolher um serviço de pagamento).

## ☐ Fase 5 — LIBARA Intelligence e automações

**Parte 1 — Lembretes automáticos (construída).** Todo dia às 8h de Brasília o próprio banco (`pg_cron`, tarefa
`libara-lembretes`) roda `run_reminders()` e avisa no sino: contato com lead, negociação parada, proposta perto de
vencer, cliente que parou de comprar, parcela atrasada e tarefa no prazo. Prazos e liga/desliga em Configurações →
Lembretes. Cada situação avisa uma vez (`reminder_log`); negociação parada repete a cada novo período. O aviso vai para
o responsável; sem responsável ativo, para quem coordena. Mais de 3 do mesmo tipo viram um aviso só.
Nada é enviado para fora do sistema.

**Parte 2 — Inteligência comercial (construída).** Só com vendas confirmadas; pedido cancelado não conta.
- Clientes (`intel_customers`): *comprando menos* = caiu 30% ou mais sobre o período anterior, ou passou de 1,5 vez o
  próprio ritmo (exige 3 dias de compra em 12 meses); *pararam* = o prazo de Configurações → Lembretes; *maiores* = 12 meses.
- Produtos (`intel_products`): *acabando* = estoque para até 15 dias (ou o prazo do fornecedor + 7), com sugestão de compra
  para 30 dias mais a entrega; *parados* = com estoque e sem saída no período; *mais vendidos*, com a mudança.
- Metas (`goals_overview`, `save_goals`): por mês, da empresa e de cada pessoa. Mês encerrado não muda. A venda que bate a
  meta avisa no sino uma vez. Definir metas exige `crm.manage_goals`; ver exige `reports.view`.

**Parte 3 — IA (construída).** Assistente em `/admin/ia`, com Claude (Anthropic). Só lê, pela sessão de quem pergunta.
- As consultas ficam em `src/lib/ai/tools.ts`; cada uma só é oferecida a quem tem a permissão. A lista "De onde vieram os
  dados" é montada pelo sistema, não pela IA, e link que não veio de uma consulta vira texto.
- Telefone, e-mail e documentos são retirados da pergunta e das consultas antes de sair (`src/lib/ai/text.ts`).
- Escreve mensagens, mas não envia: a pessoa copia ou abre o WhatsApp.
- Limites por pessoa e da empresa, liga/desliga e consumo em Configurações → IA. Pergunta que falha não gasta o limite.
- Requer `ANTHROPIC_API_KEY` na Vercel; `ANTHROPIC_MODEL` troca o modelo. O provedor está só em `src/lib/ai/claude.ts`.
- O padrão é o Claude Haiku, o mais barato. Com um modelo maior, se ele recusar por engano, a própria Anthropic tenta com
  outro (`fallbacks`), cobrado na mesma conta.
- Testada com respostas simuladas. Falta conferir com a chave real, depois de criada a conta.

## ☐ Fase 6 — Relatórios, testes e melhorias

**Parte 1 — Relatórios (construída).** Em `/admin/relatorios`: Vendas (por data, venda, cliente, produto, vendedor,
categoria ou segmento), Estoque, Financeiro e Equipe, com período de até 2 anos.
- As contas ficam no banco (`report_sales`, `report_stock`, `report_finance`, `report_team`) e respeitam o RLS de quem abre.
  Venda conta na confirmação; pedido cancelado não conta. Cada aba só aparece para quem tem a permissão dela.
- A mesma estrutura (`src/lib/reports/build.ts`) monta a tela, a planilha e o PDF, então os três mostram os mesmos números.
- Planilha `.xlsx` em `/api/relatorios`, até 5.000 linhas; tela e PDF, até 1.000. Quando corta, avisa; o total considera tudo.
- O PDF é a impressão do próprio aparelho ("Salvar como PDF").

**Parte 2 — Testes e melhorias.** Segurança, velocidade e revisão do sistema inteiro no celular.

**SDR e closer (construída).** Funil em duas abas, Prospecção e Fechamento, com "Passar para o closer" e "Devolver para o SDR"
no quadro e na ficha do lead. Dashboard e relatório da equipe contam as duas partes em separado. Regras em
`20261231000200_os_sdr_closer.sql`; testes em `supabase/tests/17_sdr_closer.sql`.

**KPIs e auditoria (construída).** `/admin/kpis`: Resumo (status de sincronia, plano com até 3 ações, lojistas × produtos), Lojistas e
Produtos. Consultas em `20270103000100_os_kpis.sql`; regras e textos em `src/lib/kpis.ts`; testes em `supabase/tests/20_kpis.sql`.
- Regras fixas, sem IA e sem envio automático. O plano só sugere o que a pessoa tem permissão de resolver.
- Períodos em meses inteiros, porque o gasto com captação é anotado por mês. Sem dado, o indicador mostra um traço e diz o que falta.
- Qualificado: CNPJ com dígitos válidos, perfil de compra conhecido e valor de compra. A situação do CNPJ na Receita não é consultada.
- Comissão e logística são percentuais únicos em Configurações → KPIs, não o custo real de cada pedido.
- O lote vira produto pelo cartão "Loja" (ver "Lote na loja"). Lotes vendidos por fora da loja continuam sem pedido.
- O cadastro e a planilha de leads passaram a ter o campo CNPJ, com aviso de repetido.

## ☐ Libara Intelligence — oferta e demanda de lotes

- [x] Parte 1: lotes de fornecedores (cadastro, análise, publicação, reserva, arquivos, histórico) e calculadora de revenda.
- [x] Parte 2: perfil do comprador, combinação lote × lojista com nota explicada, preços de mercado e importação de lotes por CSV.
- [x] Parte 3: captação de fornecedores, páginas públicas com formulário, campanhas, consentimento, privacidade, importação com registro de erros e exportação. Publicada.
- [x] Importação por PDF e painel do WhatsApp com scripts. Publicados.
- [ ] Parte 4: acesso do fornecedor (com envio de planilha por ele), comissões, projetado × negociado × realizado e assistente com IA.

Premissas da Parte 1:
- A equipe da LIBARA cadastra os lotes. O acesso do próprio fornecedor fica para a Parte 4.
- A calculadora (`src/lib/pricing/calc.ts`) não presume imposto, comissão nem preço de mercado: em branco é "não informado", com aviso.
- Os cenários conservador e otimista vêm com valores de partida editáveis, que não são dados de mercado.
- Ao mudar uma fórmula, aumentar `CALC_VERSION`. As simulações salvas guardam a versão e o resultado da época.

Premissas da Parte 2:
- A nota (`src/lib/match/score.ts`) e a aderência (`src/lib/match/match.ts`) são regras fixas, sem IA. As escalas e os pesos são
  ponto de partida, sem validação estatística. Rever quando houver vendas. Pesos em Configurações → Lotes, somando 100.
- Sem simulação com o preço atual, sem referência de preço confiável ou com menos de 60% dos pesos preenchidos: "não avaliada".
- Vale a simulação mais nova feita depois da última mudança de preço ou quantidade, com compra a partir do menor preço aceito.
- Preço de mercado é anotado à mão, com origem e data. Referência exige 3 vendedores, mesmo produto, mesma condição, até 90 dias;
  um preço por vendedor, por unidade e sem frete. Sem coleta automática e sem importação de preços por planilha.
- O que a loja não informou nunca elimina: vira "falta confirmar". Aderência não é chance de fechar e isso está escrito nas telas.
- Pagamento e restrições de venda são texto livre: aparecem para confirmar, não entram na conta.
- Planilha entra como rascunho e com estoque não verificado, qualquer que seja o conteúdo.

Premissas da Parte 3:
- Fornecedor em captação (`supplier_leads`) é separado de lojista (`leads`) e de fornecedor cadastrado (`suppliers`). Só vira fornecedor
  por ação de alguém da equipe, com lote opcional em rascunho.
- O que a empresa declara no site entra como "possível oportunidade". "Estoque confirmado" exige escrever como foi confirmado.
- Atribuição: última campanha por onde a pessoa passou, prazo de 90 dias. Critério e prazo mudam em Campanhas, só por quem tem `settings.write`.
- Custo por lead só aparece com gasto anotado. O sistema não cria anúncio, não lê plataformas e não envia mensagem.
- Receber oportunidades é opcional e separado da autorização de contato. Ninguém é avisado sozinho: a equipe vê quem pediu.
- Descadastro vale na hora e continua valendo se o contato voltar numa planilha. Exclusão espera alguém confirmar quem pediu, com prazo de 15 dias.
- Prazo de revisão de contatos parados: 24 meses, só mostra a lista. O texto de `/privacidade` precisa de revisão jurídica.
- Exportação exige `crm.export` e motivo, fica registrada, e quem pediu para não ser contatado sai sem telefone e e-mail.

Premissas da importação por PDF e do WhatsApp:
- O PDF é lido no aparelho, sem IA (`src/lib/crm/pdf.ts`): tabela, ficha, Cartão CNPJ ou texto corrido. Foto e documento escaneado são recusados.
  A pessoa confere e corrige antes de cadastrar. Só é chamado de WhatsApp o número que o arquivo diz que é.
- `message_scripts` guarda o script da empresa, as perguntas e a biblioteca. Script e perguntas: só `crm.manage_goals`. Biblioteca: quem tem
  `crm.write` cria e edita as próprias. Nada é apagado, só arquivado. Os textos iniciais são modelos, para a empresa ajustar.
- Resposta de pergunta ligada a um campo vai para o cadastro; as outras viram anotação no histórico.
- O sistema não envia mensagem: abre o WhatsApp com o texto. O contato só é registrado quando a pessoa confirma que enviou.

Simplificação das telas (publicada):
- Regra: o que se usa todo dia fica à vista; o resto fica em partes que abrem e fecham (`src/components/ui/fold.tsx`). Nada é removido.
- Menu: sem grupo = todo dia. Os grupos abrem sozinhos na tela atual ou para quem tem até 10 itens.
- Cadastro de lead e de fornecedor: só os campos principais; um erro em campo recolhido abre a parte dele.

Toque e loja (publicado; sem mudança no banco):
- Toque: `TouchFeel` (afunda e vibra), `hit` (área maior sem mudar o desenho), alvos de pelo menos 40 px no celular, `useDragClose` (arrastar fecha janelas e o menu).
- Vitrine: prateleiras, categorias com foto, ordenar e filtrar, favoritos (tabela `favorites`), últimas buscas (só no aparelho), barra do carrinho.
- Produto: fotos em tela cheia, quantidades prontas, compra rápida, conta da revenda. Carrinho: remover com desfazer.
- Ofertas em `/admin/produtos/[id]` (`pricing.write`): `discount_rules` e `quantity_breaks`. O preço continua saindo só de `compute_price()`; vale também nas propostas novas.

Importação de produtos (publicada, com a migração `20270106000100_os_product_import.sql`):
- `/admin/produtos/importar` (`products.write`): Excel, CSV ou PDF com tabela, até 500 por vez, tudo ou nada em `import_products()`.
- "Preço" sozinho não diz de quem é: a tela pergunta se é o custo da LIBARA ou o preço do lojista. Com custo, o preço sai do percentual informado.
- A quantidade só entra no estoque se a pessoa marcar, e como contagem. Produto já cadastrado (código, código de barras ou nome) não entra de novo nem é alterado.
- Marca no cadastro do produto (`set_product_brand`).

Lote na loja (migração `20270107000100_os_lot_store.sql`):
- Botão "Colocar na loja" em `/admin/lotes/[id]` (`lots.write` e `products.write`): `lot_to_store()` cria um produto por lote (`products.lot_id`) e, depois, atualiza e reativa o mesmo.
- Uma quantidade só: o envio do pedido baixa no lote; a correção no lote muda o produto. Acabou, o lote vira vendido. Custo = preço pedido no lote.
- Lote fora do ar ou com impedimento (prazo, validade) sai da vitrine e do carrinho na hora. Não se reserva nem encerra lote com pedido da loja em aberto.
- A mercadoria está com o fornecedor: não soma no valor do estoque e não aceita entrada, saída ou contagem manual.
- O lojista vê condição, validade, garantia, certificação e restrições (`products.specs`), nunca o fornecedor. As fotos são copiadas uma a uma, por escolha.

**Lojista ou fornecedor**

- Cor e ícone únicos no sistema (`src/components/ui/side.tsx`): carrinho azul = lojista (`leads`, `customers`); caixa laranja = fornecedor (`supplier_leads`, `suppliers`).
- `/admin/aquisicao` e `/admin/captacao` têm a mesma troca no topo; `/admin/whatsapp` separa Lojistas, Fornecedores, Clientes e Todos.
- `side_suspects()` aponta quem parece estar do lado errado: mesma empresa nos dois (`v_both_sides`: CNPJ, telefone ou nome e cidade) ou palpite pelo nome (`company_side()`). A equipe decide: "É lojista"/"É fornecedor" grava `side_checked_at`.
- `switch_side()` muda de lado ou junta os dois cadastros, com contatos, tarefas, autorizações, bloqueio e origem; o que só existe de um lado vira anotação. Não vale para quem já é cliente, já virou fornecedor, está com o closer ou tem proposta.
- A importação avisa quando a empresa já está do outro lado ou o nome parece de outro tipo.

**Oferta no lote**

- Só para produto que veio de um lote e aceita ofertas (`products.accepts_offers`, escolhido em "Colocar na loja").
- `lot_offers` + `v_lot_offers`: o lojista propõe quantidade e preço (`make_offer`), a equipe responde em `/admin/negociacoes/ofertas` (`answer_offer`, `refuse_offer`) e o lojista fecha em `/conta/ofertas` (`close_offer`). O pedido só nasce nessa confirmação, com o preço combinado e o estoque reservado.
- Responder com os mesmos números aceita; com outros, é contraproposta. A resposta tem prazo de 1, 2, 3 ou 7 dias e a oferta não segura estoque.
- Vender abaixo do que o fornecedor pede, ou além do limite de desconto, exige `pricing.write`. O lojista nunca vê custo, mínimo do fornecedor nem número do lote.
- Uma oferta por vez em cada produto, até 5 por dia. Nada é enviado sozinho: o aviso ao lojista é um botão do WhatsApp com o texto pronto.

**Regra de revenda** (migração `20270110000100_os_resale_rules.sql`)

- No lote: canais, estados e cidades onde o fornecedor não quer a mercadoria (`lots.blocked_channels`, `blocked_states`, `blocked_cities`). O texto sai só de `resale_text()`.
- `resale_block()` impede a compra quando nenhum endereço da loja serve, quando a entrega vai para um lugar proibido ou quando a loja só vende onde é proibido (`buyer_profiles.channels`). Vale no carrinho, na oferta, no pedido da loja, no pedido da equipe (gatilho em `order_items`) e na troca do endereço de entrega (gatilho em `orders`).
- O lojista marca que leu. `place_order` e `close_offer` recebem os textos aceitos (`p_rules`) e comparam com a regra atual; se ela mudou, ele lê de novo. O pedido guarda a regra (`order_items.resale_rule`) e a hora do aceite (`orders.resale_accepted_at`). Pedido feito pela equipe leva a regra, sem aceite.
- Visitante não vê a regra. O nome do fornecedor nunca aparece, mas uma cidade proibida pode dar pista de onde ele fica.
- `/vender-estoque` e a captação têm "Onde não pode ser vendido" (`supplier_leads.resale_note`), em texto livre. Ao criar o lote, vira observação da equipe; alguém marca a regra no lote.
- O sistema não fiscaliza anúncios: o aceite é o registro para cobrar depois.

**Área do fornecedor** (migrações `20270111000100_os_supplier_kind.sql` e `20270111000200_os_supplier_area.sql`)

- Terceiro tipo de login (`profiles.kind = 'supplier'`, ligado por `supplier_users`). A equipe com `suppliers.write` libera, troca a senha e retira na ficha do fornecedor; precisa de `SUPABASE_SERVICE_ROLE_KEY`. Fornecedor inativo ou acesso retirado: sai na tela seguinte. Um e-mail serve a um lado só.
- `/fornecedor` mostra os lotes por momento (separar, atenção, à venda, em análise, encerrados); `/fornecedor/lotes/[id]` traz quantidades, vendas e fotos; `/fornecedor/oferecer` cria um lote em rascunho; `/fornecedor/conta` tem os dados e a senha.
- Ele não lê tabela de lote, pedido ou cliente: só `my_supplier()`, `supplier_lots()` e `supplier_lot()`, que descobrem quem é pelo login. Nunca saem comprador, cidade da entrega, preço da loja, nota, comprovações nem textos da equipe. Lote devolvido aparece como "Precisa de ajuste", com o que falta e sem o motivo escrito.
- Contas do lote: restam + aguardando confirmação + vendido = total. "Para separar" faz parte do vendido. Lote marcado como vendido fora da loja conta inteiro.
- `supplier_offer_lot()` aceita só os campos do fornecedor, exige autorização e avisa quem tem `lots.write`; até 20 por dia. "Onde não pode ser vendido" vira observação para a equipe marcar a regra.
- Fotos: ele envia e remove as próprias até o lote ser aprovado (8 por lote). Documentos são só da equipe.
- O app não mostra valor a receber nem data de pagamento: isso ainda não é controlado aqui.
