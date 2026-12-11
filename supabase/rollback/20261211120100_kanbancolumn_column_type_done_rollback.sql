-- Rollback di 20261211120100_kanbancolumn_column_type_done.sql.
-- Si ferma se qualche colonna ha ancora column_type = 'done': prima va
-- eseguito il rollback dello script di assegnazione (riporta a 'normal').
set local lock_timeout = '3s';

do $$
begin
  if exists (select 1 from public."KanbanColumn" where column_type = 'done') then
    raise exception 'Ci sono colonne con column_type = done: eseguire prima il rollback di supabase/manual/20261211_kanbancolumn_done_assegna_PROPOSTA.sql';
  end if;
end $$;

alter table public."KanbanColumn" drop constraint if exists kanbancolumn_column_type_check;
alter table public."KanbanColumn" add constraint kanbancolumn_column_type_check
  check (column_type in ('normal', 'won', 'lost', 'production', 'invoicing'));

comment on constraint kanbancolumn_column_type_check on public."KanbanColumn" is
  'Tipi colonna: normal, won (vinta), lost (persa), production (routing produzione), invoicing (routing fatturazione)';

-- Verifica (atteso: la definizione NON contiene 'done'):
-- select pg_get_constraintdef(oid) from pg_constraint
--  where conname = 'kanbancolumn_column_type_check';
