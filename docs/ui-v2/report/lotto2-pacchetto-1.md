# Lotto 2 · L2-1: flag impaginazione

## 1. Commit e file

- `69ed7e8` flag `documenti_layout_v2_enabled`
  - `lib/documenti-layout-settings.ts` (client-safe): chiave `DOCUMENTI_LAYOUT_V2_SETTING_KEY` e `parseDocumentiLayoutV2Enabled`. Accetta gli stessi valori di `ui_v2_enabled`: `true`, `"true"`, `{ enabled: true }`.
  - `lib/documenti-layout-settings.server.ts` (solo server):
    - `isDocumentiLayoutV2ForcedByEnv`: vale acceso solo con `DOCUMENTI_LAYOUT_V2_FORCE` uguale a `"1"`, mai con varianti `NEXT_PUBLIC_`, indipendente da `UI_V2_FORCE`;
    - `getDocumentiLayoutV2EnabledForSite`, con `React.cache`: spento se la riga manca, se arriva un errore o un'eccezione, o se manca lo spazio.
  - `__tests__/lib/documenti-layout-settings.test.ts`: 8 test.
  - `docs/FEATURE-FLAGS.md`: sezione sul flag e sull'interruttore, più le costanti di `lib/feature-visibility.ts` del pacchetto 10.
- Nessun punto del programma legge ancora il flag. Lo userà la rotta PDF in L2-2, quindi oggi non cambia nulla.
- Non ho aggiunto `DOCUMENTI_LAYOUT_V2_FORCE=1` al `.env.local` del worktree: lo faccio in L2-2, quando serve per vedere i PDF.

## 2. Controlli

| Controllo | Prima del Lotto 2 | Dopo L2-1 |
|---|---|---|
| typecheck | 0 errori | 0 errori |
| lint | 0 errori, 2132 avvisi | 0 errori, 2132 avvisi |
| test | 651 superati, 7 saltati | 659 superati, 7 saltati (+8) |

## 3. Cosa guardare in locale

Nulla di visibile.

## 4. Prima di L2-2

Mi fermo qui, perché L2-2 decide cosa vede il cliente nel PDF. Le domande sono in `lotto2-pacchetto-0.md`, sezione 6:

- telefono, e-mail e sito nel template, e dove si inseriscono;
- arrotondamento al centesimo o a 0.05;
- da quale campo vengono i «Dati» della posizione;
- se il renderer v2 sostituisce anche la carta intestata pdfme.
