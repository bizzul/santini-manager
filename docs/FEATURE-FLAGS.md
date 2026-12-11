# Feature Flags e variabili d'ambiente rilevanti (FDM)

Questa nota consolida le variabili `NEXT_PUBLIC_*` utilizzate per garantire
parita' operativa fra ambiente locale e online, evitando falsi bug dovuti a
stato persistito (localStorage) o differenze di configurazione.

## Flag UI kanban / card

### `NEXT_PUBLIC_ENABLE_CARD_PREFS`
- **Tipo:** `"true" | undefined`
- **Dove:**
  - `components/kanbans/Card.tsx` (`shouldPersistVisualPreferences`)
  - `components/kanbans/KanbanBoard.tsx` (`shouldPersistCardConfigLocally`)
- **Scopo:** abilita il salvataggio/lettura delle preferenze card kanban in
  `localStorage` (`isSmall-*`, `card-cover-preference-*`, `kanban-card-fields-*`).
- **Raccomandazione:**
  - `production`: `true`
  - `staging`: `true` solo se si vuole UX identica a prod
  - `development`: `false` se si vogliono riproduzioni pulite
- **Reset utente:** pulsante "Reset preferenze" nella toolbar Kanban.

### `NEXT_PUBLIC_SHOW_COVER_SOURCE_BADGE`
- **Tipo:** `"true" | undefined`
- **Dove:**
  - `components/kanbans/Card.tsx`
  - `components/kanbans/editKanbanTask.tsx`
- **Scopo:** mostra un badge di debug che indica da quale fonte proviene
  l'immagine di copertina (prodotto/progetto/placeholder).
- **Raccomandazione:**
  - `production`: non impostato (`undefined`)
  - `staging`: opzionale per QA visivo
  - `development`: `true` se stai lavorando sul resolver copertina

## Flag UI v2 (restyling per spazio)

### Sorgente di verita: `site_settings.ui_v2_enabled`
- **Tipo:** boolean JSONB. Assente = **spento** (UI attuale).
- **Dove si legge:** `getUiV2EnabledForSite(siteId)` in
  `lib/ui-version-settings.server.ts`, usato da `app/sites/[domain]/layout.tsx`,
  che mette `data-ui="v2"` su `<html>` (`components/site-ui-version.tsx`).
- **Stili:** `app/ui-v2.css`, regole sotto `html[data-ui="v2"]`.

### Interruttore locale `UI_V2_FORCE` (server-only)
- **Tipo:** `"1" | undefined`. Qualsiasi altro valore = nessun effetto.
- **Dove:** `isUiV2ForcedByEnv()` in `lib/ui-version-settings.server.ts`.
- **Scopo:** con `UI_V2_FORCE=1` il flag UI v2 vale acceso per **ogni**
  spazio, senza leggere ne scrivere `site_settings`. Serve a sviluppare e
  controllare le schermate v2 in locale senza toccare il database.
- **Da usare solo in `.env.local`, mai su Vercel** (nessun ambiente:
  production, preview o development). Non esiste e non va creata una
  variante `NEXT_PUBLIC_`: il valore non deve arrivare al browser.
- **Spegnere:** togliere la riga da `.env.local` (o metterla a `0`) e
  riavviare `npm run dev`.

## Flag impaginazione documenti v2 (per spazio)

### Sorgente di verita: `site_settings.documenti_layout_v2_enabled`
- **Tipo:** boolean JSONB (`true`, `"true"` o `{ "enabled": true }`).
  Assente = **spento**: PDF con l'impaginazione attuale.
- **Separato da `ui_v2_enabled`:** il PDF va ai clienti, quindi accendere le
  schermate v2 non cambia i documenti spediti, e viceversa.
- **Dove si legge:** `getDocumentiLayoutV2EnabledForSite(siteId)` in
  `lib/documenti-layout-settings.server.ts` (`React.cache`, qualsiasi errore
  vale spento). Costanti e parser client-safe in `lib/documenti-layout-settings.ts`.

### Interruttore locale `DOCUMENTI_LAYOUT_V2_FORCE` (server-only)
- **Tipo:** `"1" | undefined`. Qualsiasi altro valore = nessun effetto.
- **Scopo:** con `DOCUMENTI_LAYOUT_V2_FORCE=1` l'impaginazione v2 vale accesa
  per **ogni** spazio, senza leggere `site_settings`. Indipendente da `UI_V2_FORCE`.
- **Da usare solo in `.env.local`, mai su Vercel.** Nessuna variante `NEXT_PUBLIC_`.

## Funzioni nascoste in codice (`lib/feature-visibility.ts`)

Costanti valide per tutti gli spazi, anche senza UI v2 (decisione dell'11.12.2026):
`SHOW_AI_ASSISTANTS`, `SHOW_MAGIC_DASHBOARD`, `SHOW_SUPPORT_TICKETS`, oggi tutte
`false`. Il codice resta; si riaccendono mettendo la costante a `true`.
`SHOW_SUPPORT_TICKETS = false` prevale su `support_bot_enabled`.

## Flag supporto tecnico

### Sorgente di verita: `site_settings.support_bot_enabled`
- **Tipo:** boolean JSONB (`true` / `false`). Assente = **disabilitato**.
- **Dove si imposta:** superadmin, card "Assistenza e abbonamenti" in
  `/administration/sites/{id}/edit` (`SiteSupportAndSubscriptionModal`).
- **Dove si legge:**
  - Server: `getSupportBotEnabledForSite(siteId)` in
    `lib/support/settings.server.ts`, usato dal layout dello Spazio.
  - API: `GET /api/sites/[domain]` include `supportBotEnabled`.
  - Client: widget `SupportWidget` e voci menù "I miei ticket" / "Supporto".
- **Comportamento:**
  - `true` → FAB in basso a destra, KB self-service, ticketing, voci menù.
  - `false` / assente → nessuna UI, le tabelle restano (additivo).
- **Rollback:** impostare `support_bot_enabled = false` sul sito, senza
  drop delle migration.
- **Raccomandazione:** accendere prima su Santini / staging, resto off.

## Flag Command Deck

### Sorgente di verita: `site_settings.command_deck_enabled`
- **Tipo:** boolean persistito nella tabella `site_settings` (stessa usata
  per tema, support bot e vertical profile). Chiave:
  `command_deck_enabled` (costante in `lib/command-deck-settings.ts`).
- **Dove si imposta:** pannello superadmin di ciascun sito
  (`/administration/sites/{id}/edit`), card "3D Desk View" che apre la
  modale `SiteCommandDeckModal`.
- **Dove si legge:**
  - Server: `getCommandDeckEnabledForSite(siteId)` (React.cache-wrapped)
    in `lib/command-deck-settings.ts`. Usato dal layout del sito
    (`app/sites/[domain]/layout.tsx`) e dalla rotta del Command Deck
    per gate 404.
  - API: `GET /api/sites/[domain]` restituisce il flag nel payload, cosi
    il sidebar client lo ha gia in cache React Query
    (`["site-data", domain]`).
  - Client: `CommandDeckLauncher` legge il flag dalla query cache via
    `useQueryClient().getQueryData(["site-data", domain])` e nasconde
    il bottone quando `false`.
- **Migration:** nessuna — la tabella `site_settings` esiste gia, la
  scrittura passa per `/api/settings/site-config` (PUT generico).
- **Comportamento:**
  - `true` → launcher visibile in sidebar, rotta `/command-deck` attiva
    con dati reali degli spazi.
  - `false` (o assente) → launcher nullo, rotta `notFound()`.

> Nota storica: le versioni 2.3 e 2.4 gating erano basate su regex sul
> subdomain (`/copia/i`) o su allowlist `NEXT_PUBLIC_COMMAND_DECK_DOMAINS`.
> Entrambe sono state sostituite dal flag per-sito a partire dalla 2.5.

## Configurazione AI per-site (generatore documenti)

### `site_ai_settings` (tabella Supabase, non env)
- **Campi rilevanti:** `ai_provider` (`anthropic` | `openai`), `ai_model`
  (es. `claude-sonnet-4-6`, `gpt-4o-mini`), `ai_api_key`.
- **Dove si imposta:** Impostazioni sito > AI & Voice.
- **Dove si legge:** `lib/ai/resolve-ai-config.ts`, usato da
  `/api/documenti/generate` e voice input.
- **Fallback env (server-only):** `ANTHROPIC_API_KEY` o `OPENAI_API_KEY`
  in base al provider selezionato. Vedi `docs/VERCEL_ENVIRONMENT_SETUP.md`.

### Endpoint documenti
- `POST /api/documenti/generate` — generazione strutturata da form (commercial:
  tool use clienti/articoli; letter: prosa).
- `POST /api/documenti` — salvataggio documento con numerazione e totali calcolati
  server-side.
- `GET /api/documenti/[id]/pdf` — PDF su carta intestata (bucket `documents`).
- `GET/PUT /api/sites/[domain]/document-template` — branding carta intestata.
- UI: `/sites/{domain}/documenti` — form guidato + review + lista con azioni.

## Flag internazionalizzazione

### `NEXT_PUBLIC_TIMEZONE`
- **Tipo:** stringa IANA timezone. Fallback: `"Europe/Zurich"`.
- **Dove:**
  - `lib/utils.ts` (`APP_TIMEZONE`)
  - `package/utils/dates/date-manager.ts`
- **Scopo:** imposta il timezone applicativo usato per le conversioni
  `YYYY-MM-DD` e la formattazione locale.
- **Raccomandazione:** stesso valore in tutti gli ambienti (tipicamente
  `Europe/Zurich`).

## Flag area Administration

### `NEXT_PUBLIC_MANAGER_OF_MANAGERS`
- **Tipo:** `"true" | undefined`
- **Dove:** `lib/manager-projects/flag.ts` (`isManagerOfManagersEnabled`),
  usato in `app/(administration)/administration/layout.tsx` e nelle pagine
  `/administration/projects*`.
- **Scopo:** abilita la nuova shell super-admin "Manager dei Manager"
  (sidebar dedicata + board Kanban progetti). Vale solo per utenti con
  `User.role = 'superadmin'`: gli admin di organizzazione e gli spazi
  normali non vedono alcuna differenza, con qualsiasi valore del flag.
- **Rollback:** rimuovere/impostare a valore diverso da `"true"` e
  ridistribuire: l'area Administration torna identica alla versione a card.
- **Raccomandazione:**
  - `production`: `undefined` finché la nuova shell non è validata (Fase 7)
  - `development`: `true` per lavorare sulle fasi 3–6

## Flag Fatturazione readiness (semaforo supplementi)

### `site_settings.fatturazione_readiness_enabled`
- **Tipo:** boolean JSONB (`true` / `false`). Assente = **abilitato**.
- **Dove:**
  - Lettura: `lib/fatturazione-readiness.server.ts` (`isFatturazioneReadinessEnabledForSite`)
  - Chiave: `lib/fatturazione-readiness-settings.ts` (`FATTURAZIONE_READINESS_SETTING_KEY`)
- **Scopo:** semaforo arancione/verde sulle card della Kanban Fatturazione (`is_invoicing_kanban`) e gestione supplementi di progetto da parte del direttore/admin. Si attiva su ogni board Fatture OUT di qualsiasi spazio, senza hardcode di `site_id`.
- **Comportamento:**
  - assente / `true` → badge + sezione direttore attivi
  - `false` → nessuna riga di readiness creata, nessun badge, UI nascosta (le migration restano)
- **Rollback:** impostare `fatturazione_readiness_enabled = false` sul sito in `site_settings`, senza rollback della migration.
- **Raccomandazione:**
  - `production`: assente (on by default) dopo validazione
  - `development`: assente

## Flag QR-fattura (sezione pagamento sulle fatture)

### `site_settings.fatture_qr_enabled`
- **Tipo:** boolean JSONB (`true` / `false`). Assente = **disattivato**.
- **Dove:**
  - Chiave e parser: `lib/fatture-qr/settings.ts` (`FATTURE_QR_SETTING_KEY`)
  - Lettura server: `lib/fatture-qr/settings.server.ts` (`isFattureQrEnabledForSite`)
  - Uso: `GET /api/documenti/[id]/pdf`, solo per `tipo_documento = 'FATTURA'`
- **Scopo:** aggiunge al PDF della fattura una pagina A4 con ricevuta e sezione
  pagamento (QR-fattura svizzera, Swiss Payments Code 0200, indirizzi strutturati).
- **Dati usati (nessuna migration):**
  - Mittente e IBAN: `sites.document_template_config` (`mittente`, `banca.iban`)
  - Debitore: `documenti.destinatario`; paese da `"Client"."countryCode"` (assente = CH)
  - Importo: `documenti.totale_chf`
  - Riferimento: ricavato dal numero documento. IBAN normale → SCOR (`RF..`),
    QR-IBAN → riferimento QR a 27 cifre. Stesso numero = stesso riferimento.
- **Comportamento:**
  - `true` → fattura con numero: PDF + pagina sezione pagamento
  - dati insufficienti (IBAN non valido, mittente incompleto, importo nullo,
    fattura senza numero) → la fattura esce senza sezione pagamento; il motivo
    è nei log (`[DocumentiPDF] QR-fattura saltata`) e nell'header di risposta
    `X-Fdm-Qr-Bill: skipped`
  - indirizzo del debitore incompleto → campo "Pagabile da" lasciato da compilare
  - `false` / assente → nessuna differenza rispetto a prima
- **Attivazione su uno spazio** (da eseguire a mano, non automatica):
  ```sql
  insert into public.site_settings (site_id, setting_key, setting_value)
  select id, 'fatture_qr_enabled', 'true'::jsonb
  from public.sites where subdomain = '<subdomain>';
  ```
- **Rollback:** impostare `fatture_qr_enabled = false` o cancellare la riga.
- **Limiti noti:** la sezione pagamento sta sempre su una pagina a sé; lingua
  fissa italiana (de/fr/en già previste nel codice, non collegate alla lingua
  del cliente); nessun piano di acconti e nessuna registrazione dell'incasso.

## Flag dominio/URL

### `NEXT_PUBLIC_ROOT_DOMAIN`
- **Dove:** componenti amministrazione sito, domain configuration.
- **Scopo:** dominio radice per costruire sottodomini siti.
- **Raccomandazione:** allineare fra `.env.local` e variabili Vercel.

### `NEXT_PUBLIC_URL`
- **Dove:** routing assoluto per redirect/email transazionali.
- **Raccomandazione:** impostare sempre la URL pubblica effettiva.

### `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **Dove:** client Supabase browser.
- **Raccomandazione:** tenere allineati con le variabili server lato Vercel.

## Storage locale rilevante

Anche se non sono "flag" in senso stretto, queste chiavi possono far percepire
"bug" quando sono divergenti fra locale e online:

| Chiave | Scope | Pulizia |
|---|---|---|
| `isSmall-<taskId>` | card compressa/estesa | bottone Reset preferenze kanban |
| `card-cover-preference-<taskId>` | copertina prodotto/progetto | bottone Reset preferenze kanban |
| `kanban-card-fields-<kanbanId>` | campi card configurati | bottone Reset preferenze kanban |

## Checklist parita' ambiente (smoke test)

1. Variabili `NEXT_PUBLIC_*` documentate sopra allineate fra locale e Vercel.
2. `localStorage` pulito quando si riproduce un bug utente (`Reset preferenze`).
3. `Europe/Zurich` come timezone applicativo in tutti gli ambienti.
4. Utente di test con stesso ruolo di quello online che riporta il bug.
5. Build senza warning su env (`npm run build`).
