# Lotto 2 · Pacchetto L2-2: offerta e conferma d'ordine con l'impaginazione v2

Data: 11.12.2026 · Branch `ui-v2/schermate-lotto1` (worktree `santini-manager-ui-v2`) · nessun push.

## Commit

| Commit | Contenuto |
|---|---|
| `d6d5b34` | `telefono`, `email`, `sito` facoltativi in `document_template_config.mittente` (JSON, nessuna migration). I campi per compilarli appaiono nella finestra del template solo con UI v2. Se una chiave manca, la riga non si stampa. |
| `6c2cdd6` | DOCUMENTI-LAYOUT.md: «arrotondamento al centesimo (0.05 da decidere, cambia gli importi)». `calcolo-totali.ts` non è stato toccato. |
| `bdcb0da` | Nuovo modulo `lib/documenti/layout-v2/` (renderer v2), fixture ZZTEST e test, PDF di prova in `docs/ui-v2/report/pdf/`. |
| `cdcf258` | La rotta `GET /api/documenti/[id]/pdf` sceglie il renderer v2 quando `documenti_layout_v2_enabled` è acceso. Test di non regressione sulla rotta. |

## Cosa fa

- **Solo con il flag acceso** e **solo per OFFERTA e CONFERMA**, la rotta PDF usa il renderer v2. Gli altri tipi (FATTURA, PREVENTIVO, lettere ecc.) restano come oggi.
- **Con il flag spento** la scelta è identica a quella di oggi (pdfme se c'è la carta intestata, altrimenti il renderer classico), con gli stessi argomenti. Il flag non viene nemmeno letto per i tipi diversi da offerta e conferma. È coperto da un test.
- Il resto della rotta è invariato: salvataggio nello storage, `updateDocumentPdfPaths`, copia nei documenti del progetto, pagina QR per le fatture.
- **Template**: il renderer v2 prende solo logo, mittente (compresi telefono, email e sito, se ci sono) e banca. Il colore primario serve per l'accento. `pdfmeTemplate` e `letterheadBasePdf` non vengono né modificati né cancellati.
- **Letture in più**, solo con il flag acceso, solo in lettura e tutte facoltative (se una fallisce, quel dato non si stampa):
  - card (`Task`): `luogo`, `termine_produzione`, `posa_data_inizio`, `posa_data_fine`;
  - categorie dei prodotti (`SellProduct.category_id` → `sellproduct_categories.name`) per i capitoli;
  - per la conferma, l'offerta della stessa card: la più recente non annullata fino alla data della conferma, per il riferimento «Offerta 26 - 214 del 02.09.2026».
- **Struttura del modulo**: funzioni pure (`model.ts`, `paginate.ts`, `build-input.ts`, `choose-renderer.ts`), disegno (`render.ts`), letture (`generate.server.ts`).

## Impaginazione (mockup 16–19)

- **Pagina 1**:
  - logo;
  - ditta allineata a destra (le righe senza dato non si stampano);
  - dati del documento a sinistra;
  - destinatario nella finestra della busta;
  - titolo con numero e oggetto;
  - apertura.
- **Pagine seguenti**: logo piccolo e «Offerta 26 - 214 · cliente».
- **Tabella**:
  - colonne Pos. · Art. · Descrizione · Q · U · Prezzo · Sc.% · Importo;
  - l'intestazione si ripete su ogni pagina;
  - capitoli per categoria del prodotto, con subtotale;
  - le righe senza categoria finiscono in «Altre posizioni», sempre per ultime;
  - un capitolo che passa alla pagina dopo riprende con «(continua)»;
  - il titolo di un capitolo non resta mai da solo in fondo alla pagina.
- **Totali**: Totale netto, IVA 8.1 %, Totale CHF (nella conferma «Totale ordine CHF»). Si usano i totali salvati nel documento; se mancano, il calcolo esistente al centesimo.
- **Condizioni**: nella conferma prima Produzione («pronta entro il …») e Posa; poi Pagamento, Termine di fornitura e Note. Se non c'è nessuna di queste voci, il blocco non si stampa.
- **Firme**: «Con i migliori saluti» e la ditta a sinistra, accettazione del cliente a destra.
- **Piede**:
  - a sinistra ditta e IVA;
  - al centro l'IBAN;
  - a destra «Tipo numero · Pagina n di m»;
  - sotto il sito, solo se c'è.
- **Caratteri**: i caratteri che Helvetica standard non sa scrivere diventano «?» invece di far fallire il PDF.

## PDF di prova (fixture ZZTEST in memoria, nessun dato reale)

In `docs/ui-v2/report/pdf/`:

| File | Caso |
|---|---|
| `zztest-offerta-v2.pdf` | offerta, 7 posizioni in 5 capitoli, 2 pagine |
| `zztest-conferma-v2.pdf` | conferma con offerta di riferimento, date di produzione e posa, 2 pagine |
| `zztest-offerta-v2-posizioni-lunghe.pdf` | 22 posizioni lunghe, 5 pagine: capitoli che continuano e intestazione ripetuta |
| `zztest-offerta-v2-senza-telefono-e-sito.pdf` | template senza telefono, sito, firmatario e validità: quelle righe non si stampano |

Per rigenerarli: `WRITE_LAYOUT_V2_PDFS=1 npx jest __tests__/documenti/layout-v2-render.test.ts`. Senza la variabile, il test non scrive nulla. Controllo a vista fatto con il motore PDF di macOS: il grassetto è corretto. Con poppler (`pdftoppm`) il grassetto sembra assente, ma è solo la sostituzione del carattere fatta da quel visualizzatore.

## Da sapere prima di accendere il flag

1. **Carta intestata.** 27 spazi hanno un template. Chi accende `documenti_layout_v2_enabled` perde la propria carta intestata pdfme su offerte e conferme finché il flag resta acceso. Spegnendolo torna esattamente quella di oggi, perché nulla è stato cancellato.
2. **Riga «Dati:» aperta.** Oggi non ha nessuna fonte: `righe_documento.configurazione` è vuota. C'è solo l'aggancio `rigaDatiFromConfigurazione`, che legge `configurazione.dati` (testo o lista) se un giorno ci sarà. Nessun campo nuovo e nessuna migration.
3. **Arrotondamento** al centesimo, come il calcolo attuale. Lo 0.05 resta da decidere.
4. **Testi personalizzabili per spazio** (decisione dell'11.12.2026, commit `5f749c0`). Chiave facoltativa `testiDocumenti` in `document_template_config` (JSON, nessuna migration):
   - `saluti`, comune a tutti i tipi;
   - per `OFFERTA` e `CONFERMA`: `apertura`, `accettazione` (titolo) e `notaAccettazione`.

   Un testo assente o vuoto lascia il predefinito («con piacere le inviamo l'offerta…», «Con i migliori saluti», ecc.). I campi compaiono nella finestra del template solo con UI v2, con il testo predefinito come suggerimento. I testi lunghi vanno a capo.
5. **Appellativo.** Se nel destinatario c'è «a.c.a.», l'apertura è «Gentile {a.c.a.},». Se manca, è «Gentili signore e signori,».
6. **Campi aggiunti dopo le risposte dell'11.12.2026** (commit `8f3c56f`), tutti facoltativi; se manca il dato, la riga non si stampa:
   - **Validità** (solo offerta): `testiDocumenti.OFFERTA.validita` nel template dello spazio, es. «30 giorni dalla data dell'offerta.». Si stampa nelle condizioni, dopo il termine di fornitura. La riga «Valida fino al …» in testata (mockup 16) non c'è: richiederebbe la validità in giorni, come numero.
   - **Vostro riferimento** (offerta e conferma) e **Vostro ordine** (solo conferma): chiavi `riferimento` e `ordine` nel JSON `documenti.destinatario`, nessuna migration. Si stampano nei dati del documento. **Attenzione:** il salvataggio di oggi (`save-document.ts`) scrive solo le chiavi note del destinatario, quindi nessun documento le ha ancora. Il campo per compilarle arriva con il generatore v2 (L2-5).
   - **Nome di chi firma**: `testiDocumenti.firmatario` nel template dello spazio, sotto la ditta nel riquadro dei saluti.
   - Restano fuori: la data di collaudo (serve solo alla fattura finale, L2-3) e la riga «Dati:» (punto 2).
7. **Capitoli.** Vengono solo dalle righe con `articolo_source = sell_product` e un prodotto con categoria. Le righe a mano o da magazzino vanno in «Altre posizioni». Un'offerta senza prodotti di vendita ha quindi un solo capitolo, «Altre posizioni».
8. **Nome del file** v2: `offerta-26-214.pdf` e `conferma-d-ordine-26-231.pdf`.

## Controlli

| | Prima di L2-2 | Dopo L2-2 |
|---|---|---|
| Typecheck | 0 errori | 0 errori |
| Lint | 0 errori, 2132 warning | 0 errori, 2132 warning |
| Test | 104 suite, 659 passati, 7 saltati | 109 suite, 697 passati, 7 saltati |

Test nuovi (33):

| File | Test | Cosa copre |
|---|---|---|
| `lib/__tests__/document-template-contacts.test.ts` | 4 | contatti facoltativi del mittente |
| `__tests__/documenti/layout-v2-model.test.ts` | 14 | dati, capitoli, condizioni, totali, impaginazione |
| `__tests__/documenti/layout-v2-render.test.ts` | 5 | PDF A4 e numero di pagine, caratteri fuori WinAnsi |
| `__tests__/api/documenti-pdf-renderer.test.ts` | 10 | scelta del renderer nella rotta, flag spento identico |

Nessuna scrittura sul database. La rotta PDF non è mai stata chiamata in locale.

## Prossimo passo

L2-3: fattura d'acconto e fattura finale con l'impaginazione v2.
