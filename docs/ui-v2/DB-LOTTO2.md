# UI v2 lotto 2 (Documenti) — modifiche al database

Stato all'11.12.2026: **file pronti, nulla applicato, nessuna scrittura sul database.**
Nessuno script è stato eseguito, nemmeno le SELECT di verifica: le query sono
scritte per chi le applicherà.

| # | Cosa | File | Tipo | Applicato |
|---|---|---|---|---|
| 1 | `Task.data_collaudo` | `supabase/migrations/20261211130000_task_data_collaudo.sql` + `supabase/rollback/20261211130000_task_data_collaudo_rollback.sql` | migration additiva | no |
| 2 | `documenti.fatturazione` | `supabase/migrations/20261211140000_documenti_fatturazione.sql` + `supabase/rollback/20261211140000_documenti_fatturazione_rollback.sql` | migration additiva | no |
| 3 | `documenti.piano_pagamento` | `supabase/migrations/20261211150000_documenti_piano_pagamento.sql` + `supabase/rollback/20261211150000_documenti_piano_pagamento_rollback.sql` | migration additiva | no |
| 4 | `documenti_incassi` | `supabase/migrations/20261211160000_documenti_incassi.sql` + `supabase/rollback/20261211160000_documenti_incassi_rollback.sql` | migration nuova tabella, RLS | no |

Senza migration (JSON esistenti, nessuna colonna nuova):
- `sites.document_template_config.mittente`: chiavi facoltative `telefono`, `email`, `sito`;
- `sites.document_template_config.testiDocumenti`: testi per spazio (`saluti`, `firmatario`; per `OFFERTA`, `CONFERMA`, `FATTURA_ACCONTO`, `FATTURA_FINALE`: `apertura`, `accettazione`, `notaAccettazione`, `validita`, `chiusura`);
- `documenti.destinatario`: chiavi facoltative `riferimento` («Vostro riferimento») e `ordine` («Vostro ordine»);
- `documenti.tipo_documento` (testo libero): valori nuovi `FATTURA_ACCONTO` e `FATTURA_FINALE`, salvati solo con `ui_v2_enabled`.

Nomi verificati in `supabase/migrations/20260709120000_baseline.sql`:
`public."Task"` (`id` integer; colonne `luogo`, `unique_code`, `termine_produzione`,
`posa_data_inizio`, `posa_data_fine` di tipo `date`), `public.documenti`
(`id` uuid, `site_id` uuid con FK `sites(id)` on delete cascade, `tipo_documento`, `status`, `task_id`, `destinatario` jsonb, `condizioni_pagamento`
text[], `tot_netto`, `iva`, `totale_chf`), `public.righe_documento`.

---

## 1. `Task.data_collaudo`

- Colonna `date`, facoltativa, senza default. Nessuna riga cambia.
- **Abilita**: la riga «Collaudo» nei dati della fattura finale v2 e la data nel
  testo d'apertura («i lavori sono stati conclusi e collaudati il …»).
- **Prima dell'applicazione**: il codice la legge con una query a parte che
  tollera la colonna assente (`lib/documenti/layout-v2/generate-fattura.server.ts`);
  il collaudo semplicemente non si stampa. Nessun errore, nessun PDF bloccato.
- **Da fare dopo**: un campo per compilarla (scheda progetto v2). Oggi nessuna
  schermata la scrive.
- Rollback: cancella le date registrate; contare prima le righe (query nel file).

## 2. `documenti.fatturazione`

Correzione «le fatture non cambiano dopo l'emissione» (11.12.2026).

- Colonna `jsonb`, facoltativa, senza default. Nessuna riga cambia; resta null
  per tutti i documenti che non sono fatture v2.
- Contenuto (solo `FATTURA_ACCONTO` e `FATTURA_FINALE`), scritto al salvataggio:
  `{ versione: 1, conferma: { id, numero, data, netto, iva, totale, condizioni },
  righeConferma: N, acconto: { percentuale, netto } | null, acconti: [ { id, numero,
  data, netto, iva, totale } ] }`. Le prime N posizioni della fattura in
  `righe_documento` sono le posizioni della conferma copiate (solo testo breve:
  niente testo lungo, immagine, configurazione, calcolo); le successive sono i
  supplementi della finale.
- **Abilita**: il PDF della fattura legge solo la fattura (righe e colonna);
  modificare la conferma dopo l'emissione non cambia la fattura.
- **Prima dell'applicazione**: il salvataggio controlla la colonna con una
  SELECT (`hasFatturazioneColumn` in `lib/documenti/layout-v2/fatture.server.ts`)
  e, se manca, salva come prima (acconto = una riga calcolata; finale =
  supplementi; il PDF legge la conferma della card). Nessun errore.
- Verificato: in `documenti` non c'è una colonna jsonb adatta (`destinatario`
  è il destinatario, `allegati` gli allegati); in `righe_documento`
  `configurazione` e `calcolo` descrivono il prodotto.
- Rollback: le fatture salvate dopo l'applicazione perdono i dati congelati; il
  PDF tornerebbe a leggere la conferma e stamperebbe due volte le posizioni
  copiate. Contare prima le fatture coinvolte (query nel file).

## 3. `documenti.piano_pagamento`

Correzione «più acconti (piano di pagamento)» (11.12.2026). Decisione di
Matteo: gli acconti si deducono IVA inclusa.

- Colonna `jsonb`, facoltativa, senza default. Nessuna riga cambia; null per
  tutti i documenti tranne le conferme d'ordine con un piano strutturato.
- Contenuto: `{ versione: 1, rate: [ { n, etichetta, percentuale | importo
  (CHF), momento: conferma | produzione | posa | collaudo | data, data } ],
  saldo: { momento, data, giorni } }`. Il saldo è il resto; somma delle rate
  ≤ 100 % (controllo dell'applicazione: `lib/documenti/piano-pagamento.ts`,
  errore 422 al salvataggio).
- La fattura d'acconto registra la sua rata in `documenti.fatturazione`
  (`acconto.rata`: `{ n, di, etichetta, percentuale, importo, momento, data }`):
  **va applicata insieme a (o dopo) la #2**. Il salvataggio registra il piano
  solo se ci sono entrambe le colonne.
- **Abilita**: più acconti per conferma (prima rata non ancora fatturata,
  «Acconto 2 di 3 · 40 % prima della posa»); rate tutte fatturate = errore
  chiaro, nessun documento. La finale deduce tutti gli acconti della conferma.
- **Prima dell'applicazione**: il piano si edita nel generatore v2 e compone
  il testo «Pagamento» della conferma, ma non si registra: vale il
  comportamento a una rata (prima percentuale del testo), come oggi.
- Piano iniziale: proposto da `sites.document_template_config.condizioniDefault`
  (dove stanno oggi le condizioni di pagamento dello spazio), senza chiavi nuove.
- Rollback: le conferme perdono il piano; le fatture già emesse non cambiano.
  Contare prima le conferme coinvolte (query nel file).

## 4. `documenti_incassi` (L2-7)

Tabella nuova: pagamenti ricevuti su un documento. Il primo uso è la fattura
d'acconto; la tabella va bene anche per la finale. Un documento può avere più
incassi (acconto pagato in più volte).

| Colonna | Tipo | Note |
|---|---|---|
| `id` | `uuid` default `gen_random_uuid()` | chiave |
| `site_id` | `uuid not null` | FK `sites(id)` **on delete cascade**, come `documenti` |
| `documento_id` | `uuid not null` | FK `documenti(id)` **on delete no action** |
| `task_id` | `integer` | FK `"Task"(id)` **on delete set null**, come `documenti.task_id` |
| `data_incasso` | `date not null` | |
| `importo` | `numeric(12,2) not null` | CHF IVA inclusa; vincolo `importo > 0` |
| `note` | `text` | facoltativo |
| `created_at`, `updated_at` | `timestamptz not null default now()` | `updated_at` con trigger (funzione esistente `public.set_updated_at()`) |
| `deleted_at` | `timestamptz` | incasso annullato; non conta |

- **Perché `no action` su `documento_id`**: gli incassi sono dati contabili.
  Una cascade li cancellerebbe insieme al documento senza avvisare, quindi
  un documento con incassi non si cancella: si annulla (`status = 'cancelled'`).
  - L'unica cancellazione di `documenti` nel codice è il ripristino di una
    riga appena creata se il salvataggio delle posizioni fallisce
    (`lib/documenti/save-document.ts`). Quella riga non ha incassi, quindi il
    vincolo non la blocca.
  - Rispetto a `restrict`, `no action` è controllato a fine istruzione.
    Cancellare uno spazio (cascade su documenti e incassi) funziona.
- **Stesso spazio**: un trigger (`documenti_incassi_check_site`, funzione
  nuova) rifiuta un incasso su un documento di un altro spazio. La sola FK lo
  permetterebbe.
- **RLS** attiva nella stessa migration, con 4 policy per spazio come
  `documenti` (`user_can_access_site(site_id)`, ruolo `authenticated`).
  Nessun privilegio ad `anon`, in linea con la messa in sicurezza del
  03.12.2026.
- Indici: `site_id`; `documento_id` e `task_id` solo sulle righe non
  annullate.
- **Abilita**: il passo «Acconto» della linea di avanzamento diventa
  **fatto** quando tutte le fatture d'acconto emesse (`final`) della card
  sono pagate per intero. Decisione di Matteo dell'11.12.2026.
  - Una fattura è pagata quando la somma degli incassi non annullati è
    almeno il totale IVA inclusa, con una tolleranza di 0.05 CHF.
  - Il dettaglio è «Incassato gg.mm.aaaa», la data del saldo.
  - Con un pagamento parziale il passo resta **in corso** con «Incassato
    1'000.00 di 5'983.34».
  - Le funzioni sono in `lib/documenti/incassi.ts`: `pagamentiDaIncassi`
    (righe → `payments`, importo compreso), `statoAcconti` (più fatture) e
    `riepilogoIncassi` (una fattura).
  - `computeProjectProgress` le usa e riceve anche `documenti.totale_chf`.
  - Test: `lib/__tests__/incassi.test.ts` e
    `__tests__/lib/ui-v2-project-progress.test.ts`.
- **Prima dell'applicazione** nessun codice legge o scrive la tabella.
- **Da fare dopo l'applicazione**:
  - leggere gli incassi in `getProjectSheetData` e passarli a
    `computeProjectProgress` (scheda progetto v2 e `editKanbanTask.tsx`);
  - una schermata per registrare l'incasso;
  - nella stessa lettura, passare anche `totale_chf` dei documenti;
  - poi la riconciliazione automatica sul riferimento QR/SCOR, che porta il
    numero della fattura.
- Rollback: cancella la tabella con tutti gli incassi e la funzione del
  trigger. Contare prima le righe (query nel file).
