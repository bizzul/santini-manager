# Pacchetto 4 — Scheda progetto in una schermata

## 1. Commit e file

- `a8228c3` linea di avanzamento e storico (funzioni pure, lettura dati)
  - `lib/ui-v2/project-progress.ts`: `computeProjectProgress({ task, kanbans, actions, documents, today })` → 8 passi con stato (fatto, in corso, da fare, non registrato) e data o testo.
  - `lib/ui-v2/project-history.ts`: `buildProjectHistory` / `describeHistoryAction` per `move_task`, `move_task_kanban`, `add_note`, `task_update`, `task_create`. La colonna si legge con il titolo, non con l'identificativo; ora in fuso di Zurigo.
  - `projects/actions/get-project-sheet-data.action.ts`: **sola lettura** di `Action` (id in `taskId` oppure in `data.task`) e `documenti` (`task_id`) del progetto, filtrati per spazio.
  - `__tests__/lib/ui-v2-project-progress.test.ts`: 12 test.
- `11e8fad` scheda progetto v2 e menù Genera
  - `components/kanbans/v2/project-sheet-v2.tsx`: testata, linea di avanzamento, riquadri, storico, commenti, documenti, campo Valore.
  - `components/kanbans/editKanbanTask.tsx`: solo aggiunte. Un ramo `if (uiV2)` prima del `return` attuale, con gli stessi stati, gestori e salvataggi. Il ramo attuale non è toccato (verificato con `git diff`: nessuna riga tolta).
  - `components/kanbans/Card.tsx`, `projects/dialogEdit.tsx`: con il flag la finestra usa `v2-project-sheet-dialog` e passa `layoutV2`. Il layout v2 vale solo per queste due finestre: creazione offerta (`KanbanBoard.tsx`) e calendari (`CalendarProjectEditDialog.tsx`) restano come oggi.
  - `documenti/page.tsx`, `documenti-page-client.tsx`, `document-create-form.tsx`: vedi "Genera" più sotto.
  - `app/ui-v2.css` sezione 8.

### Cosa c'è nella scheda v2

- **Finestra** quasi a tutto schermo (larghezza 100vw − 32 px, al massimo 1760 px; altezza 100vh − 32 px). Sotto 1280 px di larghezza o 800 px di altezza scorre la finestra.
- **Testata**: "Modifica {codice}", stato Kanban · Colonna, cliente · oggetto, Anteprima PDF ed Esporta PDF (il bottone di oggi), Salva sempre visibile, menù ⋯ con Archivia/Disarchivia ed Elimina, chiusura (la X della finestra).
- **Linea di avanzamento**, 8 passi:
  - Offerta: fatta se c'è `offer_send_date` («Inviata gg.mm.aaaa») o se la card è oltre la fase offerta secondo i flag; in corso nella Kanban offerte; «Persa» nella colonna `lost`.
  - Conferma d'ordine: fatta solo se in `documenti` c'è `tipo_documento = 'CONFERMA'` con il `task_id` della card (data del documento); altrimenti «Non registrato».
  - Acconto: sempre «Non registrato».
  - AVOR: in corso nella Kanban con `is_work_kanban`; fatta oltre; data d'ingresso dalla prima `move_task_kanban` verso una Kanban di lavoro.
  - Produzione / Ordinazione: in corso nelle Kanban di produzione (o nella colonna `production` della Kanban di lavoro), con «entro» `termine_produzione`.
  - Posa: solo dalle date `posa_data_inizio` / `posa_data_fine`.
  - Collaudo: «Non registrato» (nessun dato nel modello).
  - Fattura finale: fatta con documento `FATTURA` o `data_fatturazione` passata; in corso nella Kanban di fatturazione o nella colonna `invoicing`; altrimenti «Da emettere» o «Prevista gg.mm.aaaa».
  - Kanban senza flag (es. Service): nessuna fase dedotta.
- **Corpo su tre colonne** nell'ordine del mockup; l'ultimo riquadro di ogni colonna (Commenti, Storico, Documenti) prende l'altezza che resta e scorre al suo interno. Etichette dei campi uguali a quelle di oggi.
- **Valore**: «CHF» davanti e separatore delle migliaia quando il campo non è attivo; al modulo arriva lo stesso valore numerico di oggi.
- **Sottocategoria** e nomi lunghi vanno a capo invece di essere troncati.
- **Commenti**: un riquadro su `typed_comments`, con filtro Tutti / Produzione / Posa / Fatturazione e selettore del tipo per scrivere.
- **Storico**: titolo della colonna, nome della Kanban, note, aggiornamenti; data e ora + autore.
- **Documenti**: `PROJECT_DOCUMENT_CATEGORIES_ENABLED = false` (manca `File.category`), quindi si vede l'elenco unico di oggi con le sue azioni. Accanto c'è «Genera» e, per le offerte, «PDF offerta» come oggi.
- **Genera** (tua correzione): offre tutti i tipi di `lib/documenti/document-types.ts`, divisi in Commerciali e Lettere, nessuna voce disattivata. Apre `/sites/{dominio}/documenti?genera=TIPO&progetto=ID&cliente=ID`; il generatore si apre sul modulo con tipo, destinatario (il cliente) e oggetto già compilati, e il progetto collegato.
  - Modifica necessaria in `document-create-form.tsx`: oggi il collegamento al progetto (`task_id`) si salva solo per Offerta e Preventivo. Se chi apre il generatore passa un progetto, il collegamento ora resta anche per gli altri tipi: senza questo, una Conferma generata dalla scheda non farebbe mai scattare il passo "Conferma d'ordine". Chi usa il generatore come oggi non passa un progetto, quindi per lui non cambia nulla (test esistenti verdi).
- **Apri scheda cliente** porta a `/sites/{dominio}/clients/{id}` (rotta del Pacchetto 5).

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 100 suite superate, 2 saltate; 628 superati, 7 saltati |

## 3. Cosa guardare in locale

Flag acceso:
- Aprire una card da una Kanban di produzione e un progetto da Progetti (`?edit=`) a 1440 × 900: nessuno scorrimento della finestra. Controllare a 1280 × 800 e 1920 × 1080.
- Linea di avanzamento su una card in offerta, una in AVOR, una in produzione, una in Fatture OUT.
- Storico: le colonne devono comparire con il titolo (es. «Esecuzione»), non con `suisseframe_…`.
- Genera → Conferma d'ordine: il generatore si apre con cliente e oggetto. **Non salvare su dati reali**: per provare il collegamento usare un progetto ZZTEST e rimuovere il documento a fine prova.

Flag spento: finestra 1040 px e scheda identiche a oggi; `/documenti` senza parametri identico.

## 4. Non fatto / limiti

- Non ho potuto verificare a vista il "nessuno scorrimento a 1440 × 900": l'app richiede login sui dati di produzione. Va controllato in locale. Se serve spazio, il primo intervento è la linea di avanzamento: sotto 1280 px va già su due righe.
- Ordini fornitori e selettori collaboratori: nel ramo v2 la logica di oggi è copiata (stessi gestori, stesse chiamate) e non estratta, per non toccare il ramo attuale. Finché il flag esiste, una modifica a quei calcoli va fatta in due punti.
- "Vedi tutto" dello storico non c'è: l'elenco scorre ed è completo fino a 300 eventi per tipo.
- Le date nello storico partono dall'ipotesi che `Action.createdAt` (timestamp senza fuso) sia in UTC.
- La scheda usata dai calendari e dalla creazione offerta resta quella di oggi anche con il flag (vincolo calendari).
- "32 h previste · 2 persone" e "3 giorni in calendario" del mockup non ci sono: oggi non c'è un dato da cui leggerli.

## 5. Domande per Matteo

- Collaudo: lo lascio «Non registrato» finché non c'è un dato. Va bene, o va letto da una colonna precisa (es. "Qualità")? Leggerlo così vorrebbe dire scrivere un nome di colonna nel codice.
- Va bene la modifica al generatore che tiene il collegamento al progetto per tutti i tipi quando lo apre la scheda?
