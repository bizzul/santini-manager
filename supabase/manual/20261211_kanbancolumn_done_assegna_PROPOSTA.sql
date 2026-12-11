-- PROPOSTA (11.12.2026), NON ESEGUITA. Da eseguire solo con conferma di Matteo
-- e solo DOPO la migration 20261211120100_kanbancolumn_column_type_done.sql.
-- Assegna column_type = 'done' alle colonne di chiusura di UNO spazio.
-- Nessun nome di colonna è scritto qui: le colonne si scelgono a mano
-- dall'elenco del passo 1 e si mettono negli id del passo 3.

-- 1. Elenco delle colonne dello spazio (sostituire :subdomain, es. 'santini').
--    Card aperte = non archiviate. Le colonne candidate sono di norma
--    l'ultima delle Kanban di produzione e di fatturazione.
select k.id as kanban_id, k.title as kanban, k.is_offer_kanban, k.is_work_kanban,
       k.is_production_kanban, k.is_invoicing_kanban,
       c.id as column_id, c.position, c.title as colonna, c.column_type,
       count(t.id) filter (where t.archived = false) as card_non_archiviate
  from public."Kanban" k
  join public.sites s on s.id = k.site_id
  join public."KanbanColumn" c on c."kanbanId" = k.id
  left join public."Task" t on t."kanbanColumnId" = c.id
 where s.subdomain = :'subdomain'
 group by k.id, c.id
 order by k.id, c.position;

-- 2. Verifica prima dell'assegnazione (sostituire la lista di id):
--    tutte le colonne scelte devono essere 'normal' e dello spazio giusto.
-- select c.id, c.title, c.column_type, s.subdomain
--   from public."KanbanColumn" c
--   join public."Kanban" k on k.id = c."kanbanId"
--   join public.sites s on s.id = k.site_id
--  where c.id = any (array[/* id */]::int[]);

-- 3. Applicazione (solo colonne 'normal', mai won/lost/production/invoicing):
-- update public."KanbanColumn" set column_type = 'done'
--  where id = any (array[/* id */]::int[]) and column_type = 'normal';

-- 4. Rollback (stessi id):
-- update public."KanbanColumn" set column_type = 'normal'
--  where id = any (array[/* id */]::int[]) and column_type = 'done';
