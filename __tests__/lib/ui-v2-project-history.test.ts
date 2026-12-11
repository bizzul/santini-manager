/**
 * Punto C18: ogni evento dello storico dice in una frase cosa è cambiato.
 * Mai «Progetto aggiornato» senza dettaglio; le modifiche vecchie, senza
 * dettagli registrati, dicono «Modifica senza dettagli». Dati ZZTEST.
 */
import { buildProjectHistory, describeTaskChange, taskChanges } from "@/lib/ui-v2/project-history";

const ctx = {
  kanbans: [{ id: 3, title: "5. Posa", columns: [] }],
  collaborators: [{ id: "u-7", name: "Mauro Rossi" }],
};
const frase = (c: Parameters<typeof describeTaskChange>[0]) => {
  const f = describeTaskChange(c, ctx);
  return `${f.lead} ${f.value}`.trim();
};

describe("taskChanges", () => {
  const prima = {
    kanbanColumnId: 10,
    posa_data_inizio: "2027-03-30",
    sellPrice: 18450,
    posa_collaborator_ids: ["u-1"],
    typed_comments: { produzione: "ZZTEST", posa: "", fatturazione: "" },
  };

  it("solo i campi davvero cambiati, con le frasi attese", () => {
    const changes = taskChanges(
      prima,
      {
        kanbanColumnId: 11,
        posa_data_inizio: "2027-04-02",
        sellPrice: 21000,
        posa_collaborator_ids: ["u-1", "u-7"],
        typed_comments: { produzione: "ZZTEST", posa: "Arrivare alle 7", fatturazione: "" },
        updated_at: "2026-12-11T10:00:00Z",
      },
      { colonna: "Esecuzione" },
    );
    expect(changes.map(frase)).toEqual([
      "Spostata in Esecuzione",
      "Data di posa: 02.04.2027",
      "Valore: CHF 21'000.00",
      "Collaboratore aggiunto: Mauro Rossi",
      "Commento aggiornato: Posa",
    ]);
  });

  it("nessuna modifica se i valori sono gli stessi (date con ora, numeri come testo)", () => {
    expect(
      taskChanges(prima, { posa_data_inizio: "2027-03-30T00:00:00", sellPrice: "18450", posa_collaborator_ids: ["u-1"] }),
    ).toEqual([]);
  });

  it("collaboratore tolto e data tolta", () => {
    const changes = taskChanges(prima, { posa_collaborator_ids: [], posa_data_inizio: null });
    expect(changes.map(frase)).toEqual(["Data di posa: tolta", "Collaboratore tolto: collaboratore non più in elenco"]);
  });
});

describe("buildProjectHistory", () => {
  it("una voce per modifica; le vecchie senza dettagli lo dicono", () => {
    const entries = buildProjectHistory(
      [
        { id: 1, type: "task_update", createdAt: "2026-12-10T08:00:00", data: { task: 5 } },
        {
          id: 2,
          type: "task_update",
          createdAt: "2026-12-11T08:00:00",
          data: { task: 5, changes: [{ campo: "colonna", a: "Esecuzione" }, { campo: "sellPrice", a: 21000 }] },
        },
        { id: 3, type: "task_update", createdAt: "2026-12-09T08:00:00", data: { task: 5, action: "bulk_unarchive" } },
      ],
      ctx,
    );
    expect(entries.map((e) => `${e.lead} ${e.value}`.trim())).toEqual([
      "Spostata in Esecuzione",
      "Valore: CHF 21'000.00",
      "Modifica senza dettagli",
      "Ripristinata dall'archivio",
    ]);
    expect(entries.some((e) => /aggiornato$/.test(`${e.lead} ${e.value}`) && e.lead === "Progetto")).toBe(false);
  });
});
