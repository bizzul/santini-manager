/**
 * @jest-environment node
 *
 * Anteprima del generatore v2 con il renderer v2 vero, in memoria: il client
 * di servizio finto risponde solo a select (nessuna scrittura possibile).
 * Con WRITE_LAYOUT_V2_PDFS=1 il PDF si salva in docs/ui-v2/report/pdf/.
 */
jest.mock("@/utils/supabase/server", () => ({ createClient: jest.fn(), createServiceClient: jest.fn() }));
jest.mock("@/lib/site-context", () => ({
  getSiteContext: jest.fn(),
  getSiteContextFromDomain: jest.fn(async () => ({ siteId: "site-zztest" })),
}));
jest.mock("@/lib/ui-version-settings.server", () => ({ getUiV2EnabledForSite: jest.fn(async () => true) }));
jest.mock("@/lib/documenti-layout-settings.server", () => ({ getDocumentiLayoutV2EnabledForSite: jest.fn(async () => true) }));
jest.mock("@/lib/documenti/get-site-document-template", () => ({ getSiteDocumentTemplateForType: jest.fn() }));
jest.mock("@/lib/pdf-report-branding", () => ({
  ...jest.requireActual("@/lib/pdf-report-branding"),
  getPdfLogoBuffer: jest.fn(async () => null),
}));

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { PDFDocument } from "@pdfme/pdf-lib";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteDocumentTemplateForType } from "@/lib/documenti/get-site-document-template";
import { POST } from "@/app/api/documenti/anteprima/route";
import { ZZTEST_TEMPLATE } from "../fixtures/layout-v2-zztest";

/** Client finto: ogni catena select…eq/in/order/maybeSingle restituisce `data`. */
function readOnlyClient(tables: Record<string, unknown>) {
  return {
    from(table: string) {
      const data = tables[table] ?? null;
      const chain: Record<string, unknown> = {};
      const result = { data, error: null };
      for (const m of ["select", "eq", "neq", "in", "order", "limit", "lte"]) chain[m] = () => chain;
      chain.maybeSingle = async () => ({ data: Array.isArray(data) ? (data[0] ?? null) : data, error: null });
      chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
      return chain;
    },
  };
}

it("offerta in preparazione: PDF v2 con capitoli, riferimento e senza numero", async () => {
  jest.mocked(createClient).mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } } as never);
  jest.mocked(createServiceClient).mockReturnValue(
    readOnlyClient({
      Task: { luogo: "Via Cantonale 14, 6648 Minusio" },
      SellProduct: [{ id: 12, category_id: 3 }],
      sellproduct_categories: [{ id: 3, name: "Porte" }],
      documenti: [],
    }) as never,
  );
  jest.mocked(getSiteDocumentTemplateForType).mockResolvedValue(ZZTEST_TEMPLATE as never);

  const res = await POST(
    new NextRequest("http://localhost/api/documenti/anteprima", {
      method: "POST",
      headers: { "x-site-domain": "zztest", "content-type": "application/json" },
      body: JSON.stringify({
        taskId: 7,
        documento: {
          tipoDocumento: "OFFERTA",
          destinatario: {
            ragioneSociale: "ZZTEST Immobiliare SA",
            aca: "Arch. ZZTEST Keller",
            via: "Via Stazione 8",
            cap: "6600",
            citta: "Locarno",
            clienteId: 9,
            isNuovo: false,
            riferimento: "Arch. M. Prova",
          },
          oggetto: "ZZTEST Residenza Al Lago, app. 3",
          righe: [
            {
              descrizione: "Porta d'entrata in rovere, 1 anta",
              descrizioneEstesa: "Porta d'entrata in rovere massello, spessore 68 mm.",
              misure: null,
              unita: "Pz.",
              quantita: 1,
              prezzoUnitario: 6850,
              sconto: null,
              isTrasporto: false,
              articoloId: 12,
              articoloSource: "sell_product",
              isNuovo: false,
              configurazione: { sellProductId: 12, larghezzaMm: 1000, altezzaMm: 2150 },
            },
            {
              descrizione: "Finestra 1 anta, legno-alluminio",
              misure: null,
              unita: "Pz.",
              quantita: 2,
              prezzoUnitario: 0,
              sconto: null,
              isTrasporto: false,
              articoloId: null,
              isNuovo: true,
            },
          ],
          condizioniPagamento: ["30 giorni netto"],
        },
      }),
    }),
  );
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.renderer).toBe("v2");
  expect(body.capitoli).toEqual({ "12": "Porte" });
  const bytes = Buffer.from(body.pdf, "base64");
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
  expect(pdf.getTitle()).toBe("Offerta");

  if (process.env.WRITE_LAYOUT_V2_PDFS === "1") {
    const dir = join(process.cwd(), "docs/ui-v2/report/pdf");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "zztest-anteprima-generatore-v2.pdf"), bytes);
  }
});

describe("tipi senza renderer v2: anteprima con il renderer di oggi", () => {
  const tipi = ["SOLLECITO_PAGAMENTO", "LETTERA_UFFICIALE", "RISPOSTA_COMUNICAZIONE", "COMUNICAZIONE_GENERICA", "PREVENTIVO", "FATTURA"];
  it.each(tipi)("%s: PDF, nessun errore", async (tipo) => {
    jest.mocked(createClient).mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } } as never);
    jest.mocked(createServiceClient).mockReturnValue(readOnlyClient({ documenti: [] }) as never);
    jest.mocked(getSiteDocumentTemplateForType).mockResolvedValue(ZZTEST_TEMPLATE as never);
    const res = await POST(
      new NextRequest("http://localhost/api/documenti/anteprima", {
        method: "POST",
        headers: { "x-site-domain": "zztest", "content-type": "application/json" },
        body: JSON.stringify({
          taskId: null,
          documento: {
            tipoDocumento: tipo,
            destinatario: { ragioneSociale: "ZZTEST Immobiliare SA", aca: null, via: "Via Stazione 8", cap: "6600", citta: "Locarno", clienteId: 9, isNuovo: false },
            oggetto: "ZZTEST sollecito",
            corpoTesto: null,
            righe: [],
            condizioniPagamento: [],
          },
        }),
      }),
    );
    const body = await res.json();
    expect({ status: res.status, error: body.error ?? null }).toEqual({ status: 200, error: null });
    expect(body.renderer).toMatch(/classic|pdfme/);
  });
});

describe("lettera su modello pdfme commerciale (es. Sollecito)", () => {
  const commerciale = {
    ...ZZTEST_TEMPLATE,
    pdfmeTemplate: { basePdf: "data:application/pdf;base64,AA==", schemas: [{ tabellaRighe: { type: "table" }, totale: { type: "text" } }] },
  };
  const conLettera = {
    ...ZZTEST_TEMPLATE,
    pdfmeTemplate: { basePdf: "data:application/pdf;base64,AA==", schemas: [{ corpoTesto: { type: "text" } }] },
  };

  it("riconosce il caso solo per le lettere senza campo del testo", () => {
    const { letteraSuModelloCommerciale } = jest.requireActual("@/lib/documenti/render-document-pdf.server");
    expect(letteraSuModelloCommerciale("SOLLECITO_PAGAMENTO", commerciale)).toBe(true);
    expect(letteraSuModelloCommerciale("LETTERA_UFFICIALE", conLettera)).toBe(false);
    expect(letteraSuModelloCommerciale("PREVENTIVO", commerciale)).toBe(false);
    expect(letteraSuModelloCommerciale("SOLLECITO_PAGAMENTO", ZZTEST_TEMPLATE)).toBe(false);
  });

  it("anteprima: PDF col renderer classico, nessun errore", async () => {
    jest.mocked(createClient).mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } } as never);
    jest.mocked(createServiceClient).mockReturnValue(readOnlyClient({ documenti: [] }) as never);
    jest.mocked(getSiteDocumentTemplateForType).mockResolvedValue(commerciale as never);
    const res = await POST(
      new NextRequest("http://localhost/api/documenti/anteprima", {
        method: "POST",
        headers: { "x-site-domain": "zztest", "content-type": "application/json" },
        body: JSON.stringify({
          documento: {
            tipoDocumento: "SOLLECITO_PAGAMENTO",
            destinatario: { ragioneSociale: "ZZTEST SA", aca: null, via: null, cap: null, citta: null, clienteId: 9, isNuovo: false },
            oggetto: "ZZTEST sollecito",
            corpoTesto: "Vi ricordiamo il saldo.",
            righe: [],
            condizioniPagamento: [],
          },
        }),
      }),
    );
    const body = await res.json();
    expect({ status: res.status, renderer: body.renderer }).toEqual({ status: 200, renderer: "classic" });
  });
});
