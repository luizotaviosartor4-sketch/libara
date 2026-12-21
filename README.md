# LIBARA OS

Centro de comando da LIBARA, distribuidora B2B **multissetorial** que conecta fornecedores, lojistas e
revendedores: aquisição, CRM, fornecedores, estoque, negociações, vendas, distribuição e inteligência.

**Status:** Fase 1 de 6 concluída (arquitetura, autenticação, banco de dados e layout). Veja [`docs/FASES.md`](docs/FASES.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Front-end e back-end | Next.js 15 (App Router, Server Components, Server Actions), TypeScript |
| Estilo | Tailwind CSS 4 com tokens da marca (`src/app/globals.css`) |
| Banco de dados | PostgreSQL (Supabase) com Row Level Security |
| Autenticação e arquivos | Supabase Auth e Storage |
| Validação | Zod (formulário) + constraints e funções no banco (definitivo) |

## Pré-requisitos

- Node.js 20.9 ou superior
- Uma conta no [Supabase](https://supabase.com), ou Docker para rodar o Supabase local

## Instalação (desenvolvimento local)

```bash
npm install
cp .env.example .env.local

# Opção A — Supabase local (Docker)
npx supabase init            # só na primeira vez; mantenha a pasta supabase/migrations
npm run db:start             # mostra a URL e as chaves → copie para .env.local
npm run db:reset             # aplica todas as migrations

# Opção B — projeto no Supabase (nuvem)
npx supabase login
npx supabase link --project-ref <ref-do-projeto>
npm run db:push              # aplica as migrations no projeto

npm run db:types             # gera src/types/database.ts a partir do banco real
npm run staff:create -- --email voce@suaempresa.com.br --name "Seu Nome" --role ceo
npm run dev                  # http://localhost:3000
```

O comando `staff:create` cria o primeiro acesso e mostra uma senha provisória. Entre em `/entrar` com ela
e troque-a no ícone de chave do menu. Os demais acessos são criados no sistema, em **Equipe → Novo acesso**.

### Configuração no painel do Supabase

1. **Authentication → URL Configuration:** em *Site URL*, coloque a URL do site. Em *Redirect URLs*,
   adicione `https://SEU-DOMINIO/auth/callback` e `http://localhost:3000/auth/callback`.
2. **Authentication → Providers → Email:** mantenha *Confirm email* ligado.
3. **Authentication → Emails → SMTP:** configure um SMTP próprio para produção. O SMTP padrão do
   Supabase tem limite baixo de envios.

## Testes

```bash
npm test                     # testes unitários (documentos, permissões, menu, categorias)
DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run db:test
                             # testes do banco num Postgres comum: RLS, perfis,
                             # segmentos, preços, estoque, funil e tarefas (126 verificações)
npm run typecheck
```

## Publicação (produção)

1. Crie o projeto no Supabase (região São Paulo, `sa-east-1`) e rode `npm run db:push`.
2. Publique o repositório na Vercel (ou em outro provedor compatível com Next.js).
3. Configure as variáveis de `.env.example` no provedor. `SUPABASE_SERVICE_ROLE_KEY` nunca pode ter
   prefixo `NEXT_PUBLIC_`.
4. Ajuste as URLs de redirecionamento do Supabase para o domínio final.
5. **Backup:** o plano Pro do Supabase faz backups diários e permite PITR (restauração para um momento
   específico). Ative-o antes de operar com dados reais. Veja `docs/ARQUITETURA.md` → Segurança.

## Documentação

- [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md): arquitetura, pastas, segurança e decisões técnicas
- [`docs/BANCO-DE-DADOS.md`](docs/BANCO-DE-DADOS.md): modelo de dados, regras e permissões
- [`docs/INTEGRACOES.md`](docs/INTEGRACOES.md): pagamentos, e-mail, WhatsApp e IA (o que configurar)
- [`docs/FASES.md`](docs/FASES.md): o que está pronto e o que falta
