# Pacchetto 2 — Tabelle: Clienti, Fornitori, Collaboratori, Progetti

## 1. Commit e file

- `71b8fd2` basi per le liste
  - `lib/ui-v2/project-list.ts` + test: tipo del progetto (Offerte, Lavori, Fatture, Interni), etichetta e tono dello stato, fasce di consegna, consegna scaduta.
  - `lib/server-data.ts`: `column_type` aggiunto alla colonna Kanban letta per la lista Progetti (solo un campo in più nella SELECT; la lista di oggi non lo usa).
  - `components/table/row-visual-hub.tsx`: prop facoltativa `compact` (icona e numero). Senza la prop il riquadro resta quello di oggi.
  - `components/table/editable-date-cell.tsx`: prop facoltativa `formatDisplay`. Senza la prop resta `gg.mm.aa`.
  - `components/table/v2/controls.tsx`: classe per i link a sola icona. `app/ui-v2.css`: misure dei pulsanti di testata.
- `82ee734` liste Clienti e Fornitori v2 (`clients/v2/`, `suppliers/v2/`, scelta in `page.tsx`)
- `6147afb` liste Collaboratori e Progetti v2 (`collaborators/v2/`, `projects/v2/`), interruttore Diagramma nascosto anche in `kanban/kanban-page-client.tsx`
- Questo report.

Ogni `page.tsx` legge `getUiV2EnabledForSite(siteId)`: con il flag acceso restituisce la lista v2, altrimenti esegue il codice di oggi senza modifiche. Nei `columns.tsx` di oggi sono cambiati solo degli `export` (gestori di modifica in linea e tipi riusati da v2).

### Cosa c'è nelle liste

- **Clienti**: niente colonna logo; "Cliente" (icona Privato/Azienda, nome che porta a `clients/[id]`, tipo e codice), Contatto, Località, Progetti (attivi e totali), Ultima modifica, Azioni (Modifica, Altre azioni: Copia ID, Elimina; "Duplica" non c'è). Filtri rapidi Tutti/Privati/Aziende e "Con progetti attivi"; filtri Località, Lingua, Dati mancanti. Selezione multipla: Elimina (la stessa eliminazione in blocco di oggi, con conferma). `?edit=<id>` apre la finestra di modifica di oggi.
- **Fornitori**: 6 colonne; "Documenti e accordi" è il numero che apre lo stesso riquadro di oggi. Filtri Categoria e Località.
- **Collaboratori**: 7 colonne su una riga, filtri Ruolo e Stato, agenti virtuali come oggi. Azioni: lo stesso menù di oggi.
- **Progetti**: 8 colonne, 4 indicatori, filtro rapido per tipo con conteggi, "Archiviati", filtri Categoria, Kanban, Consegna e (dal menù "Filtro") Paese, tutti visibili su desktop. Ordinamento funzionante su ogni colonna (funzioni di accesso al valore). Stato come badge "Kanban · Colonna".
- Con v2 l'interruttore Tabella / Diagramma non si mostra in Clienti, Collaboratori, Progetti e Kanban; `components/diagram/*` non è toccato.

### Modifica in linea

Resta sugli stessi campi: Clienti (telefono, CAP, località, indirizzo), Fornitori (nome, sigla, descrizione, CAP, località, indirizzo, e-mail, sito), Progetti (cliente, oggetto, prodotto, consegna, valore; Kanban e Colonna come colonne facoltative dal menù "Colonne", perché nel modello sono riunite nel badge Stato).

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 99 suite superate, 2 saltate; 615 superati, 7 saltati |

## 3. Cosa guardare in locale

Con `UI_V2_FORCE=1` in `.env.local` (flag acceso), `npm run dev -- -p 3001`:
- `/sites/<spazio>/clients`, `/suppliers`, `/collaborators`, `/projects`: confronto con `08`, `11`, `10`, `06`.
- In Progetti: provare i filtri rapidi e "Archiviati", l'ordinamento su Cliente e Prodotto, la modifica in linea di consegna e valore (solo su una card `ZZTEST`), il menù "Colonne" (Kanban e Colonna).
- In Clienti: click sul nome → porta a `clients/<id>` (la scheda arriva nel Pacchetto 5).

Senza `UI_V2_FORCE` (flag spento): le quattro pagine devono essere identiche a oggi.

## 4. Non fatto / limiti

- **Tipo del progetto**: in produzione `task_type` non è sempre allineato con la Kanban (es. 58 card `LAVORO` stanno in Kanban offerte, 55 `OFFERTA` in produzione). Ho scelto la Kanban in cui la card si trova adesso (flag); "Interni" = `task_type = INTERNO`. Senza flag si ricade su `task_type`.
- **Progetti attivi del cliente**: dalla sintesi che la lista calcola già oggi (`fetchClientRowInsights`): attivi = offerte aperte + lavori attivi; totali = offerte + lavori (fatture escluse, come nella sintesi).
- **Azioni in blocco**: ho messo solo quelle che esistono già (Clienti: Elimina; Progetti archiviati: Disarchivia). "Archivia" ed "Esporta selezione" del mockup non hanno una funzione oggi e non le ho inventate. Fornitori ha la colonna di selezione come nel mockup, ma senza azioni in blocco.
- **Progetti, pulsante "Esporta"** in testata: non esiste un'esportazione dei progetti, non l'ho aggiunto.
- **Fornitori**: telefono e persona di contatto non sono più in tabella (6 colonne); si modificano dalla finestra "Modifica".
- **Collaboratori**: le azioni restano il menù unico di oggi (non "Modifica" + "Altre azioni"), per non duplicare la logica dei permessi.
- **Dati mancanti** nelle celle: scritti in chiaro ("E-mail mancante", "Non definita"); le celle modificabili mostrano lo stesso testo come segnaposto.

## 5. Domande per Matteo

- Il tipo del progetto va letto dalla Kanban attuale (come ora) o da `task_type`?
- Servono "Archivia" ed "Esporta selezione" in blocco per i Progetti? Sarebbero funzioni nuove.
- In Fornitori vuoi telefono e contatto in tabella (sarebbe una settima colonna)?
