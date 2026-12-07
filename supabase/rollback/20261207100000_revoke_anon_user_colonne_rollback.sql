-- Ripristina l'eccezione anon su "User" (solo se il completamento invito
-- dovesse tornare a funzionare dal browser senza login).
grant select ("authId", email) on table public."User" to anon;
grant update (given_name, family_name, enabled) on table public."User" to anon;
