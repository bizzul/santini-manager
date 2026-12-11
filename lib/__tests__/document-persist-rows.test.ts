import { prepareDocumentoForPersist } from "@/lib/documenti/document-persist-rows";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";

const DOC = {
  tipoDocumento: "OFFERTA",
  destinatario: {
    ragioneSociale: "ZZTEST SA",
    aca: "Arch. ZZTEST",
    via: "Via Prova 1",
    cap: "6500",
    citta: "Bellinzona",
    clienteId: 3,
    isNuovo: false,
  },
  oggetto: "ZZTEST",
  righe: [
    {
      descrizione: "Porta ZZTEST",
      misure: null,
      unita: "Pz.",
      quantita: 2,
      prezzoUnitario: 1000,
      sconto: 10,
      isTrasporto: false,
      articoloId: 12,
      articoloSource: "sell_product",
      isNuovo: false,
      configurazione: { sellProductId: 12, larghezzaMm: 900 },
    },
  ],
  condizioniPagamento: [],
} as unknown as DocumentoArricchito;

describe("prepareDocumentoForPersist", () => {
  it("righe e totali come li registra saveDocumento", () => {
    const out = prepareDocumentoForPersist(DOC);
    expect(out.isCommercial).toBe(true);
    expect(out.righeRows).toEqual([
      expect.objectContaining({
        posizione: 1,
        descrizione: "Porta ZZTEST",
        quantita: 2,
        prezzo_unitario: 1000,
        sconto: 10,
        totale_riga: 1800,
        articolo_id: "12",
        articolo_source: "sell_product",
        configurazione: { sellProductId: 12, larghezzaMm: 900 },
      }),
    ]);
    expect(out.totali).toEqual({ totNetto: 1800, iva: 145.8, totaleCHF: 1945.8 });
  });

  it("destinatario: le chiavi di oggi; riferimento e ordine solo se compilati", () => {
    expect(Object.keys(prepareDocumentoForPersist(DOC).destinatario).sort()).toEqual(
      ["aca", "cap", "citta", "email", "fornitoreId", "ragioneSociale", "via"],
    );
    const withRef = prepareDocumentoForPersist({
      ...DOC,
      destinatario: { ...DOC.destinatario, riferimento: " Arch. M. Prova ", ordine: "" },
    });
    expect(withRef.destinatario).toMatchObject({ riferimento: "Arch. M. Prova" });
    expect(withRef.destinatario).not.toHaveProperty("ordine");
  });

  it("lettera: nessuna riga registrata", () => {
    expect(prepareDocumentoForPersist({ ...DOC, tipoDocumento: "LETTERA_UFFICIALE" }).righeRows).toEqual([]);
  });
});
