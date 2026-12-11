-- PROPOSTA (11.12.2026), NON ESEGUITA. Da eseguire solo con conferma di Matteo.
-- Recupero di "Action"."taskId" sulle righe task_update e task_create già
-- scritte: oggi l'id della card sta solo in data->>'task'.
-- Il cast di data->>'task' passa sempre da un CASE: un valore non numerico
-- dà null invece di un errore.
-- Nessuna modifica di schema: la colonna "taskId" esiste già (con FK su
-- "Task".id ON DELETE CASCADE e indice "Action"("taskId")).
--
-- EFFETTI DA CONOSCERE PRIMA DI ESEGUIRE (vedi docs/ui-v2/DB-LOTTO1.md):
-- - lo storico di oggi (GET /api/tasks/[taskId]/history, filtro su "taskId")
--   comincerà a mostrare anche queste righe nella finestra di modifica attuale;
-- - cancellando una card si cancelleranno anche le sue righe task_update /
--   task_create (FK ON DELETE CASCADE), come già succede per move_task.

-- 1. Verifica: quante righe si recuperano, per tipo e per spazio.
select a.type, a.site_id, count(*) as righe
  from public."Action" a
  join public."Task" t on t.id = case when (a.data->>'task') ~ '^[0-9]+$' then (a.data->>'task')::int end
 where a.type in ('task_update', 'task_create')
   and a."taskId" is null
   and (a.data->>'task') ~ '^[0-9]+$'
   and (a.site_id is null or a.site_id = t.site_id)
 group by a.type, a.site_id
 order by a.type, a.site_id;

-- Righe che NON si recuperano (card non più esistente o spazio diverso):
-- select a.type, count(*) from public."Action" a
--  where a.type in ('task_update', 'task_create') and a."taskId" is null
--    and not exists (select 1 from public."Task" t
--                     where t.id = case when (a.data->>'task') ~ '^[0-9]+$' then (a.data->>'task')::int end
--                       and (a.site_id is null or a.site_id = t.site_id))
--  group by a.type;

-- 2. Applicazione, in una transazione, con l'elenco degli id salvato per il rollback.
-- begin;
-- create table if not exists public._recupero_action_taskid_20261211 (id integer primary key);
-- insert into public._recupero_action_taskid_20261211 (id)
-- select a.id
--   from public."Action" a
--   join public."Task" t on t.id = case when (a.data->>'task') ~ '^[0-9]+$' then (a.data->>'task')::int end
--  where a.type in ('task_update', 'task_create')
--    and a."taskId" is null
--    and (a.data->>'task') ~ '^[0-9]+$'
--    and (a.site_id is null or a.site_id = t.site_id)
-- on conflict do nothing;
-- update public."Action" a
--    set "taskId" = case when (a.data->>'task') ~ '^[0-9]+$' then (a.data->>'task')::int end
--   from public._recupero_action_taskid_20261211 r
--  where a.id = r.id and a."taskId" is null;
-- -- controllo: le righe aggiornate devono essere quante quelle del passo 1
-- commit;

-- 3. Verifica dopo (atteso 0):
-- select count(*) from public."Action" a
--   join public._recupero_action_taskid_20261211 r on r.id = a.id
--  where a."taskId" is distinct from (a.data->>'task')::int;

-- 4. Rollback:
-- update public."Action" a set "taskId" = null
--   from public._recupero_action_taskid_20261211 r where a.id = r.id;
-- drop table public._recupero_action_taskid_20261211;
