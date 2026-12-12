# Correzioni UI v2, D: dashboard Overview, Vendita, Produzione, Fatturazione

Branch `ui-v2/fix-controllo`, dopo A, B, C. Nessun push, tutto dietro `ui_v2_enabled`.

| Punto | Commit | Cosa cambia |
|---|---|---|
| D21–D22 | `cd1dbf4` | Tessere v2 in testa alle quattro dashboard: numero, etichetta, riga di dettaglio, link. Sfondo della card, colore solo sul numero. Overview: «Da sistemare» e «Flusso» al posto delle card con i riquadri arancio e verdi. |
| D23 | `9f37650` | Titoli «Dashboard · Overview / Vendita / Produzione» con il sottotitolo del mockup (Fatturazione lo era già). |

Le tessere usano solo numeri già calcolati dalle funzioni di oggi (`fetchDashboardData`, `fetchVenditaDashboardData`, `fetchProduzioneDashboardData`, `fetchFatturazioneDashboardData`): nessuna formula cambiata. Le regole stanno in `lib/ui-v2/dashboard-tiles.ts`, con 7 test.

## Cosa mostra ciascuna dashboard

**Overview, «Da sistemare»:**

| Tessera | Numero | Dettaglio |
|---|---|---|
| Offerte da elaborare in ritardo | `offerStatus.todo.ritardo` (Vendita) | Su N da elaborare |
| Commesse oltre il termine di produzione | `productionOrders.delayed` | Su N in produzione |
| Pose oltre la data di consegna | `ritardo` del Kanban Posa (Produzione) | Su N nel Kanban Posa |
| Fatture scadute | `openInvoices.expiredCount` | CHF aperte da incassare |

**Overview, resto della pagina:** «Flusso» usa gli stessi numeri delle quattro card di oggi. Mappa, Pipeline, Lavori per reparto e Notifiche restano quelli di oggi.

**Vendita:**
- 5 tessere come nel mockup: da elaborare (con ritardo, oggi, in tempo), inviate, in trattativa, vinte, perse.
- La quota delle vinte sulle chiuse è vinte / (vinte + perse) e si calcola dai numeri già presenti.

**Produzione:** una tessera per Kanban, con commesse, pezzi, CHF e quante oltre il termine (per la posa: «oltre la consegna»).

**Fatturazione:** da emettere, emesse da incassare, scadute, pagate.

## Blocchi che restano col calcolo di oggi (servono formule nuove o corrette)

| Dashboard | Blocco del mockup | Perché | Cosa c'è oggi |
|---|---|---|---|
| Overview | Tessera «Offerte da ricontattare» | Nessun conteggio dei ricontatti scaduti già calcolato | Tessera «Offerte da elaborare in ritardo» |
| Vendita | «Offerte per categoria» con valore e quota | `categoriesData` non ha il valore; «Elementi» è nel Pacchetto 8 | Grafico di oggi |
| Vendita | Tabella «Offerte da ricontattare» | Serve l'elenco dei ricontatti | «Alert Offerte» di oggi |
| Vendita | Dettagli «senza data di invio», «ricontatti scaduti», «con il motivo indicato» | Non calcolati | Solo CHF |
| Produzione | Tabella «Commesse oltre il termine» | Serve l'elenco per commessa | Non c'è (solo il numero nelle tessere) |
| Produzione | «Carico per categoria» in tabella | Pezzi = «Elementi» (Pacchetto 8) | Grafico di oggi |
| Fatturazione | «Da incassare per anzianità» | Aging fatture (Pacchetto 8) | Grafico Aging di oggi |
| Fatturazione | Tabelle «Fatture scadute» e «Da emettere», dettagli «pronte / in attesa / da valutare», «più vecchia da N giorni» | Servono elenchi e calcoli nuovi | Solo i numeri nelle tessere |

## Da sapere

- **Overview più pesante:** con UI v2 chiama anche le funzioni di Vendita e Produzione, in cache per richiesta, per due tessere. Se falliscono, la tessera non compare e la pagina resta su.
- **Fatturazione:** in v2 non c'è il filtro del periodo (era già così). Le tessere usano il periodo di default, «tutto».
- **Colori:** nei blocchi rimasti restano solo pallini, barre e pastiglie di categoria chiare; nessuna tessera piena.

## Screenshot

Da aggiungere dopo il login, a 1280, 1440 e 1920 px.
