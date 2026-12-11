# UI v2 lotto 2 (Documenti) — modifiche al database

Stato all'11.12.2026: **file pronti, nulla applicato, nessuna scrittura sul database.**
Nessuno script è stato eseguito, nemmeno le SELECT di verifica: le query sono
scritte per chi le applicherà.

| # | Cosa | File | Tipo | Applicato |
|---|---|---|---|---|
| 1 | `Task.data_collaudo` | `supabase/migrations/20261211130000_task_data_collaudo.sql` + `supabase/rollback/20261211130000_task_data_collaudo_rollback.sql` | migration additiva | no |
| 2 | `documenti_incassi` | (pacchetto L2-7) | migration nuova tabella | no |

Senza migration (JSON esistenti, nessuna colonna nuova):
- `sites.document_template_config.mittente`: chiavi facoltative `telefono`, `email`, `sito`;
- `sites.document_template_config.testiDocumenti`: testi per spazio (`saluti`, `firmatario`; per `OFFERTA`, `CONFERMA`, `FATTURA_ACCONTO`, `FATTURA_FINALE`: `apertura`, `accettazione`, `notaAccettazione`, `validita`, `chiusura`);
- `documenti.destinatario`: chiavi facoltative `riferimento` («Vostro riferimento») e `ordine` («Vostro ordine»);
- `documenti.tipo_documento` (testo libero): valori nuovi `FATTURA_ACCONTO` e `FATTURA_FINALE`, salvati solo con `ui_v2_enabled`.

Nomi verificati in `supabase/migrations/20260709120000_baseline.sql`:
`public."Task"` (colonne `luogo`, `unique_code`, `termine_produzione`,
`posa_data_inizio`, `posa_data_fine` di tipo `date`), `public.documenti`
(`tipo_documento`, `status`, `task_id`, `destinatario` jsonb, `condizioni_pagamento`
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
