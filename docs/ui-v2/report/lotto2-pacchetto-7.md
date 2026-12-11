# Lotto 2 — L2-7 · Migration `documenti_incassi` (11.12.2026)

Commit `20f1a83`. Branch `ui-v2/schermate-lotto1`. Nessun push.

**Nessuna scrittura sul database e nessuna migration applicata.** Nessuno
script è stato eseguito, nemmeno le SELECT di verifica scritte nei file.

## File

| File | Cosa |
|---|---|
| `supabase/migrations/20261211160000_documenti_incassi.sql` | tabella nuova, RLS e policy nella stessa migration |
| `supabase/rollback/20261211160000_documenti_incassi_rollback.sql` | rollback separato (cancella la tabella e la funzione del trigger) |
| `lib/documenti/incassi.ts` | funzioni pure: `incassiValidi`, `pagamentiDaIncassi`, `riepilogoIncassi` |
| `lib/__tests__/incassi.test.ts` | 3 test, compreso il passo «Acconto» = fatto tramite `computeProjectProgress` |
| `docs/ui-v2/DB-LOTTO2.md` | §4 con colonne, vincoli, cosa abilita, da fare dopo |
| `docs/ui-v2/DB-LOTTO1.md` | nota: la proposta del lotto 1 è superata dal §4 del lotto 2 |

## Tabella

Le colonne sono quelle del prompt:
- `id`, `site_id`, `documento_id`, `task_id`;
- `data_incasso`, `importo`, `note`;
- `created_at`/`updated_at` con trigger, `deleted_at`.

Scelte da controllare:
- **`documento_id` on delete no action.** Un documento con incassi non si
  cancella: si annulla. Una cascade cancellerebbe dati contabili senza
  avvisare.
  - Nel codice l'unica cancellazione di `documenti` è il ripristino di una
    riga appena creata, che non ha incassi.
  - Cancellare uno spazio funziona ancora: `no action` si controlla a fine
    istruzione.
- **`task_id` on delete set null** e **`site_id` on delete cascade**, come in
  `documenti`.
- **`importo numeric(12,2)`**, in CHF IVA inclusa, con il vincolo
  `importo > 0`. Rimborsi e storni non sono previsti: un incasso sbagliato si
  annulla con `deleted_at`.
- **Trigger dello spazio**: rifiuta un incasso agganciato a un documento di
  un altro spazio.
  - È una funzione nuova, `documenti_incassi_check_site`. Per `updated_at`
    si riusa `set_updated_at()`, che esiste già.
- **RLS** con 4 policy `user_can_access_site(site_id)`, come `documenti`.
  Nessun privilegio ad `anon`.

## Cosa abilita

Il passo «Acconto» diventa **fatto** quando la fattura d'acconto ha un
incasso, con il dettaglio «Incassato gg.mm.aaaa». La linea di avanzamento
accettava già gli incassi come `payments`. `pagamentiDaIncassi` converte le
righe della tabella e scarta quelle annullate, senza data o con importo non
positivo.

Finché la migration non è applicata nessun codice legge la tabella
(verificato: nessun `from("documenti_incassi")`).

## Controlli

| Controllo | Prima (L2-6) | Dopo |
|---|---|---|
| tsc | 0 errori | 0 errori |
| lint | 0 errori, 2132 avvisi | 0 errori, 2132 avvisi |
| jest, suite superate | 131 | 132 |
| jest, test superati | 834 | 837 |

In entrambe le colonne: 2 suite e 7 test saltati.

## Da applicare a mano (ordine)

1. `20261211130000_task_data_collaudo.sql`
2. `20261211140000_documenti_fatturazione.sql`
3. `20261211150000_documenti_piano_pagamento.sql`: insieme alla 2 o dopo
4. `20261211160000_documenti_incassi.sql`: indipendente dalle altre

## Punti aperti

- **Quando l'acconto è fatto**: deciso (commit `fd8217c`). Fatto solo
  quando tutte le fatture d'acconto emesse sono pagate per intero.
  - Una fattura è pagata quando gli incassi non annullati sono almeno il
    totale, con una tolleranza di 0.05 CHF.
  - Con un pagamento parziale il passo resta in corso con «Incassato
    1'000.00 di 5'983.34».
- **Dopo l'applicazione**:
  - leggere gli incassi (e `totale_chf` dei documenti) in
    `getProjectSheetData`;
  - una schermata per registrarli;
  - poi la riconciliazione sul riferimento QR/SCOR, che porta il numero
    fattura.
- **Restano dai pacchetti precedenti**:
  - il metodo IVA della finale;
  - la % di acconto di default;
  - la numerazione per progetto;
