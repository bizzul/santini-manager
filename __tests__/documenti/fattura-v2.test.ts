/**
 * @jest-environment node
 *
 * Fattura d'acconto e fattura finale v2 (L2-3): funzioni pure, preparazione
 * del salvataggio e PDF da fixture ZZTEST in memoria.
 * Con WRITE_LAYOUT_V2_PDFS=1 i PDF si salvano in docs/ui-v2/report/pdf/.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "@pdfme/pdf-lib";
import { calcolaTotaliDocumento } from "@/lib/documenti/calcolo-totali";
import { buildQrBillDataFromDocument } from "@/lib/fatture-qr/build-from-document";
import {
  FatturaV2Error,
  MESSAGGIO_SENZA_CONFERMA,
  MESSAGGIO_SENZA_PERCENTUALE,
  MESSAGGIO_SENZA_PROGETTO,
  accontoPercentFromConditions,
  accontiEmessi,
  addDaysISO,
  computeFinaleTotals,
  paymentDaysFromConditions,
  pickConfermaForInvoice,
  prepareFatturaV2ForSave,
} from "@/lib/documenti/layout-v2/fatture";
import {
  buildFatturaV2Input,
  comePagareRows,
  fatturaClosing,
  fatturaInfoRows,
  fatturaOpening,
  fatturaTitle,
  fatturaTotals,
  situazioneRows,
  type FatturaV2Input,
} from "@/lib/documenti/layout-v2/fattura-model";
import { renderFatturaV2Pdf } from "@/lib/documenti/layout-v2/render-fattura";
import {
  ZZTEST_ACCONTO_DOC,
  ZZTEST_CONFERMA_DOC,
  ZZTEST_DOCUMENTI_CARD,
  ZZTEST_FINALE_DOC,
  ZZTEST_RIGHE,
  ZZTEST_RIGHE_LUNGHE,
  ZZTEST_SUPPLEMENTI,
  ZZTEST_TASK_FATTURE,
  ZZTEST_TEMPLATE,
  ZZTEST_TEMPLATE_SENZA_CONTATTI,
} from "../fixtures/layout-v2-zztest";

const WRITE = process.env.WRITE_LAYOUT_V2_PDFS === "1";
const OUT_DIR = join(process.cwd(), "docs/ui-v2/report/pdf");
const LOGO = join(process.cwd(), "docs/ui-v2/mockup/assets/logo-santini.png");
const logoPng = existsSync(LOGO) ? new Uint8Array(readFileSync(LOGO)) : null;

function qrFor(numero: string, totale: number, tipo: "FATTURA_ACCONTO" | "FATTURA_FINALE") {
  const res = buildQrBillDataFromDocument({
    template: ZZTEST_TEMPLATE,
    numero,
    totaleCHF: totale,
    destinatario: { ragioneSociale: "ZZTEST Immobiliare SA", via: "Via Stazione 8", cap: "6600", citta: "Locarno" },
  });
  if (!res.ok) throw new Error(res.reasons.join(", "));
  return { ...res.data, message: `${tipo === "FATTURA_ACCONTO" ? "Fattura d'acconto" : "Fattura"} ${numero}` };
}

const acconto = (overrides: Partial<Parameters<typeof buildFatturaV2Input>[0]> = {}): FatturaV2Input =>
  buildFatturaV2Input({
    doc: ZZTEST_ACCONTO_DOC,
    righe: [],
    conferma: ZZTEST_CONFERMA_DOC,
    righeConferma: ZZTEST_RIGHE,
    documentiCard: ZZTEST_DOCUMENTI_CARD,
    task: ZZTEST_TASK_FATTURE,
    template: ZZTEST_TEMPLATE,
    logoPng,
    qr: qrFor("26 - 240", 5983.34, "FATTURA_ACCONTO"),
    ...overrides,
  });

const finale = (overrides: Partial<Parameters<typeof buildFatturaV2Input>[0]> = {}): FatturaV2Input =>
  buildFatturaV2Input({
    doc: ZZTEST_FINALE_DOC,
    righe: ZZTEST_SUPPLEMENTI,
    conferma: ZZTEST_CONFERMA_DOC,
    righeConferma: ZZTEST_RIGHE,
    documentiCard: ZZTEST_DOCUMENTI_CARD,
    task: ZZTEST_TASK_FATTURE,
    template: ZZTEST_TEMPLATE,
    logoPng,
    qr: qrFor("27 - 012", 14307.03, "FATTURA_FINALE"),
    ...overrides,
  });

describe("fatture v2: regole", () => {
  it("percentuale d'acconto dalle condizioni della conferma", () => {
    expect(accontoPercentFromConditions(ZZTEST_CONFERMA_DOC.condizioni_pagamento)).toBe(30);
    expect(accontoPercentFromConditions(["Acconto 25,5 % all'ordine"])).toBe(25.5);
    expect(accontoPercentFromConditions(["IVA 8.1 % esclusa", "40% alla conferma"])).toBe(40);
    expect(accontoPercentFromConditions(["Saldo a 30 giorni netto"])).toBeNull();
    expect(accontoPercentFromConditions(["IVA 8.1 % esclusa"])).toBeNull();
    expect(accontoPercentFromConditions(null)).toBeNull();
  });

  it("scadenza dalle condizioni della fattura", () => {
    expect(paymentDaysFromConditions(["10 giorni netto"])).toBe(10);
    expect(paymentDaysFromConditions(["alla consegna"])).toBeNull();
    expect(addDaysISO("2026-10-01T09:00:00Z", 10)).toBe("2026-10-11");
    expect(addDaysISO("2026-12-25", 30)).toBe("2027-01-24");
  });

  it("conferma: solo definitiva, la più recente", () => {
    const bozza = { ...ZZTEST_CONFERMA_DOC, id: "b", status: "draft", created_at: "2026-12-01" };
    expect(pickConfermaForInvoice([bozza])).toBeNull();
    const vecchia = { ...ZZTEST_CONFERMA_DOC, id: "v", created_at: "2026-01-01" };
    expect(pickConfermaForInvoice([vecchia, ZZTEST_CONFERMA_DOC, bozza])?.id).toBe("zztest-conferma");
  });

  it("acconti emessi: solo definitivi, escluso il documento stesso", () => {
    const bozza = { ...ZZTEST_ACCONTO_DOC, id: "b", status: "draft" };
    expect(accontiEmessi([ZZTEST_ACCONTO_DOC, bozza]).map((a) => a.id)).toEqual(["zztest-acconto"]);
    expect(accontiEmessi([ZZTEST_ACCONTO_DOC], { excludeId: "zztest-acconto" })).toEqual([]);
  });

  it("salvataggio acconto: una riga con l'importo calcolato sulla conferma", () => {
    const prepared = prepareFatturaV2ForSave({
      tipo: "FATTURA_ACCONTO",
      taskId: 1,
      righe: [{ quantita: 3, prezzoUnitario: 1 }],
      documentiCard: [ZZTEST_CONFERMA_DOC],
    });
    expect(prepared.tipo).toBe("FATTURA_ACCONTO");
    expect(prepared.righe).toEqual([
      expect.objectContaining({
        descrizione: "Acconto 30 % sulla conferma d'ordine 26 - 231",
        quantita: 1,
        prezzoUnitario: 5535,
        unita: "forfait",
        sconto: null,
      }),
    ]);
  });

  it("salvataggio finale: righe = supplementi, totale registrato = saldo", () => {
    const prepared = prepareFatturaV2ForSave({
      tipo: "FATTURA_FINALE",
      taskId: 1,
      righe: [{ quantita: 1, prezzoUnitario: 320, sconto: null }],
      documentiCard: ZZTEST_DOCUMENTI_CARD,
    });
    if (prepared.tipo !== "FATTURA_FINALE") throw new Error("tipo");
    expect(prepared.righe).toHaveLength(1);
    expect(prepared.totali).toEqual({ totNetto: 18770, iva: 1520.37, totaleCHF: 14307.03 });
  });

  it("errori chiari, nessun documento", () => {
    const run = (args: Partial<Parameters<typeof prepareFatturaV2ForSave>[0]>) => () =>
      prepareFatturaV2ForSave({ tipo: "FATTURA_ACCONTO", taskId: 1, righe: [], documentiCard: [], ...args });
    expect(run({ taskId: null })).toThrow(MESSAGGIO_SENZA_PROGETTO);
    expect(run({})).toThrow(MESSAGGIO_SENZA_CONFERMA);
    expect(run({ documentiCard: [{ ...ZZTEST_CONFERMA_DOC, status: "draft" }] })).toThrow(FatturaV2Error);
    expect(
      run({ documentiCard: [{ ...ZZTEST_CONFERMA_DOC, condizioni_pagamento: ["30 giorni netto"] }] }),
    ).toThrow(MESSAGGIO_SENZA_PERCENTUALE);
  });

  it("totali della finale col calcolo esistente, acconti dedotti IVA inclusa", () => {
    const t = computeFinaleTotals({
      conferma: ZZTEST_CONFERMA_DOC,
      supplementi: [{ quantita: 1, prezzoUnitario: 320 }],
      acconti: [ZZTEST_ACCONTO_DOC],
    });
    expect(t).toMatchObject({
      ordineNetto: 18450,
      supplementiNetto: 320,
      lavoriNetto: 18770,
      iva: 1520.37,
      lavoriTotale: 20290.37,
      accontiTotale: 5983.34,
      accontiIva: 448.34,
      saldo: 14307.03,
    });
  });
});

describe("fatture v2: cosa si stampa", () => {
  it("acconto: dati, apertura, totali, situazione", () => {
    const a = acconto();
    expect(fatturaTitle(a)).toBe("Fattura d'acconto 26 - 240");
    expect(fatturaInfoRows(a).map((r) => [r.label, r.value])).toEqual([
      ["Fattura N°", "26 - 240"],
      ["Data", "01.10.2026"],
      ["Scadenza", "11.10.2026 · 10 giorni netto"],
      ["Conferma d'ordine", "26 - 231 del 24.09.2026"],
      ["Indirizzo", "Via Cantonale 14, 6648 Minusio"],
      ["Vostro riferimento", "Arch. M. Prova"],
      ["N° IVA", "CHE-000.000.000 IVA"],
    ]);
    expect(fatturaOpening(a)).toEqual({
      salutation: "Gentile Arch. Maria Prova,",
      body:
        "come da conferma d'ordine 26 - 231 del 24.09.2026 le inviamo la fattura d'acconto del 30 % sull'ordine riportato qui sotto. " +
        "La ringraziamo per la fiducia e rimaniamo a disposizione per qualsiasi informazione.",
    });
    expect(a.righeConferma.map((r) => r.pos)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(a.righeConferma.every((r) => r.nota === null)).toBe(true);
    expect(fatturaTotals(a)).toEqual({
      rows: [
        { label: "Totale ordine netto", value: "18'450.00" },
        { label: "Acconto 30 %", value: "5'535.00" },
        { label: "IVA 8.1 % sull'acconto", value: "448.34" },
      ],
      final: { label: "Da pagare CHF", value: "5'983.34", strong: true },
      note: null,
    });
    expect(situazioneRows(a)).toEqual([
      { label: "Conferma d'ordine 26 - 231", detail: "24.09.2026", amount: "19'944.45" },
      { label: "Questa fattura d'acconto 26 - 240", detail: "scadenza 11.10.2026", amount: "5'983.34" },
      { label: "Resta da fatturare", detail: "a collaudo, più eventuali supplementi", amount: "13'961.11", strong: true },
    ]);
    expect(comePagareRows(a).map((r) => r.label)).toEqual(["Importo", "Scadenza", "A favore di", "Conto", "Riferimento"]);
    expect(fatturaClosing(a)).toBe("Grazie per la fiducia. Per domande sulla fattura: +41 91 000 00 00.");
  });

  it("finale: collaudo, supplementi, acconto dedotto, saldo", () => {
    const f = finale();
    expect(fatturaTitle(f)).toBe("Fattura 27 - 012");
    expect(fatturaInfoRows(f).map((r) => r.label)).toContain("Collaudo");
    expect(fatturaOpening(f).body).toMatch(/^i lavori sono stati conclusi e collaudati il 15.01.2027\. /);
    expect(fatturaOpening(f).body).toMatch(/dedotto l'acconto già versato/);
    expect(f.supplementi).toEqual([
      expect.objectContaining({ pos: "S1", nota: "Supplemento richiesto in cantiere il 14.01.2027, confermato dal cliente." }),
    ]);
    const t = fatturaTotals(f);
    expect(t.rows.map((r) => [r.label, r.value])).toEqual([
      ["Totale lavori netto", "18'770.00"],
      ["IVA 8.1 %", "1'520.37"],
      ["Totale lavori IVA inclusa", "20'290.37"],
      ["Dedotto acconto 26 - 240 del 01.10.2026", "-5'983.34"],
    ]);
    expect(t.final.value).toBe("14'307.03");
    expect(t.note).toBe("Nell'acconto erano compresi CHF 448.34 di IVA.");
    expect(situazioneRows(f).map((r) => r.amount)).toEqual(["19'944.45", "345.92", "-5'983.34", "14'307.03"]);
  });

  it("dati mancanti non si stampano; testi dello spazio al posto dei predefiniti", () => {
    const a = acconto({
      doc: { ...ZZTEST_ACCONTO_DOC, condizioni_pagamento: [] },
      task: null,
      template: {
        ...ZZTEST_TEMPLATE_SENZA_CONTATTI,
        testiDocumenti: { FATTURA_ACCONTO: { apertura: "Testo ZZTEST.", chiusura: "Chiusura ZZTEST." } },
      },
      qr: null,
    });
    expect(fatturaInfoRows(a).map((r) => r.label)).not.toEqual(expect.arrayContaining(["Scadenza", "Indirizzo"]));
    expect(fatturaOpening(a).body).toBe("Testo ZZTEST.");
    expect(fatturaClosing(a)).toBe("Chiusura ZZTEST.");
    expect(comePagareRows(a).map((r) => r.label)).not.toContain("Riferimento");
    const f = finale({ task: { luogo: null, unique_code: null, data_collaudo: null }, documentiCard: [ZZTEST_CONFERMA_DOC] });
    expect(fatturaInfoRows(f).map((r) => r.label)).not.toContain("Collaudo");
    expect(fatturaOpening(f).body).toMatch(/^i lavori sono stati conclusi\. Con piacere/);
    expect(fatturaTotals(f).note).toBeNull();
  });
});

describe("fatture v2: PDF", () => {
  const cases: Array<{ file: string; input: () => FatturaV2Input; minPages: number }> = [
    { file: "zztest-fattura-acconto-v2.pdf", input: () => acconto(), minPages: 2 },
    { file: "zztest-fattura-finale-v2.pdf", input: () => finale(), minPages: 2 },
    {
      file: "zztest-fattura-finale-v2-posizioni-lunghe.pdf",
      input: () => {
        // Conferma con molte posizioni: totali coerenti con le righe.
        const righe = ZZTEST_RIGHE_LUNGHE.concat(ZZTEST_RIGHE_LUNGHE);
        const t = calcolaTotaliDocumento(
          righe.map((r) => ({ quantita: Number(r.quantita), prezzoUnitario: Number(r.prezzo_unitario), sconto: null })),
          "CONFERMA",
        );
        const conferma = { ...ZZTEST_CONFERMA_DOC, tot_netto: t.totNetto, iva: t.iva, totale_chf: t.totaleCHF };
        const base = finale({ righeConferma: righe, conferma, documentiCard: [conferma, ZZTEST_ACCONTO_DOC] });
        return { ...base, qr: qrFor("27 - 012", base.daPagare, "FATTURA_FINALE") };
      },
      minPages: 3,
    },
    {
      file: "zztest-fattura-acconto-v2-senza-qr-e-contatti.pdf",
      input: () => acconto({ template: ZZTEST_TEMPLATE_SENZA_CONTATTI, qr: null }),
      minPages: 2,
    },
  ];

  it.each(cases)("$file", async ({ file, input, minPages }) => {
    const { bytes, pages } = await renderFatturaV2Pdf(input());
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(pages);
    expect(pages).toBeGreaterThanOrEqual(minPages);
    if (WRITE) {
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(join(OUT_DIR, file), bytes);
    }
  });
});
