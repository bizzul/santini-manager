import {
  classifyClientTask,
  computeClientKpis,
  sortClientRows,
  upcomingClientDates,
} from "@/lib/ui-v2/client-sheet";

const kanbans = [
  {
    id: 1,
    title: "Offerte",
    is_offer_kanban: true,
    columns: [
      { id: 10, title: "Inviata", column_type: "normal" },
      { id: 11, title: "Vinta", column_type: "won" },
      { id: 12, title: "Persa", column_type: "lost" },
    ],
  },
  { id: 2, title: "Porte", is_production_kanban: true, columns: [{ id: 20, title: "Montaggio", column_type: "normal" }] },
  { id: 3, title: "Fatture OUT", is_invoicing_kanban: true, columns: [{ id: 30, title: "Da fare", column_type: "normal" }] },
];
const today = new Date(2026, 11, 11, 12);

describe("client sheet", () => {
  const rows = [
    { id: 1, unique_code: "26-421", kanbanId: 1, kanbanColumnId: 10, sellPrice: 42800, offer_send_date: "2026-11-27" },
    { id: 2, unique_code: "26-214", kanbanId: 2, kanbanColumnId: 20, sellPrice: "18450", termine_produzione: "2026-12-18", posa_data_inizio: "2027-01-12", posa_data_fine: "2027-01-14" },
    { id: 3, unique_code: "26-163", kanbanId: 2, kanbanColumnId: 20, sellPrice: 14000, deliveryDate: "2026-12-04" },
    { id: 4, unique_code: "26-131", kanbanId: 3, kanbanColumnId: 30, sellPrice: 12400 },
    { id: 5, unique_code: "26-288", kanbanId: 1, kanbanColumnId: 12, sellPrice: 16900, created_at: "2026-11-01" },
    { id: 6, unique_code: "25-100", kanbanId: 2, kanbanColumnId: 20, sellPrice: 1000, archived: true, created_at: "2025-01-01" },
  ].map((t) => classifyClientTask(t, kanbans, today));

  it("classifica fase, gruppo, apertura e prossimo passo", () => {
    expect(rows[0]).toMatchObject({ group: "offer", open: true, phase: "Offerte · Inviata" });
    expect(rows[0].next.label).toBe("Inviata il 27.11.2026");
    expect(rows[1].next).toMatchObject({ label: "Termine 18.12.2026", detail: "posa 12.01.2027", overdue: false });
    expect(rows[2].next).toMatchObject({ label: "Consegna 04.12.2026", detail: "in ritardo di 7 giorni", overdue: true });
    expect(rows[3].next.label).toBe("Da emettere");
    expect(rows[4]).toMatchObject({ open: false, closedReason: "lost" });
    expect(rows[5]).toMatchObject({ open: false, closedReason: "archived" });
  });

  it("ordina le aperte per prime", () => {
    expect(sortClientRows(rows).map((r) => r.task.id)).toEqual([3, 1, 2, 4, 5, 6]);
  });

  it("calcola gli indicatori", () => {
    expect(computeClientKpis(rows)).toEqual({
      openOffers: { count: 1, value: 42800 },
      openWorks: { count: 2, value: 32450, overdue: 1 },
      invoicing: { count: 1, value: 12400 },
      offers: { won: 0, lost: 1, total: 6 },
    });
  });

  it("elenca le prossime date, scadute in testa", () => {
    const dates = upcomingClientDates(rows, today);
    expect(dates.map((d) => `${d.date} ${d.kind} ${d.code}`)).toEqual([
      "2026-12-04 Consegna 26-163",
      "2026-12-18 Termine di produzione 26-214",
      "2027-01-12 Posa 26-214",
    ]);
    expect(dates[2].detail).toBe("fino al 14.01.2027");
  });

  it("funziona con una sola card", () => {
    const one = [classifyClientTask({ id: 9, kanbanId: 2, kanbanColumnId: 20 }, kanbans, today)];
    expect(computeClientKpis(one).openWorks.count).toBe(1);
    expect(upcomingClientDates(one, today)).toEqual([]);
    expect(one[0].next.label).toBe("Nessuna data");
  });
});
