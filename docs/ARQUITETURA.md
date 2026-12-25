# Arquitetura — LIBARA OS

> O painel da equipe (`/admin`) é o LIBARA OS. A página pública, o cadastro e a área do lojista (`/conta`)
> são a porta de entrada dos clientes e foram mantidos.

## Visão geral

```
                    ┌──────────────────────────── Next.js (Vercel) ────────────────────────────┐
 Navegador ───────▶ │ middleware.ts → renova a sessão e bloqueia /admin e /conta sem login     │
 (lojista,          │                                                                          │
  funcionário,      │  (loja)/       vitrine pública + catálogo          Server Components     │
  visitante)        │  (auth)/       entrar, cadastro, senha             Server Actions        │
                    │  conta/        área do lojista                     (validação Zod)       │
                    │  admin/        painel da equipe (menu por permissão)                     │
                    │  api/          webhooks (pagamento), cron (notificações) — fases 4 e 5   │
                    │  lib/integrations/   adaptadores: pagamentos, e-mail, WhatsApp, Claude   │
                    └───────────────┬───────────────────────────────────────┬──────────────────┘
                                    │ sessão do usuário (RLS)               │ service role (servidor)
                    ┌───────────────▼───────────────────────────────────────▼──────────────────┐
                    │ Supabase: PostgreSQL + Auth + Storage                                     │
                    │  • RLS em todas as tabelas: quem lê/escreve o quê                         │
                    │  • Funções/triggers: preço, estoque, status de pedido, auditoria          │
                    └───────────────────────────────────────────────────────────────────────────┘
```

### Princípio central: o banco é a última barreira

O front-end esconde botões e menus, mas quem garante a segurança é o PostgreSQL.

- **Row Level Security** está ligado em todas as tabelas. Um lojista lê apenas as linhas da
  própria empresa (`current_customer_id()`). Um funcionário acessa somente o que suas permissões
  permitem (`has_permission('modulo.acao')`).
- **Regras críticas ficam em funções do banco:** cálculo de preço (`compute_price`), saldo de
  estoque (trigger em `stock_movements`), transições de status do pedido e aprovação de clientes
  (`set_customer_status`). Assim, nenhuma tela consegue gravar um preço, um saldo ou um status
  inválido.
- **Dados sensíveis ficam em tabelas próprias.** O RLS protege linhas, não colunas. Por isso custos
  (`product_costs`, `order_item_costs`) e anotações internas (`customer_notes`, `order_notes`) ficam
  separados das tabelas que o cliente pode ler.

## Estrutura de pastas

```
libara/
├── supabase/
│   ├── migrations/          # schema versionado (aplicado com supabase db push/reset)
│   │   ├── …0100_core.sql               perfis, permissões, auditoria, configurações, notificações
│   │   ├── …0200_customers.sql          clientes B2B, níveis, CPF/CNPJ, cadastro automático
│   │   ├── …0300_catalog.sql            categorias, marcas, produtos, imagens, custos, favoritos
│   │   ├── …0400_pricing.sql            tabelas de preço, descontos, promoções, motor de preço
│   │   ├── …0500_orders_inventory.sql   carrinho, pedidos, pagamentos, estoque, inventário
│   │   ├── …0600_finance_crm_suppliers.sql
│   │   ├── …0700_security_rls.sql       grants, views públicas e todas as políticas RLS
│   │   ├── …0800_reference_data.sql     permissões, perfis, níveis, funil, categorias, plano de contas
│   │   ├── …0900_storage.sql            buckets e políticas de arquivos
│   │   ├── …1000_hardening.sql
│   │   ├── 20261221000100_os_roles.sql        perfis CEO, COO e CCO
│   │   ├── 20261221000200_os_access.sql       permissões, proteção contra escalada, criação de acessos
│   │   ├── 20261221000300_os_multisector.sql  segmentos, árvore de categorias, quantidades fracionadas
│   │   ├── 20261221000400_os_crm_team.sql     funil, leads, fornecedores e tarefas
│   │   ├── 20261223000100_os_leads.sql        aquisição: lead ↔ funil e controle de contatos
│   │   ├── 20261223000200_os_pipeline.sql     quadro do funil e conversão de lead em cliente
│   │   ├── 20261223000300_os_customer_guard.sql  situação e crédito do cliente só por quem pode
│   │   ├── 20261223000400_os_dashboard.sql    indicadores do Dashboard comercial
│   │   ├── 20261223000500_os_dashboard_compare.sql  período anterior e vendas na curva de evolução
│   │   ├── 20261224000100_os_suppliers.sql    fornecedores: lista, gravação com segmentos e autoria
│   │   ├── 20261224000200_os_products.sql     produtos: custo e margem, código, fornecedores e fotos
│   │   ├── 20261224000300_os_stock.sql        estoque: lançamentos, reservas, desfazer e avisos
│   │   ├── 20261224000400_os_proposals.sql    propostas: preços do cliente, descontos, aprovação e situação
│   │   ├── 20261225000100_os_orders.sql       pedidos: venda, parcelas, distribuição, ocorrências e faturamento
│   │   ├── 20261226000100_os_reminders.sql    lembretes automáticos: o que avisar, a quem e o horário diário
│   │   ├── 20261227000100_os_intelligence.sql inteligência comercial: clientes, produtos e metas
│   │   ├── 20261228000100_os_ai.sql           perguntas à IA: conversas, limites e consumo
│   │   └── 20261229000100_os_reports.sql      consultas dos relatórios
│   └── tests/               # testes SQL (rodam num Postgres comum)
├── src/
│   ├── middleware.ts
│   ├── app/
│   │   ├── (loja)/          # vitrine pública
│   │   ├── (auth)/          # entrar, cadastro, recuperar/redefinir senha + actions.ts
│   │   ├── auth/callback/   # retorno dos links de e-mail
│   │   ├── conta/           # área do lojista
│   │   └── admin/           # painel da equipe
│   ├── components/ui/       # botão, campos, cartão, alerta, selo, logo (padronizados)
│   ├── components/layout/
│   ├── lib/
│   │   ├── supabase/        # clientes: server (RLS), client (navegador), admin (service role), middleware
│   │   ├── auth/            # sessão, requireStaff/requireCustomer, catálogo de permissões e menu
│   │   ├── validation/      # CPF/CNPJ, schemas Zod
│   │   ├── integrations/    # status e adaptadores das integrações externas
│   │   └── utils/
│   └── types/database.ts    # gerado por `npm run db:types`
├── scripts/                 # create-staff.mts, test-db.sh
└── docs/
```

## Autenticação e autorização

| Quem | Como entra | O que controla o acesso |
|---|---|---|
| Visitante | — | Vê categorias e a view `v_catalog`, sem custo e sem preço, a menos que `show_prices_public` esteja ligado |
| Lojista | `/cadastro` → confirma e-mail → **aprovação** pela equipe | RLS por `customer_id`. Preços e pedidos só depois de aprovado |
| Equipe | Primeiro acesso por `staff:create`; os demais em Equipe → Novo acesso | Perfil (`staff_role`) + permissões individuais |

- O cadastro pelo site cria **sempre** um cliente pendente. O papel de funcionário vem de
  `app_metadata`, que só a service role consegue gravar. Tentar se cadastrar como "admin" pelo
  formulário resulta em um cliente comum (há um teste para isso).
- Perfis: **CEO** (tudo), **COO** (operação), **CCO** (comercial e distribuição) e os operacionais
  **Gestor**, **Comercial** (funil inteiro), **SDR** (prospecção), **Closer** (fechamento), **Estoque** e **Financeiro**. **Administrador técnico** também tem acesso total.
  Exceções por pessoa (`user_permissions`) prevalecem sobre o padrão do perfil.
- Quem gerencia equipe sem ter acesso total não altera o próprio acesso, não cria CEO/administrador e só
  concede perfis e permissões que também possui (`can_assign_role`, `profiles_guard`, `user_permissions_guard`).
- O Supabase Auth insere o usuário e só depois grava o `app_metadata`. Por isso o perfil da equipe nasce no
  gatilho de UPDATE (`handle_user_access_granted`), não no de INSERT.
- O middleware só verifica se há sessão. O perfil e a permissão são verificados nos layouts e
  páginas (`requireStaff('customers.read')`) e, de novo, no banco.
- Redirecionamentos pós-login aceitam apenas caminhos internos (`safeNextPath`), o que evita
  *open redirect*.

## Segurança (checklist)

| Requisito | Implementação |
|---|---|
| Autenticação segura | Supabase Auth; `getClaims()` confere a assinatura do token a cada requisição; perfil e permissões vêm do banco |
| Senhas com hash | bcrypt no Supabase Auth; política mínima de 8 caracteres com letras e números |
| Permissões e proteção de rotas | middleware + `requireStaff/requireCustomer` + RLS |
| Validação de dados | Zod nos formulários; CHECKs, enums e funções no banco (CPF/CNPJ, CEP, UF, valores ≥ 0) |
| Cliente vê só os próprios dados | RLS testado: cliente A não enxerga cadastro, endereços ou pedidos do cliente B |
| Registro de atividades | `audit_logs` imutável: alterações em clientes, produtos, preços, financeiro, permissões; logins da equipe; aprovações |
| Proteção de informações | custos e notas internas em tabelas isoladas; `SUPABASE_SERVICE_ROLE_KEY` só no servidor; cabeçalhos CSP (frame-ancestors, form-action), HSTS e nosniff |
| Backup | Supabase Pro: backup diário + PITR. Recomendado também um `pg_dump` semanal para armazenamento externo (Fase 6) |
| Mensagens de erro | login e recuperação de senha não revelam se o e-mail existe |

## Decisões técnicas

- **Next.js + Supabase:** uma única base de código para loja, área do cliente e painel. Com o
  Supabase, não é preciso manter servidor próprio de autenticação nem de banco, e o projeto escala
  para milhares de lojistas sem mudar a arquitetura.
- **Regras no banco, não só na API:** pedidos, estoque e preços precisam ser consistentes mesmo com
  acessos simultâneos (por exemplo, dois lojistas comprando a última unidade). O trigger de estoque
  trava a linha do produto (`FOR UPDATE`) e recusa saldo negativo.
- **Motor de preço único:** a vitrine, o carrinho e o fechamento do pedido usam a mesma função SQL.
  Assim, o preço exibido é sempre o preço cobrado.
- **CNPJ alfanumérico:** a validação já aceita o novo formato da Receita Federal (IN RFB 2.229/2024),
  em vigor desde julho de 2026.
- **Integrações desacopladas:** cada serviço externo tem um adaptador com interface comum. Sem
  credenciais, a funcionalidade aparece como "não configurada", sem simulação.

## Desempenho

- `vercel.json` executa o site em São Paulo (`gru1`), a mesma região do banco. Se o banco mudar de região, mude aqui também.
- A sessão é conferida pela assinatura do token (`getClaims`), sem consultar o serviço de login a cada tela.
  Perfil, acesso desativado e permissões continuam vindo do banco em toda requisição.
- Consultas independentes rodam juntas (`Promise.all`).
- O painel usa `NavigationProgress` em vez de `loading.tsx`: a tela provisória do React segura a página por ~300 ms.
- Formulários não devem importar `lib/validation/schemas` só por constantes: isso leva o Zod para o celular.
- Não envolver o layout do painel em `<Suspense>`: o Next prende a navegação de quem toca no menu logo que a tela abre.
  A abertura da marca (`BrandLoading`) aparece durante o login; nas demais esperas, `NavigationProgress` cuida do aviso.
- A logo oficial está em vetor em `components/ui/logo.tsx`; ícones do app usam o mesmo desenho.
