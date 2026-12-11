/**
 * @jest-environment node
 *
 * Prova aggiuntiva L2: fattura d'acconto v2 con IBAN normale (non QR-IBAN).
 * La polizza QR deve avere il riferimento SCOR («RF…») valido secondo
 * ISO 11649. Percorso vero della rotta PDF (`generateFatturaV2DocumentBytes`,
 * QR attivo), fixture ZZTEST, client Supabase finto in sola lettura.
 * Con WRITE_LAYOUT_V2_PDFS=1 il PDF si salva in docs/ui-v2/report/pdf/.
 */
jest.mock("@/lib/pdf-report-branding", () => ({ getPdfLogoBuffer: jest.fn(async () => null) }));
// Renderer vero, osservato: si legge l'ingresso (polizza compresa).
jest.mock("@/lib/documenti/layout-v2/render-fattura", () => {
  const actual = jest.requireActual("@/lib/documenti/layout-v2/render-fattura");
  return { ...actual, renderFatturaV2Pdf: jest.fn(actual.renderFatturaV2Pdf) };
});

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderFatturaV2Pdf } from "@/lib/documenti/layout-v2/render-fattura";
import { generateFatturaV2DocumentBytes } from "@/lib/documenti/layout-v2/generate-fattura.server";
import { comePagareRows } from "@/lib/documenti/layout-v2/fattura-model";
import { prepareFatturaV2Congelata, type RigaDocumentoRow } from "@/lib/documenti/layout-v2/fatture";
import { isQrIban, isValidSwissIban } from "@/lib/fatture-qr/reference";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import {
  ZZTEST_ACCONTO_DOC,
  ZZTEST_CONFERMA_DOC,
  ZZTEST_RIGHE,
  ZZTEST_TASK_FATTURE,
  ZZTEST_TEMPLATE,
} from "../fixtures/layout-v2-zztest";

const IBAN_NORMALE = "CH34 8080 8006 0137 9841 1";
const WRITE = process.env.WRITE_LAYOUT_V2_PDFS === "1";

/** ISO 11649, calcolato qui in modo indipendente dal codice provato. */
function iso11649Valido(ref: string): boolean {
  const r = ref.replace(/\s+/g, "").toUpperCase();
  if (!/^RF\d{2}[0-9A-Z]{1,21}$/.test(r)) return false;
  const riordinato = r.slice(4) + r.slice(0, 4);
  const numerico = riordinato.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let resto = 0;
  for (const cifra of numerico) resto = (resto * 10 + Number(cifra)) % 97;
  return resto === 1;
}

function fakeSupabase(): SupabaseClient {
  const from = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "neq", "order", "limit"]) chain[m] = () => chain;
    chain.maybeSingle = async () => ({
      data: table === "Task" ? ZZTEST_TASK_FATTURE : table === "Client" ? { countryCode: "CH" } : null,
      error: null,
    });
    chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
    return chain;
  };
  return { from } as unknown as SupabaseClient;
}

describe("fattura d'acconto v2 con IBAN normale: riferimento SCOR", () => {
  it("polizza con riferimento RF… valido ISO 11649, non vuoto né NON", async () => {
    expect(isValidSwissIban(IBAN_NORMALE)).toBe(true);
    expect(isQrIban(IBAN_NORMALE)).toBe(false);

    const template = { ...ZZTEST_TEMPLATE, banca: { ...ZZTEST_TEMPLATE.banca, iban: IBAN_NORMALE } };
    const congelata = prepareFatturaV2Congelata({
      tipo: "FATTURA_ACCONTO",
      taskId: 7,
      documentiCard: [ZZTEST_CONFERMA_DOC],
      righeConferma: ZZTEST_RIGHE as RigaDocumentoRow[],
      supplementi: [],
    });

    const out = await generateFatturaV2DocumentBytes({
      supabase: fakeSupabase(),
      siteId: "site-zztest",
      doc: {
        ...ZZTEST_ACCONTO_DOC,
        task_id: 7,
        cliente_id: 9,
        tot_netto: congelata.totali.totNetto,
        iva: congelata.totali.iva,
        totale_chf: congelata.totali.totaleCHF,
        fatturazione: congelata.fatturazione,
      } as never,
      righe: congelata.righeRows as never,
      template: template as DocumentTemplate,
      qrEnabled: true,
    });

    expect(out.qrBillStatus).toBe("added");
    const input = jest.mocked(renderFatturaV2Pdf).mock.calls[0][0];
    expect(input.qr).not.toBeNull();
    expect(input.qr!.iban).toBe("CH3480808006013798411");
    expect(input.qr!.referenceType).toBe("SCOR");
    expect(input.qr!.reference).toMatch(/^RF\d{2}/);
    expect(iso11649Valido(input.qr!.reference)).toBe(true);
    expect(input.qr!.amount).toBe(5983.34);
    // «Come pagare» stampa il riferimento a gruppi di 4.
    expect(comePagareRows(input)).toContainEqual(
      expect.objectContaining({ label: "Riferimento", value: expect.stringMatching(/^RF\d{2} /) }),
    );

    if (WRITE) {
      const dir = join(process.cwd(), "docs/ui-v2/report/pdf");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "zztest-fattura-acconto-iban-scor.pdf"), out.bytes);
    }
  });
});
