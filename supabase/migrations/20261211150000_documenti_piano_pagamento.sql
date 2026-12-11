-- UI v2 lotto 2, correzione «più acconti (piano di pagamento)» (11.12.2026).
-- PRONTA, NON APPLICATA. Da applicare insieme a (o dopo)
-- 20261211140000_documenti_fatturazione.sql: la fattura d'acconto registra la
-- rata in documenti.fatturazione.
-- Piano di pagamento strutturato della conferma d'ordine:
-- { versione: 1, rate: [ { n, etichetta, percentuale | importo (CHF),
--   momento: conferma | produzione | posa | collaudo | data, data } ],
--   saldo: { momento, data, giorni } }. Il saldo è il resto; somma delle
-- rate ≤ 100 % (controllata dall'applicazione, lib/documenti/piano-pagamento.ts).
-- Additiva: colonna nullable, nessun default, nessun dato toccato. Null per
-- tutti gli altri documenti e per le conferme senza piano (comportamento di
-- oggi: la prima percentuale del testo delle condizioni).
-- Prima dell'applicazione il codice controlla la colonna con una SELECT e non
-- la scrive: vale il comportamento a una rata.
-- Rollback: supabase/rollback/20261211150000_documenti_piano_pagamento_rollback.sql
set local lock_timeout = '3s';

alter table public.documenti add column if not exists piano_pagamento jsonb;

comment on column public.documenti.piano_pagamento is
  'Conferma d''ordine v2: piano di pagamento (rate in % o CHF con il momento; saldo = resto). Null = nessun piano strutturato.';

-- Verifica (atteso: 1 riga, data_type jsonb, is_nullable YES):
-- select column_name, data_type, is_nullable
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'documenti' and column_name = 'piano_pagamento';
