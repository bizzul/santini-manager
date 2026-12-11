# Pacchetto 10: correzioni, funzioni nascoste, Pacchetto 9

## 1. Commit e file

### A. Correzioni dopo il controllo (solo con UI v2)

- `68cba97` A1: intestazioni e menù "Colonne" con `meta.label`
  - `components/table/v2/data-list.tsx`, `__tests__/table/data-list-v2.test.tsx`
  - Causa: TanStack dà a ogni colonna con accessore un `header` predefinito, cioè una funzione che restituisce l'id. La tabella v2 rendeva quella funzione, per questo comparivano `client`, `contact`, `location`, `projects`, `modified`. Ora un `header` funzione si rende solo se la colonna ne ha uno suo (per esempio la casella "Seleziona tutte"). Negli altri casi l'ordine è `meta.label`, poi `header` se è un testo, e per ultimo l'id (funzione `columnLabelV2`, con test).
  - Il menù "Colonne" usava già `meta.label`; ora passa dalla stessa funzione.
  - Liste verificate: in Clienti (6), Fornitori (6), Collaboratori (7) e Progetti (9, comprese le colonne facoltative Kanban e Colonna) ogni colonna ha `meta.label`.
- `a8dd793` A2: card Kanban v2
  - `components/kanbans/v2/kanban-card-v2.tsx`, `lib/ui-v2/kanban-card.ts` (`cardPeopleV2`, `cardInitialsV2`), `__tests__/lib/ui-v2-kanban-card.test.ts`
  - Prima riga: il codice (con la bandiera) non si restringe più. Data · settimana e avviso stanno a destra; se lo spazio non basta vanno a capo sotto, allineati a destra.
  - Collaboratori: pastiglie rotonde distinte da 28 px con testo a 14 px e 4 px di spazio fra l'una e l'altra. Al massimo 3, poi "+N". Al passaggio del mouse "+N" mostra i nomi nascosti; i lettori di schermo leggono tutti i nomi. Le iniziali sono di 2 lettere al massimo e, se mancano, si ricavano dal nome.
  - Prova a vista con Playwright (Chrome) a 1280 e 1440 px, su una pagina di prova temporanea, poi cancellata e mai committata. Casi provati: in ritardo con 4 collaboratori, "Oggi" con 5, senza avviso con 2, avviso lungo con 3. Misurando i riquadri, a entrambe le larghezze non c'è nessuna sovrapposizione fra codice e blocco di destra né fra le pastiglie, e nessun testo esce. Con un avviso lungo, data e avviso vanno ciascuno su una riga propria, sotto il codice.

### B. Funzioni nascoste in tutto il programma (anche senza UI v2)

- `a1ac40e` `lib/feature-visibility.ts`: `SHOW_AI_ASSISTANTS`, `SHOW_MAGIC_DASHBOARD` e `SHOW_SUPPORT_TICKETS`, tutte `false`, con il commento "Si riaccendono qui".
- `4d1b110` assistenti AI · `2986a62` Magic Dashboard · `350f4cb` ticket di supporto.

Punti spenti:

| Costante | File:riga | Cosa non si mostra o non si monta |
|---|---|---|
| `SHOW_AI_ASSISTANTS` | `app/providers.tsx:89` | `GlobalSupportAssistant` e `GlobalVoiceAssistant` |
| `SHOW_AI_ASSISTANTS` | `app/sites/[domain]/projects/ProjectsHeader.tsx:18` | `VoiceInputButton` in Progetti |
| `SHOW_AI_ASSISTANTS` | `components/timeTracking/create-page.tsx:822` | `VoiceInputButton` nella registrazione ore |
| `SHOW_AI_ASSISTANTS` | `components/nav-user.tsx:167` | interruttore "Mostra assistente" nel menù utente |
| `SHOW_MAGIC_DASHBOARD` | `app/sites/[domain]/dashboard/page.tsx:124` | `MagicDashboard3DLauncher` (Overview v2) |
| `SHOW_MAGIC_DASHBOARD` | `app/sites/[domain]/dashboard/page.tsx:159` | `MagicDashboard3DLauncher` (Overview attuale) |
| `SHOW_SUPPORT_TICKETS` | `app/sites/[domain]/layout.tsx:289` | `SupportWidget` |
| `SHOW_SUPPORT_TICKETS` | `lib/navigation.ts:491` (`hiddenItemKeys`) e `:495` | voci `my-tickets` e `support`, tolte quando si costruisce il menù; restano in `SITE_NAV_GROUPS` |
| `SHOW_SUPPORT_TICKETS` | `components/error-boundary.tsx:126` | pulsante "Segnala questo errore" della pagina di errore (vedi sotto) |

- `IntegratedAssistantButton` (`components/assistance/IntegratedAssistantButton.tsx`) non è usato in nessun punto del programma, quindi non c'era niente da spegnere.
- In più rispetto alla richiesta: il pulsante "Segnala questo errore" in `PageErrorFallback` apre il widget di supporto con un evento. Senza widget non avrebbe fatto nulla, per questo l'ho spento con la stessa costante.
- Lasciato com'è: `SupportErrorBuffer` (layout). Non mostra nulla e raccoglie solo gli errori per il widget.
- Effetto sul menù: per un utente con ruolo `user`, l'area Configurazione conteneva solo "I miei ticket"; ora non compare più. Il caso è coperto da un test.
- Nessuna modifica a tabelle, impostazioni per spazio (`supportBotEnabled` resta letto com'è) o rotte API. Le rotte `/supporto` esistono ancora, ma dal programma non ci si arriva più.
- Test: `lib/__tests__/navigation.test.ts`. Con le impostazioni predefinite le due voci non ci sono; con `hiddenItemKeys: []` tornano, a conferma che la definizione è intatta.

### C. Pacchetto 9: database (solo file, nulla applicato, nessuna query eseguita)

- `d70a2e8` `supabase/migrations/20261211120000_file_category.sql` e il suo rollback
- `31f66e5` `supabase/migrations/20261211120100_kanbancolumn_column_type_done.sql`, il suo rollback e `supabase/manual/20261211_kanbancolumn_done_assegna_PROPOSTA.sql`
- `93de008` `supabase/manual/20261211_action_taskid_recupero_PROPOSTA.sql`
- `be7789b` `docs/ui-v2/DB-LOTTO1.md`: cosa abilita ogni modifica, SELECT di verifica, codice da adeguare dopo l'applicazione, proposta per i tipi Conferma d'ordine e Acconto

Ho controllato tutti i nomi di tabelle e colonne nelle migration del repo. Non ho fatto nessuna SELECT sul database.

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2132 avvisi (linea di confronto 2133) |
| test | 102 suite superate, 2 saltate; 647 superati, 7 saltati (prima 641: +6 test nuovi) |

## 3. Cosa guardare in locale

- Flag acceso, Clienti, Fornitori, Collaboratori, Progetti: le intestazioni e il menù "Colonne" mostrano Cliente, Contatto, Località…, mai gli id.
- Flag acceso, una Kanban di produzione a 1280 e 1440 px: le card in ritardo hanno il codice intero, con data e avviso a destra o sulla riga sotto. Se ci sono 4 o più collaboratori si vedono 3 pastiglie e "+N".
- Flag acceso e spento: nessun microfono in Progetti né nella registrazione ore; nel menù utente non c'è "Mostra assistente"; nessun pulsante della Magic Dashboard in Overview; nessun widget di supporto in basso a destra; in Configurazione non ci sono "I miei ticket" e "Supporto".

## 4. Non fatto, limiti

- **Scrittura di `taskId` nel codice (Pacchetto 9, punto 3)**: ho preparato solo lo script di recupero e l'elenco degli 8 punti in cui si scrive (in `DB-LOTTO1.md`), senza toccare il codice. Ci sono due motivi:
  1. Lo storico della finestra di modifica attuale filtra su `taskId`, quindi l'interfaccia senza v2 cambierebbe (vincolo 3).
  2. Con `ON DELETE CASCADE`, cancellando una card si cancellerebbero anche quelle righe.
- **Difetto trovato**: `app/api/kanban/tasks/create/route.ts:540` scrive `task_id` su `Action`, ma nelle migration la colonna si chiama `"taskId"`. Se in produzione `task_id` non esiste, l'azione `task_create` di quella rotta non viene salvata e l'errore finisce solo nel log. Non l'ho corretto.
- **`done`**: il codice che deve riconoscere il nuovo valore non è stato modificato (`ColumnType`, `save-kanban.action.ts`, `KanbanManagementModal.tsx`, conteggi del menù, `isClosedColumnType`). L'elenco è in `DB-LOTTO1.md`. Va fatto dopo l'applicazione della migration.
- **Conferma d'ordine**: il tipo `CONFERMA` esiste già in `lib/documenti/document-types.ts`. Il passo della linea di avanzamento lo usa già, quindi non serve nulla di nuovo nel database. Oggi però conta un documento `CONFERMA` in qualsiasi stato, anche in bozza o annullato (`lib/ui-v2/project-progress.ts:216`).

## 5. Domande per Matteo

- Scrittura di `taskId` su `task_update` e `task_create`: va bene che queste righe compaiano nello storico della finestra di modifica attuale e che vengano cancellate insieme alla card?
- Correggo `task_id` → `taskId` in `app/api/kanban/tasks/create/route.ts` (fuori dal flag, in un commit a parte)?
- Acconto: nuovo tipo documento `ACCONTO` con data di incasso, oppure due campi sulla card?
- Conferma d'ordine: il passo è "fatto" solo con il documento in stato `final`, o anche con la bozza?

---

# Seguito: risposte di Matteo dell'11.12.2026

## 1. Commit e file

- **Risposta 1, `taskId` su `task_update` e `task_create`**: nessun cambiamento al codice. Lo script `supabase/manual/20261211_action_taskid_recupero_PROPOSTA.sql` resta una proposta, non eseguita. La decisione è registrata in `DB-LOTTO1.md`.
- `7b9ea20` **Risposta 2**, fuori dal flag: `app/api/kanban/tasks/create/route.ts` scrive l'azione `task_create` con `taskId` al posto di `task_id`.
  - La scrittura è passata in `lib/kanban/task-create-action.ts` (`buildTaskCreateAction`, `logTaskCreateAction`). Non lancia mai: un errore restituito o un'eccezione finiscono nel log, e la rotta risponde comunque 200 con la card creata. L'id della card resta anche in `data.task`.
  - Test in `lib/kanban/__tests__/task-create-action.test.ts`: la riga ha `taskId` e non ha `task_id`; con un errore restituito, una promessa rifiutata o un'eccezione immediata la funzione restituisce `false` e non lancia.
  - **Effetto visibile anche senza UI v2**: per le card create da questa rotta l'azione ora viene salvata. Nello storico della finestra di modifica attuale ricompare la riga "ha creato la task", e cancellando la card si cancella anche la riga (`ON DELETE CASCADE`). Le altre 3 rotte che scrivono `task_create` restano senza `taskId`, come da risposta 1.
- `28c3387` **Risposte 3 e 4**, linea di avanzamento (`lib/ui-v2/project-progress.ts`, `__tests__/lib/ui-v2-project-progress.test.ts`):
  - Conferma d'ordine: "fatto" solo con un documento `CONFERMA` in stato `final`; "in corso" con la bozza (anche quando lo stato non è noto); "non registrato" senza documento. I documenti annullati non contano.
  - Acconto: "non registrato" senza un documento `FATTURA_ACCONTO`; "in corso" quando esiste, anche in bozza, con il dettaglio "Emessa gg.mm.aaaa"; "fatto" con un incasso registrato, con il dettaglio "Incassato gg.mm.aaaa" (il primo incasso). Le fatture d'acconto annullate non contano. Gli incassi arrivano alla funzione come `payments`.
  - `app/sites/[domain]/projects/actions/get-project-sheet-data.action.ts` legge anche `documenti.status`. È una lettura in più, necessaria: senza lo stato tutte le conferme risulterebbero "in corso".
- `d0e5e52` `docs/ui-v2/DB-LOTTO1.md`: decisione su `taskId`, eccezione della rotta di creazione, proposta per `FATTURA_ACCONTO` e per la tabella `documenti_incassi`.

## 2. Controlli

| Controllo | Esito |
|---|---|
| typecheck | 0 errori (pari) |
| lint | 0 errori, 2132 avvisi (pari al pacchetto 10) |
| test | 103 suite superate, 2 saltate; 651 superati, 7 saltati (+4) |

## 3. Cosa guardare in locale

- Flag acceso, una scheda progetto con una conferma d'ordine in bozza: il passo è "In corso" con "Bozza gg.mm.aaaa". Con la conferma in `final` il passo è "Fatto".
- L'Acconto resta "Non registrato" su tutti i progetti, perché nessun documento è ancora di tipo `FATTURA_ACCONTO`.
- La creazione di una card dal Kanban funziona come prima. Non l'ho provata dal vivo, perché scriverebbe sul database di produzione.

## 4. Non fatto, limiti

- **`documenti_incassi` non esiste** nelle migration del repo. Nella risposta 3 era citata come se esistesse: in `DB-LOTTO1.md` c'è una proposta di struttura, ma nessuna migration. Finché la tabella non c'è, l'Acconto arriva al massimo a "in corso", e la lettura degli incassi in `getProjectSheetData` non è stata aggiunta.
- `FATTURA_ACCONTO` non è stato aggiunto a `DOCUMENT_TYPES`. Con la voce in elenco il tipo diventerebbe creabile dal menù "Genera" e dal generatore documenti: è un cambiamento di funzione e va deciso a parte.

## 5. Domande per Matteo

- Scrivo la migration di `documenti_incassi` (file pronto, non applicato) con la struttura proposta in `DB-LOTTO1.md`?
- Aggiungo `FATTURA_ACCONTO` a `DOCUMENT_TYPES` (e quindi al menù "Genera"), o aspettiamo la tabella degli incassi?
