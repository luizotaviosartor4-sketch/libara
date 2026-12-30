-- =============================================================================
-- LIBARA OS — Login do fornecedor. Arquivo separado de propósito: o Postgres não
-- permite usar um valor de enum na mesma transação em que ele foi criado.
-- =============================================================================
alter type public.user_kind add value if not exists 'supplier';
