import {
  buildDocumentRows,
  documentGroupOf,
  documentPeriodLabels,
  documentPeriodOf,
  documentSearchText,
  documentStatusOf,
  type DocumentListSource,
} from "@/lib/documenti/list-v2/documenti-list";
import { DOCUMENT_TYPE_IDS, UI_V2_DOCUMENT_TYPE_IDS } from "@/lib/documenti/document-types";

const base: DocumentListSource = {
  id: "zztest-1",
  tipo_documento: "OFFERTA",
  numero: "26 - 214",
  oggetto: "ZZTEST Residenza Al Lago",
  status: "final",
  task_id: 7,
  totale_chf: 19944.45,
  created_at: "2026-09-02T08:00:00Z",
  destinatario: { ragioneSociale: "ZZTEST Immobiliare SA" },
};

describe("elenco Documenti v2: regole", () => {
  it("ogni tipo ha un gruppo del filtro rapido", () => {
    expect(documentGroupOf("PREVENTIVO")).toBe("offerte");
    expect(documentGroupOf("CONFERMA")).toBe("conferme");
    expect(documentGroupOf("FATTURA_ACCONTO")).toBe("fatture");
    expect(documentGroupOf("SOLLECITO_PAGAMENTO")).toBe("lettere");
    for (const id of [...DOCUMENT_TYPE_IDS, ...UI_V2_DOCUMENT_TYPE_IDS]) {
      expect(["offerte", "conferme", "fatture", "lettere"]).toContain(documentGroupOf(id));
    }
  });

  it("stato: valori di documenti.status", () => {
    expect(documentStatusOf("draft")).toBe("draft");
    expect(documentStatusOf("cancelled")).toBe("cancelled");
    expect(documentStatusOf("final")).toBe("final");
  });

  it("periodo esclusivo: questo mese, altri mesi dell'anno, anni precedenti", () => {
    const today = new Date("2026-12-11T10:00:00Z");
    expect(documentPeriodOf("2026-12-01T09:00:00Z", today)).toBe("month");
    expect(documentPeriodOf("2026-02-01T09:00:00Z", today)).toBe("year");
    expect(documentPeriodOf("2025-12-31T09:00:00Z", today)).toBe("older");
    expect(documentPeriodLabels(today)).toEqual({
      month: "Questo mese",
      year: "Altri mesi del 2026",
      older: "2025 e prima",
    });
  });

  it("righe: data gg.mm.aaaa, importo con apostrofo, progetto collegato", () => {
    const [row] = buildDocumentRows([base], { 7: { id: 7, code: "26-214", statusText: "Offerte · Inviata" } });
    expect(row).toMatchObject({
      typeLabel: "Offerta",
      group: "offerte",
      numberText: "26 - 214",
      dateText: "02.09.2026",
      clientName: "ZZTEST Immobiliare SA",
      totalText: "19'944.45",
      totalMissing: null,
      statusLabel: "Definitivo",
      project: { id: 7, code: "26-214", statusText: "Offerte · Inviata" },
    });
    expect(documentSearchText(row)).toContain("26-214");
  });

  it("valori mancanti scritti in chiaro", () => {
    const rows = buildDocumentRows(
      [
        { ...base, numero: null, status: "draft", totale_chf: null, task_id: null, destinatario: null },
        { ...base, tipo_documento: "LETTERA_UFFICIALE", totale_chf: null, task_id: 99 },
      ],
      {},
    );
    expect(rows[0]).toMatchObject({
      numberText: "Senza numero",
      clientName: "Destinatario non indicato",
      totalText: null,
      totalMissing: "Da quotare",
      statusLabel: "Bozza",
      project: null,
    });
    // Progetto non letto (altro spazio o eliminato): resta il collegamento all'id.
    expect(rows[1]).toMatchObject({ totalMissing: "Nessun importo", project: { id: 99, code: null } });
  });
});
