/**
 * @jest-environment node
 *
 * POST /api/documenti con le fatture di UI v2: tutto in memoria, il
 * salvataggio è finto (nessuna scrittura).
 */
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/utils/supabase/server", () => ({ createClient: jest.fn(), createServiceClient: jest.fn() }));
jest.mock("@/lib/site-context", () => ({
  getSiteContext: jest.fn(),
  getSiteContextFromDomain: jest.fn(async () => ({ siteId: "site-zztest" })),
}));
jest.mock("@/lib/documenti/save-document", () => ({
  saveDocumento: jest.fn(async () => ({ id: "doc-zztest", numero: "26 - 240", anno: 2026 })),
}));
jest.mock("@/lib/documenti/fetch-site-documenti", () => ({ fetchSiteDocumenti: jest.fn() }));
jest.mock("@/lib/documenti/create-offer-task-from-document", () => ({
  createOfferTaskFromDocument: jest.fn(),
  shouldCreateOfferTaskForDocument: jest.fn(() => false),
  offerNameFromDocument: jest.fn(() => "ZZTEST"),
  OfferKanbanNotConfiguredError: class extends Error {},
}));
jest.mock("@/lib/ui-version-settings.server", () => ({ getUiV2EnabledForSite: jest.fn() }));
jest.mock("@/lib/documenti/layout-v2/fatture.server", () => ({
  loadDocumentiCard: jest.fn(),
  hasFatturazioneColumn: jest.fn(async () => false),
  hasDocumentiColumn: jest.fn(async () => false),
  loadFatturaCongelata: jest.fn(async () => null),
  loadRigheDocumento: jest.fn(async () => []),
}));

import { NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { saveDocumento } from "@/lib/documenti/save-document";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import {
  hasDocumentiColumn,
  hasFatturazioneColumn,
  loadDocumentiCard,
  loadRigheDocumento,
} from "@/lib/documenti/layout-v2/fatture.server";
import { MESSAGGIO_SENZA_CONFERMA, MESSAGGIO_SENZA_PROGETTO } from "@/lib/documenti/layout-v2/fatture";
import { POST } from "@/app/api/documenti/route";
import {
  createOfferTaskFromDocument,
  shouldCreateOfferTaskForDocument,
} from "@/lib/documenti/create-offer-task-from-document";
import { ZZTEST_ACCONTO_DOC, ZZTEST_CONFERMA_DOC, ZZTEST_RIGHE } from "../fixtures/layout-v2-zztest";

function body(tipoDocumento: string, taskId: number | null = 7) {
  return {
    tipoDocumento,
    taskId,
    destinatario: { ragioneSociale: "ZZTEST SA", aca: null, via: null, cap: null, citta: null, clienteId: null, isNuovo: false },
    oggetto: "ZZTEST",
    righe: [
      {
        descrizione: "Supplemento ZZTEST",
        misure: null,
        unita: "Pz.",
        quantita: 1,
        prezzoUnitario: 320,
        sconto: null,
        isTrasporto: false,
        articoloId: null,
        isNuovo: false,
      },
    ],
    condizioniPagamento: ["30 giorni netto"],
  };
}

async function post(payload: unknown, opts: { uiV2: boolean; docs?: unknown[] }) {
  jest.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "user-zztest" } } }) },
  } as never);
  jest.mocked(createServiceClient).mockReturnValue({} as never);
  jest.mocked(getUiV2EnabledForSite).mockResolvedValue(opts.uiV2);
  jest.mocked(loadDocumentiCard).mockResolvedValue((opts.docs ?? []) as never);
  const req = new NextRequest("http://localhost/api/documenti", {
    method: "POST",
    headers: { "x-site-domain": "zztest", "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return POST(req);
}

describe("POST /api/documenti: fatture di UI v2", () => {
  beforeEach(() => jest.clearAllMocks());

  it("UI v2 spenta: tipo rifiutato, nessun documento", async () => {
    const res = await post(body("FATTURA_ACCONTO"), { uiV2: false, docs: [ZZTEST_CONFERMA_DOC] });
    expect(res.status).toBe(400);
    expect(saveDocumento).not.toHaveBeenCalled();
  });

  it("senza conferma definitiva: 422, nessun documento", async () => {
    const res = await post(body("FATTURA_ACCONTO"), {
      uiV2: true,
      docs: [{ ...ZZTEST_CONFERMA_DOC, status: "draft" }],
    });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe(MESSAGGIO_SENZA_CONFERMA);
    expect(saveDocumento).not.toHaveBeenCalled();
  });

  it("senza progetto: 422, nessun documento", async () => {
    const res = await post(body("FATTURA_FINALE", null), { uiV2: true });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe(MESSAGGIO_SENZA_PROGETTO);
    expect(saveDocumento).not.toHaveBeenCalled();
  });

  it("acconto: la riga salvata è quella calcolata dalla conferma", async () => {
    const res = await post(body("FATTURA_ACCONTO"), { uiV2: true, docs: [ZZTEST_CONFERMA_DOC] });
    expect(res.status).toBe(200);
    const [, , documento, options] = jest.mocked(saveDocumento).mock.calls[0];
    expect(documento.righe).toEqual([
      expect.objectContaining({ descrizione: "Acconto 30 % sulla conferma d'ordine 26 - 231", prezzoUnitario: 5535 }),
    ]);
    expect(options).not.toHaveProperty("totaliOverride");
  });

  it("finale: righe = supplementi, totale registrato = saldo", async () => {
    const res = await post(body("FATTURA_FINALE"), { uiV2: true, docs: [ZZTEST_CONFERMA_DOC, ZZTEST_ACCONTO_DOC] });
    expect(res.status).toBe(200);
    const [, , documento, options] = jest.mocked(saveDocumento).mock.calls[0];
    expect(documento.righe).toHaveLength(1);
    expect(options?.totaliOverride).toEqual({ totNetto: 18770, iva: 1520.37, totaleCHF: 14307.03 });
  });

  it("tipi di oggi: nessuna lettura in più, salvataggio come prima", async () => {
    const res = await post(body("FATTURA"), { uiV2: true });
    expect(res.status).toBe(200);
    expect(getUiV2EnabledForSite).not.toHaveBeenCalled();
    expect(loadDocumentiCard).not.toHaveBeenCalled();
    const [, , , options] = jest.mocked(saveDocumento).mock.calls[0];
    expect(options).toEqual({ sourceText: undefined, taskId: 7, status: "final", documentoId: undefined });
  });

  it("colonna fatturazione presente, acconto: posizioni della conferma copiate e conferma registrata", async () => {
    jest.mocked(hasFatturazioneColumn).mockResolvedValueOnce(true);
    jest.mocked(loadRigheDocumento).mockResolvedValueOnce(ZZTEST_RIGHE as never);
    const res = await post(body("FATTURA_ACCONTO"), { uiV2: true, docs: [ZZTEST_CONFERMA_DOC] });
    expect(res.status).toBe(200);
    expect(loadRigheDocumento).toHaveBeenCalledWith(expect.anything(), "zztest-conferma");
    const [, , , options] = jest.mocked(saveDocumento).mock.calls[0];
    expect(options?.righeRowsOverride).toHaveLength(ZZTEST_RIGHE.length);
    expect(options?.righeRowsOverride?.[0]).toMatchObject({
      posizione: 1,
      descrizione: "Porta d'entrata in rovere, 1 anta",
      descrizione_estesa: null,
    });
    expect(options?.totaliOverride).toEqual({ totNetto: 5535, iva: 448.34, totaleCHF: 5983.34 });
    expect(options?.fatturazione).toMatchObject({ conferma: { id: "zztest-conferma" }, acconto: { percentuale: 30 } });
  });

  it("colonna fatturazione presente, finale: copie + supplementi, saldo registrato", async () => {
    jest.mocked(hasFatturazioneColumn).mockResolvedValueOnce(true);
    jest.mocked(loadRigheDocumento).mockResolvedValueOnce(ZZTEST_RIGHE as never);
    const res = await post(body("FATTURA_FINALE"), { uiV2: true, docs: [ZZTEST_CONFERMA_DOC, ZZTEST_ACCONTO_DOC] });
    expect(res.status).toBe(200);
    const [, , , options] = jest.mocked(saveDocumento).mock.calls[0];
    expect(options?.righeRowsOverride).toHaveLength(ZZTEST_RIGHE.length + 1);
    expect(options?.righeRowsOverride?.[ZZTEST_RIGHE.length]).toMatchObject({ descrizione: "Supplemento ZZTEST" });
    expect(options?.totaliOverride).toEqual({ totNetto: 18770, iva: 1520.37, totaleCHF: 14307.03 });
    expect(options?.fatturazione).toMatchObject({ righeConferma: ZZTEST_RIGHE.length, acconti: [{ id: "zztest-acconto" }] });
  });

  describe("conferma d'ordine con piano di pagamento", () => {
    const piano = (percentuali: number[]) => ({
      versione: 1,
      rate: percentuali.map((p, i) => ({ n: i + 1, etichetta: "", percentuale: p, importo: null, momento: "conferma" })),
      saldo: { momento: "collaudo", giorni: 30 },
    });
    const conferma = (p: unknown) => ({
      ...body("CONFERMA"),
      righe: [{ ...body("CONFERMA").righe[0], prezzoUnitario: 18450 }],
      condizioniPagamento: ["testo scritto a mano"],
      pianoPagamento: p,
    });

    it("piano oltre il 100 %: 422, nessun documento", async () => {
      const res = await post(conferma(piano([60, 50])), { uiV2: true });
      expect(res.status).toBe(422);
      expect((await res.json()).error).toMatch(/supera il 100 %/);
      expect(saveDocumento).not.toHaveBeenCalled();
    });

    it("colonne assenti: testo «Pagamento» dal piano, piano non registrato (una rata)", async () => {
      const res = await post(conferma(piano([30, 40])), { uiV2: true });
      expect(res.status).toBe(200);
      const [, , documento, options] = jest.mocked(saveDocumento).mock.calls[0];
      expect(documento.condizioniPagamento).toEqual([
        "Acconto 1: 30 % alla conferma d'ordine",
        "Acconto 2: 40 % alla conferma d'ordine",
        "Saldo: 30 % a collaudo, 30 giorni netto",
      ]);
      expect(options).not.toHaveProperty("pianoPagamento");
    });

    it("colonne presenti: piano registrato nella conferma", async () => {
      jest.mocked(hasDocumentiColumn).mockResolvedValue(true);
      const res = await post(conferma(piano([30, 40])), { uiV2: true });
      expect(res.status).toBe(200);
      const [, , , options] = jest.mocked(saveDocumento).mock.calls[0];
      expect(options?.pianoPagamento).toMatchObject({ rate: [{ n: 1, percentuale: 30 }, { n: 2, percentuale: 40 }] });
      jest.mocked(hasDocumentiColumn).mockResolvedValue(false);
    });

    it("conferma senza piano: salvataggio invariato", async () => {
      const { pianoPagamento: _p, ...senza } = conferma(null);
      const res = await post(senza, { uiV2: true });
      expect(res.status).toBe(200);
      const [, , documento, options] = jest.mocked(saveDocumento).mock.calls[0];
      expect(documento.condizioniPagamento).toEqual(["testo scritto a mano"]);
      expect(options).toEqual({ sourceText: undefined, taskId: 7, status: "final", documentoId: undefined });
      expect(hasDocumentiColumn).not.toHaveBeenCalled();
    });
  });

  it("nuova offerta (L2-6): card e documento nascono insieme, con l'indirizzo dei lavori", async () => {
    jest.mocked(shouldCreateOfferTaskForDocument).mockReturnValueOnce(true);
    jest.mocked(createOfferTaskFromDocument).mockResolvedValueOnce({ taskId: 501, uniqueCode: "26-999-OFF" });
    const res = await post(
      { ...body("OFFERTA", null), indirizzoLavori: "Via Cantonale 14, 6648 Minusio" },
      { uiV2: true },
    );
    expect(res.status).toBe(200);
    const [, , documentoCard] = jest.mocked(createOfferTaskFromDocument).mock.calls[0];
    expect(documentoCard.indirizzoLavori).toBe("Via Cantonale 14, 6648 Minusio");
    const [, , , options] = jest.mocked(saveDocumento).mock.calls[0];
    expect(options?.taskId).toBe(501);
    expect((await res.json()).documento).toMatchObject({ taskId: 501, offerCode: "26-999-OFF", offerCreated: true });
  });
});
