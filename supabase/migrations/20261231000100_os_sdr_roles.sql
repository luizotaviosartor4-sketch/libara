-- =============================================================================
-- LIBARA OS — CARGOS SDR E CLOSER
-- Arquivo separado de propósito: o Postgres não permite usar um valor de enum na
-- mesma transação em que ele foi criado.
--
--   sdr    — encontra e qualifica lojas, e passa as prontas para o closer
--   closer — negocia, envia proposta e fecha a venda
--
-- "sales" (Comercial) continua existindo e cuida do funil inteiro.
-- =============================================================================
alter type public.staff_role add value if not exists 'sdr';
alter type public.staff_role add value if not exists 'closer';
