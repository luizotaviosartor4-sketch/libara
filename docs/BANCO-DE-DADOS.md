# Banco de dados — LIBARA

PostgreSQL (Supabase). São 53 tabelas, todas com RLS. O schema fica em `supabase/migrations/`, e os
testes ficam em `supabase/tests/`.

## Módulos e tabelas

| Módulo | Tabelas |
|---|---|
| Núcleo | `profiles`, `permissions`, `role_permissions`, `user_permissions`, `settings`, `audit_logs`, `notifications`, `notification_deliveries` |
| Clientes | `customer_tiers`, `customers`, `customer_users`, `customer_addresses`, `customer_notes` |
| Catálogo | `categories`, `brands`, `products`, `product_costs`, `product_images`, `favorites` |
| Preços | `price_lists`, `price_list_items`, `discount_rules`, `quantity_breaks` |
| Pedidos | `carts`, `cart_items`, `orders`, `order_items`, `order_item_costs`, `order_notes`, `order_status_transitions`, `order_status_history`, `payments`, `payment_webhook_events` |
| Estoque | `stock_movements`, `inventory_counts`, `inventory_count_items` |
| Fornecedores | `suppliers`, `supplier_products`, `supplier_evaluations`, `purchase_orders`, `purchase_order_items` |
| Financeiro | `finance_categories`, `bank_accounts`, `receivables`, `payables`, `cash_transactions` |
| CRM | `pipeline_stages`, `leads`, `opportunities`, `crm_activities`, `proposals`, `proposal_items`, `sales_goals` |
| CRM de inteligência comercial | `crm_companies` (lojistas e fornecedores), `crm_contacts`, `crm_diagnostics`, `crm_offers` (mercadorias, inclusive paradas), `crm_demands` (procurados), `crm_matches` (oportunidades sugeridas, com nota e motivos), `crm_deals` (pipeline), `crm_representatives`, `crm_commissions`, `crm_team_members` (sócios e equipe), `crm_tasks`, `crm_kpis`, `crm_kpi_entries`; `crm_activities` ganhou empresa, negócio, contato e resultado |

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

## Permissões

O CRM de inteligência comercial acrescenta `crm.commissions` (representantes e comissões),
`crm.export` (exportações e cópia completa) e `crm.admin` (exclusões, equipe, indicadores e dados de
demonstração). Administrador e Gestor recebem as três; Comercial fica com `crm.read` e `crm.write`.
A nota de cada oportunidade vem de `crm_score_pair` (produto 40, preço 25, quantidade 15,
localização 10, condições 5, mercadoria parada 5) e é recalculada por `crm_refresh_matches`.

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

Os níveis Bronze, Prata, Ouro e VIP começam com **0% de desconto**. Os percentuais reais são
definidos pelo administrador.
