import { mergeDocumentTemplate, optionalTestiDocumenti } from "@/lib/documenti/template-types";
import { resolveSiteDocumentTemplateForType } from "@/lib/documenti/resolve-site-document-template";

describe("testi dei documenti personalizzati per spazio (facoltativi)", () => {
  it("senza testiDocumenti il template resta identico (nessuna chiave)", () => {
    const merged = mergeDocumentTemplate({ mittente: { ragioneSociale: "ZZTEST SA" } });
    expect("testiDocumenti" in merged).toBe(false);
    expect(optionalTestiDocumenti(undefined)).toEqual({});
    expect(optionalTestiDocumenti({ saluti: "  ", OFFERTA: { apertura: "" } })).toEqual({});
  });

  it("tiene solo i testi compilati, senza spazi ai lati", () => {
    expect(
      optionalTestiDocumenti({
        saluti: " Cordiali saluti ",
        OFFERTA: { apertura: " Testo ZZTEST ", accettazione: "", altro: "x" },
        CONFERMA: { notaAccettazione: "Firmare entro 5 giorni." },
        FATTURA: { apertura: "ignorato" },
      }),
    ).toEqual({
      testiDocumenti: {
        saluti: "Cordiali saluti",
        OFFERTA: { apertura: "Testo ZZTEST" },
        CONFERMA: { notaAccettazione: "Firmare entro 5 giorni." },
      },
    });
  });

  it("arriva nel template risolto dello spazio", () => {
    const t = resolveSiteDocumentTemplateForType(
      { name: "ZZTEST SA", document_template_config: { testiDocumenti: { saluti: "Distinti saluti" } } },
      "CONFERMA",
    );
    expect(t.testiDocumenti).toEqual({ saluti: "Distinti saluti" });
  });
});
