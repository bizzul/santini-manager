/**
 * @jest-environment node
 *
 * Correzione L2 dell'11.12.2026: più acconti con il piano di pagamento della
 * conferma d'ordine. Acconti dedotti IVA inclusa (decisione di Matteo).
 * Tutto in memoria con dati ZZTEST; con WRITE_LAYOUT_V2_PDFS=1 i PDF di prova
 * si salvano in docs/ui-v2/report/pdf/.
 */
jest.mock("@/lib/pdf-report-branding", () => ({ getPdfLogoBuffer: jest.fn(async () => null) }));

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "@pdfme/pdf-lib";
import {
  MESSAGGIO_PIANO_OLTRE_100,
  PianoPagamentoError,
  descrizioneRata,
  erroriPiano,
  pianoDaCondizioni,
  preparaPianoConferma,
  testoPagamento,
  totalePiano,
  type PianoPagamento,
} from "@/lib/documenti/piano-pagamento";
import {
  FatturaV2Error,
  MESSAGGIO_RATE_FATTURATE,
  accontoDaConferma,
  computeAcconto,
  prepareFatturaV2Congelata,
  prepareFatturaV2ForSave,
  type DocumentoRiepilogo,
  type RigaDocumentoRow,
} from "@/lib/documenti/layout-v2/fatture";
import { buildFatturaV2Input, fatturaInfoRows, fatturaTotals, situazioneRows } from "@/lib/documenti/layout-v2/fattura-model";
import { renderFatturaV2Pdf } from "@/lib/documenti/layout-v2/render-fattura";
import { MATRIS_DOCUMENT_TEMPLATE_SEED } from "@/lib/documenti/template-types";
import {
  ZZTEST_CONFERMA_DOC,
  ZZTEST_DESTINATARIO,
  ZZTEST_RIGHE,
  ZZTEST_SUPPLEMENTI,
  ZZTEST_TASK_FATTURE,
  ZZTEST_TEMPLATE,
} from "../fixtures/layout-v2-zztest";

const WRITE = process.env.WRITE_LAYOUT_V2_PDFS === "1";
const OUT_DIR = join(process.cwd(), "docs/ui-v2/report/pdf");
const LOGO = join(process.cwd(), "docs/ui-v2/mockup/assets/logo-santini.png");
const logoPng = existsSync(LOGO) ? new Uint8Array(readFileSync(LOGO)) : null;

/** 30 % alla conferma, 40 % prima della posa, saldo a collaudo. */
const PIANO_30_40: PianoPagamento = {
  versione: 1,
  rate: [
    { n: 1, etichetta: "", percentuale: 30, importo: null, momento: "conferma", data: null },
    { n: 2, etichetta: "", percentuale: 40, importo: null, momento: "posa", data: null },
  ],
  saldo: { momento: "collaudo", data: null, giorni: 30 },
};

const CONFERMA_CON_PIANO: DocumentoRiepilogo = {
  ...ZZTEST_CONFERMA_DOC,
  condizioni_pagamento: testoPagamento(PIANO_30_40),
  piano_pagamento: PIANO_30_40,
};

const RIGHE_CONFERMA = ZZTEST_RIGHE as RigaDocumentoRow[];
const SUPPLEMENTI = ZZTEST_SUPPLEMENTI as RigaDocumentoRow[];

describe("piano di pagamento: regole", () => {
  it("testo «Pagamento» composto dal piano", () => {
    expect(testoPagamento(PIANO_30_40)).toEqual([
      "Acconto 1: 30 % alla conferma d'ordine",
      "Acconto 2: 40 % prima della posa",
      "Saldo: 30 % a collaudo, 30 giorni netto",
    ]);
  });

  it("totale del piano e saldo (resto)", () => {
    expect(totalePiano(PIANO_30_40, 18450)).toEqual({
      percentuale: 70,
      importo: 12915,
      saldoPercentuale: 30,
      saldoImporto: 5535,
    });
  });

  it("piano oltre il 100 %: rifiutato, anche in salvataggio", () => {
    const oltre: PianoPagamento = {
      ...PIANO_30_40,
      rate: [...PIANO_30_40.rate, { n: 3, etichetta: "", percentuale: 40, importo: null, momento: "produzione" }],
    };
    expect(erroriPiano(oltre)).toContain(MESSAGGIO_PIANO_OLTRE_100);
    expect(() => preparaPianoConferma({ tipoDocumento: "CONFERMA", pianoPagamento: oltre }, 18450)).toThrow(
      new PianoPagamentoError(MESSAGGIO_PIANO_OLTRE_100),
    );
    // Importo fisso oltre il netto della conferma.
    const importo: PianoPagamento = {
      ...PIANO_30_40,
      rate: [{ n: 1, etichetta: "", percentuale: null, importo: 20000, momento: "conferma" }],
    };
    expect(erroriPiano(importo, 18450)).toContain(MESSAGGIO_PIANO_OLTRE_100);
    expect(erroriPiano(PIANO_30_40, 18450)).toEqual([]);
  });

  it("rata senza percentuale né importo, o con entrambi: errore", () => {
    const piano: PianoPagamento = {
      ...PIANO_30_40,
      rate: [
        { n: 1, etichetta: "", percentuale: null, importo: null, momento: "conferma" },
        { n: 2, etichetta: "", percentuale: 10, importo: 100, momento: "posa" },
      ],
    };
    expect(erroriPiano(piano)).toEqual([
      "Acconto 1: indica una percentuale oppure un importo.",
      "Acconto 2: indica una percentuale oppure un importo.",
    ]);
  });

  it("piano iniziale proposto dal modello dello spazio (condizioniDefault)", () => {
    expect(pianoDaCondizioni(MATRIS_DOCUMENT_TEMPLATE_SEED.condizioniDefault)).toEqual({
      versione: 1,
      rate: [{ n: 1, etichetta: "", percentuale: 50, importo: null, momento: "conferma", data: null }],
      saldo: { momento: "collaudo", data: null, giorni: 10 },
    });
    expect(pianoDaCondizioni(testoPagamento(PIANO_30_40))).toEqual(PIANO_30_40);
  });

  it("conferma senza piano: documento invariato", () => {
    const doc = { tipoDocumento: "CONFERMA", condizioniPagamento: ["30 % alla conferma d'ordine"] };
    expect(preparaPianoConferma(doc, 18450)).toEqual({ documento: doc, piano: null });
  });
});

/** Salva in memoria una fattura d'acconto come la registrerebbe il salvataggio. */
function emettiAcconto(card: DocumentoRiepilogo[], id: string, numero: string, data: string): DocumentoRiepilogo {
  const out = prepareFatturaV2Congelata({
    tipo: "FATTURA_ACCONTO",
    taskId: 7,
    documentiCard: card,
    righeConferma: RIGHE_CONFERMA,
    supplementi: [],
  });
  return {
    id,
    tipo_documento: "FATTURA_ACCONTO",
    numero,
    created_at: data,
    status: "final",
    tot_netto: out.totali.totNetto,
    iva: out.totali.iva,
    totale_chf: out.totali.totaleCHF,
    fatturazione: out.fatturazione,
  };
}

describe("piano 30 / 40 / saldo: tre fatture", () => {
  const card: DocumentoRiepilogo[] = [CONFERMA_CON_PIANO];
  const acconto1 = emettiAcconto(card, "zztest-acc-1", "26 - 240", "2026-10-01T09:00:00Z");
  const acconto2 = emettiAcconto([...card, acconto1], "zztest-acc-2", "26 - 262", "2026-11-12T09:00:00Z");
  const cardCompleta = [...card, acconto1, acconto2];

  it("acconto 1 di 3: 30 % del netto, IVA inclusa CHF 5'983.34", () => {
    expect(acconto1).toMatchObject({ tot_netto: 5535, iva: 448.34, totale_chf: 5983.34 });
    expect((acconto1.fatturazione as { acconto: { rata: unknown } }).acconto.rata).toMatchObject({ n: 1, di: 3 });
  });

  it("acconto 2 di 3: 40 % del netto, IVA inclusa CHF 7'977.78; rata registrata", () => {
    expect(acconto2).toMatchObject({ tot_netto: 7380, iva: 597.78, totale_chf: 7977.78 });
    const rata = (acconto2.fatturazione as { acconto: { rata: Parameters<typeof descrizioneRata>[0] } }).acconto.rata;
    expect(descrizioneRata(rata)).toBe("Acconto 2 di 3 · 40 % prima della posa");
  });

  it("rate tutte fatturate: errore chiaro, nessun documento", () => {
    expect(() => accontoDaConferma(CONFERMA_CON_PIANO, cardCompleta)).toThrow(
      new FatturaV2Error(MESSAGGIO_RATE_FATTURATE),
    );
    expect(() =>
      prepareFatturaV2ForSave({ tipo: "FATTURA_ACCONTO", taskId: 7, righe: [], documentiCard: cardCompleta }),
    ).toThrow(new FatturaV2Error(MESSAGGIO_RATE_FATTURATE));
  });

  it("acconti salvati prima della rata registrata occupano le prime rate", () => {
    const vecchio = { ...acconto1, fatturazione: undefined };
    expect(accontoDaConferma(CONFERMA_CON_PIANO, [CONFERMA_CON_PIANO, vecchio]).rata).toMatchObject({ n: 2 });
  });

  it("finale: deduce i due acconti, uno per riga, IVA inclusa", () => {
    const finale = prepareFatturaV2Congelata({
      tipo: "FATTURA_FINALE",
      taskId: 7,
      documentiCard: cardCompleta,
      righeConferma: RIGHE_CONFERMA,
      supplementi: SUPPLEMENTI,
    });
    expect(finale.fatturazione.acconti.map((a) => a.totale)).toEqual([5983.34, 7977.78]);
    // 18'770.00 + IVA 1'520.37 = 20'290.37 − 5'983.34 − 7'977.78 = 6'329.25
    expect(finale.totali).toEqual({ totNetto: 18770, iva: 1520.37, totaleCHF: 6329.25 });
  });

  it("conferma senza piano: acconto come prima (prima % del testo)", () => {
    const senza = accontoDaConferma(ZZTEST_CONFERMA_DOC, [ZZTEST_CONFERMA_DOC]);
    expect(senza).toEqual({ ...computeAcconto(ZZTEST_CONFERMA_DOC), rata: null });
    // E se ne possono emettere altri, come oggi.
    const a1 = emettiAcconto([ZZTEST_CONFERMA_DOC], "x", "1", "2026-10-01T09:00:00Z");
    expect(accontoDaConferma(ZZTEST_CONFERMA_DOC, [ZZTEST_CONFERMA_DOC, a1]).netto).toBe(5535);
  });

  // ---------- PDF di prova ----------

  async function pdfDa(doc: DocumentoRiepilogo & Record<string, unknown>, supplementi: RigaDocumentoRow[]) {
    const out = prepareFatturaV2Congelata({
      tipo: doc.tipo_documento as "FATTURA_ACCONTO" | "FATTURA_FINALE",
      taskId: 7,
      documentiCard: doc.tipo_documento === "FATTURA_ACCONTO" ? [CONFERMA_CON_PIANO, acconto1] : cardCompleta,
      righeConferma: RIGHE_CONFERMA,
      supplementi,
    });
    const righe = out.righeRows;
    const f = out.fatturazione;
    const input = buildFatturaV2Input({
      doc: {
        ...doc,
        tipo_documento: doc.tipo_documento as "FATTURA_ACCONTO" | "FATTURA_FINALE",
        tot_netto: out.totali.totNetto,
        iva: out.totali.iva,
        totale_chf: out.totali.totaleCHF,
      },
      righe: righe.slice(f.righeConferma),
      conferma: { ...CONFERMA_CON_PIANO },
      righeConferma: righe.slice(0, f.righeConferma),
      documentiCard: f.acconti.map((a) => ({
        id: a.id,
        tipo_documento: "FATTURA_ACCONTO",
        numero: a.numero,
        created_at: a.data,
        status: "final",
        tot_netto: a.netto,
        iva: a.iva,
        totale_chf: a.totale,
      })),
      accontoRegistrato: f.acconto ? { percentuale: f.acconto.percentuale, rata: f.acconto.rata } : null,
      task: ZZTEST_TASK_FATTURE,
      template: ZZTEST_TEMPLATE,
      logoPng,
    });
    return input;
  }

  it("PDF acconto 2 di 3: rata, importo e situazione con l'acconto precedente", async () => {
    const input = await pdfDa(
      {
        id: "zztest-acc-2",
        tipo_documento: "FATTURA_ACCONTO",
        numero: "26 - 262",
        created_at: "2026-11-12T09:00:00Z",
        status: "final",
        oggetto: "ZZTEST Residenza Al Lago, app. 3 – porta d'entrata e finestre",
        destinatario: ZZTEST_DESTINATARIO,
        condizioni_pagamento: ["10 giorni netto"],
      },
      [],
    );
    expect(fatturaInfoRows(input)).toContainEqual({ label: "Rata", value: "Acconto 2 di 3 · 40 % prima della posa" });
    const tot = fatturaTotals(input);
    expect(tot.rows[1]).toEqual({ label: "Acconto 2 di 3 · 40 %", value: "7'380.00" });
    expect(tot.final.value).toBe("7'977.78");
    const situazione = situazioneRows(input);
    expect(situazione.map((r) => r.amount)).toEqual(["19'944.45", "5'983.34", "7'977.78", "5'983.33"]);
    const { bytes } = await renderFatturaV2Pdf(input);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
    if (WRITE) {
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(join(OUT_DIR, "zztest-fattura-acconto-2-di-3.pdf"), bytes);
    }
  });

  it("PDF finale con due acconti dedotti", async () => {
    const input = await pdfDa(
      {
        id: "zztest-finale",
        tipo_documento: "FATTURA_FINALE",
        numero: "27 - 012",
        created_at: "2027-01-20T09:00:00Z",
        status: "final",
        oggetto: "ZZTEST Residenza Al Lago, app. 3 – porta d'entrata e finestre",
        destinatario: ZZTEST_DESTINATARIO,
        condizioni_pagamento: ["30 giorni netto"],
      },
      SUPPLEMENTI,
    );
    const tot = fatturaTotals(input);
    expect(tot.rows.filter((r) => r.label.startsWith("Dedotto acconto")).map((r) => r.value)).toEqual([
      "-5'983.34",
      "-7'977.78",
    ]);
    expect(tot.final.value).toBe("6'329.25");
    expect(situazioneRows(input).filter((r) => r.label.startsWith("Acconto"))).toHaveLength(2);
    const { bytes } = await renderFatturaV2Pdf(input);
    if (WRITE) {
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(join(OUT_DIR, "zztest-fattura-finale-due-acconti.pdf"), bytes);
    }
  });
});
