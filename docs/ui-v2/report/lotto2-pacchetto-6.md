# Lotto 2 — L2-6 · Strada unica e collegamento al progetto (11.12.2026)

Due commit, nessuna push, nessuna scrittura sul database, **nessuna migration**:
`Task.luogo` esiste già (baseline).

| Commit | Contenuto |
|---|---|
| `b5ecd93` | Regole pure, indirizzo dei lavori nella card che nasce, anteprima |
| `cfd887f` | Punti d'ingresso: Kanban Offerte, scheda cliente, Documenti; passo 1 |

Controlli: tsc 0 errori; lint 0 errori, 2132 warning (come prima); test 126
suite passate e 2 saltate, 815 test passati e 7 saltati (erano 803).

## Cosa cambia (solo con `ui_v2_enabled`)

- **Una strada sola.** «Nuova offerta» apre il generatore v2 da tre punti:

  | Da dove | Come |
  |---|---|
  | Kanban Offerte | il «+» della colonna |
  | Scheda cliente v2 | con il cliente già scelto |
  | Documenti | «Nuovo documento» |

  - Indirizzo: `/documenti?genera=OFFERTA[&cliente=ID]`, costruito da `newOfferHref`.
  - Con il flag spento il «+» del Kanban apre la scheda progetto di oggi; senza
    UI v2 la scheda cliente v2 non esiste.
- **Card e documento nascono insieme.** È la regola di oggi
  (`shouldCreateOfferTaskForDocument`): un'offerta senza progetto e con il
  cliente dall'anagrafica crea al salvataggio la card nel Kanban Offerte, con
  `createOfferTaskFromDocument`, riusato senza cambiarne la logica.
  - Prima il passo 1 mostrava «Nessun progetto», anche se la card sarebbe nata.
    Ora mostra **«Nuovo progetto nel Kanban Offerte»** e una frase che spiega
    cosa succede al salvataggio.
- **Indirizzo dei lavori.** Il campo compare solo quando la card sta per
  nascere e va in `Task.luogo`.
  - La chiave si scrive solo se il campo è compilato: dagli altri flussi la
    card nasce identica a oggi.
  - Nell'anteprima, prima che la card esista, si stampa nella riga «Indirizzo»
    del PDF v2. Con una card vale sempre `Task.luogo`.
- **Ogni documento resta collegato alla sua card.**
  - Dalla scheda progetto il generatore parte con il progetto scelto, e la
    verifica salva con quel `taskId`.
  - In modifica il collegamento esistente resta (regola già nella rotta).
  - Le fatture v2 richiedono il progetto.
  - Dopo il salvataggio il PDF va nei documenti del progetto, come oggi.

## Test nuovi o estesi

| File | Cosa copre |
|---|---|
| `lib/__tests__/generatore-v2.test.ts` | quando nasce la card; indirizzo inviato solo in quel caso; frasi del campo Progetto; link |
| `lib/__tests__/create-offer-task-from-document.test.ts` | `Task.luogo` con l'indirizzo; nessuna chiave senza (client finto) |
| `__tests__/api/documenti-save-fatture.test.ts` | nuova offerta: card 501 e documento collegati, indirizzo passato alla card |
| `__tests__/api/documenti-anteprima.test.ts` | indirizzo all'anteprima solo senza progetto |
| `__tests__/documenti/layout-v2-indirizzo-lavori.test.ts` | riga «Indirizzo» del PDF v2: indirizzo scritto senza card, `Task.luogo` con la card |
| `documenti-page-client-v2.test.tsx` | `?genera=OFFERTA&cliente=9` apre «Nuova offerta» con cliente, nuovo progetto e indirizzo; flag spento invariato |

## Punti aperti (da decidere)

1. **Cliente scritto a mano.** Senza cliente dall'anagrafica la card non nasce
   (regola di oggi; `Task.clientId` sarebbe nullable). Il passo 1 lo dice. Le
   alternative sono creare la card senza cliente, oppure creare il cliente
   (anche questo è il punto 2 aperto di L2-5).
2. **Indirizzo di un progetto esistente.** Il generatore non lo mostra e non lo
   modifica: modificarlo dal documento sarebbe una scrittura su una card
   esistente.
3. **Kanban Offerte in UI v2:** il «+» non apre più la scheda progetto vuota.
   Chi vuole una card senza offerta passa dalla scheda progetto o dal
   generatore.

## Proposta: «Salva bozza»

Oggi il salvataggio in bozza esiste nel codice (`status: draft`, senza numero:
`saveDocumento` chiede il numero solo per i definitivi), ma nessuna schermata
lo usa.

- **Dove**: pulsante «Salva bozza» nella testata del generatore v2, a ogni
  passo. «Salva» definitivo resta al passo 4.
- **Numero**: nessuno in bozza. Il numero si assegna al primo salvataggio
  definitivo. Serve una piccola correzione in `saveDocumento` (non in
  `generate-document-number.ts`): oggi, modificando un documento esistente,
  il numero si copia da quello salvato, quindi una bozza diventata definitiva
  resterebbe senza numero.
- **Elenco**: stato «Bozza» (c'è già dall'L2-4). «Modifica» riapre il
  generatore v2 dal passo 1 invece del modulo di verifica.
- **PDF**: anteprima soltanto, niente storage né documenti del progetto. Il
  PDF salvato nasce al definitivo.
- **Fatture**: una conferma in bozza non vale per le fatture (già così: serve
  `status = final`).
- **Card** — da decidere:
  - (a) nasce alla prima bozza, così l'offerta compare subito nel Kanban;
  - (b) nasce al definitivo, così nel Kanban non ci sono card di offerte mai
    finite.

  La mia proposta è (b).

Prossimo passo: L2-7 (migration `documenti_incassi`, solo file).
