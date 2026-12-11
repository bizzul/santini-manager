/**
 * @jest-environment node
 *
 * L2-6, decisioni dell'11.12.2026: nuova offerta dal generatore v2.
 * Rotta vera, `saveDocumento` vero e `createOfferTaskFromDocument` vero su un
 * database finto in memoria (dati ZZTEST): nessuna scrittura reale.
 *
 * - Primo salvataggio (bozza): nascono la card, nella colonna «Elaborazione»
 *   e in bozza, e il documento collegato, senza numero.
 * - Salvataggi successivi: stesso documento, stessa card.
 * - Al definitivo: numero assegnato; «Bozza» resta finché la card non si
 *   sposta (lo toglie la rotta di spostamento, come oggi).
 * - Card spostata a mano: titolo e valore seguono il documento, colonna mai.
 */
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/utils/supabase/server", () => ({ createClient: jest.fn(), createServiceClient: jest.fn() }));
jest.mock("@/lib/site-context", () => ({
  getSiteContext: jest.fn(),
  getSiteContextFromDomain: jest.fn(async () => ({ siteId: "site-zztest" })),
}));
jest.mock("@/lib/ui-version-settings.server", () => ({ getUiV2EnabledForSite: jest.fn(async () => true) }));
jest.mock("@/lib/documenti/fetch-site-documenti", () => ({ fetchSiteDocumenti: jest.fn() }));
jest.mock("@/lib/documenti/generate-document-number", () => ({
  generateDocumentNumber: jest.fn(async () => ({ numero: "26 - 300", anno: 2026 })),
}));
jest.mock("@/lib/code-generator", () => ({
  generateTaskCode: jest.fn(async () => "26-777-OFF"),
  findMaxExistingSequenceForSite: jest.fn(),
  setSequenceCurrentValue: jest.fn(),
}));
jest.mock("@/lib/project-folders", () => ({ createProjectFolders: jest.fn(async () => undefined) }));

import { NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { generateDocumentNumber } from "@/lib/documenti/generate-document-number";
import { MESSAGGIO_CLIENTE_ANAGRAFICA, MESSAGGIO_GIA_DEFINITIVO } from "@/lib/documenti/offerta-v2";
import { POST } from "@/app/api/documenti/route";

type Row = Record<string, unknown>;

/** Database in memoria con le operazioni che usano rotta e salvataggio. */
function memoryDb(seed: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = { documenti: [], righe_documento: [], Task: [], ...seed };
  let nextId = 1;
  const from = (table: string) => {
    const rows = () => (tables[table] ??= []);
    const filters: ((r: Row) => boolean)[] = [];
    let op: { kind: "select" } | { kind: "insert"; rows: Row[] } | { kind: "update"; patch: Row } | { kind: "delete" } = {
      kind: "select",
    };
    let order: string | null = null;
    const matching = () => {
      const out = rows().filter((r) => filters.every((f) => f(r)));
      return order ? out.sort((a, b) => Number(a[order!]) - Number(b[order!])) : out;
    };
    const run = (): Row[] => {
      if (op.kind === "insert") {
        const inserted = op.rows.map((r) => ({ id: table === "Task" ? 500 + nextId++ : `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`, ...r }));
        rows().push(...inserted);
        return inserted;
      }
      if (op.kind === "update") {
        const hit = matching();
        hit.forEach((r) => Object.assign(r, (op as { patch: Row }).patch));
        return hit;
      }
      if (op.kind === "delete") {
        const hit = new Set(matching());
        tables[table] = rows().filter((r) => !hit.has(r));
        return [];
      }
      return matching();
    };
    const chain: Record<string, unknown> = {
      select: () => chain,
      insert: (r: Row | Row[]) => ((op = { kind: "insert", rows: Array.isArray(r) ? r : [r] }), chain),
      update: (patch: Row) => ((op = { kind: "update", patch }), chain),
      delete: () => ((op = { kind: "delete" }), chain),
      eq: (col: string, val: unknown) => (filters.push((r) => r[col] === val), chain),
      neq: (col: string, val: unknown) => (filters.push((r) => r[col] !== val), chain),
      order: (col: string) => ((order = col), chain),
      limit: () => chain,
      single: async () => {
        const out = run();
        return out[0] ? { data: out[0], error: null } : { data: null, error: { message: "nessuna riga" } };
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
        try {
          return resolve({ data: run(), error: null });
        } catch (e) {
          return reject ? reject(e) : Promise.reject(e);
        }
      },
    };
    return chain;
  };
  return { client: { from }, tables };
}

const SEED = {
  Kanban: [{ id: 3, site_id: "site-zztest", is_offer_kanban: true }],
  KanbanColumn: [
    { id: 30, kanbanId: 3, title: "To do", identifier: "TODO", position: 1 },
    { id: 31, kanbanId: 3, title: "Elaborazione", identifier: "ELABORAZIONE", position: 2 },
    { id: 32, kanbanId: 3, title: "Inviata", identifier: "INVIATA", position: 3 },
  ],
};

function offerta(over: Record<string, unknown> = {}) {
  return {
    tipoDocumento: "OFFERTA",
    destinatario: { ragioneSociale: "ZZTEST Immobiliare SA", aca: null, via: null, cap: null, citta: null, clienteId: 9, isNuovo: false },
    oggetto: "ZZTEST Residenza Al Lago",
    righe: [
      { descrizione: "Porta ZZTEST", misure: null, unita: "Pz.", quantita: 1, prezzoUnitario: 1000, sconto: null, isTrasporto: false, articoloId: null, isNuovo: false },
    ],
    condizioniPagamento: [],
    origine: "generatore_v2",
    ...over,
  };
}

async function salva(body: unknown) {
  const req = new NextRequest("http://localhost/api/documenti", {
    method: "POST",
    headers: { "x-site-domain": "zztest", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const res = await POST(req);
  return { status: res.status, body: await res.json() };
}

function setup() {
  const db = memoryDb(JSON.parse(JSON.stringify(SEED)));
  jest.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "user-zztest" } } }) },
  } as never);
  jest.mocked(createServiceClient).mockReturnValue(db.client as never);
  return db;
}

describe("generatore v2: bozza, card e documento", () => {
  beforeEach(() => jest.clearAllMocks());

  it("tre salvataggi (bozza, bozza, definitivo): 1 card e 1 documento", async () => {
    const db = setup();

    // 1. Prima bozza: nascono card e documento.
    const primo = await salva({ ...offerta({ indirizzoLavori: "Via Cantonale 14, 6648 Minusio" }), stato: "bozza" });
    expect(primo.status).toBe(200);
    const { id: documentoId, taskId } = primo.body.documento;
    expect(primo.body.documento).toMatchObject({ offerCreated: true, offerCode: "26-777-OFF", status: "draft" });
    expect(db.tables.Task).toHaveLength(1);
    expect(db.tables.Task[0]).toMatchObject({
      id: taskId,
      kanbanColumnId: 31, // «Elaborazione», non «To do»
      is_draft: true,
      clientId: 9,
      luogo: "Via Cantonale 14, 6648 Minusio",
      sellPrice: 1081,
    });
    expect(db.tables.documenti).toHaveLength(1);
    expect(db.tables.documenti[0]).toMatchObject({ status: "draft", numero: null, task_id: taskId });
    expect(generateDocumentNumber).not.toHaveBeenCalled();

    // 2. Seconda bozza: stesso documento e stessa card, aggiornati.
    const secondo = await salva({
      ...offerta({ oggetto: "ZZTEST Residenza Al Lago, app. 3", righe: [{ ...offerta().righe[0], prezzoUnitario: 2000 }] }),
      stato: "bozza",
      documentoId,
      taskId,
    });
    expect(secondo.status).toBe(200);
    expect(secondo.body.documento).toMatchObject({ id: documentoId, offerCreated: false });
    expect(db.tables.Task).toHaveLength(1);
    expect(db.tables.Task[0]).toMatchObject({ is_draft: true, name: "ZZTEST Residenza Al Lago, app. 3", sellPrice: 2162 });
    expect(db.tables.documenti).toHaveLength(1);
    expect(db.tables.righe_documento).toHaveLength(1);

    // 3. Definitivo: numero assegnato ora; la card resta dov'è, con «Bozza».
    const terzo = await salva({ ...offerta(), stato: "definitivo", documentoId, taskId });
    expect(terzo.status).toBe(200);
    expect(db.tables.Task).toHaveLength(1);
    expect(db.tables.documenti).toHaveLength(1);
    expect(db.tables.documenti[0]).toMatchObject({ status: "final", numero: "26 - 300", task_id: taskId });
    expect(db.tables.Task[0]).toMatchObject({ is_draft: true, kanbanColumnId: 31 });
    expect(generateDocumentNumber).toHaveBeenCalledTimes(1);
  });

  it("card spostata a mano: titolo e valore seguono il documento, colonna e «Bozza» no", async () => {
    const db = setup();
    const primo = await salva({ ...offerta(), stato: "bozza" });
    const { id: documentoId, taskId } = primo.body.documento;
    // Il team sposta la card in «Inviata»: la rotta di spostamento toglie «Bozza».
    Object.assign(db.tables.Task[0], { kanbanColumnId: 32, is_draft: false });

    const res = await salva({
      ...offerta({ oggetto: "ZZTEST Residenza Al Lago, variante", righe: [{ ...offerta().righe[0], prezzoUnitario: 3000 }] }),
      stato: "bozza",
      documentoId,
      taskId,
    });
    expect(res.status).toBe(200);
    expect(db.tables.Task).toHaveLength(1);
    expect(db.tables.Task[0]).toMatchObject({
      name: "ZZTEST Residenza Al Lago, variante",
      sellPrice: 3243,
      kanbanColumnId: 32,
      is_draft: false,
    });

    // Anche dopo il definitivo.
    await salva({ ...offerta({ oggetto: "ZZTEST definitiva" }), stato: "definitivo", documentoId, taskId });
    expect(db.tables.Task[0]).toMatchObject({ name: "ZZTEST definitiva", sellPrice: 1081, kanbanColumnId: 32, is_draft: false });
    expect(db.tables.documenti).toHaveLength(1);
  });

  it("un definitivo non torna in bozza", async () => {
    setup();
    const primo = await salva({ ...offerta(), stato: "definitivo" });
    const { id: documentoId, taskId } = primo.body.documento;
    const res = await salva({ ...offerta(), stato: "bozza", documentoId, taskId });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(MESSAGGIO_GIA_DEFINITIVO);
  });

  it("cliente scritto a mano: nessuna card, nessun documento", async () => {
    const db = setup();
    const res = await salva({
      ...offerta({ destinatario: { ...offerta().destinatario, clienteId: null, isNuovo: true } }),
      stato: "bozza",
    });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe(MESSAGGIO_CLIENTE_ANAGRAFICA);
    expect(db.tables.Task).toHaveLength(0);
    expect(db.tables.documenti).toHaveLength(0);
  });

  it("senza «To do» né «Elaborazione»: prima colonna", async () => {
    const db = memoryDb({
      Kanban: SEED.Kanban,
      KanbanColumn: [
        { id: 41, kanbanId: 3, title: "Da preparare", identifier: "PREP", position: 1 },
        { id: 42, kanbanId: 3, title: "Inviata", identifier: "INVIATA", position: 2 },
      ],
    });
    jest.mocked(createClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: "u" } } }) },
    } as never);
    jest.mocked(createServiceClient).mockReturnValue(db.client as never);
    await salva({ ...offerta(), stato: "bozza" });
    expect(db.tables.Task[0]).toMatchObject({ kanbanColumnId: 41 });
  });

  it("generatore v2 con UI v2 spenta: rifiutato", async () => {
    const db = setup();
    jest.mocked(getUiV2EnabledForSite).mockResolvedValueOnce(false);
    const res = await salva({ ...offerta(), stato: "bozza" });
    expect(res.status).toBe(400);
    expect(db.tables.Task).toHaveLength(0);
  });

  it("richieste di oggi (senza origine): card nella prima colonna, non in bozza, documento definitivo", async () => {
    const db = setup();
    const { origine: _o, ...oggi } = offerta();
    const res = await salva(oggi);
    expect(res.status).toBe(200);
    expect(getUiV2EnabledForSite).not.toHaveBeenCalled();
    expect(db.tables.Task[0]).toMatchObject({ kanbanColumnId: 30, is_draft: false });
    expect(db.tables.Task[0]).not.toHaveProperty("luogo");
    expect(db.tables.documenti[0]).toMatchObject({ status: "final", numero: "26 - 300" });
  });
});
