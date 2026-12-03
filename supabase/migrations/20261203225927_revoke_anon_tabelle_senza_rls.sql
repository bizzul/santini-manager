-- Messa in sicurezza, passo 1 (03.12.2026)
-- Toglie al ruolo pubblico `anon` (chiave pubblica, nessun login) ogni
-- privilegio sulle 41 tabelle che non hanno ancora la RLS attiva.
-- Gli utenti loggati (`authenticated`) e il server (`service_role`) non
-- vengono toccati: per loro non cambia nulla.
--
-- Evidenze raccolte prima di applicare (produzione, sola lettura):
--   - log API delle ultime 24 h (giornata lavorativa completa): 0 richieste
--     con ruolo `anon` verso /rest/v1;
--   - sottoscrizioni Realtime della Kanban: ruolo `authenticated`;
--   - visita non autenticata a uno spazio: redirect al login senza letture DB.
--
-- Unica eccezione mantenuta: il completamento dell'invito
-- (components/complete-signup.tsx) puo' girare senza sessione e in quel caso
-- legge "User" per email e aggiorna nome, cognome ed `enabled`. Per non
-- rompere gli inviti resta ad `anon` il minimo indispensabile, a livello di
-- colonna. Va tolto quando quel flusso passa a una server action (D-6).
--
-- NON sostituisce la RLS: un utente loggato di uno spazio puo' ancora
-- leggere via API i dati degli altri spazi finche' non si applicano le
-- migration 20260923*. Rollback: supabase/rollback/<stesso nome>_rollback.sql

set local lock_timeout = '3s';

revoke all on table
  public."Action",
  public."Checklist_item",
  public."Client",
  public."ClientAddress",
  public."Department",
  public."Errortracking",
  public."Exit_checklist",
  public."File",
  public."Kanban",
  public."KanbanCategory",
  public."KanbanColumn",
  public."PackingControl",
  public."PackingItem",
  public."PackingMasterItem",
  public."Product",
  public."Product_category",
  public."QcMasterItem",
  public."Qc_item",
  public."QualityControl",
  public."Roles",
  public."Supplier",
  public."Task",
  public."TaskHistory",
  public."TaskSupplier",
  public."Timetracking",
  public."User",
  public."_RolesToTimetracking",
  public."_RolesToUser",
  public.audit_logs,
  public.inventory_categories,
  public.inventory_item_variants,
  public.inventory_items,
  public.inventory_subcategory_images,
  public.inventory_suppliers,
  public.inventory_units,
  public.inventory_warehouses,
  public.organizations,
  public.site_modules,
  public.sites,
  public.user_organizations,
  public.user_sites
from anon;

-- Eccezione minima per il completamento invito senza sessione (vedi sopra).
grant select ("authId", email) on table public."User" to anon;
grant update (given_name, family_name, enabled) on table public."User" to anon;
