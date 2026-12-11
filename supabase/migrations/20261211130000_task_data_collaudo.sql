-- UI v2 lotto 2, L2-3 (11.12.2026). PRONTA, NON APPLICATA.
-- Data di collaudo del progetto, per la fattura finale v2 (riga «Collaudo»
-- nei dati del documento e testo d'apertura). Decisione di Matteo dell'11.12.2026.
-- Additiva: colonna nullable, nessun default, nessun dato toccato.
-- Il codice la legge con una query separata che tollera la colonna assente
-- (lib/documenti/layout-v2/generate-fattura.server.ts): finché la migration
-- non è applicata il collaudo non si stampa.
-- Nessuna schermata la compila ancora: va prevista nella scheda progetto v2.
-- Rollback: supabase/rollback/20261211130000_task_data_collaudo_rollback.sql
set local lock_timeout = '3s';

alter table public."Task" add column if not exists data_collaudo date;

comment on column public."Task".data_collaudo is
  'Data di collaudo dei lavori (UI v2, fattura finale). Facoltativa: null = non collaudato o non registrato.';

-- Verifica (atteso: 1 riga, data_type date, is_nullable YES):
-- select column_name, data_type, is_nullable
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'Task' and column_name = 'data_collaudo';
