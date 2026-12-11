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

## Decisioni applicate (11.12.2026) — commit `1f41cdf`

La proposta (b) sulla card non è stata scelta: vale la decisione di Matteo,
**la card nasce alla prima bozza**.

### 1. Cliente scritto a mano

- Nel generatore v2 l'offerta si salva solo con un cliente dell'anagrafica.
  Con il cliente scritto a mano «Salva bozza» (testata) e «Salva e genera PDF»
  (passo 4) restano spenti. Accanto compare «Scegli il cliente dall'anagrafica
  o crealo.».
- Anche la rotta rifiuta (422) una richiesta del generatore v2 con
  un'offerta senza `clienteId`: nessuna card, nessun documento.
- Il passo 1 ha il pulsante **«Nuovo cliente»**. Apre il form di creazione
  che esiste già nell'anagrafica.
  - Prima di creare cerca un cliente con lo stesso nome. Maiuscole, accenti,
    punti e l'ordine nome/cognome non contano, quindi «ROSSI S.A.» trova
    «Rossi SA».
  - Se lo trova, chiede «Esiste già Rossi SA, Bellinzona: usarlo?» e offre
    «Usa questo cliente» o «Crea comunque».
  - Il cliente creato o scelto viene selezionato e i suoi dati precompilati.
- Il form dell'anagrafica senza queste proprietà nuove (cioè la pagina
  Clienti) si comporta come prima.
- Il generatore attuale (v2 spento) resta com'è.

### 2. «Salva bozza»

- **Primo salvataggio, bozza o definitivo**: nascono insieme la card nel
  Kanban Offerte e il documento collegato.
  - Colonna: quella che contiene «ELABORAZ» (identificatore o titolo);
    altrimenti la prima non «To do»; altrimenti la prima colonna.
  - In bozza la card ha `is_draft = true`: la card v2 mostra «Bozza» con il
    bordo ambra.
  - Il documento è salvato con `status = draft`, senza numero.
- **Salvataggi successivi**: lo stesso documento e la stessa card vengono
  aggiornati, senza crearne di nuovi. Sulla card cambiano nome, cliente,
  valore IVA inclusa, indirizzo dei lavori e stato di bozza.
  - Questo vale solo finché il documento è in bozza e la card è ancora
    «Bozza».
  - Il passo 1 mostra «26-777-OFF · nuovo, nel Kanban Offerte» e non propone
    più di creare il progetto.
- **Definitivo**: il numero si assegna ora. `saveDocumento` dà il numero a
  un documento esistente che non ce l'ha e diventa definitivo;
  `generate-document-number.ts` non è stato toccato. La card perde «Bozza».
- **Un definitivo non torna in bozza**: la rotta risponde 409 e il pulsante
  sparisce.
- **Chiudere senza salvare** non crea niente: non parte nessuna chiamata.
- **Le fatture d'acconto e finali** non hanno «Salva bozza»: si emettono
  quando sono pronte. La rotta rifiuta la bozza (422).
- Le regole valgono solo per le richieste con `origine: "generatore_v2"`, e
  la rotta controlla `ui_v2_enabled`. Le richieste di oggi non mandano
  l'origine e restano invariate: card nella prima colonna, non in bozza, e
  documento definitivo.

### Test

- `__tests__/api/documenti-offerta-v2-bozza.test.ts` fa girare la rotta
  vera, `saveDocumento` vero e la creazione card vera su un database in
  memoria. Copre questi casi:
  - **tre salvataggi (bozza, bozza, definitivo) danno 1 card e 1 documento**:
    la colonna è Elaborazione, il numero arriva solo al terzo salvataggio e
    la card perde «Bozza»;
  - un definitivo non torna in bozza;
  - un cliente scritto a mano non crea niente;
  - un Kanban senza «To do» né «Elaborazione»;
  - UI v2 spenta;
  - una richiesta di oggi resta invariata.
- `offerta-wizard-bozza-v2.test.tsx` verifica che due «Salva bozza» e il
  salvataggio definitivo usino lo stesso `documentoId`/`taskId`, che
  «Salva bozza» sia spento con il cliente scritto a mano, e che chiudere
  senza salvare non faccia chiamate.
- `create-form-doppioni.test.tsx` verifica la proposta del doppione, «Crea
  comunque», un nome nuovo, e il form dell'anagrafica invariato.
- `lib/__tests__/offerta-v2.test.ts` copre le regole pure: blocco, colonna,
  doppioni e aggiornamento della card.

Controlli:

| Controllo | Risultato |
|---|---|
| tsc | 0 errori |
| lint | 0 errori, 2132 avvisi (come prima) |
| jest | 131 suite e 834 test superati (7 test saltati) |

### Da sapere

- **Una card in bozza spostata a mano** nel Kanban perde «Bozza»: lo fa la
  rotta di spostamento di oggi. Da quel momento i salvataggi del generatore
  aggiornano il documento ma non più la card, perché il team l'ha presa in
  carico.
- **Kanban Offerte con una sola colonna «To do»**: la card nasce lì, perché
  non c'è altra scelta. Spostarla aprirebbe il completamento bozza di oggi.
- **Elenco documenti**: per una bozza, «Modifica» apre ancora il modulo di
  verifica, non il generatore v2 dal passo 1. Il collegamento tra elenco e
  generatore resta un punto aperto.

### Ritocchi prima del merge (11.12.2026)

- **Card spostata a mano** (commit `91bd843`). Risalvando un'offerta dal
  generatore v2, la card collegata (`task_id` del documento) si aggiorna
  qualunque sia la sua colonna: titolo, valore, cliente e indirizzo se
  scritto.
  - La colonna non cambia mai.
  - «Bozza» non lo tocca più il generatore. Lo toglie solo lo spostamento
    della card, come oggi.
  - Quindi un'offerta salvata come definitiva nella colonna Elaborazione
    resta «Bozza» finché la card non si sposta.
  - Questo sostituisce il primo punto di «Da sapere» qui sopra.
- **«Modifica» di un'offerta in bozza** (commit `48e5983`). Con
  `ui_v2_enabled`, «Modifica» dall'elenco Documenti riapre il generatore v2
  su quel documento.
  - Il passo 1 riparte dai dati salvati: cliente, «Vostro riferimento»,
    oggetto, progetto. Posizioni e condizioni restano.
  - «Salva bozza» e il salvataggio definitivo aggiornano lo stesso documento
    e la stessa card.
  - Offerte definitive e altri tipi aprono il modulo di verifica di oggi.
  - Con v2 spento non cambia nulla.
  - Test: `documenti-modifica-bozza-v2.test.tsx` e
    `offerta-wizard-bozza-v2.test.tsx`.

## Prova aggiuntiva: IBAN normale e riferimento SCOR — commit `a598475`

È una fattura d'acconto v2 generata dalla fixture ZZTEST con IBAN
CH34 8080 8006 0137 9841 1 (normale, non QR-IBAN).

- La polizza esce con il riferimento **RF12 2624 0**. Il riferimento è
  valido secondo ISO 11649: il test lo controlla con un calcolo
  indipendente dal codice.
- Lo stesso riferimento compare in «Come pagare», nella ricevuta e nella
  sezione pagamento.
- Il riferimento non era vuoto né NON, quindi **nessuna correzione al
  codice**. È stato aggiunto solo il test
  `__tests__/documenti/fattura-acconto-iban-scor.test.ts`.
- PDF: `docs/ui-v2/report/pdf/zztest-fattura-acconto-iban-scor.pdf`.

Prossimo passo: L2-7 (migration `documenti_incassi`, solo file).
