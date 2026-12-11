# Pacchetto 3 — Menù laterale

## 1. Commit e file

- `e0dcd83` card aperte e in ritardo per Kanban accanto a `projectCount`
  - `lib/kanban-card-date.ts`: `isKanbanCardLate` — stessa regola del badge di ritardo della card (data della card passata; colonna `SPEDITO` esclusa, come in `Card.tsx`). La data della card è quella di `getKanbanCardDate` (fine produzione nelle Kanban di produzione, consegna nelle altre).
  - `lib/kanban/project-counts.ts`: `tallyOpenAndLateByKanban` e `withOpenCounts` + test.
  - `kanban/actions/get-kanbans.action.ts`: la query dei conteggi legge anche colonna e date; ogni Kanban riceve `openCount` e `lateCount` accanto a `projectCount`, che non cambia significato.
  - `store/kanban-store.ts`: due campi facoltativi nel tipo. `__tests__/kanban/get-kanbans.test.ts`: attese aggiornate con i due campi nuovi.
- `31192bd` menù laterale
  - `components/app-sidebar.tsx`: tutto dietro `useUiV2()`; con il flag spento il markup è quello di oggi.
  - `app/ui-v2.css`, sezione 7: misure di voci, numeri, titoli di area, piede.
- Questo report.

### Cosa cambia con v2

- Voci a 16 px su righe da almeno 36 px; numeri a 14 px con contrasto più alto; titoli di area a 14 px. Larghezza (18rem) e modalità a sole icone invariate.
- Numero accanto a ogni Kanban = card aperte (non archiviate, fuori dalle colonne `won` e `lost`). Gli zeri non si mostrano.
- Kanban di produzione: le card oltre il termine in rosso prima del numero («26 / 39»), con etichetta per i lettori di schermo («26 in ritardo su 39 aperte»).
- Categoria con una sola Kanban: una riga sola (quadrato colorato con l'icona della categoria, nome della board, numero) dentro lo stesso riquadro arrotondato. Con più Kanban resta come oggi.
- Primo accesso (nessuna preferenza in `santini-sidebar-collapsed-nav-v2`): aperta solo l'area della pagina in cui ci si trova. Con preferenze salvate valgono quelle.
- Piede: Ore, Errori, Report con icona e nome (solo icona nella modalità a sole icone).
- Invariati: sei aree e ordine, riquadri con gradiente, fascia incassata, accento, icone. La ricerca rapida in testa non c'è (fuori lotto).

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2133 avvisi (pari) |
| test | 99 suite superate, 2 saltate; 618 superati, 7 saltati |

## 3. Cosa guardare in locale

Con il flag acceso: aprire il menù, area Lavoro → Kanban. Confrontare con `03-menu-laterale.html`: numeri, «ritardi / aperte» sulle Kanban di produzione, categorie con una sola Kanban su una riga. Per il primo accesso: in DevTools cancellare `santini-sidebar-collapsed-nav-v2` da localStorage e ricaricare una pagina (es. Clienti): deve restare aperta solo l'area Anagrafiche.
Con il flag spento: numeri come oggi (`projectCount`, zeri compresi), piede solo icone.

## 4. Non fatto / limiti

- Il conteggio delle aperte esclude solo `won` e `lost`: colonne come "Pagata" o "Ultimato" (`normal`) restano contate. Per escluderle serve il valore `done` del Pacchetto 9.
- La regola di ritardo è riscritta come funzione pura con le stesse soglie di `Card.tsx` (che non ho toccato): se un giorno cambia la regola della card, va cambiata anche qui. Lo dice il commento nella funzione.
- La colonna `SPEDITO` è riconosciuta per identificatore perché così fa la card di oggi; non è un nome nuovo scritto da me.

## 5. Domande per Matteo

- Va bene che i conteggi di ritardo valgano anche per la Kanban Posa (è marcata `is_production_kanban` e usa la data di consegna, come la card)?
