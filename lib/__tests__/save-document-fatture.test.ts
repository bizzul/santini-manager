/**
 * @jest-environment node
 *
 * saveDocumento con le opzioni delle fatture congelate: righe e colonna
 * `fatturazione` passano solo quando ci sono. Client finto in memoria: nessuna
 * scrittura vera.
 */
jest.mock("@/lib/documenti/generate-document-number", () => ({
  generateDocumentNumber: jest.fn(async () => ({ numero: "26 - 999", anno: 2026 })),
}));

import { saveDocumento } from "@/lib/documenti/save-document";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";

function fakeClient() {
  const calls: { table: string; op: string; payload: unknown }[] = [];
  const from = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq"]) chain[m] = () => chain;
    chain.insert = (payload: unknown) => {
      calls.push({ table, op: "insert", payload });
      return Object.assign(chain, { then: (r: (v: unknown) => unknown) => r({ error: null }) });
    };
    chain.single = async () => ({ data: { id: "zztest-doc", numero: "26 - 999", anno: 2026 }, error: null });
    return chain;
  };
  return { client: { from } as never, calls };
}

const DOC = {
  tipoDocumento: "FATTURA_ACCONTO",
  destinatario: { ragioneSociale: "ZZTEST SA", aca: null, via: null, cap: null, citta: null, clienteId: null, isNuovo: false },
  oggetto: "ZZTEST",
  righe: [
    { descrizione: "Riga ZZTEST", misure: null, unita: "pz", quantita: 1, prezzoUnitario: 10, sconto: null, isTrasporto: false, articoloId: null, isNuovo: false },
  ],
  condizioniPagamento: [],
} as unknown as DocumentoArricchito;

describe("saveDocumento: fatture congelate", () => {
  it("senza opzioni nuove: nessuna colonna fatturazione, righe dal documento", async () => {
    const { client, calls } = fakeClient();
    await saveDocumento(client, "site-zztest", DOC, { taskId: 7 });
    const doc = calls.find((c) => c.table === "documenti")!.payload as Record<string, unknown>;
    expect(doc).not.toHaveProperty("fatturazione");
    const righe = calls.find((c) => c.table === "righe_documento")!.payload as Record<string, unknown>[];
    expect(righe.map((r) => r.descrizione)).toEqual(["Riga ZZTEST"]);
  });

  it("con righe e fatturazione: registra quelle righe e i dati congelati", async () => {
    const { client, calls } = fakeClient();
    await saveDocumento(client, "site-zztest", DOC, {
      taskId: 7,
      totaliOverride: { totNetto: 5535, iva: 448.34, totaleCHF: 5983.34 },
      righeRowsOverride: [
        { posizione: 1, descrizione: "Copia 1", sconto: 10, totale_riga: 90 },
        { posizione: 2, descrizione: "Copia 2", sconto: null, totale_riga: 50 },
      ],
      fatturazione: { versione: 1 },
    });
    const doc = calls.find((c) => c.table === "documenti")!.payload as Record<string, unknown>;
    expect(doc).toMatchObject({ fatturazione: { versione: 1 }, tot_netto: 5535, totale_chf: 5983.34 });
    const righe = calls.find((c) => c.table === "righe_documento")!.payload as Record<string, unknown>[];
    expect(righe).toEqual([
      { documento_id: "zztest-doc", site_id: "site-zztest", posizione: 1, descrizione: "Copia 1", sconto: 10, totale_riga: 90 },
      { documento_id: "zztest-doc", site_id: "site-zztest", posizione: 2, descrizione: "Copia 2", sconto: null, totale_riga: 50 },
    ]);
  });
});
