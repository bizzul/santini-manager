-- Rollback di 20261211160000_documenti_incassi.sql.
-- ATTENZIONE: cancella tutti gli incassi registrati. Il passo «Acconto»
-- tornerebbe «in corso» per le fatture già incassate. Prima di eseguirlo,
-- contare (ed eventualmente esportare) le righe:
-- select count(*) from public.documenti_incassi;
-- select count(*) from public.documenti_incassi where deleted_at is null;
set local lock_timeout = '3s';

-- Policy, trigger e indici cadono con la tabella.
drop table if exists public.documenti_incassi;
drop function if exists public.documenti_incassi_check_site();

-- Verifica (atteso 0 righe):
-- select 1 from information_schema.tables
--  where table_schema = 'public' and table_name = 'documenti_incassi';
