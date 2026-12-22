-- =============================================================================
-- LIBARA OS — 0011 PERFIS EXECUTIVOS
-- Arquivo separado de propósito: o Postgres não permite usar um valor de enum na
-- mesma transação em que ele foi criado.
--
--   ceo — estratégia, gestão geral e indicadores (acesso total)
--   coo — operação, processos e eficiência
--   cco — aquisição, comercial, distribuição e crescimento
--
-- Os perfis operacionais existentes (manager, sales, inventory, finance) continuam
-- disponíveis para o crescimento da equipe. "admin" é o perfil técnico.
-- =============================================================================
alter type public.staff_role add value if not exists 'ceo';
alter type public.staff_role add value if not exists 'coo';
alter type public.staff_role add value if not exists 'cco';
