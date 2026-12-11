/**
 * @jest-environment node
 *
 * Correzione L2 dell'11.12.2026: le fatture non cambiano dopo l'emissione.
 * Al salvataggio la fattura copia le posizioni della conferma (solo testo
 * breve) e registra i dati della conferma; il PDF legge solo la fattura.
 * Tutto in memoria (dati ZZTEST, client Supabase finto in sola lettura).
 */
jest.mock("@/lib/pdf-report-branding", () => ({ getPdfLogoBuffer: jest.fn(async () => null) }));

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FatturaV2Error,
  MESSAGGIO_SENZA_CONFERMA,
  fatturaDaCongelata,
  parseFatturazioneV2,
  prepareFatturaV2Congelata,
  prepareFatturaV2ForSave,
  type DocumentoRiepilogo,
  type RigaDocumentoRow,
} from "@/lib/documenti/layout-v2/fatture";
import { generateFatturaV2DocumentBytes } from "@/lib/documenti/layout-v2/generate-fattura.server";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import {
  ZZTEST_ACCONTO_DOC,
  ZZTEST_CONFERMA_DOC,
  ZZTEST_DOCUMENTI_CARD,
  ZZTEST_FINALE_DOC,
  ZZTEST_RIGHE,
  ZZTEST_SUPPLEMENTI,
  ZZTEST_TASK_FATTURE,
  ZZTEST_TEMPLATE,
} from "../fixtures/layout-v2-zztest";

const RIGHE_CONFERMA = ZZTEST_RIGHE as RigaDocumentoRow[];
const SUPPLEMENTI = ZZTEST_SUPPLEMENTI.map((r) => ({ ...r, descrizione_estesa: r.descrizione_estesa ?? null }));

describe("prepareFatturaV2Congelata", () => {
  it("acconto: posizioni della conferma copiate col solo testo breve, importo dell'acconto, id della conferma", () => {
    const out = prepareFatturaV2Congelata({
      tipo: "FATTURA_ACCONTO",
      taskId: 7,
      documentiCard: [ZZTEST_CONFERMA_DOC],
      righeConferma: RIGHE_CONFERMA,
      supplementi: [],
    });
    expect(out.righeRows).toHaveLength(RIGHE_CONFERMA.length);
    expect(out.righeRows.map((r) => r.descrizione)).toEqual(RIGHE_CONFERMA.map((r) => r.descrizione));
    expect(out.righeRows.every((r) => r.descrizione_estesa === null && r.immagine_url === null)).toBe(true);
    expect(out.righeRows.map((r) => r.posizione)).toEqual(RIGHE_CONFERMA.map((_, i) => i + 1));
    expect(out.righeRows[2]).toMatchObject({ quantita: 2, prezzo_unitario: 1690, totale_riga: 3380 });
    // 30 % di 18'450.00 = 5'535.00, IVA 8.1 % = 448.34
    expect(out.totali).toEqual({ totNetto: 5535, iva: 448.34, totaleCHF: 5983.34 });
    expect(out.fatturazione).toMatchObject({
      versione: 1,
      conferma: { id: "zztest-conferma", numero: "26 - 231", netto: 18450, totale: 19944.45 },
      righeConferma: RIGHE_CONFERMA.length,
      acconto: { percentuale: 30, netto: 5535 },
      acconti: [],
    });
  });

  it("finale: posizioni della conferma + supplementi distinti, totali come prima della correzione", () => {
    const out = prepareFatturaV2Congelata({
      tipo: "FATTURA_FINALE",
      taskId: 7,
      documentiCard: ZZTEST_DOCUMENTI_CARD,
      righeConferma: RIGHE_CONFERMA,
      supplementi: SUPPLEMENTI,
    });
    const n = RIGHE_CONFERMA.length;
    expect(out.righeRows).toHaveLength(n + 1);
    expect(out.fatturazione.righeConferma).toBe(n);
    expect(out.righeRows[n]).toMatchObject({ descrizione: SUPPLEMENTI[0].descrizione, posizione: n + 1 });
    expect(out.righeRows[n].descrizione_estesa).toBe(SUPPLEMENTI[0].descrizione_estesa);
    expect(out.fatturazione.acconti).toEqual([
      { id: "zztest-acconto", numero: "26 - 240", data: "2026-10-01T09:00:00Z", netto: 5535, iva: 448.34, totale: 5983.34 },
    ]);

    const legacy = prepareFatturaV2ForSave({
      tipo: "FATTURA_FINALE",
      taskId: 7,
      righe: [{ quantita: 1, prezzoUnitario: 320 }],
      documentiCard: ZZTEST_DOCUMENTI_CARD,
    });
    expect(legacy.tipo === "FATTURA_FINALE" && legacy.totali).toEqual(out.totali);
    expect(out.totali).toEqual({ totNetto: 18770, iva: 1520.37, totaleCHF: 14307.03 });
  });

  it("modifica di una fattura congelata: conferma, copie e acconti restano quelli registrati", () => {
    const prima = prepareFatturaV2Congelata({
      tipo: "FATTURA_FINALE",
      taskId: 7,
      documentiCard: ZZTEST_DOCUMENTI_CARD,
      righeConferma: RIGHE_CONFERMA,
      supplementi: SUPPLEMENTI,
    });
    const confermaCambiata = { ...ZZTEST_CONFERMA_DOC, tot_netto: 99999, numero: "26 - 999" };
    const dopo = prepareFatturaV2Congelata({
      tipo: "FATTURA_FINALE",
      taskId: 7,
      documentiCard: [confermaCambiata],
      documentoId: "zztest-finale",
      righeConferma: [{ descrizione: "Posizione cambiata", quantita: 1, prezzo_unitario: 1 }],
      supplementi: [{ ...SUPPLEMENTI[0], quantita: 2, totale_riga: 640 }],
      esistente: { fatturazione: prima.fatturazione, righe: prima.righeRows },
    });
    expect(dopo.fatturazione).toEqual(prima.fatturazione);
    expect(dopo.righeRows.slice(0, RIGHE_CONFERMA.length)).toEqual(prima.righeRows.slice(0, RIGHE_CONFERMA.length));
    expect(dopo.totali.totNetto).toBe(18450 + 640);
  });

  it("senza conferma definitiva: errore, nessun documento", () => {
    expect(() =>
      prepareFatturaV2Congelata({
        tipo: "FATTURA_ACCONTO",
        taskId: 7,
        documentiCard: [{ ...ZZTEST_CONFERMA_DOC, status: "draft" }],
        righeConferma: [],
        supplementi: [],
      }),
    ).toThrow(new FatturaV2Error(MESSAGGIO_SENZA_CONFERMA));
  });

  it("parseFatturazioneV2: legge quello che si registra, ignora il resto", () => {
    const { fatturazione } = prepareFatturaV2Congelata({
      tipo: "FATTURA_ACCONTO",
      taskId: 7,
      documentiCard: [ZZTEST_CONFERMA_DOC],
      righeConferma: RIGHE_CONFERMA,
      supplementi: [],
    });
    expect(parseFatturazioneV2(JSON.parse(JSON.stringify(fatturazione)))).toEqual(fatturazione);
    expect(parseFatturazioneV2(null)).toBeNull();
    expect(parseFatturazioneV2({ versione: 2 })).toBeNull();
    const d = fatturaDaCongelata(fatturazione, ["a", "b", "c", "d", "e", "f", "g", "s1"]);
    expect(d.righeConferma).toHaveLength(7);
    expect(d.supplementi).toEqual(["s1"]);
  });
});

// ---------- PDF: la conferma cambia dopo il salvataggio ----------

type Db = { documenti: Record<string, unknown>[]; righe_documento: Record<string, unknown>[] };

/** Client finto in sola lettura: select / eq / in / neq / order / maybeSingle. */
function fakeSupabase(db: Db): SupabaseClient {
  const tables: Record<string, Record<string, unknown>[]> = {
    documenti: db.documenti,
    righe_documento: db.righe_documento,
    Task: [{ id: 7, site_id: "site-zztest", ...ZZTEST_TASK_FATTURE }],
    Client: [],
  };
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    const chain = {
      select: () => chain,
      limit: () => chain,
      eq: (col: string, val: unknown) => {
        rows = rows.filter((r) => r[col] === undefined || r[col] === val);
        return chain;
      },
      neq: (col: string, val: unknown) => {
        rows = rows.filter((r) => r[col] !== val);
        return chain;
      },
      in: (col: string, vals: unknown[]) => {
        rows = rows.filter((r) => vals.includes(r[col]));
        return chain;
      },
      order: (col: string) => {
        rows = [...rows].sort((a, b) => Number(a[col]) - Number(b[col]));
        return chain;
      },
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => resolve({ data: rows, error: null }),
    };
    return chain;
  };
  return { from } as unknown as SupabaseClient;
}

function dbConConferma(): Db {
  return {
    documenti: [
      { ...ZZTEST_CONFERMA_DOC, site_id: "site-zztest", task_id: 7 },
      { ...ZZTEST_ACCONTO_DOC, site_id: "site-zztest", task_id: 7 },
    ],
    righe_documento: RIGHE_CONFERMA.map((r, i) => ({ ...r, documento_id: "zztest-conferma", posizione: i + 1 })),
  };
}

/** La conferma viene modificata: prezzo e testo di una posizione, totali. */
function modificaConferma(db: Db) {
  const conferma = db.documenti.find((d) => d.id === "zztest-conferma")!;
  conferma.tot_netto = 21000;
  conferma.totale_chf = 22701;
  conferma.condizioni_pagamento = ["40 % alla conferma d'ordine, saldo a collaudo."];
  const riga = db.righe_documento.find((r) => r.documento_id === "zztest-conferma" && r.posizione === 1)!;
  riga.descrizione = "Porta d'entrata MODIFICATA";
  riga.prezzo_unitario = 9400;
  riga.totale_riga = 9400;
}

async function pdf(db: Db, doc: Record<string, unknown>, righe: Record<string, unknown>[]) {
  const out = await generateFatturaV2DocumentBytes({
    supabase: fakeSupabase(db),
    siteId: "site-zztest",
    doc: doc as never,
    righe: righe as never,
    template: ZZTEST_TEMPLATE as DocumentTemplate,
    qrEnabled: false,
  });
  return Buffer.from(out.bytes);
}

describe("PDF della fattura congelata", () => {
  beforeAll(() => {
    // Solo la data è finta: i PDF portano la data di creazione.
    jest.useFakeTimers({
      now: new Date("2027-01-20T10:00:00Z"),
      doNotFake: ["nextTick", "setImmediate", "setTimeout", "setInterval", "queueMicrotask", "clearTimeout", "clearInterval"],
    });
  });
  afterAll(() => jest.useRealTimers());

  it.each([
    ["FATTURA_ACCONTO", ZZTEST_ACCONTO_DOC, [] as RigaDocumentoRow[], [ZZTEST_CONFERMA_DOC]],
    ["FATTURA_FINALE", ZZTEST_FINALE_DOC, SUPPLEMENTI, ZZTEST_DOCUMENTI_CARD],
  ] as const)("%s: modifico la conferma dopo il salvataggio, il PDF resta identico", async (tipo, base, supplementi, card) => {
    const db = dbConConferma();
    const congelata = prepareFatturaV2Congelata({
      tipo,
      taskId: 7,
      documentiCard: card as DocumentoRiepilogo[],
      righeConferma: db.righe_documento as RigaDocumentoRow[],
      supplementi: [...supplementi],
    });
    const doc = {
      ...base,
      task_id: 7,
      tot_netto: congelata.totali.totNetto,
      iva: congelata.totali.iva,
      totale_chf: congelata.totali.totaleCHF,
      fatturazione: JSON.parse(JSON.stringify(congelata.fatturazione)),
    };
    // Le righe sono quelle salvate nella fattura (copie, non riferimenti).
    const righe = JSON.parse(JSON.stringify(congelata.righeRows));

    const prima = await pdf(db, doc, righe);
    // Stesso PDF di prima della correzione (che leggeva la conferma).
    const { fatturazione: _f, ...docSenzaDati } = doc;
    expect((await pdf(db, docSenzaDati, [...supplementi])).equals(prima)).toBe(true);

    modificaConferma(db);
    const dopo = await pdf(db, doc, righe);
    expect(dopo.equals(prima)).toBe(true);
  });

  it("controprova: una fattura salvata senza dati congelati segue ancora la conferma", async () => {
    const db = dbConConferma();
    const doc = { ...ZZTEST_FINALE_DOC, task_id: 7 };
    const prima = await pdf(db, doc, SUPPLEMENTI);
    modificaConferma(db);
    const dopo = await pdf(db, doc, SUPPLEMENTI);
    expect(dopo.equals(prima)).toBe(false);
  });
});
