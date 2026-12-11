-- UI v2 lotto 2, correzione «le fatture non cambiano dopo l'emissione»
-- (11.12.2026). PRONTA, NON APPLICATA.
-- Dati della fattura d'acconto o finale v2 congelati al salvataggio:
-- conferma d'ordine (id, numero, data, netto, IVA, totale), quante posizioni
-- sono copiate dalla conferma in `righe_documento`, acconto calcolato e
-- acconti precedenti o dedotti. Il PDF legge solo la fattura: modificare la
-- conferma dopo l'emissione non cambia la fattura.
-- Additiva: colonna nullable, nessun default, nessun dato toccato. Gli altri
-- tipi di documento la lasciano null.
-- Prima dell'applicazione il codice controlla la colonna con una SELECT
-- (lib/documenti/layout-v2/fatture.server.ts) e salva le fatture come oggi.
-- Rollback: supabase/rollback/20261211140000_documenti_fatturazione_rollback.sql
set local lock_timeout = '3s';

alter table public.documenti add column if not exists fatturazione jsonb;

comment on column public.documenti.fatturazione is
  'Fatture v2 (FATTURA_ACCONTO, FATTURA_FINALE): dati della conferma d''ordine e degli acconti congelati all''emissione. Null per gli altri documenti.';

-- Verifica (atteso: 1 riga, data_type jsonb, is_nullable YES):
-- select column_name, data_type, is_nullable
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'documenti' and column_name = 'fatturazione';
