/**
 * @jest-environment node
 *
 * Punto C18: PATCH /api/kanban/tasks/[id] con UI v2 registra in "Action"
 * (task_update, come oggi) le modifiche in `data.changes`. Senza UI v2 nessuna
 * riga in più. Database finto in memoria (nulla si scrive davvero).
 */
jest.mock("@/utils/supabase/server", () => ({ createClient: jest.fn() }));
jest.mock("@/lib/fetchers", () => ({ getSiteData: jest.fn() }));
jest.mock("@/lib/ui-version-settings.server", () => ({ getUiV2EnabledForSite: jest.fn() }));

import { NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { PATCH } from "@/app/api/kanban/tasks/[id]/route";

const TASK = { id: 5, site_id: "site-zztest", kanbanColumnId: 10, sellPrice: 18450, posa_data_inizio: null, sent_date: null };

function fakeDb() {
  const inserts: Array<{ table: string; row: unknown }> = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "user-zztest" } } }) },
    from(table: string) {
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq", "update"]) chain[m] = () => chain;
      chain.single = async () => ({
        data: table === "KanbanColumn" ? { identifier: "ESECUZIONE", title: "Esecuzione" } : TASK,
        error: null,
      });
      chain.insert = async (row: unknown) => {
        inserts.push({ table, row });
        return { error: null };
      };
      return chain;
    },
  };
  return { db, inserts };
}

async function patch(body: unknown) {
  return PATCH(
    new NextRequest("http://localhost/api/kanban/tasks/5", {
      method: "PATCH",
      headers: { "x-site-id": "site-zztest", "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "5" }) },
  );
}

describe("PATCH progetto: storico", () => {
  it("UI v2: una riga task_update con le modifiche", async () => {
    const { db, inserts } = fakeDb();
    jest.mocked(createClient).mockResolvedValue(db as never);
    jest.mocked(getUiV2EnabledForSite).mockResolvedValue(true);
    const res = await patch({ kanbanColumnId: 11, sellPrice: 21000, posa_data_inizio: "2027-04-02" });
    expect(res.status).toBe(200);
    expect(inserts).toEqual([
      {
        table: "Action",
        row: {
          type: "task_update",
          data: {
            task: 5,
            changes: [
              { campo: "colonna", a: "Esecuzione" },
              { campo: "posa_data_inizio", da: null, a: "2027-04-02" },
              { campo: "sellPrice", da: 18450, a: 21000 },
            ],
          },
          user_id: "user-zztest",
          site_id: "site-zztest",
        },
      },
    ]);
  });

  it("UI v2: nessuna modifica reale, nessuna riga", async () => {
    const { db, inserts } = fakeDb();
    jest.mocked(createClient).mockResolvedValue(db as never);
    jest.mocked(getUiV2EnabledForSite).mockResolvedValue(true);
    await patch({ sellPrice: 18450 });
    expect(inserts).toEqual([]);
  });

  it("senza UI v2: come oggi, nessuna riga", async () => {
    const { db, inserts } = fakeDb();
    jest.mocked(createClient).mockResolvedValue(db as never);
    jest.mocked(getUiV2EnabledForSite).mockResolvedValue(false);
    await patch({ kanbanColumnId: 11, sellPrice: 21000 });
    expect(inserts).toEqual([]);
  });
});
