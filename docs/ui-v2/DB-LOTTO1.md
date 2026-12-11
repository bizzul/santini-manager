# UI v2 lotto 1 — modifiche al database (Pacchetto 9)

Stato all'11.12.2026: **file pronti, nulla applicato, nessuna scrittura sul database.**
Nessuno script è stato eseguito, nemmeno le SELECT di verifica: le query sono
scritte per chi le applicherà.

Ordine consigliato: 1 → 2 → (deploy del codice che legge `done`) → script di
assegnazione per spazio → 3.

| # | Cosa | File | Tipo | Applicato |
|---|---|---|---|---|
| 1 | `File.category` | `supabase/migrations/20261211120000_file_category.sql` + `supabase/rollback/20261211120000_file_category_rollback.sql` | migration additiva | no |
| 2 | `column_type = 'done'` | `supabase/migrations/20261211120100_kanbancolumn_column_type_done.sql` + `supabase/rollback/20261211120100_kanbancolumn_column_type_done_rollback.sql` | migration additiva (vincolo allargato) | no |
| 2b | assegnazione di `done` alle colonne di uno spazio | `supabase/manual/20261211_kanbancolumn_done_assegna_PROPOSTA.sql` | script di dati, separato | no |
| 3 | `Action.taskId` sulle righe `task_update` e `task_create` | `supabase/manual/20261211_action_taskid_recupero_PROPOSTA.sql` | script di recupero dati (nessuna migration: la colonna esiste) | no |
| 4 | tipi documento Conferma d'ordine e Acconto | questa nota | solo proposta | — |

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

**Effetti da decidere prima** (per questo non ho cambiato il codice che scrive):
1. Lo storico della finestra di modifica attuale (`GET /api/tasks/[taskId]/history`,
   filtro su `taskId`) comincerebbe a mostrare anche queste righe: l'interfaccia
   senza v2 cambierebbe, contro il vincolo 3.
2. Con `ON DELETE CASCADE`, cancellando una card si cancellerebbero anche le sue
   righe `task_update` e `task_create` (oggi restano orfane).

Punti di scrittura da adeguare, una riga ciascuno (aggiungere `taskId: <id>`):

| File | Riga | Tipo |
|---|---|---|
| `app/sites/[domain]/projects/actions/create-item.action.ts` | 209 | `task_create` |
| `app/sites/[domain]/projects/actions/create-batch.action.ts` | 258 | `task_create` |
| `app/sites/[domain]/kanban/actions/create-item.action.ts` | 138 | `task_create` |
| `app/api/kanban/tasks/create/route.ts` | 531 | `task_create` |
| `app/sites/[domain]/projects/actions/edit-item.action.ts` | 169 | `task_update` |
| `app/sites/[domain]/projects/actions/archived-item-action.ts` | 29 | `task_update` |
| `app/sites/[domain]/projects/actions/bulk-unarchive.action.ts` | 39 | `task_update` |
| `app/sites/[domain]/kanban/actions/archived-item-action.ts` | 61 | `task_update` |

Difetto trovato: `app/api/kanban/tasks/create/route.ts:540` scrive `task_id`, una
colonna che `Action` non ha nelle migration (la colonna è `"taskId"`). Se in
produzione non esiste, l'inserimento dell'azione fallisce e l'errore finisce solo
nel log (la card viene creata lo stesso). Da verificare con una SELECT e
correggere insieme al resto.

## 4. Tipi di documento: Conferma d'ordine e Acconto (solo proposta)

Stato di oggi:
- `documenti.tipo_documento` è testo libero (nessun vincolo), con indice.
- `lib/documenti/document-types.ts` ha già il tipo `CONFERMA` ("Conferma
  d'ordine"). La linea di avanzamento v2 lo usa già: con un documento `CONFERMA`
  collegato alla card il passo è "fatto", con la data del documento.
- Acconto non ha né un tipo di documento né un dato sulla card: la linea lo
  mostra "non registrato".

Proposta:
1. **Conferma d'ordine**: nessuna modifica al database. Il passo resta legato al
   documento `CONFERMA` collegato alla card (`documenti.task_id`), in stato
   `final`. Se serve la data di firma del cliente diversa dalla data del
   documento, aggiungere più avanti `documenti.data_firma date` (facoltativa).
2. **Acconto**: un nuovo tipo `ACCONTO` ("Fattura d'acconto") in
   `DOCUMENT_TYPES`, commerciale, con righe e numero, senza sconto, e un campo
   facoltativo `documenti.data_incasso date` per sapere quando è stato pagato.
   Il passo Acconto della linea diventa: "da fare" senza documento, "in corso"
   con il documento emesso e non incassato, "fatto" con `data_incasso`.
   In alternativa, se l'acconto non passa dai documenti del programma, due campi
   sulla card (`Task.acconto_richiesto numeric`, `Task.acconto_incassato_il date`).
3. Da decidere con Matteo: quale delle due strade per l'acconto, e se la
   conferma d'ordine conta solo da `final` o anche in bozza.
