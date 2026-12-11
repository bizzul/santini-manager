/**
 * L2-7: incassi dei documenti, funzioni pure (dati ZZTEST in memoria; la
 * tabella `documenti_incassi` non è applicata e nessun codice la legge).
 */
import {
  incassiValidi,
  pagamentiDaIncassi,
  riepilogoIncassi,
  type IncassoRow,
} from "@/lib/documenti/incassi";
import { ACCONTO_DOCUMENT_TYPE, computeProjectProgress } from "@/lib/ui-v2/project-progress";

const riga = (over: Partial<IncassoRow> = {}): IncassoRow => ({
  id: "inc-1",
  site_id: "site-zztest",
  documento_id: "acc-1",
  task_id: 7,
  data_incasso: "2026-10-15",
  importo: 3000,
  note: null,
  deleted_at: null,
  ...over,
});

describe("incassi dei documenti", () => {
  it("contano solo gli incassi non annullati, con data e importo positivo", () => {
    const righe = [
      riga(),
      riga({ id: "annullato", deleted_at: "2026-10-16T08:00:00Z" }),
      riga({ id: "senza-data", data_incasso: null }),
      riga({ id: "zero", importo: 0 }),
      riga({ id: "stringa", importo: "2983.34" }),
      riga({ id: "non-numero", importo: "abc" }),
    ];
    expect(incassiValidi(righe).map((r) => r.id)).toEqual(["inc-1", "stringa"]);
  });

  it("righe → payments: il passo «Acconto» diventa fatto", () => {
    const kanbans = [{ id: 3, columns: [{ id: 30, position: 1 }] }];
    const documents = [
      { id: "acc-1", tipo_documento: ACCONTO_DOCUMENT_TYPE, status: "final", created_at: "2026-10-01T09:00:00Z" },
    ];
    const acconto = (righe: IncassoRow[]) =>
      computeProjectProgress({
        task: { kanbanId: 3, kanbanColumnId: 30 },
        kanbans: kanbans as never,
        documents,
        payments: pagamentiDaIncassi(righe),
        today: new Date("2026-12-11T12:00:00Z"),
      }).find((s) => s.id === "acconto");

    expect(pagamentiDaIncassi([riga({ data_incasso: "2026-10-15T00:00:00+00:00" })])).toEqual([
      { documento_id: "acc-1", data_incasso: "2026-10-15" },
    ]);
    expect(acconto([])).toMatchObject({ status: "current" });
    expect(acconto([riga()])).toMatchObject({ status: "done", detail: "Incassato 15.10.2026" });
    // Un incasso annullato non chiude il passo.
    expect(acconto([riga({ deleted_at: "2026-10-16T08:00:00Z" })])).toMatchObject({ status: "current" });
  });

  it("riepilogo al centesimo: da incassare, parziale, incassato", () => {
    const doc = { id: "acc-1", totale_chf: "5983.34" };
    expect(riepilogoIncassi(doc, [])).toEqual({ incassato: 0, residuo: 5983.34, stato: "da_incassare", ultimoIncasso: null });
    expect(riepilogoIncassi(doc, [riga()])).toMatchObject({ incassato: 3000, residuo: 2983.34, stato: "parziale" });
    expect(
      riepilogoIncassi(doc, [
        riga(),
        riga({ id: "inc-2", importo: "2983.34", data_incasso: "2026-11-02" }),
        riga({ id: "altro-doc", documento_id: "acc-2", importo: 999 }),
      ]),
    ).toEqual({ incassato: 5983.34, residuo: 0, stato: "incassato", ultimoIncasso: "2026-11-02" });
    // Al centesimo: 0.1 + 0.2 salda 0.30 senza residui di virgola mobile.
    expect(riepilogoIncassi({ id: "acc-1", totale_chf: 0.3 }, [riga({ importo: 0.1 }), riga({ id: "b", importo: 0.2 })]))
      .toMatchObject({ incassato: 0.3, residuo: 0, stato: "incassato" });
    // Pagato in più: residuo zero, non negativo.
    expect(riepilogoIncassi({ id: "acc-1", totale_chf: 100 }, [riga({ importo: 120 })])).toMatchObject({
      residuo: 0,
      stato: "incassato",
    });
  });
});
