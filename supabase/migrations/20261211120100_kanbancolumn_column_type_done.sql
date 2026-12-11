-- UI v2 lotto 1, Pacchetto 9 (11.12.2026). PRONTA, NON APPLICATA.
-- Nuovo valore 'done' per "KanbanColumn".column_type: colonne di chiusura
-- (es. "Pagata", "Ultimato") da escludere dai numeri del menù laterale.
-- Additiva: allarga il vincolo, nessuna colonna cambia valore.
-- L'assegnazione di 'done' alle colonne di uno spazio è uno script separato,
-- da NON eseguire senza conferma: supabase/manual/20261211_kanbancolumn_done_assegna_PROPOSTA.sql
-- Rollback: supabase/rollback/20261211120100_kanbancolumn_column_type_done_rollback.sql
set local lock_timeout = '3s';

alter table public."KanbanColumn" drop constraint if exists kanbancolumn_column_type_check;
alter table public."KanbanColumn" add constraint kanbancolumn_column_type_check
  check (column_type in ('normal', 'won', 'lost', 'production', 'invoicing', 'done'));

comment on constraint kanbancolumn_column_type_check on public."KanbanColumn" is
  'Tipi colonna: normal, won (vinta), lost (persa), production (routing produzione), invoicing (routing fatturazione), done (chiusa: fuori dai numeri del menù)';

-- Verifica (atteso: la definizione contiene 'done'):
-- select pg_get_constraintdef(oid) from pg_constraint
--  where conname = 'kanbancolumn_column_type_check';
