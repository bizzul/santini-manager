# Pacchetto 1 — Fondamenta v2

## Linea di confronto (Pacchetto 0, commit `0b7d0f0`)

Il report del Pacchetto 0 non era nel worktree: la linea è stata rimisurata sulla base `0b7d0f0` prima di ogni modifica.

| Controllo | Esito sulla base |
|---|---|
| `npm run typecheck` | 0 errori |
| `npm run lint` | 0 errori, 2133 avvisi (tutti preesistenti) |
| `npm test` | 95 suite superate, 2 saltate; 589 test superati, 7 saltati |

## 1. Commit e file

- `f8b70f6` UI v2 P1: token e scala v2, useUiV2 lato client, formattatori importi e date
  - `app/ui-v2.css`: scala v2 (corpo 16, secondario 14, controlli 15, titolo card 18, titolo pagina 26, numeri 30), raggi 12/8, token `--control-border` (`#2B303A` sul tema scuro, colore dei campi sul tema chiaro), superfici del modello a tabella derivate dai colori dello spazio, nessun testo sotto i 14 px (anche i `text-[9px]`–`text-[13px]` salgono a 14). Stili `.v2-table`, `.v2-badge`, `.v2-skeleton-bar`.
  - `components/site-ui-version.tsx`: `UiV2Provider` e `useUiV2()`.
  - `app/sites/[domain]/layout.tsx`: il layout passa a `UiV2Provider` lo stesso valore di `getUiV2EnabledForSite` (nessun elemento in più nel DOM).
  - `lib/ui-v2/format.ts` + test: `formatCHFv2` (`CHF 18'450.00`, riusa `formatSwissAmount`), `formatAmount`, `formatDateCH` (`gg.mm.aaaa`, fuso Europe/Zurich via `toDateString`), `formatDateOr` ("Non definita"), `describeDueDate` ("tra 7 giorni", "in ritardo di 2 giorni"), `pluralize`.
- `afc277b` UI v2 P1: componente di lista condiviso (`components/table/v2`)
  - `list-page.tsx`: `ListPageV2` (titolo, conteggio, sottotitolo, azioni) e `KpiCardsV2`.
  - `data-list.tsx`: `DataListV2` — filtri rapidi con conteggi, interruttore (es. "Archiviati"), ricerca, filtri a tendina con pastiglia del filtro attivo e X per rimuoverlo, menù "Filtro" per i filtri secondari, "Azzera filtri", conteggio risultati, menù "Colonne", tabella con intestazione fissa e ordinamento da tastiera (`aria-sort`), barra di selezione multipla al posto dei filtri, piede, 4 stati. Sotto i 768 px riusa le card mobili esistenti.
  - `pagination.tsx` (25 righe predefinite; 10/25/50/100), `list-states.tsx`, `controls.tsx` (`V2Button`, `V2IconButton` con etichetta obbligatoria, `StatusBadgeV2`, `TwoLineCell`), `select-column.tsx`, `use-list-table.ts` (TanStack lato browser, ricerca su tutte le parole senza accenti), `list-utils.ts` + test.
- Questo report.

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 98 suite superate, 2 saltate; 608 superati, 7 saltati (+19 test nuovi) |

## 3. Cosa guardare in locale

Il pacchetto non cambia ancora nessuna pagina: il componente di lista entra in uso nel Pacchetto 2.
- Flag spento (`UI_V2_FORCE` tolto da `.env.local`, flag dello spazio spento): nessuna differenza. Le regole nuove stanno tutte sotto `html[data-ui="v2"]`.
- Flag acceso: cambia la scala dei testi in tutta l'app (corpo 16, minimo 14). È voluto dal vincolo 7, ma tocca anche pagine fuori dal lotto: conviene un giro veloce su Kanban, calendari e dashboard per vedere se qualcosa va a capo male.

## 4. Non fatto / limiti

- I testi nuovi sono in italiano scritti nel codice, come la maggior parte dell'app; non sono passati dal catalogo `lib/i18n` (oggi copre poche chiavi). Uno spazio in tedesco con v2 vedrebbe queste etichette in italiano.
- Non ho potuto controllare a occhio 1280/1440/1920 px: l'app richiede l'accesso e in locale punta alla produzione. Le larghezze sono gestite con a capo e `min-width` della tabella (scorrimento orizzontale dentro la card), ma va verificato.
- L'intestazione fissa funziona dentro il riquadro della tabella, che ha un'altezza massima pari allo schermo: con molte righe si scorre dentro la tabella, non la pagina.

## 5. Domande per Matteo

- La scala v2 (nessun testo sotto i 14 px) vale per tutta l'app con il flag acceso, non solo per le schermate del lotto: va bene così o la limitiamo alle pagine rifatte?
- I testi v2 vanno tradotti in tedesco già in questo lotto?
