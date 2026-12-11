-- Rollback di 20261211140000_documenti_fatturazione.sql.
-- ATTENZIONE: le fatture v2 salvate dopo l'applicazione perdono i dati
-- congelati della conferma; le posizioni copiate restano in righe_documento,
-- ma il PDF torna a leggere la conferma d'ordine (comportamento precedente)
-- e le stamperebbe due volte. Prima di eseguirlo, contare le fatture coinvolte:
-- select count(*) from public.documenti where fatturazione is not null;
set local lock_timeout = '3s';

alter table public.documenti drop column if exists fatturazione;

-- Verifica (atteso 0 righe):
-- select 1 from information_schema.columns
--  where table_schema = 'public' and table_name = 'documenti' and column_name = 'fatturazione';
