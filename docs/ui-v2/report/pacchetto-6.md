# Pacchetto 6 — Kanban

## 1. Commit e file

- `45fbd7b` card Kanban v2, riga unica di colonna, testata del board, campo barra
  - `components/kanbans/v2/kanban-card-v2.tsx`: contenuto della card v2 (componente nuovo).
  - `components/kanbans/Card.tsx`: con il flag rende `KanbanCardV2Body` al posto delle versioni estesa/ridotta. L'involucro è lo stesso di oggi: bordo sinistro (categoria prodotto o stato), card piena in Fatturazione, bordo tratteggiato delle bozze, trascinamento, menù contestuale, doppio clic. Stato e calcoli (ritardo, badge fatture, readiness) non cambiano: la card v2 li legge. Con il flag la card è alta quanto il contenuto (niente `min-h`).
  - `components/kanbans/KanbanBoard.tsx`: con il flag, testata del board (quadrato con icona e colore della Kanban, titolo, «N offerte/progetti, M aperte per CHF …») e riga unica di colonna («67 offerte · CHF 1'578'029»). Azioni e filtri della testata restano gli stessi.
  - `components/kanbans/card-display-config.ts`: nuovo campo `progressBar` («Barra di avanzamento»), acceso per predefinito in estesa e ridotta. La card di oggi non lo legge, quindi con il flag spento la barra si vede come oggi. Nel dialogo «Configura campi card» il campo compare solo con il flag acceso.
  - `lib/ui-v2/kanban-card.ts` + `__tests__/lib/ui-v2-kanban-card.test.ts` (6 test).
- Questo report.

### Regole della card v2

- Prima riga: bandiera e codice (il codice apre il consuntivo come oggi); a destra la data «gg.mm · S.nn» e **un solo avviso**, in quest'ordine: Bozza; niente nelle colonne `won`/`lost`; nella Kanban fatture i giorni dall'ingresso o dall'invio (stessa regola di oggi, colonna Pagata senza avviso); altrimenti «in ritardo di N giorni» (rosso) o «oggi / domani / tra N giorni» (giallo) con le soglie di oggi.
- Cliente a 16 px (apre la scheda cliente come oggi), oggetto a 15 px, luogo e pezzi a 14 px, valore intero «CHF 14'110» a destra. Nelle Kanban offerte senza valore: «Da quotare».
- Note e fornitori se attivi nella configurazione; fornitori con lo stesso colore di oggi per consegna oggi o in ritardo.
- Riga finale solo quando serve: barra di avanzamento (campo `progressBar`, mai nelle colonne `won`/`lost`) e avatar dei collaboratori (campo «Cerchi/Avatar attivi»).

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 102 suite superate, 2 saltate; 641 superati, 7 saltati |

## 3. Cosa guardare in locale

Flag acceso:
- Kanban Offerte (colonne To do, Inviata, Vinta, Persa): nelle colonne Persa/Vinta nessun avviso rosso; riga di colonna con numero e valore.
- Una Kanban di produzione: bordo per categoria invariato, data «gg.mm · S.nn», ritardo, barra.
- Fatture OUT: card piene arancio/verde invariate; le colonne To Do e Inviata tengono i contatori con i filtri (Pronte, Scadute).
- Una bozza: bordo tratteggiato e avviso «Bozza».
- Trascinamento tra colonne e tra Kanban.
- «Configura campi card»: c'è «Barra di avanzamento»; spegnendola, la barra sparisce nella card v2.

Flag spento: card, colonne, testata e dialogo di configurazione identici a oggi.

## 4. Non fatto / limiti

- La colonna «Trattativa» usa `OfferMiniCard` (componente a parte): non l'ho toccata, quindi lì resta la mini-card di oggi anche con il flag. «Ricontatto … / scaduto da …» del mockup viene da quel componente.
- «vinta il …», «Crea la commessa», «Commessa 26-431 in AVOR» del mockup non ci sono: servono dati e azioni che oggi la card non ha.
- Le colonne To Do e Inviata della Kanban fatture tengono i quattro riquadri: contengono i filtri interattivi Pronte / Scadute, che non ho voluto togliere.
- La barra nelle offerte inviate segue la configurazione della Kanban: per toglierla da Offerte basta spegnere il campo in «Configura campi card». Non l'ho spenta io.
- «Pagata» non è una colonna chiusa per i dati (`normal`): il ritardo lì non c'è comunque, perché il badge fatture di oggi lo nasconde.
- Le iniziali negli avatar sono a 11 px come nel mockup (cerchio da 24 px).

## 5. Domande per Matteo

- Va bene che «Trattativa» resti con la mini-card di oggi in questo lotto?
