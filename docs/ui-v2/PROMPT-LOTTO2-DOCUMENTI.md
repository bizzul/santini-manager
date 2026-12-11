# Prompt Claude Code — UI v2, Lotto 2: Documenti (impaginazione, fatture con QR, elenco, generatore)

## Contesto
- Repo FDM (Next.js App Router + Supabase). Lavori nel worktree `~/santini-manager-ui-v2`, branch `ui-v2/schermate-lotto1` (Lotto 1 + pacchetto 10 chiusi, ultimo commit `a085c2e`). Continua sullo stesso branch.
- Materiale nuovo in `~/santini-manager/docs/ui-v2/` (cartella non tracciata del repo principale): `DOCUMENTI-LAYOUT.md` e `mockup/16-…31-*.html` + `mockup/assets/logo-santini.png`. **Commit 0: copiali nel worktree** sotto `docs/ui-v2/` (stesso percorso), senza toccare altro nel repo principale.
- Mockup di riferimento: 16–23 documenti A4 (offerta, conferma, fattura d'acconto, fattura finale, 2 pagine ciascuno), 24 elenco Documenti, 25–26 generatore passi 1–2. I 27–31 (listino e magazzino) **non sono di questo lotto**: copiali soltanto.
- Codice esistente da riusare: `lib/documenti/` (in particolare `document-types.ts`, `generate-document-pdf.ts` su `@pdfme/pdf-lib`, `calcolo-totali.ts`, `generate-document-number.ts`, `save-pdf-to-project-documents.ts`, `create-offer-task-from-document.ts`), `lib/fatture-qr/` (polizza QR completa, flag `fatture_qr_enabled`), `app/api/documenti/[id]/pdf/route.ts`, `app/sites/[domain]/documenti/` (`offerta-wizard.tsx`, `document-create-form.tsx`, `righe-editor.tsx`, `documenti-page-client.tsx`…).

## Obiettivo
1. Nuova impaginazione PDF per Offerta e Conferma d'ordine secondo `DOCUMENTI-LAYOUT.md`.
2. Fattura d'acconto e fattura finale: testi brevi ripresi dalla conferma d'ordine, pagina 2 con polizza QR.
3. Elenco Documenti v2 (mockup 24) e generatore v2 passi 1–2 a due colonne con anteprima (mockup 25–26).
4. Una strada sola per creare un'offerta, e ogni documento collegato al progetto.

## Vincoli (validi per ogni pacchetto)
- **Nessuna scrittura sul database**, né da codice eseguito né da script. `.env.local` punta alla produzione: in locale solo guardare, mai salvare documenti su dati reali. Migration solo come file pronti, **non applicati**, con rollback, elencati in `docs/ui-v2/DB-LOTTO2.md`.
- Tutto **additivo e dietro flag**. Due flag distinti, stesso meccanismo di `ui_v2_enabled` (`site_settings.setting_key`, lettore server con `React.cache`, fallback `false`):
  - `ui_v2_enabled` → schermate (elenco, generatore, menù);
  - `documenti_layout_v2_enabled` (nuovo) → **impaginazione del PDF**. Separato perché il PDF va ai clienti: cambiare l'interfaccia non deve cambiare i documenti spediti. Switch locale solo server `DOCUMENTI_LAYOUT_V2_FORCE=1`, come `UI_V2_FORCE`.
- Flag spenti = PDF e schermate **identici a oggi** in tutti gli spazi. Il renderer attuale resta; il nuovo vive in un modulo separato (es. `lib/documenti/layout-v2/`).
- **Tipi documento**: `DOCUMENT_TYPES` è letto direttamente da `document-create-form.tsx`, `document-review-form.tsx` e `components/site-settings/DocumentTemplateModal.tsx`. Aggiungi `FATTURA_ACCONTO` e (se serve) `FATTURA_FINALE` **solo con una funzione di selezione** (es. `getVisibleDocumentTypes({ uiV2 })`) usata in quei tre punti, così con `ui_v2_enabled` spento gli elenchi restano quelli di oggi. Nessun tipo nuovo nel menù «Genera» finché il flag è spento.
- Non toccare: calendari e file non committati del repo principale, `app/(administration)`, `app/(auth)`, `app/personale`, `app/pwa`, icone, numerazione dei documenti (`generate-document-number.ts`: invariato), logica di calcolo dei totali (riusala, non riscriverla).
- Dati ditta (nome, indirizzo, telefono, e-mail, sito, IVA, IBAN) sempre dal template dello spazio, mai nel codice. Se un campo manca nel template, la riga non si stampa (niente segnaposto).
- Dati di test con prefisso `ZZTEST`, solo in memoria / fixture dei test.
- Commit piccoli e separati; nessun push.

## Pacchetti

**L2-0 · Preparazione** — commit 0 (copia materiali), lettura di `DOCUMENTI-LAYOUT.md` e dei mockup, mappa dei file coinvolti. Report breve: cosa riusi, cosa crei, eventuali conflitti con il codice attuale.

**L2-1 · Flag impaginazione** — `documenti_layout_v2_enabled` + `DOCUMENTI_LAYOUT_V2_FORCE`, lettore server, test (spento di default, fallback su errore).

**L2-2 · Offerta e Conferma v2** — renderer nuovo: testata, linea grigia sottile, dati documento (Oggetto, Indirizzo), destinatario nella finestra busta senza riga mittente né referente, apertura con appellativo a capo, capitoli per categoria con subtotale e «(continua)», posizione con testo lungo dentro la colonna Descrizione e righe separate «Misure» e «Dati», totali, blocco «Date, pagamento e condizioni», firme, piede con sito centrato, «Pagina n di m». La rotta `app/api/documenti/[id]/pdf` sceglie il renderer in base al flag.

**L2-3 · Fattura d'acconto e finale v2** — tipi aggiunti come da vincoli. Righe = testi brevi presi dalla conferma d'ordine collegata alla stessa card (`task_id`); finale + supplementi. Pagina 2: «Come pagare», «Situazione della commessa», polizza QR con `lib/fatture-qr/` (rispettando anche `fatture_qr_enabled`). Se la conferma non esiste: errore chiaro, nessun documento.

**L2-4 · Elenco Documenti v2** (mockup 24) — impianto tabella del Lotto 1: tipo, numero, cliente, progetto (link alla scheda), totale, stato, data; ricerca e filtro per tipo; date `gg.mm.aaaa`, importi con apostrofo.

**L2-5 · Generatore v2, passi 1–2** (mockup 25–26) — due colonne: dati a sinistra, anteprima del documento a destra (pagina A4 scalata, aggiornata ai cambi). Passo 1: cliente da anagrafica con dati precompilati. Passo 2: posizioni come righe compatte che si aprono per testo lungo, misure e dati. Passi 3–4 invariati.

**L2-6 · Strada unica e collegamento al progetto** — con `ui_v2_enabled`: «Nuova offerta» dal Kanban Offerte, da Documenti e dalla scheda cliente apre il generatore; al salvataggio card e documento nascono insieme (riusa `create-offer-task-from-document.ts`). Ogni tipo di documento salvato da una card resta collegato a quella card. Se serve una colonna nuova, solo migration pronta in `DB-LOTTO2.md`.

**L2-7 · Migration `documenti_incassi`** — file pronto, non applicato: `AAAAMMGG_documenti_incassi.sql` con `id uuid default gen_random_uuid()`, `site_id`, `documento_id` (FK, `on delete` esplicito), `task_id`, `data_incasso`, `importo`, `note`, `created_at`/`updated_at` con trigger, `deleted_at`; `ENABLE ROW LEVEL SECURITY` e policy per spazio nella stessa migration; rollback separato. Documentalo in `DB-LOTTO2.md` (cosa abilita: passo «Acconto» = fatto). Nessun codice che lo legge finché non è applicato, oltre a una funzione pura con test.

## PDF di prova (obbligatori)
Per ogni tipo (offerta, conferma, acconto, finale) genera **da fixture ZZTEST in memoria**, senza database, un PDF con il renderer nuovo e salvalo in `docs/ui-v2/report/pdf/` (es. `zztest-offerta-v2.pdf`). Includi un caso con posizioni lunghe che vanno a pagina 2 e uno con un campo ditta mancante. Li controllo io.

## Criteri di accettazione
- [ ] Flag spenti: PDF e schermate invariati (test di non regressione sul renderer attuale).
- [ ] Elenchi dei tipi documento invariati con `ui_v2_enabled` spento, in tutti e tre i punti.
- [ ] Nessun dato ditta scritto nel codice.
- [ ] Polizza QR valida (test esistenti di `lib/fatture-qr` verdi; nuovi test per acconto e finale).
- [ ] Nessuna scrittura sul DB; nessuna migration applicata.
- [ ] `tsc` 0 errori, lint senza errori nuovi, test verdi (indica il conteggio prima/dopo).

## Report finale (per pacchetto, in `docs/ui-v2/report/lotto2-pacchetto-N.md`)
File toccati, commit, esiti di typecheck/lint/test, PDF prodotti, migration pronte da applicare a mano, punti aperti (metodo IVA della finale, % acconto, numerazione per progetto). Fermati e chiedi se una decisione cambia ciò che vede il cliente finale o i dati.
