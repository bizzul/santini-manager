/**
 * @jest-environment jsdom
 *
 * «Modifica» dall'elenco Documenti (decisione di Matteo dell'11.12.2026):
 * - UI v2 accesa, offerta in bozza: si riapre il generatore v2 su quel
 *   documento (i salvataggi aggiornano lui e la sua card);
 * - UI v2 accesa, offerta definitiva o altro tipo: modulo di verifica di oggi;
 * - UI v2 spenta: modulo di verifica di oggi.
 * Dati ZZTEST in memoria.
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MediaCaptureProvider } from "@/components/media/media-capture-context";
import { DocumentiPageClient, type DocumentoListItem } from "../documenti-page-client";

jest.mock("@/lib/voice-document-prefill", () => ({ consumeVoiceDocumentPrefill: () => null }));
jest.mock("../categorie-selector", () => ({ CategorieSelector: () => null }));
// Menù a tendina come semplici pulsanti: le voci si cliccano direttamente.
jest.mock("@/components/ui/dropdown-menu", () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    DropdownMenu: Pass,
    DropdownMenuTrigger: Pass,
    DropdownMenuContent: Pass,
    DropdownMenuSeparator: () => null,
    DropdownMenuLabel: Pass,
    DropdownMenuItem: ({ children, onClick }: { children?: React.ReactNode; onClick?: () => void }) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
  };
});
// Elenco v2 ridotto alle righe con «Modifica»: si prova solo l'azione.
jest.mock("../v2/documenti-list-v2", () => ({
  DocumentiListV2: ({
    documenti,
    actions,
  }: {
    documenti: { id: string; oggetto: string | null }[];
    actions: { onEdit: (d: unknown) => void };
  }) => (
    <ul>
      {documenti.map((d) => (
        <li key={d.id}>
          <span>{d.oggetto}</span>
          <button type="button" onClick={() => actions.onEdit(d)}>
            Modifica
          </button>
        </li>
      ))}
    </ul>
  ),
}));
jest.mock("../offerta-wizard", () => ({
  OffertaWizard: (p: { documentoEsistente?: unknown; initialDraft?: unknown }) => (
    <output data-testid="wizard">
      {JSON.stringify({ documentoEsistente: p.documentoEsistente ?? null, initialDraft: p.initialDraft ?? null })}
    </output>
  ),
}));
jest.mock("../document-review-form", () => ({
  DocumentReviewForm: (p: { documentoId?: string | null }) => <output data-testid="verifica">{p.documentoId}</output>,
}));

beforeEach(() => {
  global.fetch = jest.fn(async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
});

const BOZZA = {
  id: "zztest-bozza",
  tipo_documento: "OFFERTA",
  numero: null,
  oggetto: "ZZTEST Residenza Al Lago",
  status: "draft",
  task_id: 501,
  totale_chf: 1081,
  created_at: "2026-12-11T08:00:00Z",
  corpo_testo: null,
  pdf_url: null,
  condizioni_pagamento: ["30 % alla conferma d'ordine"],
  termine_fornitura: null,
  note: null,
  cliente_id: 9,
  destinatario: { ragioneSociale: "ZZTEST Immobiliare SA", citta: "Locarno", riferimento: "Arch. M. Prova" },
  allegati: null,
  righe_documento: [],
} as unknown as DocumentoListItem;

const DEFINITIVA = { ...BOZZA, id: "zztest-def", status: "final", numero: "26 - 300", oggetto: "ZZTEST definitiva" };

function renderPage(uiV2Enabled: boolean) {
  return render(
    <MediaCaptureProvider>
      <DocumentiPageClient
        domain="zztest"
        siteId="site-zztest"
        templatesByType={{} as never}
        documenti={[BOZZA, DEFINITIVA]}
        clients={[{ id: 9, businessName: "ZZTEST Immobiliare SA", city: "Locarno" }] as never}
        suppliers={[]}
        offers={[{ id: 501, unique_code: "26-777-OFF", name: "ZZTEST" }] as never}
        uiV2Enabled={uiV2Enabled}
        documentiProjects={{}}
      />
    </MediaCaptureProvider>,
  );
}

/** «Modifica» della riga che contiene il testo dato. */
function modifica(testoRiga: string) {
  const riga = screen.getAllByText(testoRiga)[0].closest("tr, li, [role=row], div[data-row]") ?? document.body;
  const bottoni = Array.from(riga.querySelectorAll("button")).filter((b) => b.textContent?.trim() === "Modifica");
  fireEvent.click(bottoni[0]);
}

describe("«Modifica» di un'offerta dall'elenco", () => {
  it("UI v2, offerta in bozza: generatore v2 su quel documento", () => {
    renderPage(true);
    modifica("ZZTEST Residenza Al Lago");
    expect(screen.getByRole("heading", { name: "Modifica offerta" })).toBeTruthy();
    expect(screen.queryByTestId("verifica")).toBeNull();
    const props = JSON.parse(screen.getByTestId("wizard").textContent!);
    expect(props.documentoEsistente).toMatchObject({
      id: "zztest-bozza",
      taskId: 501,
      documento: {
        tipoDocumento: "OFFERTA",
        oggetto: "ZZTEST Residenza Al Lago",
        condizioniPagamento: ["30 % alla conferma d'ordine"],
        destinatario: { clienteId: 9, riferimento: "Arch. M. Prova" },
      },
    });
    expect(props.initialDraft).toMatchObject({
      destMode: "cliente",
      entityId: 9,
      ragioneSociale: "ZZTEST Immobiliare SA",
      riferimento: "Arch. M. Prova",
      oggetto: "ZZTEST Residenza Al Lago",
      taskId: 501,
      progettoCodice: "26-777-OFF",
    });
  });

  it("UI v2, offerta definitiva: modulo di verifica di oggi", () => {
    renderPage(true);
    modifica("ZZTEST definitiva");
    expect(screen.getByTestId("verifica").textContent).toBe("zztest-def");
    expect(screen.queryByTestId("wizard")).toBeNull();
  });

  it("UI v2 spenta: anche la bozza va nel modulo di verifica di oggi", () => {
    renderPage(false);
    modifica("ZZTEST Residenza Al Lago");
    expect(screen.getByTestId("verifica").textContent).toBe("zztest-bozza");
    expect(screen.queryByTestId("wizard")).toBeNull();
  });
});
