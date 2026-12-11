/**
 * @jest-environment jsdom
 *
 * Flag `ui_v2_enabled`: spento = elenco di oggi; acceso = elenco v2.
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MediaCaptureProvider } from "@/components/media/media-capture-context";
import { DocumentiPageClient, type DocumentoListItem } from "../documenti-page-client";

jest.mock("@/lib/voice-document-prefill", () => ({ consumeVoiceDocumentPrefill: () => null }));
jest.mock("../categorie-selector", () => ({ CategorieSelector: () => null }));

beforeEach(() => {
  global.fetch = jest.fn(async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
});

const DOC = {
  id: "zztest-1",
  tipo_documento: "OFFERTA",
  numero: "26 - 214",
  oggetto: "ZZTEST Residenza",
  status: "final",
  task_id: 7,
  totale_chf: 1000,
  created_at: "2026-09-02T08:00:00Z",
  corpo_testo: null,
  pdf_url: null,
  condizioni_pagamento: [],
  termine_fornitura: null,
  note: null,
  cliente_id: null,
  destinatario: { ragioneSociale: "ZZTEST SA" },
  allegati: null,
  righe_documento: [],
} as DocumentoListItem;

const CLIENTE = {
  id: 9,
  businessName: "ZZTEST Immobiliare SA",
  address: "Via Stazione 8",
  zipCode: 6600,
  city: "Locarno",
  contactPeople: [{ name: "Arch. ZZTEST Keller" }],
};

function renderPage(
  uiV2Enabled?: boolean,
  pdfSoloAnteprima = false,
  newPrefill: React.ComponentProps<typeof DocumentiPageClient>["newPrefill"] = null,
) {
  return render(
    <MediaCaptureProvider>
    <DocumentiPageClient
      domain="zztest"
      siteId="site-zztest"
      templatesByType={{} as never}
      documenti={[DOC]}
      clients={[CLIENTE] as never}
      suppliers={[]}
      offers={[]}
      uiV2Enabled={uiV2Enabled}
      documentiProjects={{ 7: { id: 7, code: "26-214", statusText: null } }}
      pdfSoloAnteprima={pdfSoloAnteprima}
      newPrefill={newPrefill}
    />
    </MediaCaptureProvider>,
  );
}

describe("DocumentiPageClient: elenco secondo il flag", () => {
  it("UI v2 spenta (o non indicata): elenco di oggi", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Generatore documenti" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Tipo" })).toBeNull();
  });

  it("UI v2 accesa: elenco v2", () => {
    renderPage(true);
    expect(screen.getByRole("heading", { name: "Documenti" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Tipo" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "26-214" }).length).toBeGreaterThan(0);
  });

  it("UI v2 accesa: «Nuovo documento» apre il generatore v2 con l'anteprima", () => {
    renderPage(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Nuovo documento" })[0]);
    expect(screen.getByRole("heading", { name: "Nuovo documento" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Cliente e oggetto/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Anteprima" })).toBeTruthy();
  });

  it("UI v2 spenta: «Nuovo documento» apre il wizard di oggi, senza anteprima", () => {
    renderPage(false);
    fireEvent.click(screen.getAllByRole("button", { name: "Nuovo documento" })[0]);
    expect(screen.getByRole("heading", { name: "Generatore documenti" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Impostazione/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Anteprima" })).toBeNull();
    expect(global.fetch).not.toHaveBeenCalledWith("/api/documenti/anteprima", expect.anything());
  });

  it("DOCUMENTI_LAYOUT_V2_FORCE: il PDF si apre solo in anteprima (?anteprima=1), niente «Rigenera PDF»", async () => {
    const win = { location: { href: "" }, close: jest.fn() };
    window.open = jest.fn(() => win) as unknown as typeof window.open;
    URL.createObjectURL = jest.fn(() => "blob:zztest");
    global.fetch = jest.fn(async () => ({ ok: true, blob: async () => new Blob(["%PDF"]) })) as unknown as typeof fetch;
    renderPage(true, true);
    const button = screen.getAllByRole("button", { name: "Apri l'anteprima del PDF di Offerta 26 - 214" })[0];
    fireEvent.click(button);
    await screen.findAllByRole("button", { name: "Apri l'anteprima del PDF di Offerta 26 - 214" });
    await new Promise((r) => setTimeout(r, 0));
    expect(global.fetch).toHaveBeenCalledWith("/api/documenti/zztest-1/pdf?anteprima=1", expect.anything());
    expect(win.location.href).toBe("blob:zztest");
    expect(screen.queryByText("Rigenera PDF")).toBeNull();
  });

  it("«Nuova offerta» da Kanban Offerte o scheda cliente: generatore con cliente, nuovo progetto e indirizzo dei lavori", () => {
    renderPage(true, false, { tipoDocumento: "OFFERTA", clientId: 9 });
    expect(screen.getByRole("heading", { name: "Nuova offerta" })).toBeTruthy();
    expect(screen.getAllByText("ZZTEST Immobiliare SA").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Nuovo progetto nel Kanban Offerte").length).toBeGreaterThan(0);
    expect(screen.getByText(/nasce la card nel Kanban Offerte/)).toBeTruthy();
    expect(screen.getByLabelText("Indirizzo dei lavori")).toBeTruthy();
  });

  it("UI v2 spenta: il parametro di nuova offerta non cambia nulla", () => {
    renderPage(false, false, { tipoDocumento: "OFFERTA", clientId: 9 });
    expect(screen.getByRole("heading", { name: "Generatore documenti" })).toBeTruthy();
    expect(screen.queryByText("Nuovo progetto nel Kanban Offerte")).toBeNull();
  });
});
