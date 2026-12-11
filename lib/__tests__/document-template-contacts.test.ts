import { mergeDocumentTemplate, optionalMittenteContacts } from "@/lib/documenti/template-types";
import { resolveSiteDocumentTemplate } from "@/lib/documenti/resolve-site-document-template";

describe("telefono, email e sito del mittente (facoltativi)", () => {
  it("senza le chiavi il template resta identico", () => {
    const merged = mergeDocumentTemplate({
      mittente: { ragioneSociale: "ZZTEST SA", via: "Via 1", cap: "6500", citta: "Bellinzona", iva: "CHE-0" },
    });
    expect(Object.keys(merged.mittente).sort()).toEqual(["cap", "citta", "iva", "ragioneSociale", "via"]);
  });

  it("legge le chiavi esatte telefono, email, sito", () => {
    const merged = mergeDocumentTemplate({
      mittente: { telefono: " +41 91 000 00 00 ", email: "zztest@example.ch", sito: "www.zztest.ch" },
    });
    expect(merged.mittente).toMatchObject({
      telefono: "+41 91 000 00 00",
      email: "zztest@example.ch",
      sito: "www.zztest.ch",
    });
  });

  it("valori vuoti o non testo: la chiave non c'è", () => {
    expect(optionalMittenteContacts({ telefono: "  ", email: "", sito: 5 as never })).toEqual({});
    expect(optionalMittenteContacts(undefined)).toEqual({});
  });

  it("arrivano fino al template risolto dello spazio", () => {
    const t = resolveSiteDocumentTemplate({
      name: "ZZTEST SA",
      document_template_config: { mittente: { sito: "www.zztest.ch" } },
    });
    expect(t.mittente.sito).toBe("www.zztest.ch");
    expect(t.mittente.telefono).toBeUndefined();
  });
});
