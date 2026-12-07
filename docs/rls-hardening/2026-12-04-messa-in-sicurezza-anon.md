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

## 8. Ondata A applicata (04.12.2026, 08:04–08:10)

Con conferma esplicita di Matteo, applicati in produzione i punti 2–7
dell'ordine R2, uno alla volta, ognuno con `lock_timeout = 3s`:

| Punto | Nome registrato sul DB | File nel repo |
|---|---|---|
| 2 | `rls_fix_policy_errate` | `20260923091000_rls_fix_policy_errate.sql` |
| 3 | `rls_a_task_kanban` | `20260923092000_rls_a_task_kanban.sql` |
| 4 | `rls_a_anagrafiche` | `20260923092100_rls_a_anagrafiche.sql` |
| 5 | `rls_a_ore_errori_qualita` | `20260923092200_rls_a_ore_errori_qualita.sql` |
| 6 | `rls_a_inventory` | `20260923093000_rls_a_inventory.sql` |
| 7 | `rls_a_site_modules` | `20260923093100_rls_a_site_modules.sql` |

Le versioni nello storico Supabase portano la data di applicazione
(`20261204…`), non quella del file.

### Verifica dopo l'applicazione (utenti simulati, sola lettura)

24 tabelle controllate, 0 anomalie, 0 tabelle dell'ondata senza RLS.

| Tabella | Utente Santini vede / atteso | Utente Estrella vede di Santini | Superadmin vede / totale |
|---|---|---|---|
| `Task` | 605 / 605 | 0 | 969 / 969 |
| `Kanban` | 12 / 12 | 0 | 97 / 97 |
| `KanbanCategory` | 6 / 6 | 0 | 49 / 49 |
| `attendance_entries` | 594 / 594 | 0 | 994 / 994 |
| `Client` | 351 / 351 | 0 | 685 / 685 |
| `Supplier` | 20 / 20 | 0 | 70 / 70 |
| `Product` | 69 / 69 | 0 | 95 / 95 |
| `Product_category` | 9 / 9 | 0 | 33 / 33 |
| `Timetracking` | 3 636 / 3 636 | 0 | 3 648 / 3 648 |
| `Action` | 3 114 / 3 114 | 0 | 5 493 / 5 493 |
| `Errortracking` | 0 / 0 | 0 | 1 / 1 |
| `inventory_categories` | 9 / 9 | 0 | 100 / 100 |
| `inventory_items` | 10 / 10 | 0 | 170 / 170 |
| `inventory_item_variants` | 10 / 10 | 0 | 173 / 173 |
| `inventory_suppliers` | 23 / 23 | 0 | 88 / 88 |
| `inventory_warehouses` | 0 / 0 | 0 | 9 / 9 |
| `inventory_subcategory_images` | 26 / 26 | 0 | 30 / 30 |
| `site_modules` | 33 / 33 | 0 | 493 / 493 |

`Department`, `Exit_checklist`, `PackingControl`, `PackingMasterItem`,
`QcMasterItem`, `QualityControl` sono vuote.

- Scrittura come utente Santini: update su un proprio `Client` e su una propria
  riga `Timetracking` = 1 riga; insert in `Action` con `site_id` riuscito;
  insert in `Action` senza `site_id` rifiutato (42501), come previsto in §7.
- Tempo massimo di un conteggio completo con RLS: 156 ms (`Timetracking`).
- App da superadmin: dashboard, tre Kanban, progetti, clienti, ore, magazzino,
  fornitori ricaricati senza richieste fallite.

### Da fare

- Giro di prova da utente non superadmin (Kanban con spostamento card,
  registrazione ore, presenze, magazzino).
- 24 h di osservazione dei log (`42501`, `403`) prima dell'ondata B.
- Passare `site_id` nei quattro inserimenti in `Action` elencati in §7.

## 9. Ondata B applicata (07.12.2026, 08:43)

Con conferma esplicita di Matteo, dopo una prova a secco in transazione
annullata. Registrate sul DB come `rls_b_figlie` e `rls_b_taskhistory`
(file `20260923094000_rls_b_figlie.sql`, `20260923094100_rls_b_taskhistory.sql`).

RLS attiva su `KanbanColumn`, `TaskSupplier`, `File`, `TaskHistory`,
`_RolesToTimetracking`, `_RolesToUser`, `ClientAddress`, `PackingItem`,
`Qc_item`, `Checklist_item` (solo superadmin; tabella vuota). Ogni riga eredita
lo spazio dalla riga madre.

| Tabella | Utente Santini / atteso | Utente Estrella | Superadmin / totale |
|---|---|---|---|
| `KanbanColumn` | 59 / 59 | 62 (solo propri) | 461 / 461 |
| `TaskSupplier` | 86 / 86 | 0 | 93 / 93 |
| `File` | 388 / 388 | 4 (file senza collegamento) | 415 / 415 |
| `TaskHistory` | 6 661 / 6 661 | 106 (solo propri) | 8 614 / 8 614 |
| `_RolesToTimetracking` | 2 614 / 2 614 | 0 | 2 616 / 2 616 |
| `_RolesToUser` | 78 | 0 | 100 / 100 |

Prova a secco come utente Santini: insert in `TaskSupplier` e `TaskHistory`
riusciti, update delle colonne della propria Kanban riuscito. App ricaricata
(Offerte, AVOR, Progetti, Ore, Documenti, Collaboratori) senza richieste fallite.

Resta l'ondata C (`User`, `sites`, `organizations`, appartenenze, ruoli, audit):
tocca login, inviti e selezione dello spazio, va preparata con D-6.

## 10. 07.12.2026: falle nelle server action, revoca anon su "User", prova ondata C

- Commit `06087fa`/`2315290`: `updateUserPassword` impostava la password di
  qualsiasi utente con il service role senza controllo di sessione (presa di
  controllo di un account conoscendone l'id). Ora solo l'utente loggato per
  se'. Il completamento invito salva il profilo lato server
  (`completeSignupProfile`). 8 server action con service role ora chiedono la
  sessione e l'appartenenza allo spazio (`lib/server-action-auth.ts`).
- 09:10: applicata `revoke_anon_user_colonne` (file
  `20261207100000_revoke_anon_user_colonne.sql`): `anon` non ha piu' alcun
  privilegio su `"User"` ne' sulle tabelle dell'ondata C.
- Prova a secco ondata C (4 migration `202609230950*`), transazione annullata:

| Utente | `User` | `sites` | `organizations` | `user_sites` | `user_organizations` | `Roles` |
|---|---|---|---|---|---|---|
| Utente Santini | 13 (atteso 13) | 1 (Santini) | 1 | 13 | 13 | 17 |
| Admin Santini | 13 | 1 | 1 | 13 | 13 | 17 |
| Utente Estrella | 16 | 1 (non Santini) | 1 | 16 | 16 | 17 |
| Superadmin | 59 | 27 | 12 | 71 | 59 | 17 |
| Utente inesistente | 0 | 0 | 0 | 0 | 0 | 17 (ruoli globali) |

  Scrittura: un utente modifica il proprio profilo ma non quello dell'admin ne'
  lo spazio; l'admin Santini modifica lo spazio e il profilo di un collega.
  Migration in 1,1 s; letture sotto 35 ms per utente.

## 11. Ondata C applicata (07.12.2026, 09:16–09:29)

Applicate le 4 migration dell'ondata C. La quarta
(`rls_c_user_sites_organizations`) e' stata rilanciata alle 09:29 dopo un
timeout del tool: verificato prima che non fosse rimasto nulla a meta'.

Verifica finale con utenti simulati (lettura):

| Utente | `User` | `sites` | `organizations` | `user_sites` | `user_organizations` | `Task` |
|---|---|---|---|---|---|---|
| Utente Santini | 13 | 1 (Santini) | 1 | 13 | 13 | 606 |
| Utente Estrella | 16 | 1 (non Santini) | 1 | 16 | 16 | 36 |
| Superadmin | 59 | 27 | 12 | 71 | 59 | 970 |

**Delle 41 tabelle senza RLS al 03.12 non ne resta nessuna.**

Controlli dopo l'applicazione:
- App: selezione spazio, Overview, Collaboratori, Progetti, Superadmin e Ore
  caricano. Ore: 3'653 righe a schermo = 3'653 righe Santini nel DB.
- Query Ore (1'000 righe con task, cliente, collaboratore e ruoli): 124–147 ms
  per utente Santini, admin e superadmin.
- Log Supabase dalle 09:15: nessun 401/403 e nessun errore di permesso.
  Un solo `statement timeout` (09:26, query Ore) durante il primo tentativo
  bloccato della quarta migration; nessuno dopo.
- Rumore preesistente, non legato alla RLS: 406 su `sites?subdomain=eq.manager.matris.pro`
  (lookup del dominio principale, nessuna riga attesa) e 400 su
  `Timetracking.user_id` (colonna inesistente, il codice riprova gia' senza).
