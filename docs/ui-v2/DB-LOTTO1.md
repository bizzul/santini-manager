# UI v2 lotto 1 — modifiche al database (Pacchetto 9)

Stato all'11.12.2026 (aggiornato con le decisioni di Matteo dello stesso giorno): **file pronti, nulla applicato, nessuna scrittura sul database.**
Nessuno script è stato eseguito, nemmeno le SELECT di verifica: le query sono
scritte per chi le applicherà.

Ordine consigliato: 1 → 2 → (deploy del codice che legge `done`) → script di
assegnazione per spazio → 3.

| # | Cosa | File | Tipo | Applicato |
|---|---|---|---|---|
| 1 | `File.category` | `supabase/migrations/20261211120000_file_category.sql` + `supabase/rollback/20261211120000_file_category_rollback.sql` | migration additiva | no |
| 2 | `column_type = 'done'` | `supabase/migrations/20261211120100_kanbancolumn_column_type_done.sql` + `supabase/rollback/20261211120100_kanbancolumn_column_type_done_rollback.sql` | migration additiva (vincolo allargato) | no |
| 2b | assegnazione di `done` alle colonne di uno spazio | `supabase/manual/20261211_kanbancolumn_done_assegna_PROPOSTA.sql` | script di dati, separato | no |
| 3 | `Action.taskId` sulle righe `task_update` e `task_create` | `supabase/manual/20261211_action_taskid_recupero_PROPOSTA.sql` | script di recupero dati (nessuna migration: la colonna esiste); per ora non si usa, vedi decisione | no |
| 4 | Conferma d'ordine (`CONFERMA` final) e Acconto (`FATTURA_ACCONTO` + `documenti_incassi`) | questa nota; `lib/ui-v2/project-progress.ts` | proposta; nessuna migration | — |

Nomi verificati nel codice (`supabase/migrations/20260709120000_baseline.sql` e
migration successive): `public."File"`, `public."KanbanColumn".column_type` con
il vincolo `kanbancolumn_column_type_check`, `public."Action"."taskId"` con
`Action_taskId_fkey` (`ON DELETE CASCADE`), `public."Kanban".site_id`,
`public."Task"."kanbanColumnId"`, `public."Task".archived`, `public.sites.subdomain`,
`public.documenti.tipo_documento`.

---

## 1. `File.category`

- Colonna `text`, facoltativa, senza default. Nessuna riga cambia.
- **Abilita**: l'elenco dei documenti per categoria nella scheda progetto v2
  (Pacchetto 4). L'interfaccia è già pronta dietro una costante spenta; con la
  colonna applicata si accende la costante e si aggiunge la scelta della
  categoria al caricamento.
- Rollback: cancella la colonna (e le categorie assegnate). Il file di rollback
  riporta la SELECT per contarle prima.

## 2. `KanbanColumn.column_type = 'done'`

- La migration sostituisce il vincolo con lo stesso elenco più `done`.
  Nessuna colonna cambia valore.
- **Abilita**: escludere dai numeri del menù laterale (card aperte, ritardi) le
  colonne di chiusura come "Pagata" e "Ultimato", che oggi contano come aperte.
- Lo script **2b** (separato, non eseguito) elenca le colonne di uno spazio con i
  flag della Kanban e il numero di card; gli id si scelgono a mano. Aggiorna solo
  colonne `normal`; contiene il rollback.
- Rollback della migration: si ferma se esistono ancora colonne `done`.
- **Codice da adeguare dopo l'applicazione** (non fatto in questo pacchetto):
  - `types/supabase.ts` (`ColumnType`) e il tipo in
    `app/sites/[domain]/kanban/actions/save-kanban.action.ts:32`, con il messaggio
    dei valori ammessi alla riga 326;
  - `lib/kanban/project-counts.ts:76`: escludere anche `done` dai conteggi
    nuovi del menù (non da `projectCount`, che usa la dashboard);
  - `components/kanbans/KanbanManagementModal.tsx`: la scelta del tipo di
    colonna, altrimenti `done` non si vede e non si assegna dall'interfaccia;
  - la regola di ritardo della card (niente avviso nelle colonne `done`, come in
    `won`/`lost`: `isClosedColumnType` in `lib/ui-v2/kanban-card.ts`).

## 3. `Action.taskId` su `task_update` e `task_create`

Oggi queste righe portano l'id della card solo in `data.task`; `move_task` e
altre hanno anche `taskId`. Nessuna modifica di schema: la colonna c'è già.

- **Abilita**: storico della scheda progetto e della scheda cliente v2 con un
  filtro diretto su `taskId` (indice esistente) invece di `data->>'task'`.
- Lo script di recupero (non eseguito) conta le righe per tipo e spazio, salva gli
  id in una tabella di appoggio, aggiorna solo le righe con `data.task` numerico
  e una card dello stesso spazio, e ha il rollback.

**Decisione di Matteo (11.12.2026): per ora NON si scrive `taskId` su
`task_update` e `task_create`.** Lo storico v2 legge già `data.task` e
l'interfaccia attuale resta com'è. Lo script di recupero resta una proposta,
non eseguita.

Motivi, per quando se ne riparlerà:
1. Lo storico della finestra di modifica attuale (`GET /api/tasks/[taskId]/history`,
   filtro su `taskId`) comincerebbe a mostrare anche queste righe.
2. Con `ON DELETE CASCADE`, cancellando una card si cancellerebbero anche le sue
   righe `task_update` e `task_create` (oggi restano orfane).

Punti in cui si scrivono oggi le due azioni (da adeguare solo se la decisione cambia):

| File | Tipo |
|---|---|
| `app/sites/[domain]/projects/actions/create-item.action.ts` | `task_create` |
| `app/sites/[domain]/projects/actions/create-batch.action.ts` | `task_create` |
| `app/sites/[domain]/kanban/actions/create-item.action.ts` | `task_create` |
| `app/sites/[domain]/projects/actions/edit-item.action.ts` | `task_update` |
| `app/sites/[domain]/projects/actions/archived-item-action.ts` | `task_update` |
| `app/sites/[domain]/projects/actions/bulk-unarchive.action.ts` | `task_update` |
| `app/sites/[domain]/kanban/actions/archived-item-action.ts` | `task_update` |

Eccezione già fatta (decisione di Matteo, punto 2): `POST /api/kanban/tasks/create`
scriveva `task_id`, una colonna che `Action` non ha, e l'azione non veniva salvata.
Ora scrive `taskId` (`lib/kanban/task-create-action.ts`, con test); un errore di
questa scrittura non fa mai fallire la creazione della card. Effetto: le card
create da quella rotta hanno di nuovo la riga "ha creato la task" nello storico,
anche nella finestra attuale.

## 4. Conferma d'ordine e Acconto (proposta aggiornata dopo le decisioni dell'11.12.2026)

Nessuna migration scritta o applicata per questo punto. Già fatto nel codice:
la funzione della linea di avanzamento (`lib/ui-v2/project-progress.ts`) con i suoi test.

### Conferma d'ordine (deciso)

- Tipo `CONFERMA`, già presente in `lib/documenti/document-types.ts`, collegato al
  progetto con `documenti.task_id`. Nessuna modifica al database.
- Linea di avanzamento: **fatto** solo con un documento in stato `final`; **in
  corso** con una bozza (`draft`, o stato sconosciuto); **non registrato** senza
  documento. I documenti `cancelled` non contano.
- La scheda progetto v2 legge ora anche `documenti.status`.

### Acconto (deciso: è un documento, non campi sulla card)

- Nuovo tipo di documento **`FATTURA_ACCONTO`** ("Fattura d'acconto"), allineato
  ai nomi di `DOCUMENT_TYPES` (`OFFERTA`, `CONFERMA`, `FATTURA`…): commerciale,
  con righe e numero, senza sconto. Collegato al progetto con `documenti.task_id`.
  `documenti.tipo_documento` è testo libero, quindi il tipo non richiede
  migration; va aggiunto a `DocumentTypeId` e `DOCUMENT_TYPES` (non ancora
  fatto: con la voce nel menù "Genera" il tipo diventerebbe creabile).
- **Superata dal lotto 2**: la migration è in `docs/ui-v2/DB-LOTTO2.md` §4
  (`importo` al posto di `importo_chf`; in più `task_id`, `updated_at`,
  `deleted_at`; nessun `created_by`; `documento_id` on delete no action).
  Proposta originale qui sotto.
- Incassi in una tabella nuova **`documenti_incassi`**, che oggi **non esiste**
  (verificato nelle migration del repo). Proposta di struttura, da scrivere come
  migration solo dopo conferma:

  | Colonna | Tipo | Note |
  |---|---|---|
  | `id` | `uuid` default `gen_random_uuid()` | chiave |
  | `site_id` | `uuid not null` | FK `sites(id)` on delete cascade; RLS con `user_can_access_site(site_id)` come `documenti` |
  | `documento_id` | `uuid not null` | FK `documenti(id)` on delete cascade |
  | `data_incasso` | `date not null` | |
  | `importo_chf` | `numeric` | facoltativo: acconti pagati in più rate |
  | `note` | `text` | facoltativo |
  | `created_at` | `timestamptz default now()` | |
  | `created_by` | `text` | `authId` di chi registra |

  Indice su `documento_id`. Si potrà usare anche per le fatture finali.
- Linea di avanzamento (già nella funzione): **non registrato** senza
  `FATTURA_ACCONTO`; **in corso** quando esiste (anche in bozza); **fatto** quando
  ha almeno un incasso registrato (dettaglio "Incassato gg.mm.aaaa", il primo).
  Le fatture d'acconto `cancelled` non contano.
- La funzione riceve gli incassi come `payments` (`documento_id`, `data_incasso`).
  Finché la tabella non esiste nessuno li passa, quindi l'Acconto arriva al
  massimo a "in corso". Con la tabella pronta va aggiunta la lettura in
  `getProjectSheetData` e il passaggio in `editKanbanTask.tsx` (`computeProjectProgress`).
