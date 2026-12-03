# Messa in sicurezza del 03–04.12.2026 — ruolo `anon`

Complemento a `docs/RLS-HARDENING-2026-09.md`. Descrive cosa e' stato applicato
in produzione (progetto Supabase `jzxffusiwtrvjwmpjztu`) nella notte tra il 3 e
il 4 dicembre 2026, con quali evidenze, e cosa resta da fare.

## 1. Cosa e' stato applicato

| # | Migration (versione registrata sul DB) | Effetto |
|---|---|---|
| 1 | `20261203225927_revoke_anon_tabelle_senza_rls` | `anon` perde ogni privilegio sulle 41 tabelle senza RLS. Eccezione a livello di colonna su `"User"`: `SELECT("authId", email)` e `UPDATE(given_name, family_name, enabled)`, per non rompere il completamento dell'invito (D-6) |
| 2 | `20261203230032_revoke_anon_funzioni_definer` | 7 funzioni `SECURITY DEFINER` non sono piu' eseguibili da `anon`/`PUBLIC` via `/rest/v1/rpc`. Restano a `authenticated` e `service_role` |

Rollback pronti in `supabase/rollback/` con lo stesso nome + `_rollback`.

`authenticated` e `service_role` non sono stati toccati: per chi e' loggato e per
il server non cambia nulla.

## 2. Evidenze raccolte prima di applicare

- Log API delle 24 h precedenti (giornata lavorativa completa del 03.12): **0
  richieste con ruolo `anon` verso `/rest/v1`**. Le uniche chiamate `anon` sono
  login e refresh del token (`/auth/v1/token`), che non passano dai privilegi di
  tabella.
- Sottoscrizioni Realtime della Kanban: ruolo `authenticated`.
- Visita non autenticata a uno spazio: pagina di login, nessuna lettura dal DB.
- `pg_stat_statements` (dal 08.07.2025): come `anon` risultano storicamente
  circa 490 letture complete di `Client`, `SellProduct`, `File`, `KanbanColumn`
  ecc. (il profilo di `/api/kanban/tasks` chiamata senza sessione), il flusso di
  invito e il cron `auto-archive`.

## 3. Verifiche dopo l'applicazione

- `anon`: 0 privilegi di tabella sulle 41 tabelle; su `"User"` solo le 5 colonne
  dell'eccezione. `authenticated`: 41/41. `service_role`: 41/41.
- 15 pagine dello spazio Santini ricaricate da utente loggato (Kanban Offerte,
  AVOR, Fatture, Dashboard, Progetti, Clienti, Ore, Calendario Posa,
  Collaboratori, Magazzino, Documenti, Presenze, selezione spazio,
  amministrazione): nessun 401/403.
- Log successivi al cambio: solo le classi di errore gia' presenti prima
  (`400` su `Timetracking` e `QualityControl` come `authenticated`, `406` su
  `sites` come `service_role`). Nessun errore nuovo.

## 4. Cron `auto-archive` (D-5): era gia' fermo

`app/api/cron/auto-archive/route.ts` usa il client di sessione senza utente,
quindi il ruolo `anon`. Con il passo 1 non puo' piu' leggere `Task`.
Verificato che **non cambia il comportamento effettivo**:

- nella finestra dei log non c'e' alcuna richiesta al DB alle 02:00 UTC
  (orario del cron in `vercel.json`);
- 8 progetti hanno `auto_archive_at` scaduto tra il 29.03.2026 e il 19.06.2026
  e non sono archiviati: il cron non archivia da almeno fine marzo 2026;
- nessun progetto ha un `auto_archive_at` futuro.

Quando lo si rimette in funzione va passato a `createServiceClient()` con
`CRON_SECRET` come unico controllo: e' la stessa decisione che serve comunque
prima dell'ondata A.

## 5. Prova a secco dell'ondata A (04.12.2026, 00:15)

Le migration `20260923090000` (funzioni + indici) e `20260923090200` (RLS su
`Task`, `Kanban`, `KanbanCategory`) sono state eseguite sul DB di produzione
dentro un unico blocco chiuso da `raise exception`: **tutto annullato**,
verificato dopo (0 policy, 0 tabelle con RLS, 0 funzioni, 0 indici residui).

| Utente simulato | `Task` visibili | di cui Santini | `Kanban` | `KanbanCategory` | Atteso |
|---|---|---|---|---|---|
| Utente Santini | 605 | 605 | 12 | 6 | 605 / 12 / 6 |
| Admin Santini | 605 | 605 | 12 | 6 | 605 / 12 / 6 |
| Utente Estrella | 36 | 0 | 12 | 6 | 36 Task, 0 di Santini |
| Superadmin | 969 | 605 | 97 | 49 | tutto |
| Utente inesistente | 0 | 0 | 0 | 0 | 0 |
| `anon` | negato (42501) | | | | negato |

- Scrittura come utente Santini: update su un progetto proprio = 1 riga; update
  su un progetto di un altro tenant = 0 righe; spostamento di un progetto
  proprio su un altro `site_id` = bloccato (42501).
- Tempi: migration 1 in 175 ms, migration 3 in 24 ms; conteggi con RLS in
  55–67 ms per utente.
- I 10 utenti che hanno fatto accesso negli ultimi 30 giorni hanno tutti
  un'appartenenza in `user_sites` o `user_organizations` (o sono superadmin):
  nessuno resterebbe senza dati.

La prova copre le policy, non il codice applicativo: i percorsi che leggono
queste tabelle senza sessione (cron, eventuali route server senza utente) vanno
comunque provati nell'app subito dopo l'applicazione reale.

## 6. Cosa resta aperto

1. **RLS non ancora attiva.** Un utente loggato di uno spazio puo' ancora
   leggere e scrivere via API i dati degli altri spazi. Si chiude solo con le
   ondate A/B/C di `20260923*`.
2. **Eccezione su `"User"`.** Senza login si possono ancora leggere email e
   `authId` e modificare nome, cognome ed `enabled`. Va tolta quando
   `complete-signup.tsx` passa a una server action (D-6).
3. **Route API senza controllo di accesso** (`/api/kanban/tasks` GET,
   `/api/files/[id]` DELETE e le route che usano il service role): richiedono
   una modifica al codice e un deploy.
4. **Repository pubblico**: lo puo' rendere privato solo il proprietario.
5. Le altre funzioni `SECURITY DEFINER` eseguibili da `anon` sono quelle usate
   dalle policy: si sistemano insieme alla migration 1 dell'ondata A.

## 7. Ondata A: stato al 04.12.2026, 01:00

### Applicato

`20260923090000_rls_helpers_indici` (punto 1 dell'ordine R2), registrata sul DB
come `rls_helpers_indici`. Nessun effetto per l'utente:

- `is_superadmin()` ridefinita su `auth_id`; verificata come superadmin (vero) e
  come utente Santini (falso); `support_tickets` leggibile dal superadmin.
- create `user_in_organization`, `user_is_admin`, `user_shares_tenancy_with`;
- creati 6 indici (`KanbanColumn_kanbanId_idx`, `ClientAddress_clientId_idx`,
  `File_taskId_idx`, `File_errortrackingId_idx`, `RolesToTimetracking_B_idx`,
  `RolesToUser_B_idx`); gli altri 6 esistevano gia'.
- Nessuna policy che usa `is_superadmin()` e' valutata per `anon`/`public`: la
  revoca ad `anon` non cambia nulla.

### Non applicato

Punti 2–7 (`091000`, `092000`, `092100`, `092200`, `093000`, `093100`): in
attesa di conferma esplicita di Matteo. Nessuna tabella dell'ondata A ha la RLS
attiva.

### Verifiche fatte prima di applicare i punti 2–7

| Verifica | Esito |
|---|---|
| Righe con `site_id` nullo nelle 23 tabelle dell'ondata A | 0 ovunque, tranne `Action` (1 894 su 5 493) ed `Errortracking` (1 su 1) |
| Traffico reale 24 h: coppie utente/spazio | 8 utenti non superadmin, tutti e solo su Santini, tutti presenti in `user_sites` e in `user_organizations` |
| Richieste senza filtro `site_id` su tabelle dell'ondata A | solo letture su `Client`, `Action`, `QualityControl`, `PackingControl`, `Kanban`, `KanbanCategory`: con la RLS restituiscono le righe del proprio spazio |
| Cron `auto-archive` (D-5) | gia' fermo da marzo 2026, vedi §4: non blocca l'ondata A |

### Effetto noto del punto 5 su `Action`

Quattro percorsi inseriscono in `Action` senza `site_id` con il client di
sessione: `projects/actions/archived-item-action.ts`,
`projects/actions/bulk-unarchive.action.ts`,
`kanban/actions/archived-item-action.ts` (quando manca il dominio) e
`projects/actions/edit-item.action.ts` (quando manca il `siteId`). Dopo il
punto 5 quell'insert viene rifiutato (42501). In tutti e quattro l'errore non
viene propagato: l'operazione dell'utente riesce, si perde solo la riga di
registro, circa 9–15 al mese, gia' oggi invisibile nelle viste per spazio.
Correzione consigliata, separata: passare sempre `site_id` in quei quattro
punti.
