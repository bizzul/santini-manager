/**
 * @jest-environment jsdom
 *
 * L2-6, decisioni dell'11.12.2026: generatore v2.
 * - «Salva bozza» due volte e poi il salvataggio definitivo vanno sullo
 *   stesso documento e sulla stessa card (documentoId e taskId del primo).
 * - Cliente scritto a mano: «Salva bozza» e «Salva» spenti con il messaggio.
 * - Chiudere senza salvare non chiama il server.
 * Dati ZZTEST in memoria, rete finta.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MESSAGGIO_CLIENTE_ANAGRAFICA } from "@/lib/documenti/offerta-v2";
import { OffertaWizard } from "../offerta-wizard";

const toast = jest.fn();
jest.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }));
jest.mock("@/hooks/use-document-allegati", () => ({
  useDocumentAllegati: () => ({ allegati: [], setAllegati: jest.fn(), isUploading: false, uploadAttachment: jest.fn() }),
}));
jest.mock("../categorie-selector", () => ({ CategorieSelector: () => null }));
jest.mock("../v2/generatore-layout-v2", () => ({
  ...jest.requireActual("../v2/generatore-layout-v2"),
  GeneratoreLayoutV2: ({ children, preview }: { children: React.ReactNode; preview?: React.ReactNode }) => (
    <div data-testid="layout-v2" data-preview={preview ? "si" : "no"}>
      {children}
    </div>
  ),
  AnteprimaDocumentoV2: () => null,
  useAnteprimaV2: () => ({ capitoli: [] }),
}));
jest.mock("../v2/passo-posizioni-v2", () => ({
  PassoPosizioniV2: ({ onNext }: { onNext: () => void }) => (
    <button type="button" onClick={onNext}>
      Avanti: condizioni
    </button>
  ),
}));
jest.mock("../contesto-step", () => ({
  ContestoStep: ({ onElabora }: { onElabora: () => void }) => (
    <button type="button" onClick={onElabora} data-v2={String(jest.requireActual("../wizard-ui").useWizardV2())}>
      Elabora
    </button>
  ),
}));
jest.mock("../document-review-form", () => ({
  DocumentReviewForm: (p: Record<string, unknown>) => (
    <output data-testid="review" data-v2={String(jest.requireActual("../wizard-ui").useWizardV2())}>
      {JSON.stringify({
        documentoId: p.documentoId,
        taskId: p.taskId,
        saveBlockedReason: p.saveBlockedReason,
        extraSaveBody: p.extraSaveBody,
      })}
    </output>
  ),
}));

const CLIENTS = [
  { id: 9, businessName: "ZZTEST Immobiliare SA", address: "Via Stazione 8", zipCode: 6600, city: "Locarno" },
];

function renderWizard(
  initialDraft: Record<string, unknown>,
  documentoEsistente?: React.ComponentProps<typeof OffertaWizard>["documentoEsistente"],
) {
  return render(
    <OffertaWizard
      domain="zztest"
      siteId="site-zztest"
      clients={CLIENTS}
      suppliers={[]}
      offers={[]}
      templatesByType={{} as never}
      onCancel={jest.fn()}
      uiV2Enabled
      initialDraft={initialDraft}
      documentoEsistente={documentoEsistente}
    />,
  );
}

const risposta = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });

describe("generatore v2: «Salva bozza»", () => {
  let fetchMock: jest.Mock;
  beforeEach(() => {
    toast.mockClear();
    fetchMock = jest.fn();
    global.fetch = fetchMock as never;
    window.scrollTo = jest.fn();
  });

  it("due bozze e il definitivo: stesso documento, stessa card", async () => {
    fetchMock
      .mockImplementationOnce(() =>
        risposta({ documento: { id: "doc-zztest", taskId: 501, offerCreated: true, offerCode: "26-777-OFF" } }),
      )
      .mockImplementationOnce(() => risposta({ documento: { id: "doc-zztest", taskId: 501, offerCreated: false } }));

    renderWizard({
      entityId: 9,
      ragioneSociale: "ZZTEST Immobiliare SA",
      oggetto: "ZZTEST Residenza Al Lago",
      indirizzoLavori: "Via Cantonale 14, 6648 Minusio",
    });

    fireEvent.click(screen.getByRole("button", { name: "Salva bozza" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const primo = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/documenti");
    expect(primo).toMatchObject({
      origine: "generatore_v2",
      stato: "bozza",
      tipoDocumento: "OFFERTA",
      oggetto: "ZZTEST Residenza Al Lago",
      destinatario: { clienteId: 9 },
      indirizzoLavori: "Via Cantonale 14, 6648 Minusio",
    });
    expect(primo.documentoId).toBeUndefined();
    expect(primo.taskId).toBeUndefined();
    // La card è nata: il passo 1 la mostra, non propone più di crearla.
    await waitFor(() => expect(screen.getByText(/26-777-OFF · nuovo, nel Kanban Offerte/)).toBeTruthy());

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Salva bozza" }));
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const secondo = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondo).toMatchObject({ stato: "bozza", documentoId: "doc-zztest", taskId: 501 });
    // L'indirizzo continua ad andare alla card nata con la bozza.
    expect(secondo.indirizzoLavori).toBe("Via Cantonale 14, 6648 Minusio");

    // Fino alla verifica: il salvataggio definitivo usa lo stesso documento e la stessa card.
    fireEvent.click(screen.getByRole("button", { name: "Avanti: posizioni" }));
    fireEvent.click(screen.getByRole("button", { name: "Avanti: condizioni" }));
    const elabora = screen.getByRole("button", { name: "Elabora" });
    expect(elabora.closest("[data-testid='layout-v2']")?.getAttribute("data-preview")).toBe("si");
    expect(elabora.getAttribute("data-v2")).toBe("true");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Elabora" }));
    });
    // Passi 3 e 4 come i passi 1–2: due colonne con l'anteprima, scala v2.
    const reviewEl = screen.getByTestId("review");
    expect(reviewEl.closest("[data-testid='layout-v2']")?.getAttribute("data-preview")).toBe("si");
    expect(reviewEl.getAttribute("data-v2")).toBe("true");
    const review = JSON.parse(reviewEl.textContent!);
    expect(review).toEqual({
      documentoId: "doc-zztest",
      taskId: 501,
      saveBlockedReason: null,
      extraSaveBody: { origine: "generatore_v2", stato: "definitivo" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("cliente scritto a mano: nessun messaggio all'apertura; dopo un tentativo, sotto il campo e nessuna chiamata", async () => {
    renderWizard({ destMode: "manuale", entityId: null, ragioneSociale: "ZZTEST Nuovo Cliente", oggetto: "ZZTEST" });
    expect(screen.queryByText(MESSAGGIO_CLIENTE_ANAGRAFICA)).toBeNull();
    const bottone = screen.getByRole("button", { name: "Salva bozza" });
    expect(bottone).toHaveProperty("disabled", false);
    await act(async () => {
      fireEvent.click(bottone);
    });
    const msg = screen.getByText(MESSAGGIO_CLIENTE_ANAGRAFICA);
    expect(msg.id).toBe("gen-cliente-errore");
    // Sotto il campo del destinatario, non nella testata accanto a «Salva bozza».
    expect(msg.closest("[data-gen-panel], section, fieldset, div")?.contains(screen.getByLabelText("Ragione sociale o nome"))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cliente scritto a mano: «Avanti» non passa al passo 2 e mostra il messaggio", () => {
    renderWizard({ destMode: "manuale", entityId: null, ragioneSociale: "ZZTEST Nuovo Cliente", oggetto: "ZZTEST" });
    fireEvent.click(screen.getByRole("button", { name: "Avanti: posizioni" }));
    expect(screen.getByText(MESSAGGIO_CLIENTE_ANAGRAFICA)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Avanti: condizioni" })).toBeNull();
  });

  it("senza salvare non parte nessuna chiamata di salvataggio", () => {
    const { unmount } = renderWizard({ entityId: 9, ragioneSociale: "ZZTEST Immobiliare SA", oggetto: "ZZTEST" });
    unmount();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("documento riaperto dall'elenco: i salvataggi vanno su quel documento e la sua card", async () => {
    fetchMock.mockImplementation(() => risposta({ documento: { id: "doc-bozza", taskId: 501, offerCreated: false } }));
    const documento = {
      tipoDocumento: "OFFERTA",
      destinatario: { ragioneSociale: "ZZTEST Immobiliare SA", clienteId: 9, isNuovo: false },
      oggetto: "ZZTEST Residenza Al Lago",
      righe: [],
      condizioniPagamento: ["30 % alla conferma d'ordine"],
    } as never;
    renderWizard(
      { entityId: 9, ragioneSociale: "ZZTEST Immobiliare SA", oggetto: "ZZTEST Residenza Al Lago", taskId: 501 },
      { id: "doc-bozza", taskId: 501, documento },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Salva bozza" }));
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      documentoId: "doc-bozza",
      taskId: 501,
      stato: "bozza",
      condizioniPagamento: ["30 % alla conferma d'ordine"],
    });
  });
});
