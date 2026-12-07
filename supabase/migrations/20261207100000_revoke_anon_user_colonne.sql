-- Chiude l'eccezione lasciata il 03.12.2026 su "User" per il ruolo anon
-- (SELECT "authId", email; UPDATE given_name, family_name, enabled).
-- Serviva al completamento dell'invito fatto dal browser senza login.
-- Da applicare SOLO dopo il deploy del commit che sposta il completamento
-- invito su server action (completeSignupProfile in lib/actions.ts).
set local lock_timeout = '3s';

revoke select ("authId", email) on table public."User" from anon;
revoke update (given_name, family_name, enabled) on table public."User" from anon;

-- Verifica (atteso 0 righe):
-- select privilege_type, column_name from information_schema.column_privileges
--  where table_schema = 'public' and table_name = 'User' and grantee = 'anon';
