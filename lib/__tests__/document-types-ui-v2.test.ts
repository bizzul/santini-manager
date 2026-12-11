import {
  ALL_DOCUMENT_TYPE_IDS,
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_IDS,
  getDocumentTypeConfig,
  getDocumentTypeLabel,
  getVisibleDocumentTypes,
  isCommercialType,
  isUiV2DocumentType,
  templateDocumentTypeOf,
} from "@/lib/documenti/document-types";
import { TipoDocumentoEnum } from "@/validation/documenti/extracted-document";

describe("tipi documento di UI v2 (fattura d'acconto e finale)", () => {
  it("UI v2 spenta: elenco identico a oggi", () => {
    expect(getVisibleDocumentTypes({ uiV2: false })).toBe(DOCUMENT_TYPES);
    expect(DOCUMENT_TYPES).toHaveLength(8);
    expect(DOCUMENT_TYPE_IDS).not.toContain("FATTURA_ACCONTO");
  });

  it("UI v2 accesa: in più fattura d'acconto e fattura finale, in fondo", () => {
    const ids = getVisibleDocumentTypes({ uiV2: true }).map((t) => t.id);
    expect(ids).toEqual([...DOCUMENT_TYPE_IDS, "FATTURA_ACCONTO", "FATTURA_FINALE"]);
  });

  it("finestra della carta intestata: mai i tipi nuovi", () => {
    expect(getVisibleDocumentTypes({ uiV2: true, letterhead: true })).toBe(DOCUMENT_TYPES);
  });

  it("configurazione, etichette e template", () => {
    expect(getDocumentTypeLabel("FATTURA_ACCONTO")).toBe("Fattura d'acconto");
    expect(getDocumentTypeLabel("FATTURA_FINALE")).toBe("Fattura finale");
    expect(isCommercialType("FATTURA_FINALE")).toBe(true);
    expect(getDocumentTypeConfig("FATTURA_ACCONTO")?.showDiscount).toBe(false);
    expect(isUiV2DocumentType("FATTURA_ACCONTO")).toBe(true);
    expect(isUiV2DocumentType("FATTURA")).toBe(false);
    expect(templateDocumentTypeOf("FATTURA_FINALE")).toBe("FATTURA");
    expect(templateDocumentTypeOf("OFFERTA")).toBe("OFFERTA");
  });

  it("validazione: accetta i tipi nuovi (il salvataggio li ammette solo con UI v2)", () => {
    expect(ALL_DOCUMENT_TYPE_IDS).toHaveLength(10);
    expect(TipoDocumentoEnum.safeParse("FATTURA_ACCONTO").success).toBe(true);
    expect(TipoDocumentoEnum.safeParse("FATTURA_XYZ").success).toBe(false);
  });
});
