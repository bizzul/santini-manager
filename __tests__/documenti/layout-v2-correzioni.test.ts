/**
 * @jest-environment node
 *
 * Correzioni L2-2 dell'11.12.2026: codice articolo su una riga, titolo solo
 * tipo e numero, blocco finale «Date, pagamento e condizioni» anche nell'offerta.
 */
import { PDFDocument, StandardFonts } from "@pdfme/pdf-lib";
import { fitOneLine } from "@/lib/documenti/layout-v2/canvas";
import { buildLayoutV2Input, conditionsBlock, documentTitle } from "@/lib/documenti/layout-v2";
import { ZZTEST_TEMPLATE, zztestDoc } from "../fixtures/layout-v2-zztest";

describe("correzioni L2-2", () => {
  it("codice articolo: mai a capo; se non ci sta, «…» a 7 pt", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const w = 21 * (72 / 25.4);
    expect(fitOneLine("POR-0012-LEG", font, 7, 7, w)).toEqual({ text: "POR-0012-LEG", size: 7 });
    const long = fitOneLine("POR-0012-LEG-1234567", font, 7, 7, w);
    expect(long.size).toBe(7);
    expect(long.text.endsWith("…")).toBe(true);
    expect(long.text).not.toContain("\n");
    expect(font.widthOfTextAtSize(long.text, 7)).toBeLessThanOrEqual(w);
    // Con un minimo più basso il corpo scende prima di troncare.
    expect(fitOneLine("POR-0012-LEG-12", font, 7, 6, w).text).toBe("POR-0012-LEG-12");
  });

  it("titolo: solo tipo e numero; l'oggetto resta nei dati del documento", () => {
    expect(documentTitle({ tipo: "CONFERMA", numero: "26 - 231" })).toBe("Conferma d'ordine 26 - 231");
    expect(documentTitle({ tipo: "OFFERTA", numero: null })).toBe("Offerta");
  });

  it("offerta e conferma: «Date, pagamento e condizioni»", () => {
    for (const tipo of ["OFFERTA", "CONFERMA"] as const) {
      const input = buildLayoutV2Input({ doc: zztestDoc(tipo), righe: [], template: ZZTEST_TEMPLATE });
      expect(conditionsBlock(input)?.title).toBe("Date, pagamento e condizioni");
    }
  });
});
