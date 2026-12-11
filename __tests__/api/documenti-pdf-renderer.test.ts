/**
 * @jest-environment node
 *
 * Non regressione della rotta GET /api/documenti/[id]/pdf: con il flag
 * documenti_layout_v2_enabled spento il PDF passa dai renderer di oggi,
 * con gli stessi argomenti; il renderer v2 entra solo a flag acceso e solo
 * per offerta e conferma. Tutto in memoria (client Supabase finto).
 */
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/utils/supabase/server", () => ({ createClient: jest.fn(), createServiceClient: jest.fn() }));
jest.mock("@/lib/ui-version-settings.server", () => ({ getUiV2EnabledForSite: jest.fn(async () => false) }));
jest.mock("@/lib/site-context", () => ({
  getSiteContext: jest.fn(),
  getSiteContextFromDomain: jest.fn(async () => ({ siteId: "site-zztest" })),
}));
jest.mock("@/lib/documenti/get-site-document-template", () => ({ getSiteDocumentTemplateForType: jest.fn() }));
jest.mock("@/lib/documenti/generate-document-pdf", () => ({
  generateDocumentPdfBytes: jest.fn(async () => ({ bytes: new Uint8Array([1]), filename: "classic.pdf" })),
}));
jest.mock("@/lib/documenti/generate-pdfme-pdf", () => ({
  generatePdfmeDocumentBytes: jest.fn(async () => ({ bytes: new Uint8Array([2]), filename: "pdfme.pdf" })),
}));
jest.mock("@/lib/documenti/default-pdfme-template", () => ({ hasPdfmeOverlay: jest.fn() }));
jest.mock("@/lib/documenti/save-pdf-to-project-documents", () => ({ savePdfToProjectDocuments: jest.fn() }));
jest.mock("@/lib/documenti/save-document", () => ({ updateDocumentPdfPaths: jest.fn() }));
jest.mock("@/lib/fatture-qr/settings.server", () => ({ isFattureQrEnabledForSite: jest.fn(async () => false) }));
jest.mock("@/lib/documenti/layout-v2/generate.server", () => ({
  generateLayoutV2DocumentBytes: jest.fn(async () => ({ bytes: new Uint8Array([3]), filename: "v2.pdf" })),
}));
jest.mock("@/lib/documenti-layout-settings.server", () => ({ getDocumentiLayoutV2EnabledForSite: jest.fn() }));
jest.mock("@/lib/documenti/layout-v2/generate-fattura.server", () => ({
  generateFatturaV2DocumentBytes: jest.fn(async () => ({
    bytes: new Uint8Array([4]),
    filename: "fattura-v2.pdf",
    qrBillStatus: "added",
  })),
}));

import { NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteDocumentTemplateForType } from "@/lib/documenti/get-site-document-template";
import { generateDocumentPdfBytes } from "@/lib/documenti/generate-document-pdf";
import { generatePdfmeDocumentBytes } from "@/lib/documenti/generate-pdfme-pdf";
import { hasPdfmeOverlay } from "@/lib/documenti/default-pdfme-template";
import { generateLayoutV2DocumentBytes } from "@/lib/documenti/layout-v2/generate.server";
import { getDocumentiLayoutV2EnabledForSite } from "@/lib/documenti-layout-settings.server";
import { chooseDocumentRenderer } from "@/lib/documenti/layout-v2/choose-renderer";
import { GET } from "@/app/api/documenti/[id]/pdf/route";
import { generateFatturaV2DocumentBytes } from "@/lib/documenti/layout-v2/generate-fattura.server";
import { FatturaV2Error, MESSAGGIO_SENZA_CONFERMA } from "@/lib/documenti/layout-v2/fatture";

function fakeServiceClient(tipo: string) {
  const doc = {
    id: "doc-zztest",
    site_id: "site-zztest",
    tipo_documento: tipo,
    numero: "26 - 001",
    created_at: "2026-09-02T09:00:00Z",
    oggetto: "ZZTEST",
    destinatario: { ragioneSociale: "ZZTEST SA" },
    cliente_id: null,
    task_id: null,
    condizioni_pagamento: [],
    tot_netto: 100,
    iva: 8.1,
    totale_chf: 108.1,
    allegati: [],
  };
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "neq", "lte", "limit", "in"]) chain[m] = () => chain;
  chain.single = async () => ({ data: doc, error: null });
  chain.maybeSingle = async () => ({ data: null, error: null });
  chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
  return {
    from: () => chain,
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        getPublicUrl: () => ({ data: { publicUrl: "https://example.invalid/x.pdf" } }),
      }),
    },
  };
}

async function callRoute(tipo: string, opts: { flag: boolean; overlay: boolean }) {
  jest.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "user-zztest" } } }) },
  } as never);
  jest.mocked(createServiceClient).mockReturnValue(fakeServiceClient(tipo) as never);
  jest.mocked(getSiteDocumentTemplateForType).mockResolvedValue({ mittente: {}, banca: {} } as never);
  jest.mocked(hasPdfmeOverlay).mockReturnValue(opts.overlay);
  jest.mocked(getDocumentiLayoutV2EnabledForSite).mockResolvedValue(opts.flag);
  const req = new NextRequest("http://localhost/api/documenti/doc-zztest/pdf", {
    headers: { "x-site-domain": "zztest" },
  });
  return GET(req, { params: Promise.resolve({ id: "doc-zztest" }) });
}

describe("rotta PDF: scelta del renderer", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(["OFFERTA", "CONFERMA", "FATTURA", "PREVENTIVO", "LETTERA_UFFICIALE"])(
    "flag spento, %s senza carta intestata: renderer classico di oggi",
    async (tipo) => {
      const res = await callRoute(tipo, { flag: false, overlay: false });
      expect(res.status).toBe(200);
      expect(generateDocumentPdfBytes).toHaveBeenCalledTimes(1);
      expect(jest.mocked(generateDocumentPdfBytes).mock.calls[0][0]).toMatchObject({
        numero: "26 - 001",
        createdAt: "2026-09-02T09:00:00Z",
      });
      expect(generatePdfmeDocumentBytes).not.toHaveBeenCalled();
      expect(generateLayoutV2DocumentBytes).not.toHaveBeenCalled();
    },
  );

  it("flag spento con carta intestata: pdfme come oggi", async () => {
    await callRoute("OFFERTA", { flag: false, overlay: true });
    expect(generatePdfmeDocumentBytes).toHaveBeenCalledTimes(1);
    expect(generateLayoutV2DocumentBytes).not.toHaveBeenCalled();
  });

  it("flag acceso: v2 per offerta e conferma, anche con carta intestata", async () => {
    for (const tipo of ["OFFERTA", "CONFERMA"]) {
      jest.clearAllMocks();
      const res = await callRoute(tipo, { flag: true, overlay: true });
      expect(res.status).toBe(200);
      expect(generateLayoutV2DocumentBytes).toHaveBeenCalledTimes(1);
      expect(generatePdfmeDocumentBytes).not.toHaveBeenCalled();
      expect(generateDocumentPdfBytes).not.toHaveBeenCalled();
    }
  });

  it("flag acceso, tipo senza impaginazione v2: renderer di oggi, flag non letto", async () => {
    await callRoute("FATTURA", { flag: true, overlay: false });
    expect(generateDocumentPdfBytes).toHaveBeenCalledTimes(1);
    expect(generateLayoutV2DocumentBytes).not.toHaveBeenCalled();
    expect(getDocumentiLayoutV2EnabledForSite).not.toHaveBeenCalled();
  });
});

describe("rotta PDF: fatture di UI v2", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(["FATTURA_ACCONTO", "FATTURA_FINALE"])("%s: renderer delle fatture v2, anche a flag spento", async (tipo) => {
    const res = await callRoute(tipo, { flag: false, overlay: true });
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Fdm-Qr-Bill")).toBe("added");
    expect(generateFatturaV2DocumentBytes).toHaveBeenCalledTimes(1);
    expect(generateDocumentPdfBytes).not.toHaveBeenCalled();
    expect(generatePdfmeDocumentBytes).not.toHaveBeenCalled();
    expect(generateLayoutV2DocumentBytes).not.toHaveBeenCalled();
  });

  it("senza conferma definitiva: 422 con messaggio chiaro, nessun PDF", async () => {
    jest.mocked(generateFatturaV2DocumentBytes).mockRejectedValueOnce(new FatturaV2Error(MESSAGGIO_SENZA_CONFERMA));
    const res = await callRoute("FATTURA_ACCONTO", { flag: true, overlay: false });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: MESSAGGIO_SENZA_CONFERMA });
  });
});

describe("chooseDocumentRenderer", () => {
  it("flag spento: sempre la scelta di oggi", () => {
    for (const tipo of ["OFFERTA", "CONFERMA", "FATTURA", "LETTERA_UFFICIALE"]) {
      expect(chooseDocumentRenderer({ layoutV2Enabled: false, tipoDocumento: tipo, hasPdfmeOverlay: true })).toBe("pdfme");
      expect(chooseDocumentRenderer({ layoutV2Enabled: false, tipoDocumento: tipo, hasPdfmeOverlay: false })).toBe("classic");
    }
  });
  it("flag acceso: v2 solo per offerta e conferma", () => {
    expect(chooseDocumentRenderer({ layoutV2Enabled: true, tipoDocumento: "OFFERTA", hasPdfmeOverlay: true })).toBe("v2");
    expect(chooseDocumentRenderer({ layoutV2Enabled: true, tipoDocumento: "CONFERMA", hasPdfmeOverlay: false })).toBe("v2");
    expect(chooseDocumentRenderer({ layoutV2Enabled: true, tipoDocumento: "FATTURA", hasPdfmeOverlay: true })).toBe("pdfme");
  });
  it("fatture di UI v2: sempre il renderer delle fatture v2", () => {
    for (const tipo of ["FATTURA_ACCONTO", "FATTURA_FINALE"]) {
      for (const layoutV2Enabled of [true, false]) {
        expect(chooseDocumentRenderer({ layoutV2Enabled, tipoDocumento: tipo, hasPdfmeOverlay: true })).toBe("v2-fattura");
      }
    }
  });
});

describe("rotta PDF: ?anteprima=1 non scrive nulla", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(["OFFERTA", "FATTURA", "FATTURA_ACCONTO"])("%s: PDF restituito, nessuna scrittura", async (tipo) => {
    const { savePdfToProjectDocuments } = jest.requireMock("@/lib/documenti/save-pdf-to-project-documents");
    const { updateDocumentPdfPaths } = jest.requireMock("@/lib/documenti/save-document");
    const client = fakeServiceClient(tipo) as ReturnType<typeof fakeServiceClient> & { storage: { from: jest.Mock } };
    const writes: string[] = [];
    const storageFrom = jest.fn(client.storage.from);
    const tablesRead: string[] = [];
    const realFrom = client.from;
    const spiedClient = {
      ...client,
      storage: { from: storageFrom },
      from: (table: string) => {
        tablesRead.push(table);
        const chain = realFrom() as Record<string, unknown>;
        for (const m of ["insert", "update", "upsert", "delete"]) {
          chain[m] = () => {
            writes.push(`${table}.${m}`);
            return chain;
          };
        }
        return chain;
      },
    };
    jest.mocked(createClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: "user-zztest" } } }) },
    } as never);
    jest.mocked(createServiceClient).mockReturnValue(spiedClient as never);
    jest.mocked(getSiteDocumentTemplateForType).mockResolvedValue({ mittente: {}, banca: {} } as never);
    jest.mocked(hasPdfmeOverlay).mockReturnValue(false);
    jest.mocked(getDocumentiLayoutV2EnabledForSite).mockResolvedValue(true);

    const res = await GET(
      new NextRequest("http://localhost/api/documenti/doc-zztest/pdf?anteprima=1", {
        headers: { "x-site-domain": "zztest" },
      }),
      { params: Promise.resolve({ id: "doc-zztest" }) },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("X-Fdm-Anteprima")).toBe("1");
    expect(storageFrom).not.toHaveBeenCalled();
    expect(updateDocumentPdfPaths).not.toHaveBeenCalled();
    expect(savePdfToProjectDocuments).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
    expect(tablesRead).not.toContain("File");
  });

  it("senza anteprima: salva come oggi", async () => {
    const { updateDocumentPdfPaths } = jest.requireMock("@/lib/documenti/save-document");
    const res = await callRoute("OFFERTA", { flag: true, overlay: false });
    expect(res.status).toBe(200);
    expect(updateDocumentPdfPaths).toHaveBeenCalledTimes(1);
  });
});
