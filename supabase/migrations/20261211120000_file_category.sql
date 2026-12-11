-- UI v2 lotto 1, Pacchetto 9 (11.12.2026). PRONTA, NON APPLICATA.
-- Categoria facoltativa dei documenti caricati su un progetto ("File"),
-- per l'elenco per categoria della scheda progetto v2.
-- Additiva: colonna nullable, nessun valore di default, nessun dato toccato.
-- Rollback: supabase/rollback/20261211120000_file_category_rollback.sql
set local lock_timeout = '3s';

alter table public."File" add column if not exists category text;

comment on column public."File".category is
  'Categoria del documento nella scheda progetto (UI v2). Facoltativa: null = senza categoria.';

-- Verifica (atteso: 1 riga, data_type text, is_nullable YES):
-- select column_name, data_type, is_nullable
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'File' and column_name = 'category';
