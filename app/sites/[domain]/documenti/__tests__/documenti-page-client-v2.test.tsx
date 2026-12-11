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

function renderPage(uiV2Enabled?: boolean) {
  return render(
    <MediaCaptureProvider>
    <DocumentiPageClient
      domain="zztest"
      siteId="site-zztest"
      templatesByType={{} as never}
      documenti={[DOC]}
      clients={[]}
      suppliers={[]}
      offers={[]}
      uiV2Enabled={uiV2Enabled}
      documentiProjects={{ 7: { id: 7, code: "26-214", statusText: null } }}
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
});
