import { ACCONTO_DOCUMENT_TYPE, computeProjectProgress } from "@/lib/ui-v2/project-progress";
import { buildProjectHistory, describeHistoryAction } from "@/lib/ui-v2/project-history";

const kanbans = [
  {
    id: 1,
    title: "Offerte",
    is_offer_kanban: true,
    columns: [
      { id: 10, title: "Inviata", identifier: "off_inviata", column_type: "normal" },
      { id: 11, title: "Vinta", identifier: "off_vinta", column_type: "won" },
      { id: 12, title: "Persa", identifier: "off_persa", column_type: "lost" },
    ],
  },
  {
    id: 2,
    title: "AVOR",
    is_work_kanban: true,
    columns: [
      { id: 20, title: "Rilievo", identifier: "avor_rilievo", column_type: "normal" },
      { id: 21, title: "Produzione", identifier: "avor_prod", column_type: "production" },
    ],
  },
  {
    id: 3,
    title: "Porte",
    is_production_kanban: true,
    columns: [
      { id: 30, title: "Montaggio", identifier: "porte_montaggio", column_type: "normal" },
      { id: 31, title: "Spedito", identifier: "porte_spedito", column_type: "invoicing" },
    ],
  },
  {
    id: 4,
    title: "Fatture",
    is_invoicing_kanban: true,
    columns: [{ id: 40, title: "Da fare", identifier: "fatt_todo", column_type: "normal" }],
  },
  { id: 5, title: "Service", columns: [{ id: 50, title: "Esecuzione", identifier: "srv", column_type: "normal" }] },
];
const today = new Date(2026, 11, 11);
const byId = (steps: ReturnType<typeof computeProjectProgress>) =>
  Object.fromEntries(steps.map((s) => [s.id, s]));

describe("computeProjectProgress", () => {
  it("restituisce sempre gli otto passi nell'ordine fisso", () => {
    const steps = computeProjectProgress({ task: {}, kanbans, today });
    expect(steps.map((s) => s.label)).toEqual([
      "Offerta",
      "Conferma d'ordine",
      "Acconto",
      "AVOR",
      "Produzione / Ordinazione",
      "Posa",
      "Collaudo",
      "Fattura finale",
    ]);
  });

  it("card in produzione: passi precedenti fatti, date dalla card", () => {
    const s = byId(
      computeProjectProgress({
        task: {
          kanbanId: 3,
          kanbanColumnId: 30,
          offer_send_date: "2026-09-02",
          termine_produzione: "2026-12-18",
          posa_data_inizio: "2027-01-12",
          posa_data_fine: "2027-01-14",
        },
        kanbans,
        actions: [{ type: "move_task_kanban", createdAt: "2026-09-25T08:00:00", data: { toKanban: 2 } }],
        today,
      }),
    );
    expect(s.offerta).toMatchObject({ status: "done", detail: "Inviata 02.09.2026" });
    expect(s.avor).toMatchObject({ status: "done", detail: "dal 25.09.2026" });
    expect(s.produzione).toMatchObject({ status: "current", detail: "Montaggio · entro 18.12.2026" });
    expect(s.posa).toMatchObject({ status: "todo", detail: "12.01.2027 – 14.01.2027" });
    expect(s.collaudo.status).toBe("unrecorded");
    expect(s.fattura).toMatchObject({ status: "todo", detail: "Da emettere" });
  });

  it("Conferma d'ordine: fatto solo con il documento final, in corso con la bozza", () => {
    const run = (documents: Parameters<typeof computeProjectProgress>[0]["documents"]) =>
      byId(computeProjectProgress({ task: { kanbanId: 3, kanbanColumnId: 30 }, kanbans, documents, today }));
    expect(run(undefined).conferma).toMatchObject({ status: "unrecorded", detail: "Non registrato" });
    expect(
      run([{ tipo_documento: "CONFERMA", status: "final", created_at: "2026-09-24T10:00:00Z" }]).conferma,
    ).toMatchObject({ status: "done", detail: "24.09.2026" });
    expect(
      run([{ tipo_documento: "CONFERMA", status: "draft", created_at: "2026-09-20T10:00:00Z" }]).conferma,
    ).toMatchObject({ status: "current", detail: "Bozza 20.09.2026" });
    // Una bozza più vecchia non toglie il "fatto" di un final.
    expect(
      run([
        { tipo_documento: "CONFERMA", status: "draft", created_at: "2026-09-20T10:00:00Z" },
        { tipo_documento: "CONFERMA", status: "final", created_at: "2026-09-24T10:00:00Z" },
      ]).conferma,
    ).toMatchObject({ status: "done", detail: "24.09.2026" });
    // Senza stato noto non vale come final.
    expect(run([{ tipo_documento: "CONFERMA", created_at: "2026-09-20T10:00:00Z" }]).conferma.status).toBe("current");
    // Gli annullati non contano.
    expect(
      run([{ tipo_documento: "CONFERMA", status: "cancelled", created_at: "2026-09-20T10:00:00Z" }]).conferma.status,
    ).toBe("unrecorded");
  });

  it("Acconto: dalla fattura d'acconto e dai suoi incassi", () => {
    const run = (
      documents?: Parameters<typeof computeProjectProgress>[0]["documents"],
      payments?: Parameters<typeof computeProjectProgress>[0]["payments"],
    ) =>
      byId(computeProjectProgress({ task: { kanbanId: 3, kanbanColumnId: 30 }, kanbans, documents, payments, today }))
        .acconto;
    expect(run()).toMatchObject({ status: "unrecorded", detail: "Non registrato" });
    const doc = {
      id: "d1",
      tipo_documento: ACCONTO_DOCUMENT_TYPE,
      status: "final",
      created_at: "2026-10-01T09:00:00Z",
      totale_chf: 5983.34,
    };
    expect(run([doc])).toMatchObject({ status: "current", detail: "Emessa 01.10.2026" });
    expect(run([{ ...doc, status: "draft" }]).status).toBe("current");
    // Pagamento parziale: in corso, con incassato e totale.
    expect(run([doc], [{ documento_id: "d1", data_incasso: "2026-10-15", importo: 1000 }])).toMatchObject({
      status: "current",
      detail: "Incassato 1'000.00 di 5'983.34",
    });
    // Pagata per intero (in due volte): fatto, con la data del saldo.
    expect(
      run([doc], [
        { documento_id: "d1", data_incasso: "2026-10-20", importo: 4983.34 },
        { documento_id: "d1", data_incasso: "2026-10-15", importo: 1000 },
      ]),
    ).toMatchObject({ status: "done", detail: "Incassato 20.10.2026" });
    // Tolleranza 0.05 CHF.
    expect(run([doc], [{ documento_id: "d1", data_incasso: "2026-10-15", importo: 5983.29 }]).status).toBe("done");
    expect(run([doc], [{ documento_id: "d1", data_incasso: "2026-10-15", importo: 5983.28 }]).status).toBe("current");
    // Un incasso di un altro documento non conta.
    expect(run([doc], [{ documento_id: "altro", data_incasso: "2026-10-15", importo: 5983.34 }]).status).toBe("current");
    // Fattura d'acconto annullata: come se non esistesse.
    expect(
      run([{ ...doc, status: "cancelled" }], [{ documento_id: "d1", data_incasso: "2026-10-15", importo: 5983.34 }])
        .status,
    ).toBe("unrecorded");
    // Più acconti: fatto solo quando tutti quelli emessi sono pagati.
    const doc2 = { ...doc, id: "d2", totale_chf: 4000 };
    const pagataPrima = { documento_id: "d1", data_incasso: "2026-10-15", importo: 5983.34 };
    expect(run([doc, doc2], [pagataPrima])).toMatchObject({
      status: "current",
      detail: "Incassato 5'983.34 di 9'983.34",
    });
    expect(
      run([doc, doc2], [pagataPrima, { documento_id: "d2", data_incasso: "2026-11-30", importo: 4000 }]),
    ).toMatchObject({ status: "done", detail: "Incassato 30.11.2026" });
    // Un acconto ancora in bozza non è emesso: non blocca il passo.
    expect(run([doc, { ...doc2, status: "draft" }], [pagataPrima]).status).toBe("done");
    // Una FATTURA normale non è un acconto.
    expect(run([{ ...doc, tipo_documento: "FATTURA" }]).status).toBe("unrecorded");
  });

  it("offerta in corso, vinta o persa secondo la colonna", () => {
    expect(byId(computeProjectProgress({ task: { kanbanId: 1, kanbanColumnId: 10 }, kanbans, today })).offerta)
      .toMatchObject({ status: "current", detail: "Inviata" });
    const won = byId(computeProjectProgress({ task: { kanbanId: 1, kanbanColumnId: 11 }, kanbans, today }));
    expect(won.offerta.status).toBe("done");
    expect(won.avor.status).toBe("todo");
    expect(byId(computeProjectProgress({ task: { kanbanId: 1, kanbanColumnId: 12 }, kanbans, today })).offerta)
      .toMatchObject({ status: "done", detail: "Persa" });
  });

  it("colonna production dell'AVOR porta la produzione in corso", () => {
    const s = byId(computeProjectProgress({ task: { kanbanId: 2, kanbanColumnId: 21 }, kanbans, today }));
    expect(s.avor.status).toBe("done");
    expect(s.produzione.status).toBe("current");
  });

  it("fatturazione: in corso nella Kanban di fatturazione, fatta con data passata o documento", () => {
    expect(byId(computeProjectProgress({ task: { kanbanId: 4, kanbanColumnId: 40 }, kanbans, today })).fattura)
      .toMatchObject({ status: "current", detail: "Da fare" });
    expect(
      byId(computeProjectProgress({ task: { kanbanId: 4, kanbanColumnId: 40, data_fatturazione: "2026-12-01" }, kanbans, today }))
        .fattura,
    ).toMatchObject({ status: "done", detail: "01.12.2026" });
    expect(byId(computeProjectProgress({ task: { kanbanId: 3, kanbanColumnId: 31 }, kanbans, today })).produzione.status)
      .toBe("done");
  });

  it("Kanban senza flag: nessuna deduzione sulla fase", () => {
    const s = byId(computeProjectProgress({ task: { kanbanId: 5, kanbanColumnId: 50 }, kanbans, today }));
    expect(s.offerta.status).toBe("todo");
    expect(s.avor.status).toBe("todo");
    expect(s.produzione.status).toBe("todo");
  });

  it("posa in corso e fatta", () => {
    expect(
      byId(computeProjectProgress({ task: { posa_data_inizio: "2026-12-10", posa_data_fine: "2026-12-12" }, kanbans, today })).posa
        .status,
    ).toBe("current");
    expect(
      byId(computeProjectProgress({ task: { posa_data_inizio: "2026-12-01" }, kanbans, today })).posa,
    ).toMatchObject({ status: "done", detail: "01.12.2026" });
  });
});

describe("project history", () => {
  const ctx = { kanbans };
  it("mostra il titolo della colonna e della Kanban", () => {
    expect(
      describeHistoryAction(
        { id: 1, type: "move_task", createdAt: "2026-12-09T15:42:00", data: { toColumn: "porte_montaggio" }, User: { given_name: "Davide", family_name: "Poretti" } },
        ctx,
      ),
    ).toMatchObject({ lead: "Spostata in", value: "Montaggio", meta: "09.12.2026 16:42 · Davide Poretti" });
    expect(describeHistoryAction({ type: "move_task_kanban", data: { toKanban: 3 } }, ctx)).toMatchObject({
      lead: "Passata a",
      value: "Porte",
    });
    expect(describeHistoryAction({ type: "move_task", data: { toColumn: "Esecuzione" } }, ctx)?.value).toBe("Esecuzione");
  });

  it("rende note e aggiornamenti, ignora gli altri tipi, ordina dal più recente", () => {
    const list = buildProjectHistory(
      [
        { id: 1, type: "task_create", createdAt: "2026-01-01T08:00:00", data: { task: 9 } },
        { id: 2, type: "add_note", createdAt: "2026-03-01T08:00:00", data: { note: "Richiamare", contactType: "call" } },
        { id: 3, type: "client_update", createdAt: "2026-04-01T08:00:00" },
        { id: 4, type: "task_update", createdAt: "2026-02-01T08:00:00", data: { task: 9 } },
      ],
      ctx,
    );
    expect(list.map((e) => `${e.lead} ${e.value}`)).toEqual([
      "Chiamata: Richiamare",
      "Modifica senza dettagli ",
      "Progetto creato",
    ]);
  });
});

import { documentGeneratorHref, parseMoneyInput } from "@/components/kanbans/v2/project-sheet-v2";

describe("scheda progetto v2: valore e link Genera", () => {
  it("toglie separatori e accetta la virgola", () => {
    expect(parseMoneyInput("18'450.50")).toBe("18450.50");
    expect(parseMoneyInput("1 200,5")).toBe("1200.5");
    expect(parseMoneyInput("CHF 300")).toBe("300");
  });
  it("apre il generatore con tipo, progetto e cliente", () => {
    expect(documentGeneratorHref("santini", "CONFERMA", 214, 45)).toBe(
      "/sites/santini/documenti?genera=CONFERMA&progetto=214&cliente=45",
    );
    expect(documentGeneratorHref("santini", "OFFERTA", 214)).toBe(
      "/sites/santini/documenti?genera=OFFERTA&progetto=214",
    );
  });
});
