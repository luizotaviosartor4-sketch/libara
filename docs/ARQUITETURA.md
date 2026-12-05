# Arquitetura — LIBARA

## Visão geral

```
                    ┌──────────────────────────── Next.js (Vercel) ────────────────────────────┐
 Navegador ───────▶ │ middleware.ts → renova a sessão e bloqueia /admin e /conta sem login     │
 (lojista,          │                                                                          │
  funcionário,      │  (loja)/       vitrine pública + catálogo          Server Components     │
  visitante)        │  (auth)/       entrar, cadastro, senha             Server Actions        │
                    │  conta/        área do lojista                     (validação Zod)       │
                    │  admin/        painel da equipe (menu por permissão)                     │
                    │  api/          webhooks (pagamento), cron (notificações) — etapas 3 e 6  │
                    │  lib/integrations/   adaptadores: pagamentos, e-mail, WhatsApp, OpenAI   │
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

- **Row Level Security** está ligado em todas as 53 tabelas. Um lojista lê apenas as linhas da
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
│   │   └── …0900_storage.sql            buckets e políticas de arquivos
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
├── scripts/                 # create-staff.ts, test-db.sh
└── docs/
```

## Autenticação e autorização

| Quem | Como entra | O que controla o acesso |
|---|---|---|
| Visitante | — | Vê categorias e a view `v_catalog`, sem custo e sem preço, a menos que `show_prices_public` esteja ligado |
| Lojista | `/cadastro` → confirma e-mail → **aprovação** pela equipe | RLS por `customer_id`. Preços e pedidos só depois de aprovado |
| Funcionário | Criado por `staff:create` (e, na Etapa 6, pela tela de equipe) | Perfil (`staff_role`) + permissões individuais |

- O cadastro pelo site cria **sempre** um cliente pendente. O papel de funcionário vem de
  `app_metadata`, que só a service role consegue gravar. Tentar se cadastrar como "admin" pelo
  formulário resulta em um cliente comum (há um teste para isso).
- Perfis padrão: **Administrador** (tudo), **Gestor** (tudo, exceto configurações, equipe e
  auditoria), **Comercial**, **Estoque** e **Financeiro**. O administrador pode conceder ou revogar
  permissões por funcionário (`user_permissions`), e essas exceções prevalecem sobre o padrão do perfil.
- O middleware só verifica se há sessão. O perfil e a permissão são verificados nos layouts e
  páginas (`requireStaff('customers.read')`) e, de novo, no banco.
- Redirecionamentos pós-login aceitam apenas caminhos internos (`safeNextPath`), o que evita
  *open redirect*.

## Segurança (checklist)

| Requisito | Implementação |
|---|---|
| Autenticação segura | Supabase Auth; `getUser()` valida o token no servidor a cada requisição |
| Senhas com hash | bcrypt no Supabase Auth; política mínima de 8 caracteres com letras e números |
| Permissões e proteção de rotas | middleware + `requireStaff/requireCustomer` + RLS |
| Validação de dados | Zod nos formulários; CHECKs, enums e funções no banco (CPF/CNPJ, CEP, UF, valores ≥ 0) |
| Cliente vê só os próprios dados | RLS testado: cliente A não enxerga cadastro, endereços ou pedidos do cliente B |
| Registro de atividades | `audit_logs` imutável: alterações em clientes, produtos, preços, financeiro, permissões; logins da equipe; aprovações |
| Proteção de informações | custos e notas internas em tabelas isoladas; `SUPABASE_SERVICE_ROLE_KEY` só no servidor; cabeçalhos HSTS, X-Frame-Options e nosniff |
| Backup | Supabase Pro: backup diário + PITR. Recomendado também um `pg_dump` semanal para armazenamento externo (Etapa 8) |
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
