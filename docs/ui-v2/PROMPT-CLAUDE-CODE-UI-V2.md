# Prompt per Claude Code — FDM, UI v2, lotto 1 (schermate approvate l'11.12.2026)

**Strumento**: Claude Code, aperto in `~/santini-manager`.
**Come si usa**: un pacchetto alla volta. Primo messaggio: «Leggi `docs/ui-v2/PROMPT-CLAUDE-CODE-UI-V2.md` ed esegui il Pacchetto 0. Alla fine fermati e dammi il report.» Poi «Esegui il Pacchetto 1», e così via. Ogni pacchetto è un gruppo di commit piccoli; dopo ogni pacchetto Matteo controlla in locale.

---

## 1. Contesto

- FDM: Next.js (App Router), Supabase, Tailwind v4, shadcn/ui, TanStack Table. Multi-tenant per `site_id`. Rotte per spazio in `app/sites/[domain]/`.
- UI v2 esiste già come impianto (restyling di ottobre 2026): flag per spazio `site_settings.ui_v2_enabled`, letto da `getUiV2EnabledForSite` (`lib/ui-version-settings.server.ts`), che mette `data-ui="v2"` su `<html>` (`components/site-ui-version.tsx`, `app/sites/[domain]/layout.tsx`). Stili in `app/ui-v2.css`, token in `app/globals.css`, palette a runtime da `lib/site-theme.ts`. Oggi il flag non è acceso su nessuno spazio.
- Questo lotto porta in v2 le schermate disegnate e approvate. I mockup sono in `docs/ui-v2/mockup/` (HTML statico con stili in linea, si aprono nel browser). Sono la specifica di struttura, ordine, testi, misure. I dati dentro sono inventati. Non è codice da copiare: va riscritto con i componenti e i token del progetto.

| File | Schermata | Codice di oggi |
|---|---|---|
| `01-modello-tabella.html` | modello di pagina a tabella, con i 4 stati | `components/table/*`, 16 rotte con `table.tsx` proprio |
| `02-modello-dettaglio.html` | modello di pagina di dettaglio | `components/layout/detail-sheet-layout.tsx` |
| `03-menu-laterale.html` | menù laterale | `components/app-sidebar.tsx`, `components/ui/sidebar.tsx`, `lib/navigation.ts` |
| `04-kanban-offerte.html`, `05-kanban-card.html` | board e card del Kanban | `components/kanbans/KanbanBoard.tsx`, `Card.tsx`, `card-display-config.ts` |
| `06-progetti-lista.html` | lista Progetti | `app/sites/[domain]/projects/{table,columns,sellProductWrapper}.tsx` |
| `07-scheda-progetto.html` | finestra "Modifica {codice}" | `components/kanbans/editKanbanTask.tsx` (3'017 righe), `projects/dialogEdit.tsx`, apertura da `Card.tsx` |
| `08-clienti-lista.html` | lista Clienti | `app/sites/[domain]/clients/*` |
| `09-scheda-cliente.html` | scheda cliente (nuova) | non esiste: `clients/edit/[id]` rimanda alla lista |
| `10-collaboratori.html` | lista Collaboratori | `app/sites/[domain]/collaborators/*` |
| `11-fornitori.html` | lista Fornitori | `app/sites/[domain]/suppliers/*` |
| `12`–`15-dashboard-*.html` | Overview, Vendita, Produzione, Fatturazione | `components/dashboard/**`, `lib/server-data.ts` |

- Riferimento di impianto (spaziature, righe, evidenziazione al passaggio del mouse): Matris Tera, repo `~/medicalmanager`, branch `tera-standalone`, `components/clinical/contacts-explorer.tsx`. Si legge con `git show tera-standalone:<percorso>`, senza checkout. Di Tera si prende l'impianto, non la palette.

**Stato del repo alla partenza**: branch `main` a `ad9fe1a`, con il lavoro sui calendari NON committato. File coinvolti: `components/calendar/**`, `lib/calendar/**`, `app/sites/[domain]/calendar/page.tsx`, `calendar-installation/page.tsx`, `calendar-service/page.tsx`, `area-collaboratore/page.tsx`, `components/collaborator/**`, `app/api/kanban/tasks/[id]/route.ts` e `…/planning/`, `supabase/migrations/20261210224306_calendario_ore_allocate.sql` con il suo rollback, alcuni test in `__tests__/lib/`, `public/momentum-logo.png` (cancellato).

---

## 2. Vincoli (valgono per tutti i pacchetti)

1. **Calendari**: il lavoro non committato non si tocca, non si legge come base e non entra in nessun commit. Vietati nel working tree principale: `git add -A`, `git add .`, `stash`, `reset`, `checkout`/`restore` di file, `clean`.
2. **Dove si lavora**: in un worktree separato, creato dal commit di `main`, così il working tree dei calendari resta com'è (Pacchetto 0). Tutti i commit vanno sul branch `ui-v2/schermate-lotto1`. Nessun push, nessuna PR, nessun deploy.
3. **Flag**: con `ui_v2_enabled` spento l'app deve restare identica a oggi, markup e stili. Preferire regole sotto `html[data-ui="v2"]` in `app/ui-v2.css`. Dove cambia la struttura, creare componenti nuovi (cartelle `v2/` accanto agli attuali) e sceglierli in base al flag; il ramo attuale non si modifica. Nei file grandi (`editKanbanTask.tsx`, `Card.tsx`, `app-sidebar.tsx`) stato, validazione, chiamate e salvataggi restano quelli: cambia solo ciò che viene reso quando il flag è acceso.
4. **Database**: nessuna migration applicata e nessuna scrittura. `.env.local` punta alla produzione: in locale si guarda, non si salva su dati reali. Le prove di salvataggio si fanno solo su record con prefisso `ZZTEST`, rimossi a fine prova con verifica. Le modifiche di schema del Pacchetto 9 si scrivono come file e non si applicano.
5. **Non si toccano**: icone (glifo e colore), colori con significato (categoria prodotto sul bordo delle card, card piena in Fatturazione, stati), mappe, pipeline PDF, calendari e area collaboratore, `app/(administration)`, `app/(auth)`, `app/personale`, `app/pwa`. Nomi reali di tabelle e colonne: se non sei certo di un nome, verificalo nel codice o con una SELECT, non inventarlo.
6. **Tutti gli spazi**: niente nomi di Kanban o di colonne scritti nel codice. Usare i flag e i tipi che esistono: `Kanban.is_offer_kanban`, `is_work_kanban`, `is_production_kanban`, `is_invoicing_kanban`, `target_work_kanban_id`, `target_invoice_kanban_id`, `KanbanColumn.column_type` (`normal`, `won`, `lost`, `production`, `invoicing`).
7. **Scala v2**: corpo 16 px, testo secondario e intestazioni di tabella 14 px, nessun testo sotto i 14; titolo di card 18, titolo di pagina 26, numeri in evidenza 30; nelle schede dense controlli a 15 px. Raggi 12 px (card) e 8 px (controlli). Nuovo token per il bordo dei controlli (`#2B303A` sul tema scuro predefinito), definito accanto agli altri token v2. Usare token, non colori fissi: il tema chiaro e gli altri preset devono restare leggibili.
8. **Formati**: importi `CHF 18'450.00` (apostrofo come separatore), date `gg.mm.aaaa`. Un valore mancante si scrive in chiaro ("Non definita"), non con un trattino.
9. **Qualità**: a ogni pacchetto `npm run typecheck`, `npm run lint`, `npm test` puliti. Test per le funzioni pure nuove. Nessun testo che esce dal contenitore e nessuna icona tagliata a 1280, 1440 e 1920 px di larghezza.
10. Se un punto non si può fare senza violare un vincolo, non improvvisare: fermati e scrivilo nel report.

---

## 3. Pacchetti

### Pacchetto 0 — Preparazione (nessuna modifica all'interfaccia)
1. Dal repo principale: `git worktree add ../santini-manager-ui-v2 -b ui-v2/schermate-lotto1 main`. Verifica con `git status` che il working tree principale sia rimasto identico.
2. Nel worktree: copia `docs/ui-v2/` dal repo principale (lì è una cartella non tracciata) e committala (`docs: specifiche UI v2 lotto 1`). Copia `.env.local` (non va committato). `npm ci`.
3. Interruttore locale: in `lib/ui-version-settings.server.ts`, se `process.env.UI_V2_FORCE === "1"` il flag vale acceso per ogni spazio. Solo lato server, mai `NEXT_PUBLIC_`. Documentalo in `docs/FEATURE-FLAGS.md` con la nota: da usare solo in `.env.local`, mai su Vercel. Aggiungi `UI_V2_FORCE=1` al `.env.local` del worktree.
4. Avvia `npm run dev -- -p 3001` e verifica che l'app parta con e senza `UI_V2_FORCE`.
**Report**: percorso del worktree, hash dei commit, esito di typecheck, lint e test sulla base di partenza (se falliscono già prima delle modifiche, elencali: sono la linea di confronto).

### Pacchetto 1 — Fondamenta v2
- Token e scala dei testi v2 in `app/ui-v2.css`.
- Un modo solo per sapere se v2 è attiva, lato server e lato client.
- Formattatori condivisi per importi e date (se esistono già, riusali).
- Componente di lista condiviso in `components/table/v2/`, secondo `01-modello-tabella.html`: testata (titolo, conteggio, sottotitolo, azioni, una sola primaria), filtri rapidi con conteggi, ricerca, filtri a tendina con pastiglie dei filtri attivi, tabella, barra di selezione multipla, piede (intervallo, righe per pagina con 25 predefinite, precedente e successiva), i 4 stati (vuoto, nessun risultato, caricamento, errore).
- Righe: 46 px con una riga di testo, 56–60 px con due. Al passaggio del mouse la riga si schiarisce leggermente. Intestazione fissa in alto durante lo scorrimento.
- Badge di stato tenui dai token `--status-*-soft/fg` già presenti in `ui-v2.css`.
- Resta TanStack Table lato browser. La paginazione lato server non fa parte di questo lotto.

### Pacchetto 2 — Tabelle: Clienti, Fornitori, Collaboratori, Progetti
Con il flag acceso le quattro liste usano il componente del Pacchetto 1. Colonne e contenuto delle celle come nei mockup `06`, `08`, `10`, `11`.
- Clienti: via la colonna del logo; una colonna "Cliente" (ragione sociale oppure cognome e nome, tipo come icona), contatto, località, progetti (attivi e totali), ultima modifica, azioni. La voce "Duplica" oggi non ha azione: in v2 non si mostra. Il nome apre la scheda cliente (Pacchetto 5).
- Fornitori: via il riquadro `RowVisualHub` in prima colonna; diventa la colonna "Documenti e accordi" con il numero e la stessa azione di oggi. Da 11 colonne a 6.
- Collaboratori: 7 colonne su una riga.
- Progetti: 8 colonne; filtro rapido per tipo (Offerte, Lavori, Fatture, Interni); stato come badge "Kanban · Colonna". Correggi in v2 due difetti di oggi: i filtri Stato, Categoria e Paese stanno in un `<details>` (`components/layout/mobile-filters.tsx`) che su desktop resta chiuso; l'ordinamento su Cliente, Nome oggetto, Prodotto, Kanban, Reparto non ha effetto perché le colonne non hanno una funzione di accesso al valore.
- Vista Diagramma: con v2 l'interruttore Tabella / Diagramma non si mostra in Clienti, Collaboratori, Progetti e Kanban. Il codice in `components/diagram/*` resta dov'è.
- Modifica in linea delle celle: resta dove c'è oggi, sulle stesse colonne.

### Pacchetto 3 — Menù laterale (`03-menu-laterale.html`)
- Voci a 16 px su righe da 36–38 px, numeri a 14 px con contrasto leggibile, titoli di area a 14 px. Larghezza invariata (18rem). Modalità a sole icone invariata.
- Numero accanto a ogni Kanban = card aperte: non archiviate e fuori dalle colonne `won` e `lost`. Aggiungi i conteggi nuovi accanto a `projectCount` (`lib/kanban/project-counts.ts`, `kanban/actions/get-kanbans.action.ts`) senza cambiarne il significato: lo usa anche la dashboard. Gli zeri non si mostrano.
- Ritardi: accanto al numero, in rosso, le card oltre il termine («26 / 39»), calcolate con la stessa regola di ritardo che usa la card del Kanban. Solo nelle Kanban di produzione.
- Categoria con una sola Kanban: una riga sola (icona colorata della categoria, nome della board, numero) dentro lo stesso riquadro arrotondato. Con più Kanban resta com'è oggi.
- Al primo accesso è aperta l'area in cui ci si trova; le preferenze salvate (`santini-sidebar-collapsed-nav-v2`) continuano a valere.
- Piede: Ore, Errori, Report con icona e nome.
- Non in questo lotto: la ricerca rapida in testa al menù.
- Invariati: sei aree e loro ordine, riquadri con gradiente, fascia incassata con filo a sinistra, accento unico, icone.

### Pacchetto 4 — Scheda progetto in una schermata (`07-scheda-progetto.html`)
- Finestra: con v2 occupa quasi tutto lo schermo e a 1440 × 900 non scorre. Sotto 1280 × 800 può scorrere. Si apre dagli stessi punti di oggi (`projects/dialogEdit.tsx`, `Card.tsx`).
- Testata: "Modifica {codice}" come oggi, stato accanto (Kanban · Colonna), cliente e oggetto, Anteprima PDF, Esporta PDF, Salva sempre visibile, menù con Archivia ed Elimina, chiusura.
- Linea di avanzamento, 8 passi uguali per tutti gli spazi: Offerta, Conferma d'ordine, Acconto, AVOR, Produzione / Ordinazione, Posa, Collaudo, Fattura finale. Funzione pura in `lib/` con i suoi test, che riceve card, Kanban, colonne, azioni e documenti e restituisce per ogni passo stato (fatto, in corso, da fare, non registrato) e data o testo. Fonti: posizione della card e flag delle Kanban, `column_type`, azioni `move_task` e `move_task_kanban` in `Action`, date della card (`offer_send_date`, `termine_produzione`, `posa_data_inizio`, `posa_data_fine`, `data_fatturazione`), tabella `documenti`. Conferma d'ordine e Acconto oggi non hanno un dato proprio: finché non esiste (Pacchetto 9) mostrali come "non registrato". Non dedurre ciò che i dati non dicono.
- Corpo su tre colonne, nell'ordine del mockup: (1) dati, prodotti, Kanban e Colonna, commenti; (2) Produzione, Posa e Fatturazione in un riquadro, ordini fornitori, storico; (3) info cliente e cantiere, collaboratori, documenti. L'ultimo riquadro di ogni colonna è un elenco che prende l'altezza che resta e scorre al suo interno. Etichette dei campi uguali a quelle di oggi.
- Commenti: un solo riquadro sopra lo stesso dato di oggi (`typed_comments`), con filtro per tipo e selettore del tipo quando si scrive.
- Storico: titolo della colonna al posto dell'identificativo tecnico; oltre a `move_task` rendi `move_task_kanban`, `add_note` e `task_update` (l'id della card è in `data.task`); nessuna icona tagliata.
- Valore con valuta e separatore. Sottocategoria e nomi lunghi non devono essere troncati alle larghezze indicate.
- Documenti: struttura del mockup. Le categorie richiedono `File.category`, che non esiste: prepara l'interfaccia per categorie dietro una costante spenta e, finché è spenta, mostra l'elenco unico con le azioni di oggi. "Genera": voce Offerta collegata alla funzione che esiste; le altre voci disattivate.
- "Apri scheda cliente" porta alla rotta del Pacchetto 5.

### Pacchetto 5 — Scheda cliente (`09-scheda-cliente.html`)
- Nuova rotta `app/sites/[domain]/clients/[id]`, sola lettura, stessi permessi della lista clienti, solo con v2 (con il flag spento rimanda alla lista, come oggi `clients/edit/[id]`).
- Testata, 4 indicatori, tabella di tutte le card del cliente (le aperte per prime, filtri Aperte, Offerte e trattative, Lavori, Fatture, totale dell'aperto), prossime date, storico di tutte le card, persone di contatto, dati anagrafici.
- Dati: `Task` per `clientId` nello spazio, `Action` per `taskId`. Nessuna modifica allo schema. Deve funzionare bene anche con una sola card (su Santini 234 clienti su 352).
- "Modifica" apre la finestra di modifica cliente che esiste; "Nuova offerta" porta al flusso che esiste.

### Pacchetto 6 — Kanban (`04`, `05`)
- Testata del board come nel modello; colonna con una riga sola (numero e valore).
- Card v2 come componente nuovo: codice e un solo avviso, cliente, oggetto, luogo e pezzi, valore intero in franchi, riga finale solo quando serve. Niente avviso di ritardo nelle colonne `won` e `lost`.
- Barra di avanzamento: nuovo campo in `card-display-config.ts`, con valore predefinito che lascia invariato ciò che si vede oggi.
- Invariati: bordo sinistro, card piena in Fatturazione, bordo tratteggiato delle bozze, trascinamento.

### Pacchetto 7 — Dashboard (`12`–`15`)
- Solo impianto v2 di Overview, Vendita, Produzione, Fatturazione. La mappa resta il componente di oggi. I numeri restano quelli calcolati oggi.

### Pacchetto 8 — Correzioni di calcolo (SOLO con conferma esplicita di Matteo)
Non sono dietro flag: cambiano i numeri anche nell'interfaccia attuale. Un commit per correzione, con test.
- "Elementi": in `lib/server-data.ts` (righe intorno a 4308, 4843, 4901, 5323, 5440, 5841, 5879, 6462) il conteggio usa `task.positions?.length || 1`, sempre 8; i pezzi veri sono in `numero_pezzi`.
- "Aging fatture" (intorno a riga 6182): il filtro usa `display_mode` al posto della colonna, così entrano fatture pagate e ne restano fuori di aperte.

### Pacchetto 9 — Modifiche additive al database (file pronti, NON applicati)
Per ognuna: migration `AAAAMMGG_descrizione.sql` in `supabase/migrations/`, rollback in `supabase/rollback/`, SELECT di verifica, nota in `docs/ui-v2/DB-LOTTO1.md` con ciò che abilita.
- `File.category` (testo, facoltativo) per i documenti per categoria.
- Valore `done` per `KanbanColumn.column_type`, per escludere dai numeri del menù colonne come "Pagata" e "Ultimato". Lo script che assegna il valore alle colonne di uno spazio è separato e non si esegue.
- Scrittura di `taskId` anche sulle azioni `task_update` e `task_create`; script di recupero per le righe esistenti, non eseguito.
- Tipi di documento per Conferma d'ordine e Acconto: solo proposta scritta, nessun codice.

---

## 4. Criteri di accettazione (per ogni pacchetto)

- [ ] Flag spento: le pagine toccate sono identiche a prima.
- [ ] Flag acceso: struttura, ordine, testi e misure corrispondono al mockup.
- [ ] Nessun file dei calendari modificato o committato; working tree principale invariato.
- [ ] Nessuna scrittura sul database; nessuna migration applicata.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` puliti, o uguali alla linea di confronto del Pacchetto 0.
- [ ] Nessun testo fuori dal contenitore a 1280, 1440, 1920 px. Scheda progetto senza scorrimento a 1440 × 900.
- [ ] Tastiera e lettori di schermo: fuoco visibile, etichette sui pulsanti a sola icona, intestazioni di tabella corrette.

## 5. Report richiesto alla fine di ogni pacchetto

1. Commit (hash e titolo) e file toccati.
2. Esito di typecheck, lint, test.
3. Cosa guardare in locale: indirizzi e passi, con flag acceso e spento.
4. Cosa non è stato fatto e perché; punti in cui i dati non bastano.
5. Domande per Matteo, una per riga.
