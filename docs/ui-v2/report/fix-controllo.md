# Correzioni UI v2 dopo il controllo a schermo (11.12.2026, 15:30): A, B, C

Branch `ui-v2/fix-controllo` (da main `179f595`), un commit per punto, nessun push.
Tutto dietro `ui_v2_enabled`: con UI v2 spento l'app resta com'è.

Il database non viene scritto: nessuna migration e nessuno script. L'unica scrittura nuova è nel codice e vale solo con UI v2: la riga dello storico al salvataggio della scheda (C18).

## Verifiche

| Controllo | Esito |
|---|---|
| Typecheck | 0 errori |
| Lint | 0 errori, 2132 warning (uguale alla base) |
| Test | 142 suite passate (2 saltate); 901 test passati (7 saltati) |

## A. Card Kanban, tutte le board

| Punto | Commit | Cosa cambia |
|---|---|---|
| A1–A6 | `fd38711` | Testata su una riga: codice a sinistra; a destra data gg.mm (settimana nel tooltip) e badge.<br>Ritardo in badge corto «14 g», con tooltip e aria-label «In ritardo di 14 giorni»; «oggi» in ambra; in tempo nessun badge.<br>Riga luogo · pezzi · valore: il valore resta a destra, non va a capo, il luogo si tronca con «…».<br>Niente righe vuote se mancano dati.<br>Collaboratori: pastiglie da 24 px.<br>Barra: traccia #2B303A da 6 px, riempimento #3AC586. |
| A7 | `66747be` | Colonna Trattativa con la stessa card v2, sfondo neutro, ricontatto nel piede: «Ricontatto 20.11» con «21 g» rosso se passato, «tra 7 g» neutro. Spariti lo sfondo marrone e «Da 305 giorni». |
| A8 | `fbbe423`, `836bf3f` | Bordo sinistro = colore della categoria del prodotto su tutte le board, anche con «colori categoria» spento; grigio neutro se la categoria manca. Fatture OUT resta con card piena e semaforo readiness. |
| A9–A10 | `5f8ae02` | «+» di colonna a contorno da 36 px.<br>Categorie come pastiglie cliccabili (pallino + nome, aria-pressed), «Tutte» per prima.<br>«Ordina: predefinito» su una riga. |

**A8, confermato (`836bf3f`).** In un primo momento (`fbbe423`) il bordo segnava la categoria solo su Offerte e sulle board con `show_category_colors` acceso. Sulle altre board di produzione restavano i colori di stato: bozza arancione, `display_mode` verde o rosso, ritardo rosso, a rischio giallo. Dopo la conferma:
- `cardBorderV2` (`lib/ui-v2/kanban-card.ts`) non guarda più `show_category_colors` e non usa più i colori di stato: categoria del prodotto, altrimenti grigio neutro `#64748b`;
- bozza, ritardo e «oggi» restano solo nel badge della testata; in v2 sparisce anche il contorno tratteggiato arancione delle bozze;
- Fatture OUT: invariata, card piena e semaforo readiness;
- UI v2 spento: bordo come oggi;
- test di `cardBorderV2` aggiornati in `__tests__/lib/ui-v2-kanban-card.test.ts`.

**Nota A2.** I badge «tra N giorni» delle card a rischio non ci sono più: il punto chiede nessun badge per le card in tempo.

## B. Generatore documenti

| Punto | Commit | Cosa cambia |
|---|---|---|
| B11 | `f50fb68` | In prima fila Offerta, Conferma d'ordine, Fattura d'acconto, Fattura finale, Fattura. Gli altri cinque tipi stanno in «Altro ▾», che mostra il tipo scelto. Mai su due righe: se manca spazio la fila scorre. |
| B12 | `fce361e` | Il messaggio sul cliente non compare più all'apertura. Compare sotto il campo Cliente (o Ragione sociale, se scritto a mano) dopo un tentativo di «Salva bozza» o «Avanti». Senza cliente dell'anagrafica l'offerta non passa al passo 2. |
| B13 | `4382409` | «Categorie da offrire»: una card, un titolo. |
| B14 | `371c946` | Colonna «Art.»: gli stessi codici del PDF. Nei documenti commerciali il codice è per posizione (HO-01, HO-02; TR-01 per il trasporto) e si assegna al salvataggio, per questo l'editor era vuoto. |
| B15 | `69b8bf7` | Vedi sotto. |
| B16 | `0c7a634` | Passi 3 e 4 sulle due colonne dei passi 1–2, con la stessa anteprima a destra.<br>Scala v2 (card, titoli, etichette senza maiuscoletto, bottoni a contorno); la verifica è a una colonna, senza «Trovato in DB».<br>Allegati: tre bottoni uguali a contorno.<br>Nessun ridisegno (L3-12 resta da fare). |

**B15, la causa vera.** Ho controllato in sola lettura sul DB di `.env.local`, con i PDF disegnati in memoria. L'errore non veniva dall'anteprima ma dal renderer pdfme:
- Su `santini` (e su `matrispro` per il sollecito) non c'è un modello lettera: Sollecito e Lettera ufficiale usano il modello commerciale.
- Quel modello ha tabella e totali e nessun campo per il testo, e pdfme si ferma sulla tabella (`sectionRows.map is not a function`).
- Lo stesso succede oggi scaricando il PDF salvato di un sollecito su santini.

Con UI v2 (anteprima e rotta PDF) una lettera su un modello senza campo testo si disegna col renderer classico, come sugli altri spazi. Senza UI v2 nulla cambia: il download del sollecito su santini resta rotto com'è oggi.

**Resta in maiuscoletto** l'etichetta «Da quotare / Verifica» del configuratore di catalogo, usata anche nel passo 2. È fuori dal punto 16 e non l'ho toccata.

## C. Scheda progetto, liste

| Punto | Commit | Cosa cambia |
|---|---|---|
| C17 | `3ddecaa` | Il riquadro Commenti segue il contenuto, senza colonna mezza vuota; il campo per scrivere sta subito sotto l'ultimo commento. Massimo 5 visibili, poi «Mostra tutti». Oggi i commenti tipizzati sono al massimo tre, quindi il bottone non compare. |
| C18 | `09a3120` | Con UI v2 il salvataggio della scheda registra in `Action` una riga `task_update`, come oggi, con le modifiche in `data.changes` (JSON: nessuna colonna nuova).<br>Esempi di frasi: «Spostata in Esecuzione», «Data di posa: 02.04.2027», «Valore: CHF 21'000.00», «Collaboratore aggiunto: Mauro Rossi», «Commento aggiornato: Posa».<br>Le modifiche vecchie dicono «Modifica senza dettagli». |
| C19 | `a15e082` | I campi data nativi mostrano il formato della lingua del browser (04/12/2026). In v2, scheda progetto (ordini fornitori) e piano di pagamento usano un campo che si legge e si scrive in gg.mm.aaaa (accetta anche 4.12.26 e 04122026). Il calendario resta dal bottone; il valore salvato resta aaaa-mm-gg. Le date di pianificazione si mostrano con gg.mm.aaaa. |
| C20 | `a84daf0` | Numeri svizzeri mostrati come `+41 78 888 39 20` in scheda cliente, elenco clienti e contatto della scheda progetto, senza cambiare il valore salvato. I numeri esteri restano come scritti. |

**C18, da sapere:**
- Hanno il dettaglio solo i salvataggi della scheda v2.
- Altri percorsi scrivono ancora `task_update` senza dettaglio e nello storico dicono «Modifica senza dettagli»: il modulo della tabella Progetti, l'archiviazione, il ripristino multiplo (quest'ultimo dice «Ripristinata dall'archivio»).
- La rotta modificata (`app/api/kanban/tasks/[id]/route.ts`) ha anche le tue 2 righe non committate nel repo principale (verso la riga 286). Le mie modifiche sono in import e dopo l'aggiornamento (riga ~410), quindi il merge non dovrebbe dare conflitti.

## Screenshot prima / dopo

Da aggiungere dopo il login: board Offerte, AVOR, 1. Arredamento, 5. Posa e i 4 passi del generatore, a 1280, 1440 e 1920 px.
