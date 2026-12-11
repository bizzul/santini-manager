/**
 * @jest-environment jsdom
 *
 * Generatore v2, passi 1–2 (mockup 25–26): dati ZZTEST in memoria, rete finta.
 */
import React, { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { getVisibleDocumentTypes } from "@/lib/documenti/document-types";
import { emptyDraftV2, type GeneratoreDraftV2 } from "@/lib/documenti/generatore-v2";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";
import { PassoClienteV2 } from "../v2/passo-cliente-v2";
import { PassoPosizioniV2 } from "../v2/passo-posizioni-v2";
import { useAnteprimaV2, AnteprimaDocumentoV2 } from "../v2/generatore-layout-v2";

jest.mock("../catalog-line-configurator", () => ({ CatalogLineConfigurator: () => null }));
jest.mock("../template-categoria-picker", () => ({ TemplateCategoriaPicker: () => null }));

const CLIENTS = [
  {
    id: 9,
    businessName: "ZZTEST Immobiliare SA",
    address: "Via Stazione 8",
    zipCode: 6600,
    city: "Locarno",
    email: "info@zztest.example",
    contactPeople: [{ name: "Arch. ZZTEST Keller", phone: "+41 91 000 00 00" }],
  },
];

function Passo1({ initial, onNext = jest.fn() }: { initial?: Partial<GeneratoreDraftV2>; onNext?: () => void }) {
  const [draft, setDraft] = useState(emptyDraftV2({ entityId: null, ...initial }));
  return (
    <>
      <PassoClienteV2
        documentTypes={getVisibleDocumentTypes({ uiV2: true })}
        clients={CLIENTS}
        suppliers={[]}
        offers={[]}
        draft={draft}
        onChange={setDraft}
        onNext={onNext}
        onCancel={() => undefined}
      />
      <output data-testid="draft">{JSON.stringify(draft)}</output>
    </>
  );
}

describe("passo 1: cliente e oggetto", () => {
  it("cliente dall'anagrafica: riquadro precompilato, a.c.a. e apertura", () => {
    render(
      <Passo1
        initial={{
          entityId: 9,
          ragioneSociale: "ZZTEST Immobiliare SA",
          aca: "Arch. ZZTEST Keller",
        }}
      />,
    );
    expect(screen.getByText("Via Stazione 8, 6600 Locarno")).toBeTruthy();
    expect(screen.getByText("+41 91 000 00 00")).toBeTruthy();
    expect(screen.getByText("Gentile Arch. ZZTEST Keller,")).toBeTruthy();
  });

  it("tipo di documento, vostro ordine solo nella conferma, avanti solo con oggetto", () => {
    const onNext = jest.fn();
    render(<Passo1 initial={{ entityId: 9, ragioneSociale: "ZZTEST Immobiliare SA" }} onNext={onNext} />);
    expect(screen.queryByLabelText("Vostro ordine")).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: "Tipo di documento" })).getByRole("button", { name: "Conferma d'ordine" }));
    expect(screen.getByLabelText("Vostro ordine")).toBeTruthy();
    const avanti = screen.getByRole("button", { name: "Avanti: posizioni" });
    expect(avanti).toHaveProperty("disabled", true);
    expect(screen.getByText("Manca: oggetto")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Oggetto"), { target: { value: "ZZTEST app. 3" } });
    fireEvent.change(screen.getByLabelText("Vostro riferimento"), { target: { value: "Arch. M. Prova" } });
    expect(avanti).toHaveProperty("disabled", false);
    fireEvent.click(avanti);
    expect(onNext).toHaveBeenCalled();
    expect(JSON.parse(screen.getByTestId("draft").textContent!)).toMatchObject({
      tipoDocumento: "CONFERMA",
      oggetto: "ZZTEST app. 3",
      riferimento: "Arch. M. Prova",
    });
  });

  it("destinatario scritto a mano", () => {
    render(<Passo1 />);
    fireEvent.click(within(screen.getByRole("group", { name: "Destinatario" })).getByRole("button", { name: "Scritto a mano" }));
    fireEvent.change(screen.getByLabelText("Ragione sociale o nome"), { target: { value: "ZZTEST Condominio" } });
    expect(JSON.parse(screen.getByTestId("draft").textContent!)).toMatchObject({
      destMode: "manuale",
      ragioneSociale: "ZZTEST Condominio",
    });
  });
});

const RIGHE = [
  { descrizione: "Smaltimento ZZTEST", misure: null, unita: "forfait", quantita: 1, prezzoUnitario: 650, sconto: null, isTrasporto: false, articoloId: null, isNuovo: true },
  {
    descrizione: "Porta ZZTEST",
    descrizioneEstesa: "Porta in rovere massello ZZTEST.",
    misure: null,
    unita: "Pz.",
    quantita: 1,
    prezzoUnitario: 6850,
    sconto: null,
    isTrasporto: false,
    articoloId: 12,
    articoloSource: "sell_product",
    isNuovo: false,
    configurazione: { sellProductId: 12, larghezzaMm: 1000, altezzaMm: 2150 },
  },
  { descrizione: "Finestra ZZTEST", misure: null, unita: "Pz.", quantita: 2, prezzoUnitario: 0, sconto: null, isTrasporto: false, articoloId: 20, articoloSource: "sell_product", isNuovo: false },
];

function Passo2() {
  const form = useForm<DocumentoArricchito>({
    defaultValues: { tipoDocumento: "OFFERTA", righe: RIGHE } as unknown as DocumentoArricchito,
  });
  return (
    <PassoPosizioniV2
      form={form}
      domain="zztest"
      showDiscount={false}
      capitoli={{ "12": "Porte", "20": "Serramenti" }}
      riepilogoCliente={{ titolo: "ZZTEST Immobiliare SA · Arch. ZZTEST Keller", sotto: "ZZTEST app. 3" }}
      onEditCliente={() => undefined}
      onBack={() => undefined}
      onNext={() => undefined}
    />
  );
}

describe("passo 2: posizioni", () => {
  it("righe compatte raggruppate come nel PDF, con totali e da quotare", () => {
    render(<Passo2 />);
    expect(screen.getByText("3 righe · 1 da quotare")).toBeTruthy();
    expect(screen.getByText("1 Porte")).toBeTruthy();
    expect(screen.getByText("Totale 6'850.00")).toBeTruthy();
    expect(screen.getByText("3 Altre posizioni")).toBeTruthy();
    expect(screen.getByText("da quotare")).toBeTruthy();
    expect(screen.getByText("7'500.00")).toBeTruthy();
    // Pos. 1 = la porta (primo capitolo), come nel PDF.
    expect((screen.getByLabelText("Descrizione breve, posizione 1") as HTMLInputElement).value).toBe("Porta ZZTEST");
  });

  it("la riga si apre per testo lungo e misure; il prezzo si scrive", () => {
    render(<Passo2 />);
    fireEvent.click(screen.getByRole("button", { name: "Apri la posizione 1: testo lungo e misure" }));
    expect((screen.getByLabelText(/Testo lungo/) as HTMLTextAreaElement).value).toBe("Porta in rovere massello ZZTEST.");
    expect((screen.getByLabelText("Larghezza mm") as HTMLInputElement).value).toBe("1000");
    fireEvent.change(screen.getByLabelText("Prezzo, posizione 2"), { target: { value: "1690.5" } });
    expect(screen.getByText("Totale netto")).toBeTruthy();
    expect(screen.queryByText("+ 1 da quotare")).toBeNull();
  });
});

describe("anteprima", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    jest.useRealTimers();
  });

  function Harness({ oggetto }: { oggetto: string }) {
    const state = useAnteprimaV2({
      domain: "zztest",
      documento: { tipoDocumento: "OFFERTA", oggetto, righe: [] } as unknown as DocumentoArricchito,
      taskId: null,
      delayMs: 10,
    });
    return <AnteprimaDocumentoV2 state={state} />;
  }

  it("chiede il PDF al server e mostra la pagina; gli errori in chiaro", async () => {
    (global as { URL: typeof URL }).URL.createObjectURL = jest.fn(() => "blob:zztest");
    (global as { URL: typeof URL }).URL.revokeObjectURL = jest.fn();
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ pdf: btoa("%PDF"), capitoli: {} }) })
      .mockResolvedValueOnce({ ok: false, json: async () => ({ message: "Manca la conferma d'ordine." }) });
    global.fetch = fetchMock as unknown as typeof fetch;

    const { rerender } = render(<Harness oggetto="A" />);
    await waitFor(() => expect(screen.getByTitle("Anteprima del documento")).toBeTruthy());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/documenti/anteprima");
    await act(async () => rerender(<Harness oggetto="B" />));
    await waitFor(() => expect(screen.getByText(/Manca la conferma d'ordine\./)).toBeTruthy());
    // Resta l'ultima anteprima riuscita.
    expect(screen.getByTitle("Anteprima del documento")).toBeTruthy();
  });
});
