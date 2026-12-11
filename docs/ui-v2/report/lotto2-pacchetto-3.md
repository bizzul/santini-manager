# Lotto 2 · Pacchetto L2-3: fattura d'acconto e fattura finale v2

Data: 11.12.2026 · Branch `ui-v2/schermate-lotto1` (worktree `santini-manager-ui-v2`) · nessun push.

## Commit

| Commit | Contenuto |
|---|---|
| `c5c475d` | `FATTURA_ACCONTO` e `FATTURA_FINALE` come tipi di UI v2. Gli elenchi passano da `getVisibleDocumentTypes({ uiV2 })`. |
| `ff4eb3c` | Salvataggio delle due fatture dalla conferma d'ordine (rotta `POST /api/documenti`). |
| `9255363` | Migration `Task.data_collaudo` (pronta, non applicata), rollback, `docs/ui-v2/DB-LOTTO2.md`. |
| `efbb167` | Strumenti di disegno comuni (`canvas.ts`). Offerta e conferma escono identiche: confronto pixel per pixel. |
| `538a184` | PDF v2 delle due fatture con «Come pagare», «Situazione della commessa» e polizza QR. |
| `4460e6b` | Correzioni L2-2 (commit a parte): codice articolo su una riga, titolo solo tipo e numero, «Date, pagamento e condizioni» anche nell'offerta. |

## Decisioni applicate (11.12.2026)

| Punto | Scelta |
|---|---|
| Importo dell'acconto | Percentuale letta dalle condizioni di pagamento della conferma. Si prende la prima percentuale in una riga che parla di acconto, ordine o conferma, es. «30 % alla conferma d'ordine». Importo = netto della conferma × % (arrotondato al centesimo). Se la percentuale non c'è: errore, nessun documento. |
| Fattura finale | Le righe salvate sono solo i supplementi. Nel documento si registra il saldo (`totale_chf` = saldo; `tot_netto` e `iva` = netto e IVA dei lavori). |
| Conferma usata | Solo la conferma definitiva (`status = final`) della stessa card; se ce n'è più d'una, la più recente. Con una sola bozza: errore. |
| Data di collaudo | Colonna nuova `Task.data_collaudo` (migration pronta, non applicata). Finché manca la colonna, il collaudo non si stampa. |

## Cosa fa

**Tipi documento.**
- `DOCUMENT_TYPES` non cambia. I tipi nuovi stanno in `UI_V2_DOCUMENT_TYPES`.
- Gli elenchi passano da `getVisibleDocumentTypes({ uiV2 })`:
  - con `ui_v2_enabled` spento sono identici a oggi;
  - i punti toccati sono creazione, revisione, procedura guidata, `?genera=` della pagina Documenti e il menù «Genera» della scheda progetto v2.
- La finestra della carta intestata non mostra mai i tipi nuovi, perché non usano pdfme.
- La validazione accetta i tipi nuovi, ma il salvataggio li rifiuta (400) se lo spazio non ha UI v2.

**Salvataggio** (`POST /api/documenti`, solo per i tipi nuovi):
- Serve un progetto collegato e una conferma definitiva sulla stessa card. Se mancano: 422 con un messaggio chiaro e nessun documento.
- **Acconto**: le righe ricevute vengono sostituite da una sola, «Acconto 30 % sulla conferma d'ordine 26 - 231», con l'importo calcolato. Totali e IVA li calcola `calcolo-totali.ts`, come per ogni documento.
- **Finale**: le righe restano (supplementi); i totali registrati sono quelli del saldo. Per questo `saveDocumento` ha un'opzione `totaliOverride`, usata solo qui.
- Gli altri tipi: nessuna lettura in più, stessi argomenti di prima (test).

**PDF** (`GET /api/documenti/[id]/pdf`):
- Le due fatture usano **sempre** il renderer v2 delle fatture, anche con `documenti_layout_v2_enabled` spento. Sono tipi nuovi che il renderer di oggi non conosce, e nessun documento esistente cambia. Se preferisci legarle anche a quel flag, è una riga in `choose-renderer.ts`.
- Senza conferma definitiva: 422, nessun PDF.
- Pagina 1 e seguenti:
  - dati in testa: N°, data, scadenza, conferma d'ordine, collaudo (finale), indirizzo, vostro riferimento, N° IVA;
  - titolo con solo tipo e numero, poi l'apertura;
  - posizioni della conferma con il solo testo breve (codice, quantità, unità, prezzo, importo) e «Totale ordine netto»;
  - nella finale anche «+ Supplementi» (S1…), con la nota sotto.
- Riquadro dei totali:
  - acconto: totale ordine netto, acconto %, IVA sull'acconto, «Da pagare CHF», più la frase «Pagabile entro il … con la polizza QR a pagina 2…»;
  - finale: totale lavori netto, IVA, totale IVA inclusa, acconti dedotti IVA inclusa, «Saldo da pagare CHF», più «Nell'acconto erano compresi CHF … di IVA».
- Ultima pagina:
  - «Come pagare»: importo, scadenza, a favore di, conto, riferimento;
  - «Situazione della commessa 26-214 (IVA inclusa)»;
  - frase di chiusura;
  - polizza QR disegnata da `lib/fatture-qr/draw-qr-bill.ts` (non riscritta).
- La polizza esce solo con `fatture_qr_enabled`. L'importo è quello da pagare (acconto o saldo); le informazioni supplementari riportano «Fattura d'acconto 26 - 240» o «Fattura 27 - 012». Senza polizza, la pagina ha il piede normale e niente riga «Riferimento».
- **Scadenza** = data della fattura + i giorni scritti nelle condizioni di pagamento della fattura (es. «30 giorni netto»). Se non ci sono giorni, non si stampa.
- **Testi per spazio** (`testiDocumenti.FATTURA_ACCONTO` e `FATTURA_FINALE`): apertura e chiusura, con i campi nella finestra del template solo con UI v2. Il testo predefinito contiene numero e data della conferma e la percentuale; un testo dello spazio è fisso, senza segnaposto.

## PDF di prova (ZZTEST, in memoria)

In `docs/ui-v2/report/pdf/`:

| File | Caso |
|---|---|
| `zztest-fattura-acconto-v2.pdf` | acconto 30 % con polizza QR (QR-IBAN, riferimento QRR) |
| `zztest-fattura-finale-v2.pdf` | finale con 1 supplemento, acconto dedotto, collaudo, polizza QR |
| `zztest-fattura-finale-v2-posizioni-lunghe.pdf` | 44 posizioni: tabella su 3 pagine, poi la pagina dei pagamenti |
| `zztest-fattura-acconto-v2-senza-qr-e-contatti.pdf` | senza polizza QR, senza telefono e sito |

Anche i PDF di offerta e conferma sono rigenerati con le correzioni L2-2. Per rigenerarli tutti: `WRITE_LAYOUT_V2_PDFS=1 npx jest __tests__/documenti`.

## Correzioni L2-2 (`4460e6b`)

1. **Codice articolo:** non va mai a capo. Nel mockup il corpo è già 7 pt, quindi con minimo 7 pt un codice troppo lungo si tronca subito con «…». Se vuoi che prima si riduca, va scelto un minimo più basso (es. 6 pt): è un solo numero.
2. **Titolo:** solo tipo e numero, su una riga; l'oggetto resta nella riga «Oggetto».
3. **Offerta:** il blocco finale si chiama «Date, pagamento e condizioni», come nella conferma.

## Punti aperti

1. **Metodo IVA della fattura finale.** Gli acconti sono dedotti IVA inclusa dal totale lavori IVA inclusa, come nel mockup. Da confermare col fiduciario.
2. **Più acconti.** La percentuale è la prima trovata nelle condizioni della conferma, quindi una seconda fattura d'acconto ripete la stessa %. Condizioni a più rate (es. 30 % + 40 %) non sono gestite.
3. **Le posizioni si leggono dalla conferma al momento del PDF.** Se la conferma definitiva viene modificata dopo, rigenerando il PDF della fattura cambiano le posizioni stampate. L'importo dell'acconto invece resta quello salvato.
4. **«Pagato il …»** nella situazione della commessa richiede `documenti_incassi` (L2-7). Oggi si stampa «del {data della fattura d'acconto}».
5. **Data di collaudo.** Dopo aver applicato la migration serve un campo per compilarla (scheda progetto v2); oggi nessuna schermata la scrive.
6. **Vostro riferimento / vostro ordine.** Il salvataggio di oggi non scrive le chiavi `riferimento` e `ordine` del destinatario; arrivano con il generatore v2 (L2-5).
7. **Numerazione per progetto** (`26-214-A1`, `26-214-F`): solo proposta, numerazione invariata (le fatture usano la sequenza `DOCUMENTO` di oggi).
8. **Arrotondamento** al centesimo (0.05 da decidere). Gli importi ZZTEST differiscono di qualche centesimo dal mockup, che arrotonda a 0.05.

## Controlli

| | Prima di L2-3 | Dopo L2-3 |
|---|---|---|
| Typecheck | 0 errori | 0 errori |
| Lint | 0 errori, 2132 warning | 0 errori, 2132 warning |
| Test | 109 suite, 697 passati, 7 saltati | 113 suite, 730 passati, 7 saltati |

Test nuovi:

| File | Cosa copre |
|---|---|
| `lib/__tests__/document-types-ui-v2.test.ts` | elenchi identici con UI v2 spenta |
| `__tests__/api/documenti-save-fatture.test.ts` | 400 senza UI v2; 422 senza conferma o progetto; riga d'acconto; saldo della finale; tipi di oggi invariati |
| `__tests__/documenti/fattura-v2.test.ts` | percentuale, scadenza, conferma, totali, testi, PDF |
| `__tests__/api/documenti-pdf-renderer.test.ts` | fatture v2 e 422 |
| `__tests__/documenti/layout-v2-correzioni.test.ts` | correzioni L2-2 |

I test esistenti di `lib/fatture-qr` sono verdi.

Nessuna scrittura sul database, nessuna migration applicata, la rotta PDF mai chiamata in locale.

## Prossimo passo

L2-4: elenco Documenti v2 (mockup 24).
