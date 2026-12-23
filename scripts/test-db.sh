#!/usr/bin/env bash
# Testes do banco num PostgreSQL 15+ local, sem Supabase:
#   DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run db:test
# Cria o banco "libara_test", aplica o stub do Supabase, as migrations e roda os testes.
set -euo pipefail
cd "$(dirname "$0")/.."
BASE="${DATABASE_URL:-postgres://postgres@localhost:5432/postgres}"
TEST_DB_URL="${BASE%/*}/libara_test"

psql "$BASE" -v ON_ERROR_STOP=1 -q -c "drop database if exists libara_test" -c "create database libara_test"
psql "$TEST_DB_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  psql "$TEST_DB_URL" -v ON_ERROR_STOP=1 -q -f "$f"
done
for f in supabase/tests/{0[1-9],[1-9][0-9]}*.sql; do
  psql "$TEST_DB_URL" -v ON_ERROR_STOP=1 -q -f "$f" 2>&1 \
    | grep -E "ok - |FALHOU|ERROR" | sed 's/^.*NOTICE:  //'
done
echo "✔ Testes do banco concluídos"
