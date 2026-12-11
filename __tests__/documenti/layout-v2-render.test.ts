/**
 * @jest-environment node
 *
 * Disegna i PDF v2 dalle fixture ZZTEST, in memoria.
 * Con WRITE_LAYOUT_V2_PDFS=1 li salva anche in docs/ui-v2/report/pdf/
 * (PDF di prova per il controllo a vista); senza, non scrive nulla.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "@pdfme/pdf-lib";
import { buildLayoutV2Input, renderLayoutV2Pdf, type LayoutV2Input } from "@/lib/documenti/layout-v2";
import {
  ZZTEST_CATEGORIE,
  ZZTEST_RIGHE,
  ZZTEST_RIGHE_LUNGHE,
  ZZTEST_TASK,
  ZZTEST_TEMPLATE,
  ZZTEST_TEMPLATE_SENZA_CONTATTI,
  zztestDoc,
} from "../fixtures/layout-v2-zztest";

const WRITE = process.env.WRITE_LAYOUT_V2_PDFS === "1";
const OUT_DIR = join(process.cwd(), "docs/ui-v2/report/pdf");
const LOGO = join(process.cwd(), "docs/ui-v2/mockup/assets/logo-santini.png");
const logoPng = existsSync(LOGO) ? new Uint8Array(readFileSync(LOGO)) : null;

const cases: Array<{ file: string; input: () => LayoutV2Input; minPages: number }> = [
  {
    file: "zztest-offerta-v2.pdf",
    minPages: 2,
    input: () =>
      buildLayoutV2Input({
        doc: zztestDoc("OFFERTA"),
        righe: ZZTEST_RIGHE,
        template: ZZTEST_TEMPLATE,
        task: ZZTEST_TASK,
        categoriaBySellProductId: ZZTEST_CATEGORIE,
        logoPng,
      }),
  },
  {
    file: "zztest-conferma-v2.pdf",
    minPages: 2,
    input: () =>
      buildLayoutV2Input({
        doc: zztestDoc("CONFERMA"),
        righe: ZZTEST_RIGHE,
        template: ZZTEST_TEMPLATE,
        task: ZZTEST_TASK,
        categoriaBySellProductId: ZZTEST_CATEGORIE,
        offertaRiferimento: { numero: "26 - 214", data: "2026-09-02" },
        logoPng,
      }),
  },
  {
    file: "zztest-offerta-v2-posizioni-lunghe.pdf",
    minPages: 3,
    input: () =>
      buildLayoutV2Input({
        doc: zztestDoc("OFFERTA", { tot_netto: null, iva: null, totale_chf: null }),
        righe: ZZTEST_RIGHE_LUNGHE,
        template: ZZTEST_TEMPLATE,
        task: ZZTEST_TASK,
        categoriaBySellProductId: ZZTEST_CATEGORIE,
        logoPng,
      }),
  },
  {
    file: "zztest-offerta-v2-senza-telefono-e-sito.pdf",
    minPages: 2,
    input: () =>
      buildLayoutV2Input({
        doc: zztestDoc("OFFERTA"),
        righe: ZZTEST_RIGHE,
        template: ZZTEST_TEMPLATE_SENZA_CONTATTI,
        task: ZZTEST_TASK,
        categoriaBySellProductId: ZZTEST_CATEGORIE,
        logoPng,
      }),
  },
];

describe("renderer PDF v2", () => {
  it.each(cases)("$file: A4, almeno $minPages pagine", async ({ file, input, minPages }) => {
    const { bytes, pages, filename } = await renderLayoutV2Pdf(input());
    expect(filename).toMatch(/\.pdf$/);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(pages);
    expect(pages).toBeGreaterThanOrEqual(minPages);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
    if (WRITE) {
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(join(OUT_DIR, file), bytes);
    }
  });

  it("testi personalizzati lunghi vanno a capo senza errori", async () => {
    const lungo = "Testo ZZTEST personalizzato dallo spazio, volutamente lungo per andare a capo. ".repeat(4);
    const input = buildLayoutV2Input({
      doc: zztestDoc("CONFERMA"),
      righe: ZZTEST_RIGHE.slice(0, 2),
      template: {
        ...ZZTEST_TEMPLATE,
        testiDocumenti: { saluti: lungo, CONFERMA: { apertura: lungo, accettazione: lungo, notaAccettazione: lungo } },
      },
    });
    const { bytes, pages } = await renderLayoutV2Pdf(input);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(pages);
  });

  it("senza logo, senza righe e con caratteri fuori WinAnsi non fallisce", async () => {
    const input = buildLayoutV2Input({
      doc: zztestDoc("OFFERTA", { oggetto: "Prova ≥ 2 → ok 🙂", note: "Ω ok" }),
      righe: [],
      template: ZZTEST_TEMPLATE,
    });
    const { pages } = await renderLayoutV2Pdf(input);
    expect(pages).toBe(1);
  });
});
