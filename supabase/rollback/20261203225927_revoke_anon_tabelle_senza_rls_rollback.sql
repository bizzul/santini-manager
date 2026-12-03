-- Rollback del passo 1: ripristina lo stato precedente al 03.12.2026
-- (privilegi completi ad `anon` sulle 41 tabelle, come da default Supabase).
revoke select ("authId", email) on table public."User" from anon;
revoke update (given_name, family_name, enabled) on table public."User" from anon;

grant all on table
  public."Action", public."Checklist_item", public."Client", public."ClientAddress",
  public."Department", public."Errortracking", public."Exit_checklist", public."File",
  public."Kanban", public."KanbanCategory", public."KanbanColumn", public."PackingControl",
  public."PackingItem", public."PackingMasterItem", public."Product", public."Product_category",
  public."QcMasterItem", public."Qc_item", public."QualityControl", public."Roles",
  public."Supplier", public."Task", public."TaskHistory", public."TaskSupplier",
  public."Timetracking", public."User", public."_RolesToTimetracking", public."_RolesToUser",
  public.audit_logs, public.inventory_categories, public.inventory_item_variants,
  public.inventory_items, public.inventory_subcategory_images, public.inventory_suppliers,
  public.inventory_units, public.inventory_warehouses, public.organizations,
  public.site_modules, public.sites, public.user_organizations, public.user_sites
to anon;
