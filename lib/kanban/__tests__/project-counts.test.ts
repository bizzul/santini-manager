import {
  tallyProjectsByKanbanId,
  withProjectCounts,
} from "../project-counts";

describe("tallyProjectsByKanbanId", () => {
  it("counts non-archived rows per kanban", () => {
    const counts = tallyProjectsByKanbanId([
      { kanbanId: 1 },
      { kanbanId: 1 },
      { kanbanId: "1" },
      { kanbanId: 2 },
      { kanbanId: null },
      { kanbanId: "" },
      null,
    ]);

    expect(counts.get("1")).toBe(3);
    expect(counts.get("2")).toBe(1);
    expect(counts.size).toBe(2);
  });
});

describe("withProjectCounts", () => {
  it("attaches a zero when the board has no tasks", () => {
    const counts = tallyProjectsByKanbanId([{ kanbanId: 7 }]);

    expect(
      withProjectCounts(
        [
          { id: 7, title: "AVOR" },
          { id: 8, title: "Offerte" },
          { title: "Orphan" },
        ],
        counts,
      ),
    ).toEqual([
      { id: 7, title: "AVOR", projectCount: 1 },
      { id: 8, title: "Offerte", projectCount: 0 },
      { title: "Orphan", projectCount: 0 },
    ]);
  });
});

import { tallyOpenAndLateByKanban, withOpenCounts } from "../project-counts";
import { isKanbanCardLate } from "@/lib/kanban-card-date";

describe("isKanbanCardLate", () => {
  const today = new Date(2026, 11, 11);
  it("in ritardo solo se la data è passata", () => {
    expect(isKanbanCardLate("2026-12-10", null, today)).toBe(true);
    expect(isKanbanCardLate("2026-12-11", null, today)).toBe(false);
    expect(isKanbanCardLate("2026-12-12T00:00:00", null, today)).toBe(false);
    expect(isKanbanCardLate(null, null, today)).toBe(false);
  });
  it("la colonna SPEDITO non è mai in ritardo (come la card)", () => {
    expect(isKanbanCardLate("2026-11-01", "SPEDITO", today)).toBe(false);
  });
});

describe("tallyOpenAndLateByKanban", () => {
  const today = new Date(2026, 11, 11);
  const kanbans = [
    {
      id: 1,
      is_production_kanban: true,
      identifier: "PRODUZIONE",
      title: "Produzione",
      columns: [
        { id: 10, column_type: "production", identifier: "LAV" },
        { id: 11, column_type: "won", identifier: "FINE" },
      ],
    },
    {
      id: 2,
      is_production_kanban: false,
      title: "Offerte",
      columns: [
        { id: 20, column_type: "normal" },
        { id: 21, column_type: "lost" },
      ],
    },
  ];

  it("conta le aperte fuori da won/lost e il ritardo solo in produzione", () => {
    const counts = tallyOpenAndLateByKanban(
      [
        { kanbanId: 1, kanbanColumnId: 10, termine_produzione: "2026-12-01" },
        { kanbanId: 1, kanbanColumnId: 10, termine_produzione: "2026-12-20" },
        { kanbanId: 1, kanbanColumnId: 11, termine_produzione: "2026-12-01" },
        { kanbanId: 2, kanbanColumnId: 20, deliveryDate: "2026-01-01" },
        { kanbanId: 2, kanbanColumnId: 21 },
        { kanbanId: null },
      ],
      kanbans,
      today,
    );
    expect(counts.get("1")).toEqual({ open: 2, late: 1 });
    expect(counts.get("2")).toEqual({ open: 1, late: 0 });
    const boards = withOpenCounts([{ id: 1 }, { id: 3 }], counts);
    expect(boards).toEqual([
      { id: 1, openCount: 2, lateCount: 1 },
      { id: 3, openCount: 0, lateCount: 0 },
    ]);
  });
});
