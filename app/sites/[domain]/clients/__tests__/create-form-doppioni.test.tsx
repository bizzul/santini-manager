/**
 * @jest-environment jsdom
 *
 * L2-6: «Nuovo cliente» dal generatore v2. Prima di creare, un cliente con
 * lo stesso nome viene proposto; il cliente creato torna al generatore.
 * Senza `doppioni` il form si comporta come prima. Dati ZZTEST, nessuna
 * scrittura: l'azione di creazione è finta.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CreateClientForm from "../createForm";
import { createItem } from "../actions/create-item.action";

jest.mock("next/navigation", () => ({
  useParams: () => ({ domain: "zztest" }),
  useRouter: () => ({ refresh: jest.fn() }),
}));
jest.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: jest.fn() }) }));
jest.mock("../actions/create-item.action", () => ({ createItem: jest.fn() }));
// Campi minimi del form vero: ragione sociale e indirizzo obbligatorio.
jest.mock("@/components/clients/forms/main-client-form", () => ({
  MainClientForm: ({ form }: { form: { register: (n: string) => object } }) => (
    <>
      <input aria-label="Ragione sociale" {...form.register("businessName")} />
      <input aria-label="Indirizzo" {...form.register("address")} />
      <input aria-label="Località" {...form.register("city")} />
      <input aria-label="NPA" {...form.register("zipCode")} />
      <button type="submit">Salva</button>
    </>
  ),
}));

const CLIENTI = [{ id: 9, businessName: "Rossi SA", city: "Bellinzona" }];

async function compila(nome: string) {
  fireEvent.change(screen.getByLabelText("Ragione sociale"), { target: { value: nome } });
  fireEvent.change(screen.getByLabelText("Indirizzo"), { target: { value: "Via ZZTEST 1" } });
  fireEvent.change(screen.getByLabelText("Località"), { target: { value: "Bellinzona" } });
  fireEvent.change(screen.getByLabelText("NPA"), { target: { value: "6500" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Salva" }));
  });
}

describe("nuovo cliente: doppioni", () => {
  beforeEach(() => jest.mocked(createItem).mockReset());

  it("stesso nome: propone il cliente esistente e non crea", async () => {
    const onUsa = jest.fn();
    render(<CreateClientForm handleClose={jest.fn()} doppioni={{ clienti: CLIENTI, onUsa }} />);
    await compila("ROSSI S.A.");
    expect(screen.getByText("Esiste già Rossi SA, Bellinzona: usarlo?")).toBeTruthy();
    expect(createItem).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Usa questo cliente" }));
    expect(onUsa).toHaveBeenCalledWith(CLIENTI[0]);
  });

  it("«Crea comunque»: crea e restituisce il cliente nuovo", async () => {
    jest.mocked(createItem).mockResolvedValue({ success: true, data: { id: 77, businessName: "Rossi SA" } } as never);
    const onCreato = jest.fn();
    const handleClose = jest.fn();
    render(
      <CreateClientForm handleClose={handleClose} doppioni={{ clienti: CLIENTI, onUsa: jest.fn() }} onCreato={onCreato} />,
    );
    await compila("Rossi SA");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Crea comunque" }));
    });
    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(1));
    expect(onCreato).toHaveBeenCalledWith({ id: 77, businessName: "Rossi SA" });
    expect(handleClose).toHaveBeenCalledWith(true);
  });

  it("nome nuovo: crea subito", async () => {
    jest.mocked(createItem).mockResolvedValue({ success: true, data: { id: 78 } } as never);
    const onCreato = jest.fn();
    render(<CreateClientForm handleClose={jest.fn()} doppioni={{ clienti: CLIENTI, onUsa: jest.fn() }} onCreato={onCreato} />);
    await compila("ZZTEST Bianchi SA");
    await waitFor(() => expect(onCreato).toHaveBeenCalledWith({ id: 78 }));
  });

  it("senza doppioni (anagrafica di oggi): nessuna domanda, crea", async () => {
    jest.mocked(createItem).mockResolvedValue({ success: true, data: { id: 79 } } as never);
    render(<CreateClientForm handleClose={jest.fn()} />);
    await compila("Rossi SA");
    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Esiste già/)).toBeNull();
  });
});
