# Pacchetto 7 — Dashboard (impianto v2)

## 1. Commit e file

- `01592e7` impianto v2 delle dashboard
  - `components/dashboard/v2/dashboard-page-v2.tsx`: `DashboardPageV2` (schede, titolo a 26 px, sottotitolo a 16 px, larghezza massima 1680 px, spaziature v2) e `DashboardGridV2` (una colonna su schermi stretti, due da 1280 px).
  - `app/sites/[domain]/dashboard/page.tsx` (Overview), `vendita/page.tsx`, `produzione/page.tsx`, `fatturazione/page.tsx`: con il flag acceso la pagina usa l'impianto v2. Il `return` di oggi resta sotto, invariato.
- Questo report.

### Cosa cambia con v2

- Solo l'impianto: testata, schede, griglia, spaziature, scala dei testi v2 (dal Pacchetto 1). I componenti dentro sono quelli di oggi (`KPICards`, `ActiveProjectsMapCard`, `PipelineChart`, `DepartmentWorkloadChart`, `LatestNotifications`, `OfferStatusCards`, `CategorieOfferteChart`, `PipelineTrendChart`, `AlertOfferte`, `ProduzioneStatusCards`, `ProduzioneCalendarWeeklySummary`, `ProduzioneProductWorkloadChart`, `FatturazioneStatusCards`, `AgingFattureChart`, `IncassiWeeklyChart`), con gli stessi dati e numeri.
- La mappa è il componente di oggi.
- Titoli e sottotitoli: quelli del profilo verticale dello spazio, come oggi. Fatturazione non ha un testo nel profilo, quindi uso quello del mockup («Dashboard · Fatturazione», «Fatture da emettere, da incassare e incassi.»).
- Spazi «campagna elettorale»: invariati.
- Permessi: gli stessi di oggi; il controllo del flag viene dopo.

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 102 suite superate, 2 saltate; 641 superati, 7 saltati |

## 3. Cosa guardare in locale

Flag acceso: le quattro dashboard a 1280, 1440 e 1920 px. Testata v2, grafici affiancati da 1280 px in su, nessuno scorrimento orizzontale. I numeri devono essere identici a quelli con il flag spento.
Flag spento: pagine identiche a oggi.

## 4. Non fatto / limiti

- I blocchi del mockup che richiedono numeri nuovi non ci sono: «Da sistemare», «Flusso», «Offerte da ricontattare» come elenco, «Commesse oltre il termine di produzione», «Fatture scadute» come elenco, «Da emettere». Il pacchetto chiede solo l'impianto, con i numeri di oggi; i calcoli nuovi o corretti sono nel Pacchetto 8, che non ho eseguito.
- Dentro i componenti di oggi restano le loro misure: alcuni testi sotto i 14 px sono coperti dalla regola generale del Pacchetto 1 (`text-[9..13px]` → 14 px); dove il componente usa classi diverse potrebbero restare testi più piccoli. Va controllato a vista.
- I sottotitoli dei mockup («Cosa richiede attenzione oggi…») non sostituiscono quelli del profilo verticale, per non cambiare i testi per spazio.

## 5. Domande per Matteo

- Nelle dashboard v2 vuoi i titoli del mockup («Dashboard · Vendita»…) al posto di quelli del profilo verticale, almeno per Santini?
