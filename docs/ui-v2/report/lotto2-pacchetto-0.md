# Lotto 2 · L2-0: preparazione

## 1. Commit

- `8953fcc` docs: `DOCUMENTI-LAYOUT.md`, `PROMPT-LOTTO2-DOCUMENTI.md`, mockup 16–31 e `mockup/assets/logo-santini.png`, copiati da `~/santini-manager/docs/ui-v2/` con lo stesso percorso. Il repo principale non è stato toccato; i mockup 01–15 e il prompt del Lotto 1 erano già identici.

## 2. Cosa riuso

| Bisogno | Codice esistente |
|---|---|
| Totali (netto, IVA 8.1 %, totale) | `lib/documenti/calcolo-totali.ts` (`calcolaTotali`, `roundCurrency`) |
| Numero del documento | `lib/documenti/generate-document-number.ts`, invariato: una sola sequenza `DOCUMENTO` per tutti i tipi |
| Dati ditta, logo, banca | `getSiteDocumentTemplateForType` → `DocumentTemplate.mittente`, `.banca`, `.logoUrl` |
| Polizza QR | `lib/fatture-qr/` (`buildQrBillDataFromDocument`, `appendQrBillPage`, `payload`, `reference`), flag `fatture_qr_enabled` |
| Lettura del documento e scelta del renderer | `app/api/documenti/[id]/pdf/route.ts` (oggi sceglie fra `generatePdfmeDocumentBytes` e `generateDocumentPdfBytes`) |
| Offerta con card | `lib/documenti/create-offer-task-from-document.ts` |
| Flag per spazio | stesso schema di `lib/ui-version-settings(.server).ts` |
| Lista v2 | `components/table/v2/` (Lotto 1) |

## 3. Cosa creo

- `lib/documenti-layout-settings.ts` e `.server.ts`: flag `documenti_layout_v2_enabled` e `DOCUMENTI_LAYOUT_V2_FORCE` (L2-1).
- `lib/documenti/layout-v2/`: renderer nuovo su `@pdfme/pdf-lib`, con le funzioni pure separate dal disegno (raggruppamento per capitolo, impaginazione e «(continua)», testi di apertura, blocco finale per tipo) e i loro test (L2-2, L2-3).
- `lib/documenti/document-types.ts`: `getVisibleDocumentTypes({ uiV2 })` più i tipi nuovi in un elenco a parte (L2-3).
- Script di prova che genera i PDF da fixture `ZZTEST` in memoria → `docs/ui-v2/report/pdf/`.
- Elenco e generatore v2 sotto `app/sites/[domain]/documenti/v2/` (L2-4, L2-5).
- Migration `documenti_incassi` e `DB-LOTTO2.md` (L2-7).

## 4. Conflitti con il codice attuale (da decidere prima di L2-2 / L2-3)

1. **Mancano telefono, e-mail e sito nel template.** `MittenteTemplate` ha solo `ragioneSociale`, `via`, `cap`, `citta` e `iva`. La testata e il piede del layout v2 li vogliono. Proposta: tre campi facoltativi nuovi (`telefono`, `email`, `sito`) nel JSON `document_template_config.mittente`. Non serve una migration, perché è un `jsonb`. Le righe senza valore non si stampano. Resta da decidere dove si inseriscono: il modulo di oggi (`DocumentTemplateModal`) cambierebbe anche con il flag spento.
2. **Arrotondamento a 0.05.** `calcolo-totali.ts` arrotonda al centesimo (`roundCurrency`), mentre `DOCUMENTI-LAYOUT.md` chiede di arrotondare a 0.05 «con il calcolo esistente». Le due cose non vanno insieme: arrotondare a 0.05 cambia i totali che vede il cliente. Senza una decisione tengo il calcolo di oggi.
3. **«Dati» della posizione (DIN, Uw/Ud, persone e ore).** `righe_documento` non ha una colonna per questi dati. Sono forse in `configurazione`/`calcolo` (jsonb, dal 06.11.2026), ma non c'è un campo «dati» definito. Senza una fonte certa la riga «Dati:» non si stampa (niente deduzioni).
4. **Capitolo = categoria del prodotto.** `righe_documento.articolo_id` è testo, con `articolo_source = 'sell_product'`. La categoria si ricava da `SellProduct.category_id`, quindi la rotta PDF farà una lettura in più. Le righe senza prodotto vanno in «Altre posizioni».
5. **Carta intestata pdfme.** Oggi uno spazio con modello caricato (`hasPdfmeOverlay`) usa il renderer pdfme. Il layout v2 disegna la propria testata. Proposta: con `documenti_layout_v2_enabled` acceso si usa sempre il renderer v2, anche se c'è un modello caricato. Con il flag spento non cambia nulla.
6. **I tipi nuovi toccano più dei tre punti indicati.** `DOCUMENT_TYPES` è letto anche dal menù «Genera» della scheda progetto v2 (`components/kanbans/v2/project-sheet-v2.tsx:487`). `DOCUMENT_TYPE_IDS`, che ne deriva, è usato da `documenti/page.tsx`, dalle API `document-template/letterhead` e `analyze`, da `document-type-template.ts` e da `resolve-site-document-template.ts`. Per lasciare tutto invariato con il flag spento, i tipi nuovi staranno in un elenco separato. `DOCUMENT_TYPES` e `DOCUMENT_TYPE_IDS` restano uguali, e `getVisibleDocumentTypes({ uiV2 })` li unisce solo con v2.
7. **Data di collaudo** (testata della fattura finale): non esiste nel modello dati (passo «Collaudo» = non registrato). Senza dato la riga non si stampa.
8. **La rotta PDF scrive.** `GET /api/documenti/[id]/pdf` carica il PDF nello storage, aggiorna `documenti.pdf_url` e lo salva nei documenti del progetto. In locale non la chiamo: i PDF di prova si generano chiamando il renderer direttamente, con fixture in memoria.
9. **Numerazione.** Con la sequenza unica di oggi, la fattura d'acconto avrà un numero ordinario nel formato «AA - NNN» (es. `26 - 028`), non `26-214-A1` come nel mockup. Come richiesto non la cambio; la numerazione per progetto resta un punto aperto.

## 5. Controlli

Nessun codice cambiato in L2-0.

## 6. Domande per Matteo

- Telefono, e-mail e sito: li aggiungo come campi facoltativi del template? E il modulo per inserirli lo mostro solo con UI v2?
- Totali: resta l'arrotondamento al centesimo di oggi, o vuoi 0.05 (cambia gli importi per il cliente)?
- «Dati» della posizione: da quale campo li prendo? Se non c'è un campo, la riga si omette.
- Con il layout v2 acceso, il renderer nuovo sostituisce anche la carta intestata pdfme caricata dallo spazio?
