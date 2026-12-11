/**
 * @jest-environment node
 *
 * POST /api/documenti/anteprima: in memoria, renderer finti. L'anteprima non
 * scrive: il client di servizio finto non ha insert, update, delete, storage.
 */
jest.mock("@/utils/supabase/server", () => ({ createClient: jest.fn(), createServiceClient: jest.fn() }));
jest.mock("@/lib/site-context", () => ({
  getSiteContext: jest.fn(),
  getSiteContextFromDomain: jest.fn(async () => ({ siteId: "site-zztest" })),
}));
jest.mock("@/lib/ui-version-settings.server", () => ({ getUiV2EnabledForSite: jest.fn() }));
jest.mock("@/lib/documenti-layout-settings.server", () => ({ getDocumentiLayoutV2EnabledForSite: jest.fn() }));
jest.mock("@/lib/documenti/get-site-document-template", () => ({
  getSiteDocumentTemplateForType: jest.fn(async () => ({ mittente: { ragioneSociale: "ZZTEST SA" } })),
}));
jest.mock("@/lib/documenti/default-pdfme-template", () => ({ hasPdfmeOverlay: jest.fn(() => false) }));
jest.mock("@/lib/documenti/generate-document-pdf", () => ({
  generateDocumentPdfBytes: jest.fn(async () => ({ bytes: new Uint8Array([1]), filename: "x.pdf" })),
}));
jest.mock("@/lib/documenti/generate-pdfme-pdf", () => ({ generatePdfmeDocumentBytes: jest.fn() }));
jest.mock("@/lib/documenti/layout-v2/generate.server", () => ({
  generateLayoutV2DocumentBytes: jest.fn(async () => ({ bytes: new Uint8Array([2]), filename: "x.pdf" })),
  loadCategorie: jest.fn(async () => new Map([["12", "Porte"]])),
}));
jest.mock("@/lib/documenti/layout-v2/generate-fattura.server", () => ({ generateFatturaV2DocumentBytes: jest.fn() }));
jest.mock("@/lib/documenti/layout-v2/fatture.server", () => ({
  loadDocumentiCard: jest.fn(async () => []),
  loadFatturaCongelata: jest.fn(async () => null),
  loadRigheDocumento: jest.fn(async () => []),
}));

import { NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { getDocumentiLayoutV2EnabledForSite } from "@/lib/documenti-layout-settings.server";
import { generateLayoutV2DocumentBytes } from "@/lib/documenti/layout-v2/generate.server";
import { generateDocumentPdfBytes } from "@/lib/documenti/generate-document-pdf";
import { MESSAGGIO_SENZA_CONFERMA } from "@/lib/documenti/layout-v2/fatture";
import { POST } from "@/app/api/documenti/anteprima/route";

const documento = (tipoDocumento = "OFFERTA") => ({
  tipoDocumento,
  destinatario: { ragioneSociale: "ZZTEST SA", aca: null, via: null, cap: null, citta: null, clienteId: null, isNuovo: false },
  oggetto: "ZZTEST",
  righe: [
    {
      descrizione: "Porta ZZTEST",
      misure: null,
      unita: "Pz.",
      quantita: 1,
      prezzoUnitario: 100,
      sconto: null,
      isTrasporto: false,
      articoloId: 12,
      articoloSource: "sell_product",
      isNuovo: false,
    },
  ],
  condizioniPagamento: [],
});

async function call(body: unknown, opts: { uiV2: boolean; layoutV2?: boolean }) {
  jest.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "u" } } }) },
  } as never);
  jest.mocked(createServiceClient).mockReturnValue({} as never);
  jest.mocked(getUiV2EnabledForSite).mockResolvedValue(opts.uiV2);
  jest.mocked(getDocumentiLayoutV2EnabledForSite).mockResolvedValue(opts.layoutV2 ?? false);
  return POST(
    new NextRequest("http://localhost/api/documenti/anteprima", {
      method: "POST",
      headers: { "x-site-domain": "zztest", "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/documenti/anteprima", () => {
  beforeEach(() => jest.clearAllMocks());

  it("UI v2 spenta: 403", async () => {
    expect((await call({ documento: documento() }, { uiV2: false })).status).toBe(403);
  });

  it("impaginazione v2 accesa: renderer v2, PDF in base64 e capitoli", async () => {
    const res = await call({ documento: documento(), taskId: 7 }, { uiV2: true, layoutV2: true });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body).toEqual({ pdf: Buffer.from([2]).toString("base64"), renderer: "v2", capitoli: { "12": "Porte" } });
    const args = jest.mocked(generateLayoutV2DocumentBytes).mock.calls[0][0];
    expect(args.doc).toMatchObject({ numero: null, task_id: 7, tot_netto: 100 });
    expect(args.righe[0]).toMatchObject({ posizione: 1, totale_riga: 100, articolo_source: "sell_product" });
  });

  it("nuova offerta senza progetto: l'indirizzo dei lavori va nel PDF, con un progetto no", async () => {
    const doc = { ...documento(), indirizzoLavori: "Via Cantonale 14, 6648 Minusio" };
    await call({ documento: doc }, { uiV2: true, layoutV2: true });
    expect(jest.mocked(generateLayoutV2DocumentBytes).mock.calls[0][0].doc).toMatchObject({
      task_id: null,
      indirizzo_lavori: "Via Cantonale 14, 6648 Minusio",
    });
    await call({ documento: doc, taskId: 7 }, { uiV2: true, layoutV2: true });
    expect(jest.mocked(generateLayoutV2DocumentBytes).mock.calls[1][0].doc).toMatchObject({
      task_id: 7,
      indirizzo_lavori: null,
    });
  });

  it("impaginazione v2 spenta: renderer di oggi", async () => {
    const body = await (await call({ documento: documento() }, { uiV2: true, layoutV2: false })).json();
    expect(body.renderer).toBe("classic");
    expect(generateDocumentPdfBytes).toHaveBeenCalledWith(expect.objectContaining({ numero: null }));
  });

  it("fattura d'acconto senza conferma: 422 con il messaggio del salvataggio", async () => {
    const res = await call({ documento: documento("FATTURA_ACCONTO"), taskId: 7 }, { uiV2: true });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe(MESSAGGIO_SENZA_CONFERMA);
  });

  it("dati incompleti: 400", async () => {
    expect((await call({ documento: { tipoDocumento: "OFFERTA" } }, { uiV2: true })).status).toBe(400);
  });
});
