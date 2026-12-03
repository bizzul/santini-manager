-- Rollback del passo 2: ridà l'esecuzione ad `anon` e a PUBLIC.
grant execute on function public.create_organization_schema(uuid, text) to public, anon;
grant execute on function public.get_organization_users(uuid) to public, anon;
grant execute on function public.get_user_organizations(uuid) to public, anon;
grant execute on function public.is_user_in_organization(uuid, uuid) to public, anon;
grant execute on function public.pm_seed_life_areas(uuid) to public, anon;
grant execute on function public.seed_aree_vita(uuid) to public, anon;
grant execute on function public.cerca_articolo(uuid, text) to public, anon;
