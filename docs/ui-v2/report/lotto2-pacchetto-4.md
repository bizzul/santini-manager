# Lotto 2 · Pacchetto L2-4: elenco Documenti v2

Data: 11.12.2026 · Branch `ui-v2/schermate-lotto1` (worktree `santini-manager-ui-v2`) · nessun push.

## Commit

| Commit | Contenuto |
|---|---|
| `65230c4` | Regole pure dell'elenco (`lib/documenti/list-v2/documenti-list.ts`) e lettura dei progetti collegati (`documenti-projects.server.ts`). |
| `2ffc756` | Elenco v2 (`app/sites/[domain]/documenti/v2/documenti-list-v2.tsx`), collegato alla pagina Documenti solo con `ui_v2_enabled`. |

## Cosa fa

Solo con `ui_v2_enabled`; con il flag spento la pagina è identica a oggi e non fa letture in più (test).

- **Testata:** «Documenti», conteggio, sottotitolo del mockup, pulsante primario «Nuovo documento» che apre lo stesso generatore di oggi.
- **Colonne** (impianto tabella del Lotto 1: `ListPageV2` + `DataListV2`):
  - *Documento*: tipo, numero (apre la visualizzazione), data `gg.mm.aaaa`; ordinamento per data, i più recenti in alto;
  - *Cliente e oggetto*;
  - *Progetto*: codice della card con link alla scheda (`/projects?edit=ID`, come nella lista Progetti v2) e sotto «Kanban · Colonna»; senza card «Nessun progetto»;
  - *Totale CHF* con apostrofo (`19'944.45`); commerciale senza totale «Da quotare», lettere «Nessun importo»;
  - *Stato*;
  - *Azioni*: «Scarica PDF» a vista; nel menù Visualizza, Rigenera PDF, Modifica, Invia via email. Sono le stesse funzioni dell'elenco di oggi.
- **Filtri:** filtro rapido per tipo con conteggi (Tutti, Offerte, Conferme, Fatture, Lettere); ricerca su tipo, numero, cliente, oggetto, progetto, data e stato; filtri a tendina Stato e Periodo («Questo mese», «Altri mesi del 2026», «2025 e prima»).
- **Gruppi:** Offerte = offerta e preventivo; Fatture = fattura, fattura d'acconto, fattura finale; Lettere = lettera, risposta, sollecito, comunicazione.
- **Letture in più** (solo con UI v2): `Task` (`id, unique_code, kanbanId, kanbanColumnId`) e `Kanban` con le colonne, per le card dei documenti in elenco. Filtrate per spazio. Nessuna scrittura.

## Differenze dal mockup (da decidere)

1. **Stato.** Il mockup mostra Inviata, Firmata, Da firmare, In trattativa, Pagata, Vinta, Persa. Nel database c'è solo `documenti.status` (`draft`, `final`, `cancelled`), quindi l'elenco mostra **Bozza, Definitivo, Annullato**. Vinta/Persa/Trattativa si vedono già nella colonna Progetto («Offerte · Vinta»). Per «Inviata» e «Firmata» servirebbero date nuove sul documento, per «Pagata» `documenti_incassi` (L2-7). Non ho inventato niente.
2. **Quanti documenti.** La pagina legge, come oggi, gli ultimi 100 (`fetchSiteDocumenti`). Il conteggio lo dice («gli ultimi 100 documenti»). Per l'archivio completo serve una lettura paginata sul server: da decidere se rientra nel lotto.
3. **Numeri** nel formato salvato oggi («26 - 214»); il mockup usa la numerazione per progetto («26-214-F»), che resta una proposta (punto aperto di L2-3).

## Controlli

| | Prima di L2-4 | Dopo L2-4 |
|---|---|---|
| Typecheck | 0 errori | 0 errori |
| Lint | 0 errori, 2132 warning | 0 errori, 2132 warning |
| Test | 113 suite, 730 passati, 7 saltati | 116 suite, 742 passati, 7 saltati |

Test nuovi:

| File | Cosa copre |
|---|---|
| `lib/__tests__/documenti-list-v2.test.ts` | gruppi, stato, periodo, formati, valori mancanti |
| `__tests__/documenti/documenti-list-v2.test.tsx` | righe, ordinamento, filtro per tipo, ricerca, link al progetto, azioni |
| `app/sites/[domain]/documenti/__tests__/documenti-page-client-v2.test.tsx` | flag spento = elenco di oggi, flag acceso = elenco v2 |

Non ho aperto l'app in locale (punta alla produzione): il controllo a vista nel browser resta da fare con uno spazio di prova con UI v2.

## Prossimo passo

L2-5: generatore v2, passi 1–2 (mockup 25–26).
