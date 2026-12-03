-- Messa in sicurezza, passo 2 (03.12.2026)
-- Sette funzioni SECURITY DEFINER erano eseguibili senza login via
-- /rest/v1/rpc. Nessuna e' usata da policy RLS o da trigger, e l'app non le
-- chiama mai come `anon` (verificato sul codice: solo `cerca_articolo` e
-- `seed_aree_vita` sono chiamate, da utente loggato o dal server).
-- Restano eseguibili da `authenticated` e `service_role`.
-- Le funzioni usate dalle policy (is_superadmin, user_can_access_site, ...)
-- NON vengono toccate: servono ad `anon` per valutare le policy esistenti.
-- Rollback: supabase/rollback/<stesso nome>_rollback.sql

revoke execute on function public.create_organization_schema(uuid, text) from public, anon;
revoke execute on function public.get_organization_users(uuid) from public, anon;
revoke execute on function public.get_user_organizations(uuid) from public, anon;
revoke execute on function public.is_user_in_organization(uuid, uuid) from public, anon;
revoke execute on function public.pm_seed_life_areas(uuid) from public, anon;
revoke execute on function public.seed_aree_vita(uuid) from public, anon;
revoke execute on function public.cerca_articolo(uuid, text) from public, anon;

grant execute on function public.create_organization_schema(uuid, text) to authenticated, service_role;
grant execute on function public.get_organization_users(uuid) to authenticated, service_role;
grant execute on function public.get_user_organizations(uuid) to authenticated, service_role;
grant execute on function public.is_user_in_organization(uuid, uuid) to authenticated, service_role;
grant execute on function public.pm_seed_life_areas(uuid) to authenticated, service_role;
grant execute on function public.seed_aree_vita(uuid) to authenticated, service_role;
grant execute on function public.cerca_articolo(uuid, text) to authenticated, service_role;
