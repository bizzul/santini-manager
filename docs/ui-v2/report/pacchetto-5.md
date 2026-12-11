# Pacchetto 5 — Scheda cliente

## 1. Commit e file

- `a43eea2` scheda cliente in sola lettura
  - `app/sites/[domain]/clients/[id]/page.tsx`: rotta nuova. Login e spazio controllati come nella lista clienti. Con il flag spento rimanda alla lista (come `clients/edit/[id]`); cliente inesistente o di un altro spazio → 404.
  - `clients/v2/fetch-client-sheet.ts`: solo letture filtrate per spazio. Prende `Client`, `Task` con `clientId`, Kanban con colonne (flag e `column_type`), `Action` delle card (`taskId`, oppure `data.task` per `task_update`/`task_create`). Nessuna modifica allo schema.
  - `clients/v2/client-sheet-v2.tsx`: la pagina.
  - `lib/ui-v2/client-sheet.ts` + `__tests__/lib/ui-v2-client-sheet.test.ts` (5 test, compreso il cliente con una sola card): classificazione della card, prossimo passo, ordinamento, indicatori, prossime date.
- Questo report.

### Contenuto

- **Testata**: nome, Azienda/Privato, codice, lingua, telefono, e-mail, indirizzo. «Modifica» apre la finestra di oggi sulla lista clienti (`?edit=` con ritorno alla scheda). «Nuova offerta» porta alla Kanban con `is_offer_kanban`, dove c'è il flusso di creazione di oggi.
- **4 indicatori**: Offerte aperte (numero e CHF), Lavori in corso (numero, CHF, quanti oltre la consegna), In fatturazione (CHF e card nella Kanban fatture), Commesse (totale; offerte vinte/perse secondo le colonne `won`/`lost`).
- **Commesse**: tutte le card del cliente, archiviate comprese. Prima le aperte: in ritardo in testa, poi per data del prossimo passo. Filtri Tutte, Aperte, Offerte e trattative, Lavori, Fatture con i conteggi; riga di totale dell'aperto. Codice e «Apri» aprono la scheda progetto (`projects?edit=`).
- **Prossime date** delle card aperte (consegna, termine di produzione, posa, fatturazione); le scadute in testa e in rosso.
- **Storico** di tutte le card, con il codice della card. Filtri Tutto / Offerte / Lavori / Fatture / Ricontatti (note `add_note`); otto eventi, poi «Mostra tutti».
- **Persone di contatto** da `contactPeople`; «Aggiungi» apre la modifica di oggi.
- **Dati anagrafici**; i valori mancanti sono scritti in chiaro («Non definito»).

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 101 suite superate, 2 saltate; 635 superati, 7 saltati |

## 3. Cosa guardare in locale

- Flag acceso: dalla lista Clienti cliccare un nome → `/sites/{dominio}/clients/{id}`. Provare un cliente con molte card e uno con una sola. «Modifica» → finestra di oggi; alla chiusura si torna alla scheda.
- Dalla scheda progetto (Pacchetto 4) «Apri scheda cliente».
- Flag spento: `/sites/{dominio}/clients/123` rimanda alla lista.

## 4. Non fatto / limiti

- «Da incassare» e «Pagato» del mockup non ci sono: nessun dato dice se una fattura è pagata (servirebbe `column_type = done` del Pacchetto 9). Al loro posto: «In fatturazione» e «Commesse».
- «Cliente dal» non c'è: `Client` non ha una data di creazione.
- «Esporta» delle commesse e il menù ⋯ della testata (esporta, elimina) non ci sono: non esistono azioni per un singolo cliente da collegare, e non le ho inventate.
- «Nuova offerta» apre la Kanban offerte ma non sceglie già il cliente: il flusso di oggi non prevede un cliente precompilato.
- Lo storico legge al massimo 500 azioni per tipo.

## 5. Domande per Matteo

- «Nuova offerta» deve portare alla Kanban offerte (come ora) o al generatore documenti con il cliente già scelto?
