# Documenti FDM — impaginazione v2 (approvata come base l'11.12.2026)

Riferimento visivo: `docs/ui-v2/mockup/16-…23-*.html` (A4, 794 × 1123 px a 96 dpi = 210 × 297 mm). Spazio di riferimento Santini, ma tutto vale per ogni spazio: i dati della ditta vengono sempre dal template dello spazio, mai scritti nel codice.

## 1. Regole comuni (A4, margini 20 / 15 mm)

| Zona | Contenuto | Fonte |
|---|---|---|
| Testata pag. 1 | Logo a sinistra; ditta, indirizzo, telefono, e-mail a destra | `sites.document_template_config.mittente`, logo dello spazio |
| Separatore | **Una linea grigia sottile** (niente filo arancio/grigio) | — |
| Dati del documento (sinistra) | N°, data, validità o scadenza, **Oggetto**, **Indirizzo** (del cantiere), riferimento del cliente | documento, `Task` |
| Destinatario (destra) | Solo il destinatario, nella finestra delle buste svizzere (118 mm da sinistra). **Nessuna riga mittente sopra**, **nessun "Referente"** | `Client` |
| Titolo | Tipo di documento + numero | documento |
| Apertura | Appellativo e nome del cliente, **a capo**, poi un testo più lungo. Esempio offerta: «Con piacere le inviamo l'offerta per la fornitura e posa delle seguenti posizioni. La ringraziamo molto per la collaborazione e rimaniamo a disposizione per qualsiasi informazione.» **Nessuna frase su prezzi e IVA** | template per tipo + `Client` |
| Posizioni | Raggruppate per capitolo (categoria del prodotto) con subtotale; un capitolo che continua a pagina 2 riporta «(continua)» | `righe_documento` |
| Totali | Netto, IVA 8.1 %, totale in evidenza; arrotondamento al centesimo (0.05 da decidere, cambia gli importi) | calcolo esistente (`lib/documenti/calcolo-totali.ts`), invariato |
| Condizioni e firme | Blocco unico «Date, pagamento e condizioni»; firma ditta e accettazione del cliente | template + documento |
| Pagine seguenti | Testata ridotta | — |
| Piede | Ditta, n° IVA, IBAN, «Pagina n di m»; **sito web in fondo alla pagina, centrato** | template |

**Posizione** — colonne `Pos. · Art. · Descrizione · Q · U · Prezzo · Sc. % · Importo` (larghezze nel mockup: `7mm 21mm 1fr 8mm 9mm 16mm 8mm 18mm`):
- riga 1: numero, codice articolo, **testo breve** in grassetto, quantità, unità, prezzo, sconto, importo;
- sotto, **dentro la colonna Descrizione** (non a tutta larghezza): testo lungo;
- poi due righe distinte: **«Misure: …»** e **«Dati: …»** (DIN, Uw/Ud, persone e ore per la posa).

Mappatura: `righe_documento.art` → Art.; `descrizione` → testo breve; `descrizione_estesa` → testo lungo; `misure` → Misure; dati tecnici → Dati; `unita`, `quantita`, `prezzo_unitario`, `sconto`, `totale_riga`. Capitolo = categoria del `SellProduct` collegato; senza prodotto → capitolo «Altre posizioni».

## 2. I quattro documenti

| | Offerta | Conferma d'ordine | Fattura d'acconto | Fattura finale |
|---|---|---|---|---|
| Testi posizioni | breve + lungo + misure/dati | breve + lungo + misure/dati | **solo testi brevi, ripresi dalla conferma d'ordine** | **solo testi brevi dalla conferma**, più supplementi |
| Dati in testa | validità | vostro ordine, offerta di riferimento | scadenza, conferma d'ordine | scadenza, conferma d'ordine, data di collaudo |
| Blocco finale | condizioni, accettazione | date di produzione e posa, piano di pagamento, accettazione | acconto % sul totale ordine, IVA sull'acconto, totale da pagare | totale lavori, IVA, totale, acconti dedotti, saldo |
| Pagina 2 | seguito posizioni, totali, condizioni, firme | idem | come pagare, situazione della commessa, **polizza QR** | idem |

## 3. Polizza QR (pagina 2 delle fatture)

- Sezione standard SIX in fondo alla pagina: 210 × 105 mm, ricevuta 62 mm, sezione pagamento 148 mm, QR 46 × 46 mm con croce svizzera, linea di taglio.
- **Riusare `lib/fatture-qr/`** (payload, reference, draw-qr-bill, build-from-document, settings): non riscriverlo.
- Creditore = la ditta dello spazio (IBAN da `document_template_config.banca.iban`). Debitore = cliente. Importo = totale della fattura. QRR se l'IBAN è un QR-IBAN, altrimenti SCOR. Informazioni supplementari = numero della fattura.
- Sopra la polizza: «Come pagare» e «Situazione della commessa» (ordine, supplementi, acconti pagati, saldo).

## 4. Aperti (da segnalare nel report, non decidere)
1. Metodo IVA della fattura finale (acconto dedotto IVA inclusa, come nel mockup): da confermare col fiduciario.
2. Percentuale d'acconto: fissa o letta dalle condizioni della conferma.
3. Numerazione per progetto (`26-214`, `26-214-A1`, `26-214-F`): **solo proposta, non cambiare la numerazione in questo lotto**.
4. Template Santini: telefono, e-mail e sito mancanti; n° IVA corretto = `CHE-101.248.738 IVA` (aggiornamento dati a cura di Matteo, non del codice).
