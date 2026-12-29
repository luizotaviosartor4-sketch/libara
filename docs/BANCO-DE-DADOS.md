# Banco de dados — LIBARA OS

PostgreSQL (Supabase). Todas as tabelas têm RLS (há um teste para isso). O schema fica em `supabase/migrations/`, e os
testes ficam em `supabase/tests/`.

## Módulos e tabelas

| Módulo | Tabelas |
|---|---|
| Núcleo | `profiles`, `permissions`, `role_permissions`, `user_permissions`, `settings`, `audit_logs`, `notifications`, `notification_deliveries` |
| Segmentos | `segments` (usado por clientes, leads, fornecedores e categorias) |
| Clientes | `customer_tiers`, `customers`, `customer_users`, `customer_addresses`, `customer_notes` |
| Catálogo | `categories`, `brands`, `products`, `product_costs`, `product_images`, `favorites` |
| Preços | `price_lists`, `price_list_items`, `discount_rules`, `quantity_breaks` |
| Pedidos | `carts`, `cart_items`, `orders`, `order_items`, `order_item_costs`, `order_notes`, `order_status_transitions`, `order_status_history`, `payments`, `payment_webhook_events` |
| Estoque | `stock_movements`, `stock_reservations`, `inventory_counts`, `inventory_count_items` |
| Fornecedores | `suppliers`, `supplier_segments`, `supplier_products`, `supplier_negotiations`, `supplier_evaluations`, `purchase_orders`, `purchase_order_items` |
| Financeiro | `finance_categories`, `bank_accounts`, `receivables`, `payables`, `cash_transactions` |
| Equipe | `tasks` |
| CRM | `pipeline_stages`, `leads`, `opportunities`, `opportunity_stage_history`, `opportunity_handoffs`, `crm_activities`, `proposals`, `proposal_items`, `sales_goals`, visão `v_leads` |
| Captação | `supplier_leads`, `supplier_lead_history`, `campaigns`, `captures`, `import_runs`, `data_exports`, visão `v_supplier_leads` |
| Scripts | `message_scripts` (script da empresa, perguntas de qualificação e biblioteca de mensagens de WhatsApp) |
| Privacidade | `contact_consents`, `contact_blocks`, `privacy_requests`, `public_attempts` |

## Relacionamentos principais

```
auth.users 1─1 profiles ─┬─ (staff) role_permissions / user_permissions
                         └─ (customer) customer_users N─1 customers ─┬─ customer_addresses
                                                                     ├─ customer_tiers (nível)
                                                                     ├─ price_lists (tabela personalizada)
                                                                     ├─ carts ─ cart_items ─ products
                                                                     ├─ orders ─┬─ order_items ─ products
                                                                     │          ├─ order_status_history
                                                                     │          └─ payments
                                                                     └─ receivables
products ─┬─ categories (árvore) · brands · product_images · product_costs
          ├─ stock_movements (toda entrada/saída)
          └─ supplier_products ─ suppliers ─ purchase_orders ─ payables
leads ─ opportunities (pipeline_stages) ─ crm_activities · proposals
```

## Regras implementadas no banco

| Regra | Onde |
|---|---|
| CPF/CNPJ válido (inclui CNPJ alfanumérico) e único | `is_valid_cpf`, `is_valid_cnpj`, CHECK em `customers` |
| Cadastro pelo site cria perfil, cliente pendente, endereço e notifica quem aprova | trigger `handle_new_user` |
| Cliente não altera status, nível, tabela de preço, limite nem documento | trigger `customers_guard` |
| Aprovar, reprovar ou bloquear exige permissão e motivo, é auditado e notifica o cliente | `set_customer_status` |
| Preço = lista (ou tabela personalizada) × nível × melhor regra × faixa de quantidade, com teto | `compute_price`, `my_price`, `my_prices` |
| Saldo de estoque só muda por movimentação; sem saldo negativo; custo médio ponderado | trigger `apply_stock_movement` |
| Alerta de estoque baixo ao cruzar o mínimo | idem → `notify_staff` |
| Venda = pedido confirmado; cria as parcelas, congela o custo e fecha a negociação | `confirm_order` |
| Pedido só fica pronto com tudo reservado; o envio baixa o estoque; voltar ou devolver repõe | `advance_order`, `resolve_order_issue` |
| Pedidos, parcelas e etapas só mudam pelas funções (sem gravação direta) | `create_order`, `confirm_order`, `advance_order`, `cancel_order`, `receive_payment` e outras |
| Pedido só segue transições válidas; histórico automático; datas de pagamento, envio e entrega | trigger `orders_status_guard` |
| Movimentações, histórico de status e auditoria são imutáveis | trigger `forbid_mutation` |
| Número do pedido `LBAAMM-000001` | default em `orders.number` |

### Exemplo do motor de preço (coberto pelos testes)

Considere um produto de R$ 20,00, um cliente Bronze com 5% de desconto, a promoção "Semana dos cabos"
com 10% na categoria e uma regra geral de 3%:

- Com 1 unidade: 20,00 × 0,95 × 0,90 = **R$ 17,10**. Prevalece a melhor regra (10%); os 3% não se
  somam a ela.
- Com 50 unidades ou mais, entra também a faixa de quantidade de 4%: 17,10 × 0,96 = **R$ 16,42**.
- Se o teto de desconto estiver configurado em 15%, o preço fica em **R$ 17,00**.

### Regras acrescentadas no LIBARA OS

| Regra | Onde |
|---|---|
| Categoria não entra em ciclo; não é excluída com subcategorias ou produtos; slug automático | trigger `categories_guard` |
| Fração só em produto com `allow_fraction` (kg, m, L) | trigger `check_item_quantity` |
| Segmento informado pelo lojista é vinculado ao segmento cadastrado | trigger `customers_match_segment` |
| Etapa do funil define ganho/perda; perda exige motivo; histórico imutável para usuários | `opportunities_stage_guard`, `opportunities_stage_log` |
| Situação do cliente muda só por `set_customer_status`; nível, tabela e crédito exigem `customers.approve` ou `pricing.write` | `customers_approval_guard` |
| Lead vira cliente uma única vez, só pela função própria; exige `crm.write` e `customers.write` | `convert_lead`, `leads_conversion_guard` |
| Tarefa só para pessoa ativa; responsável é notificado | `tasks_guard`, `tasks_notify` |

## SDR e closer

O funil tem duas partes (`pipeline_stages.closing`): prospecção, etapas 1 a 3, e fechamento, etapas 4 a 6. "Perdido" guarda
a parte em que a loja estava (`opportunities.closing`).

- `crm.write` prospecta (leads, contatos, etapas 1 a 3). `sales.write` vende (propostas, pedidos, frete, etapas 4 a 6). O perfil
  SDR tem só a primeira; Comercial, Closer, Gestor e CCO têm as duas.
- A loja passa por `pass_to_closer` (resumo obrigatório) e volta por `return_to_sdr` (motivo obrigatório). As duas trocam o
  responsável da oportunidade e do lead, gravam `opportunity_handoffs` e avisam no sino. Direto na tabela, o gatilho
  `opportunities_handoff_guard` recusa.
- Se o closer envia a proposta antes da passagem, ele assume e o SDR continua registrado.
- `v_handoffs` traz as passagens que valeram: loja devolvida não conta.

## Lotes de fornecedores

Lote é a mercadoria parada que um fornecedor quer vender. Não é estoque da LIBARA e não mexe em `products` nem em `stock_movements`.

- `lots` (dados, comprovação e situação), `lot_events` (histórico com antes e depois), `lot_files` (fotos e PDF no bucket privado
  `lots`, abertos por link de uma hora) e `lot_simulations` (premissas digitadas, resultado e versão das fórmulas).
- Situações: rascunho → em análise → aprovado ou devolvido → publicado → reservado → vendido ou encerrado. "Publicado" ainda é interno.
- O lote só muda por `save_lot`, `set_lot_status` e `delete_lot` (só rascunho). `lot_missing` diz o que falta para analisar;
  `lot_blockers` diz o que impede de publicar (estoque não confirmado, sem quantidade, prazo ou validade vencidos).
- Lote aprovado que muda volta para análise, a menos que quem mudou possa aprovar. Reservado, vendido e encerrado não se editam.
- Permissões: `lots.read` (Gestor, COO, CCO, Comercial, SDR, Closer, Estoque), `lots.write` (Gestor, COO, CCO) e
  `lots.approve` (Gestor, COO). Reservar e vender: `sales.write` ou `lots.write`. Quem não vê fornecedores não vê o nome dele no lote.
- `lots.legal_issue`: impedimento legal; preenchido, entra em `lot_blockers` e impede publicar.
- `import_lots` grava de 1 a 500 linhas (todas ou nenhuma), sempre como rascunho não verificado.
- `buyer_profiles`: o que a loja procura, um por lead ou por cliente. Quando o lead vira cliente, o perfil vai junto. Lead é visto com
  `crm.read`, cliente com `customers.read`; grava quem tem `crm.write`. `v_buyers` traz nome, cidade e se pode receber oferta.
- `buyer_demand()` devolve os perfis sem dizer de quem são: a nota do lote sai igual para toda a equipe.
- `market_prices`: preços anotados por lote. Não se altera: apaga e anota de novo. Apaga quem anotou ou quem tem `lots.write`.
- `settings.lot_score`: pesos da nota.

## Captação, campanhas e privacidade

- Visitante não grava em tabela nenhuma: `public_capture` e `public_privacy_request` conferem os dados, limitam tentativas
  (`public_attempts`, com o endereço embaralhado) e gravam. `settings.capture` abre e fecha cada formulário.
- `captures`: um registro por formulário, com UTM, site de onde veio e campanha. `contact_consents`: o que a pessoa autorizou ou retirou.
- `contact_blocks`: contatos que pediram para não ser procurados, guardados como código. Bloqueado só recebe anotação.
- `import_contacts` grava as linhas válidas e guarda as recusadas em `import_runs`, com o motivo. O registro não se apaga.
- `convert_supplier_lead` cria o fornecedor e, se houver produto e quantidade, um lote em rascunho, com a mesma situação de estoque da captação.
- `erase_contact` e `answer_privacy_request`: só `settings.write`. Cliente e fornecedor cadastrados não são apagados por ali.
- `campaign_report(público, de, até)` e `supplier_funnel()`: só leitura, com a permissão conferida dentro.
- `crm.export`: Gestor e CCO, além de CEO e Admin.

## KPIs

- `marketing_spend`: gasto com captação por mês e origem. Lê quem tem `reports.view` e `crm.read`; anota e apaga quem tem `crm.manage_goals`.
- `kpi_leads(de, até)` e `kpi_products(de, até)`: só leitura, `security definer` com a permissão conferida dentro. Estoque, custos, leads e
  lotes só saem para quem já pode vê-los.
- `settings.kpi_targets`: prazo do primeiro contato, dias de estoque parado, margem mínima, comissão e logística (nulo = não definido).

## Permissões dos perfis executivos

O **CEO** tem todas. Os padrões abaixo podem ser ajustados por pessoa.

| Área | COO | CCO |
|---|---|---|
| Leads, funil, propostas e metas | — | ver e editar |
| Clientes | ver | ver, editar e aprovar |
| Preços e condições | — | editar |
| Produtos e categorias | ver e editar | ver |
| Estoque | ver e lançar | ver |
| Fornecedores | ver e editar | ver |
| Pedidos e distribuição | ver e editar | ver e editar |
| Segmentos | editar | editar |
| Tarefas de todos | sim | sim |
| Relatórios e IA | sim | sim |
| Financeiro, configurações, equipe e auditoria | — | — |

## Permissões dos perfis operacionais

| Código | Admin | Gestor | Comercial | Estoque | Financeiro |
|---|:-:|:-:|:-:|:-:|:-:|
| dashboard.view | ✔ | ✔ | ✔ | ✔ | ✔ |
| products.read / write | ✔ | ✔ | leitura | ✔ | — |
| inventory.read / write | ✔ | ✔ | — | ✔ | — |
| customers.read / write | ✔ | ✔ | ✔ | — | leitura |
| customers.approve | ✔ | ✔ | — | — | — |
| pricing.write | ✔ | ✔ | — | — | — |
| orders.read / write | ✔ | ✔ | leitura | ✔ | leitura |
| finance.read / write | ✔ | ✔ | — | — | ✔ |
| crm.read / write | ✔ | ✔ | ✔ | — | — |
| crm.manage_goals | ✔ | ✔ | — | — | — |
| suppliers.read / write | ✔ | ✔ | — | leitura | leitura |
| reports.view | ✔ | ✔ | ✔ | ✔ | ✔ |
| reports.finance | ✔ | ✔ | — | — | ✔ |
| ai.use | ✔ | ✔ | ✔ | ✔ | ✔ |
| segments.write, tasks.manage | ✔ | ✔ | — | — | — |
| settings.write, staff.manage, audit.read | ✔ | — | — | — | — |

Os padrões ficam em `role_permissions`. As exceções por funcionário ficam em `user_permissions` e
prevalecem sobre o perfil.

## Configurações (`settings`)

| Chave | Padrão | Uso |
|---|---|---|
| `company` | dados vazios | Nome, CNPJ, contato exibidos na loja/comprovantes |
| `min_order_amount` | 0 | Pedido mínimo geral (o nível pode sobrescrever) |
| `show_prices_public` | false | Mostrar preço para visitantes |
| `default_tier_code` | bronze | Nível atribuído na aprovação |
| `max_total_discount_percent` | 60 | Teto do desconto acumulado |
| `allow_negative_stock` | false | Permitir venda sem saldo |
| `order_cancel_allowed_statuses` | aguardando/aprovado | Quando o cliente pode cancelar |
| `new_product_days` | 45 | Janela de "lançamentos" |
| `attribution` | última campanha, 90 dias | Como a venda é ligada à campanha |
| `capture` | os dois abertos | Formulários do site (pública) |
| `privacy` | 24 meses | Quando revisar contatos parados |

Os níveis Bronze, Prata, Ouro e VIP começam com **0% de desconto**. Os percentuais reais são
definidos pelo administrador.
