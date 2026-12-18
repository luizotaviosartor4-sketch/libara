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

## ✔ Etapa 2 — Loja online, catálogo e cadastro de clientes (concluída)

**Entregue — loja**

- Página inicial com vitrines reais: **recomendados para você**, **ofertas**, **destaques**, **mais
  vendidos** (90 dias) e **lançamentos**. Vitrine vazia não aparece; nada é fictício.
- Menu de categorias, busca no topo com **sugestões enquanto digita** (produtos com foto, categorias
  e marcas; navegável pelo teclado).
- Catálogo `/produtos` com filtros por categoria (inclui subcategorias), marca, "somente em estoque",
  ofertas e lançamentos; ordenação (relevância, destaques, mais vendidos, lançamentos, nome) e paginação.
- Página do produto `/produto/[slug]`: galeria, disponibilidade, descrição, especificações técnicas,
  venda mínima e múltiplo, **tabela de desconto por quantidade** com o preço real de cada faixa,
  **simulador de quantidade** e produtos da mesma categoria.
- Preço conforme quem vê: cliente aprovado recebe o preço calculado pelo banco (com o de lista
  riscado e o % de desconto); visitante vê "Entre para ver o preço" (ou o preço público, se ligado);
  pendente vê o aviso de análise.
- **Favoritos**: coração nos cards e na página do produto, e a página `/conta/favoritos`.

**Entregue — painel**

- **Produtos** (`/admin/produtos`): lista com busca por nome/SKU/EAN, filtros (categoria, marca,
  situação, estoque baixo) e paginação; cadastro e edição completos (preço de tabela e sugerido,
  unidade, venda mínima e múltiplo, estoque mínimo, peso e medidas, EAN e NCM, especificações em
  linhas, destaque, lançamento, ativo); **upload de fotos** para o Supabase Storage, capa e exclusão;
  custo médio e margem para quem tem acesso a custos; desativar/reativar.
- **Categorias** em árvore (subcategorias, ordem, ativa) e **marcas** (marca própria, ativa).
- **Preços e condições** (`/admin/precos`): níveis de cliente (desconto, pedido mínimo, prazo, frete
  grátis), **tabelas de preço** personalizadas por produto e vigência, **descontos e promoções** por
  categoria/marca/produto para todos, um nível ou um cliente, com quantidade mínima e período
  (situação: em vigor, agendada, encerrada), **faixas por quantidade** e **simulador** que mostra cada
  etapa do cálculo para qualquer cliente.
- **Detalhe do cliente** (`/admin/clientes/[id]`): dados cadastrais, aprovação/bloqueio, condições
  comerciais (nível, tabela de preço, vendedor responsável, limite de crédito), **compradores
  adicionais** (convite por e-mail e remoção de acesso), **anotações internas**, endereços, favoritos
  e últimos pedidos.

**Banco (migration `20261218000100_stage2_catalog.sql`)**

`search_catalog`, `product_on_promotion`, `catalog_best_sellers`, `recommended_for_me`, slugs
automáticos e únicos, SKU em maiúsculas, bloqueio de ciclo entre categorias, auditoria em categorias,
marcas, tabelas de preço e níveis, leitura de favoritos pela equipe e exclusão da própria anotação.

**Testado**

- **111 verificações SQL** num PostgreSQL 16 real (72 da Etapa 1 + 39 novas em
  `supabase/tests/02_catalog.sql`): busca por prefixo, plural, SKU e curingas; filtros; ofertas por
  público; mais vendidos; recomendados; slugs; ciclo de categorias; isolamento de favoritos.
- 17 testes unitários (novos: conversão de valores "1.234,56", slug, especificações e as validações
  de produto, desconto e faixa por quantidade).
- `npm install`, `npm run typecheck` e `next build` executados com sucesso (o limite da Etapa 1 foi
  resolvido; o build já passava sem ajustes).

**Testes encontraram e já corrigiram**

- Toda função nova recebia `EXECUTE` para `PUBLIC` (o `ALTER DEFAULT PRIVILEGES ... IN SCHEMA` da
  Etapa 1 não remove esse padrão). A migration agora revoga explicitamente; a regra está em
  `docs/BANCO-DE-DADOS.md`.
- `npm run typecheck` falhava nos arquivos de teste (import com `.ts`): `allowImportingTsExtensions`.

**Limitação desta entrega:** as telas não foram abertas num navegador contra um Supabase rodando
(não havia Supabase/Docker neste ambiente). As consultas das telas usam as funções e políticas
testadas acima, mas confira o fluxo completo na primeira execução com `npm run dev`. O carrinho e o
fechamento do pedido entram na Etapa 3, por isso a página do produto ainda não tem "Comprar".

## ☐ Etapa 3 — Carrinho, pedidos e pagamentos

Carrinho persistente, função `place_order` (preço, pedido mínimo, reserva e baixa de estoque),
frete, comprovante, cancelamento conforme as regras, adaptadores de gateway e webhook.

## ☐ Etapa 4 — Dashboard administrativo e estoque

Indicadores e gráficos com filtros de período, entradas e saídas, inventário, ajustes, alertas e
valor do estoque.

## ☐ Etapa 5 — Financeiro, CRM e fornecedores

## ☐ Etapa 6 — Relatórios (PDF/Excel), equipe e permissões, notificações por e-mail e WhatsApp

## ☐ Etapa 7 — Inteligência artificial e automações

## ☐ Etapa 8 — Testes, segurança, otimização e publicação
