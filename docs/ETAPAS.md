# Andamento por etapas

## ✔ Etapa 1 — Arquitetura, estrutura, banco de dados e autenticação (concluída)

**Entregue**

- Arquitetura e estrutura de pastas Next.js 15, TypeScript e Tailwind 4, com tokens visuais da marca
  (azul-marinho, branco, cinza e azul de destaque).
- **Banco completo para todas as etapas:** 53 tabelas, enums, índices (incluindo busca textual e
  trigram para nome e SKU), triggers e funções.
- **RLS em 100% das tabelas**, com permissões por perfil e por funcionário.
- Regras de negócio no banco: cadastro automático, aprovação de cliente, motor de preços B2B,
  estoque com custo médio, fluxo de status do pedido, auditoria imutável e notificações.
- Autenticação: login, cadastro empresarial (CPF/CNPJ, inclusive alfanumérico, e CEP com
  preenchimento automático), confirmação de e-mail, recuperação e redefinição de senha, saída e
  proteção de rotas.
- Área do lojista (`/conta`): status do cadastro, dados da empresa, condições comerciais e endereços.
- Painel (`/admin`): menu montado conforme as permissões, visão geral com contagens reais, status das
  integrações e **fila de aprovação de clientes** (aprovar, reprovar, bloquear e desbloquear, com motivo).
- Página inicial com categorias vindas do banco.
- Script para criar o primeiro administrador e outros funcionários.
- Documentação: README, arquitetura, banco, integrações e este arquivo.

**Testado**

- 72 verificações SQL num PostgreSQL 16 real, cobrindo isolamento entre clientes, bloqueio de
  autopromoção, permissões, motor de preço, estoque, transições de pedido e acesso de visitante.
- Testes unitários de CPF/CNPJ, de redirecionamento seguro e do menu por permissão.
- Validação do cadastro com Zod v4.
- Checagem de tipos do código da aplicação.

**Limitação desta entrega:** o ambiente em que a etapa foi feita não tinha acesso ao npm. Por isso,
`npm install` e `next build` não foram executados aqui. Rode-os na primeira instalação (README); se
aparecer qualquer erro de build, ele é corrigido no início da Etapa 2.

**Testes encontraram e já corrigiram**

- As extensões instaladas no schema `public` ficavam bloqueadas pela revogação de permissões. Elas
  foram movidas para o schema `extensions`, que é o padrão do Supabase.
- Custos e anotações internas estavam em tabelas que o cliente pode ler e foram isolados.
- A função `setting()` expunha configurações privadas e foi substituída por `public_setting()`.

## ☐ Etapa 2 — Loja online, catálogo e cadastro de clientes

Vitrine (destaques, mais vendidos, novidades, ofertas, recomendados), catálogo com filtros e busca
com sugestões, página do produto, admin de produtos, categorias, marcas e imagens, admin de preços
(níveis, tabelas, descontos e promoções), detalhe do cliente, notas, compradores adicionais e
favoritos.

## ☐ Etapa 3 — Carrinho, pedidos e pagamentos

Carrinho persistente, função `place_order` (preço, pedido mínimo, reserva e baixa de estoque),
frete, comprovante, cancelamento conforme as regras, adaptadores de gateway e webhook.

## ☐ Etapa 4 — Dashboard administrativo e estoque

Indicadores e gráficos com filtros de período, entradas e saídas, inventário, ajustes, alertas e
valor do estoque.

## ☐ Etapa 5 — Financeiro, CRM e fornecedores

**CRM de inteligência comercial — feito antes do restante da etapa** (`/admin/crm`, migração
`20261213000100_crm_intelligence.sql`, testes em `supabase/tests/02_crm_intelligence.sql`):
painel executivo, cadastro completo de lojistas e fornecedores com contatos, diagnóstico do lojista
com nota de potencial, mercadorias (inclusive paradas) e procurados, motor de oportunidades que cruza
oferta e procura e explica cada nota, pipeline de negócios, representantes e comissões automáticas,
atividades e tarefas, sócios com indicadores, inteligência de mercado, relatórios com exportação CSV e
cópia completa, histórico de alterações por registro, dados de demonstração isolados e assistente de
IA (Claude). Financeiro e o módulo de fornecedores de compra continuam pendentes.

## ☐ Etapa 6 — Relatórios (PDF/Excel), equipe e permissões, notificações por e-mail e WhatsApp

## ☐ Etapa 7 — Inteligência artificial e automações

## ☐ Etapa 8 — Testes, segurança, otimização e publicação
