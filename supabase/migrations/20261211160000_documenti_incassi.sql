-- UI v2 lotto 2, pacchetto L2-7 (11.12.2026). PRONTA, NON APPLICATA.
-- Tabella nuova `documenti_incassi`: pagamenti ricevuti su un documento
-- (fattura d'acconto, poi anche fattura finale). Uno o più incassi per
-- documento (acconto pagato in più volte).
-- Abilita: passo «Acconto» della linea di avanzamento = fatto quando la
-- fattura d'acconto ha un incasso (lib/ui-v2/project-progress.ts, già pronta;
-- conversione righe → `payments` in lib/documenti/incassi.ts).
-- Prima dell'applicazione nessun codice legge o scrive la tabella.
-- Nuova tabella, nessun dato esistente toccato. RLS attiva nella stessa
-- migration, policy per spazio come `documenti` (user_can_access_site).
-- Rollback: supabase/rollback/20261211160000_documenti_incassi_rollback.sql
set local lock_timeout = '3s';

create table if not exists public.documenti_incassi (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null
    references public.sites (id) on delete cascade,
  -- NO ACTION (esplicito): un documento con incassi non si cancella; si
  -- annulla (status = 'cancelled'). Controllato a fine istruzione, quindi la
  -- cancellazione di uno spazio (cascade su documenti e incassi) funziona.
  documento_id uuid not null
    references public.documenti (id) on delete no action,
  -- Come documenti.task_id: la card cancellata lascia l'incasso.
  task_id integer
    references public."Task" (id) on delete set null,
  data_incasso date not null,
  importo numeric(12, 2) not null
    constraint documenti_incassi_importo_positivo check (importo > 0),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.documenti_incassi is
  'Incassi registrati su un documento (fattura d''acconto o finale). Importo in CHF, IVA inclusa. deleted_at: annullato.';

create index if not exists documenti_incassi_site_id_idx
  on public.documenti_incassi (site_id);
create index if not exists documenti_incassi_documento_id_idx
  on public.documenti_incassi (documento_id) where deleted_at is null;
create index if not exists documenti_incassi_task_id_idx
  on public.documenti_incassi (task_id) where deleted_at is null;

-- updated_at: funzione già esistente (baseline), nessuna funzione nuova.
create or replace trigger documenti_incassi_set_updated_at
  before update on public.documenti_incassi
  for each row execute function public.set_updated_at();

-- Lo spazio dell'incasso è quello del documento: senza questo controllo una
-- FK sola permetterebbe di agganciare un documento di un altro spazio.
create or replace function public.documenti_incassi_check_site()
  returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if not exists (
    select 1 from public.documenti d
     where d.id = new.documento_id and d.site_id = new.site_id
  ) then
    raise exception 'documenti_incassi: il documento % non appartiene allo spazio %',
      new.documento_id, new.site_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace trigger documenti_incassi_check_site
  before insert or update of site_id, documento_id on public.documenti_incassi
  for each row execute function public.documenti_incassi_check_site();

-- RLS: come `documenti`, accesso per spazio agli utenti loggati.
alter table public.documenti_incassi enable row level security;

create policy documenti_incassi_select_site_access on public.documenti_incassi
  for select to authenticated using (public.user_can_access_site(site_id));
create policy documenti_incassi_insert_site_access on public.documenti_incassi
  for insert to authenticated with check (public.user_can_access_site(site_id));
create policy documenti_incassi_update_site_access on public.documenti_incassi
  for update to authenticated
  using (public.user_can_access_site(site_id))
  with check (public.user_can_access_site(site_id));
create policy documenti_incassi_delete_site_access on public.documenti_incassi
  for delete to authenticated using (public.user_can_access_site(site_id));

-- Nessun accesso senza login (messa in sicurezza del 03.12.2026).
revoke all on table public.documenti_incassi from anon;
grant select, insert, update, delete on table public.documenti_incassi to authenticated;
grant all on table public.documenti_incassi to service_role;

-- Verifiche (attese: rowsecurity true; 4 policy; 2 trigger; 0 privilegi anon):
-- select relrowsecurity from pg_class where oid = 'public.documenti_incassi'::regclass;
-- select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'documenti_incassi';
-- select tgname from pg_trigger where tgrelid = 'public.documenti_incassi'::regclass and not tgisinternal;
-- select privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'documenti_incassi' and grantee = 'anon';
