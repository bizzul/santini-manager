# Lotto 2 — tre correzioni prima di L2-6 (11.12.2026)

Tre commit separati sul ramo `ui-v2/schermate-lotto1`. Nessuna push, nessuna
scrittura sul database, nessuna migration applicata.

| Commit | Correzione |
|---|---|
| `364dacb` | Anteprima del PDF senza salvataggio |
| `1ceb46d` | Le fatture non cambiano dopo l'emissione |
| `bd19a25` | Più acconti con il piano di pagamento della conferma |

Controlli dopo l'ultimo commit: tsc 0 errori; lint 0 errori, 2132 warning
(uguale alla base); test 125 suite passate e 2 saltate, 803 test passati e 7
saltati (erano 765 dopo L2-5).

## 1. Anteprima del PDF senza salvataggio

- `lib/documenti/render-document-pdf.server.ts` (`renderDocumentPdf`): sceglie il
  renderer (v2, v2-fattura, pdfme, classico, QR della FATTURA) e disegna; fa solo
  letture. La usano la rotta PDF e l'anteprima del generatore v2.
- `GET /api/documenti/[id]/pdf?anteprima=1` restituisce il PDF senza upload,
  senza `updateDocumentPdfPaths` e senza `savePdfToProjectDocuments`
  (header `X-Fdm-Anteprima: 1`). Senza il parametro la rotta salva come oggi.
- Con `DOCUMENTI_LAYOUT_V2_FORCE=1` (solo server) l'elenco v2 apre il PDF in una
  nuova scheda dall'anteprima e nasconde «Rigenera PDF». «Genera PDF» con
  salvataggio (modulo di verifica) resta com'è.
- Test: con l'anteprima nessuna chiamata a storage, `documenti` o `File`.

## 2. Le fatture non cambiano dopo l'emissione

- Al salvataggio di FATTURA_ACCONTO e FATTURA_FINALE le posizioni della conferma
  si copiano nella fattura (`righe_documento`, solo testo breve; quantità,
  prezzi, sconto e totali della conferma). La finale aggiunge i supplementi
  dopo le copie.
- `documenti.fatturazione` (jsonb, **migration nuova**, vedi `DB-LOTTO2.md` #2)
  registra id, numero, data e importi della conferma, il numero di posizioni
  copiate, l'acconto calcolato e gli acconti precedenti o dedotti.
- Il PDF di una fattura congelata legge solo la fattura.
- In `documenti` non c'era una colonna jsonb adatta (verificato sul baseline).
- **Finché la migration non è applicata si salva come prima** (controllo della
  colonna con una SELECT).
- In modifica di una fattura congelata, conferma, copie e acconti restano quelli
  registrati; cambiano solo i supplementi (le prime N righe del modulo si
  ignorano).
- Test: modifico la conferma dopo il salvataggio, il PDF della fattura resta
  identico (byte per byte). Controprova: senza dati congelati il PDF segue la
  conferma. Prima della modifica il PDF congelato è identico a quello di oggi.

## 3. Più acconti (piano di pagamento)

- `lib/documenti/piano-pagamento.ts`, funzioni pure:
  - rate in % del netto o in CHF, con il momento (conferma, produzione, posa,
    collaudo, data); il saldo è il resto, con momento e giorni;
  - somma > 100 % rifiutata (422 al salvataggio e in anteprima);
  - il testo «Pagamento» si compone dal piano («Acconto 1: 30 % alla conferma
    d'ordine» … «Saldo: 30 % a collaudo, 30 giorni netto»).
- Il piano iniziale è proposto da `condizioniDefault` del modello dello spazio:
  è lì che stanno oggi le condizioni di pagamento; `testiDocumenti` contiene
  solo testi.
- FATTURA_ACCONTO prende la prima rata non ancora fatturata e la registra.
  - Le pagine mostrano la riga «Rata» con «Acconto 2 di 3 · 40 % prima della
    posa».
  - Importo = netto della conferma × % (o importo fisso).
  - Gli acconti salvati prima della rata registrata occupano le prime rate.
  - Rate tutte fatturate: errore chiaro, nessun documento.
- FATTURA_FINALE deduce tutti gli acconti della conferma, uno per riga, IVA
  inclusa; «Situazione della commessa» li elenca tutti.
- Editor delle rate nel passo «Condizioni» del generatore v2, solo per la
  conferma: aggiungi, togli, % o CHF, momento, data, saldo e totale del piano.
- Dati: **migration nuova** `documenti.piano_pagamento` (`DB-LOTTO2.md` #3), da
  applicare con la #2. Finché mancano le colonne, il testo «Pagamento» viene dal
  piano, ma vale una rata (prima % del testo), come oggi.
- Test: piano 30/40/saldo, tre fatture.

  | Fattura | Netto | IVA | Totale |
  |---|---|---|---|
  | Acconto 1 | CHF 5'535.00 | CHF 448.34 | CHF 5'983.34 |
  | Acconto 2 | CHF 7'380.00 | CHF 597.78 | CHF 7'977.78 |
  | Finale | | | saldo CHF 6'329.25 |

  La finale deduce i due acconti. Sono coperti anche:
  - il piano oltre il 100 % rifiutato;
  - la conferma senza piano, invariata;
  - l'editor (componente).
- PDF di prova controllati a vista:
  - `docs/ui-v2/report/pdf/zztest-fattura-acconto-2-di-3.pdf`;
  - `docs/ui-v2/report/pdf/zztest-fattura-finale-due-acconti.pdf`.

## Da sapere

- La modifica di una conferma esistente passa ancora dal modulo di verifica, che
  non ha l'editor del piano. Il piano registrato resta, ma il testo «Pagamento»
  scritto a mano lì può scostarsi dal piano.
- Il rollback della #2 farebbe stampare due volte le posizioni copiate nelle
  fatture salvate dopo l'applicazione (nota nel file di rollback).
