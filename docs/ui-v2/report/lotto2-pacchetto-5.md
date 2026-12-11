# Lotto 2 · Pacchetto L2-5: generatore v2, passi 1–2

Data: 11.12.2026 · Branch `ui-v2/schermate-lotto1` (worktree `santini-manager-ui-v2`) · nessun push.

## Commit

| Commit | Contenuto |
|---|---|
| `fe0221a` | `prepareDocumentoForPersist`: righe e totali come li registra il salvataggio (codice spostato da `saveDocumento`, stesso comportamento). Il destinatario registra `riferimento` e `ordine` solo se compilati. |
| `24c3bc9` | `POST /api/documenti/anteprima` (solo lettura). |
| `02f2b22` | Regole pure dei passi 1–2 (`lib/documenti/generatore-v2.ts`). |
| `139dac7` | Componenti dei passi 1–2, collegamento al wizard e alla pagina Documenti, PDF di prova dell'anteprima. |

## Cosa fa

Solo con `ui_v2_enabled`. Con il flag spento il wizard di oggi è identico (test): niente anteprima, nessuna chiamata in più, il modulo non si ridisegna a ogni tasto.

**Due colonne.** A sinistra i dati, a destra la pagina A4 scalata; su schermi sotto 1280 px l'anteprima va sotto.
- **Anteprima:** il server la ridisegna circa 0,7 s dopo l'ultima modifica, con lo stesso renderer della rotta PDF. Con l'impaginazione v2 accesa è il v2, altrimenti pdfme o quello di oggi; le fatture v2 seguono le regole del salvataggio.
- **Coincide con il salvataggio:** righe e totali passano dalla stessa funzione del salvataggio, quindi l'anteprima è il documento che verrà salvato.
- **Senza numero:** il numero si assegna al salvataggio, e la polizza QR compare solo nel PDF salvato.
- **Errori:** sono scritti in chiaro (es. fattura d'acconto senza conferma: lo stesso messaggio del salvataggio) e resta visibile l'ultima anteprima riuscita.

**Passo 1 · Cliente e oggetto** (mockup 25):
- **Tipo di documento:** pulsanti con tutti i tipi visibili con UI v2.
- **Destinatario:**
  - *Cliente* dall'anagrafica, con ricerca; il riquadro mostra indirizzo, e-mail e il telefono della prima persona di contatto, senza riscriverli;
  - *Fornitore*;
  - *Scritto a mano*.
- **Alla cortese attenzione di:** si sceglie fra le persone di contatto del cliente, o si scrive. Sotto, l'apertura com'è stampata («Gentile …,»).
- **Oggetto e riferimenti:** «Vostro riferimento»; nella conferma anche «Vostro ordine».
- **Progetto:** per offerta e preventivo si sceglie una card del Kanban Offerte (sceglierla imposta il cliente). Per gli altri tipi resta quello da cui si è partiti.
- **Categorie da offrire:** lo stesso selettore di oggi.
- **Avanti:** si attiva solo con cliente e oggetto; altrimenti è scritto cosa manca.

**Passo 2 · Posizioni** (mockup 26):
- **Testata:** riepilogo del passo 1 con «Modifica».
- **Righe compatte:** Pos., Art., descrizione breve, Q, U, prezzo, Sc.% (solo dove il tipo lo prevede), importo.
- **Raggruppamento:** per capitolo con il totale del gruppo. Usa la stessa funzione del PDF, quindi «Pos.» è quella stampata; i nomi dei capitoli arrivano con l'anteprima.
- **Prezzo vuoto:** «da listino» nel campo e «da quotare» nell'importo. Il calcolo dal listino resta al passo 3, come oggi.
- **Riga aperta:** testo lungo; per le righe configurate larghezza e altezza in mm, per le altre il campo «Misure».
- **Aggiunta righe:** «Da catalogo», «Da categoria», «Riga libera» (le stesse finestre di oggi). In fondo il totale netto e «+ N da quotare».

**Il resto:**
- I passi 3–4 sono invariati, così come il calcolo dei prezzi, la verifica e il salvataggio.
- Tornando dal passo 2 al passo 1 e poi avanti, le posizioni già scritte restano. Il wizard di oggi invece le ricostruisce dalle categorie: con il flag spento non l'ho cambiato.
- Dalla scheda progetto si arriva allo stesso generatore v2, con tipo, progetto e cliente già scelti; l'oggetto è il nome del progetto. Il comando vocale resta sul flusso di oggi.
- `riferimento` e `ordine` ora si salvano (punto aperto di L2-3), solo se compilati.

## PDF di prova

`docs/ui-v2/report/pdf/zztest-anteprima-generatore-v2.pdf`: l'anteprima di un'offerta ZZTEST in preparazione, prodotta dalla rotta vera con il renderer v2 vero. Contiene il capitolo «Porte», «Altre posizioni», il riferimento e nessun numero; un client finto risponde solo alle letture.

## Differenze dal mockup e punti aperti

1. **«Salva bozza»** in testata: non c'è. Il salvataggio in bozza esiste (`status: draft`), ma va deciso come e cosa numerare: lo propongo con L2-6.
2. **«Nuovo cliente»** non c'è: al suo posto «Scritto a mano». Creare un cliente in anagrafica dal generatore è una scrittura nuova: da decidere.
3. **«Nuovo progetto nel Kanban Offerte»** e **«Indirizzo dei lavori»** sono L2-6 (card e documento nascono insieme; l'indirizzo è `Task.luogo`).
4. **«12 commesse · 6 aperte»** nel riquadro cliente: non c'è, servirebbe una lettura in più delle card del cliente.
5. **«Dati» della riga** (DIN, Uw): nessuna fonte nei dati di oggi (come in L2-2), quindi il campo non c'è.
6. **Misure nell'anteprima del passo 2:** per le righe configurate, larghezza e altezza entrano nel testo stampato solo dopo il calcolo del passo 3 (comportamento di oggi). Fino ad allora l'anteprima non le mostra.
7. **Anteprima con il visualizzatore PDF del browser** (iframe): su iPad Safari può mostrare solo la prima pagina. Con pdf.js si avrebbe la pagina disegnata ovunque, ma è una dipendenza nuova: da decidere.
8. **Logo e QR:** nell'anteprima c'è il logo dello spazio; la polizza QR no (senza numero non si può fare).

## Controlli

| | Prima di L2-5 | Dopo L2-5 |
|---|---|---|
| Typecheck | 0 errori | 0 errori |
| Lint | 0 errori, 2132 warning | 0 errori, 2132 warning |
| Test | 116 suite, 742 passati, 7 saltati | 121 suite, 765 passati, 7 saltati |

Test nuovi:

| File | Cosa copre |
|---|---|
| `lib/__tests__/document-persist-rows.test.ts` | righe e totali del salvataggio; chiavi del destinatario invariate senza riferimento |
| `__tests__/api/documenti-anteprima.test.ts` | 403 senza UI v2, scelta del renderer, 422 fattura senza conferma, 400 dati incompleti |
| `__tests__/api/documenti-anteprima-render.test.ts` | renderer v2 vero, PDF di prova |
| `lib/__tests__/generatore-v2.test.ts` | regole pure |
| `app/sites/[domain]/documenti/__tests__/generatore-v2.test.tsx` | passo 1, passo 2, anteprima ed errori |
| `documenti-page-client-v2.test.tsx` | flag acceso = generatore v2; flag spento = wizard di oggi, nessuna chiamata all'anteprima |

Nessuna scrittura sul database. Non ho aperto l'app in locale: c'è un `next dev` sulla porta 3001 in questo worktree che non ho avviato io e non ho toccato. Il controllo a vista nel browser resta da fare su uno spazio di prova con UI v2.

## Prossimo passo

L2-6: strada unica per la nuova offerta e collegamento card-documento.
