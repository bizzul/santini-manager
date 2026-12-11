/**
 * @jest-environment jsdom
 *
 * Editor del piano di pagamento (passo «Condizioni» della conferma, UI v2):
 * aggiungi, togli, % o importo, momento, totale del piano. Dati ZZTEST.
 */
import React, { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { PianoPagamento } from "@/lib/documenti/piano-pagamento";
import { PianoPagamentoV2 } from "../v2/piano-pagamento-v2";

jest.mock("../catalog-line-configurator", () => ({ CatalogLineConfigurator: () => null }));
jest.mock("../template-categoria-picker", () => ({ TemplateCategoriaPicker: () => null }));

const PIANO: PianoPagamento = {
  versione: 1,
  rate: [{ n: 1, etichetta: "", percentuale: 30, importo: null, momento: "conferma", data: null }],
  saldo: { momento: "collaudo", data: null, giorni: 30 },
};

function Harness({ onPiano }: { onPiano: (p: PianoPagamento) => void }) {
  const [piano, setPiano] = useState(PIANO);
  return (
    <PianoPagamentoV2
      piano={piano}
      nettoConferma={18450}
      onChange={(p) => {
        setPiano(p);
        onPiano(p);
      }}
    />
  );
}

describe("PianoPagamentoV2", () => {
  it("aggiungo una rata del 40 % prima della posa: totale 70 %, saldo 30 %", () => {
    const onPiano = jest.fn();
    render(<Harness onPiano={onPiano} />);
    expect(screen.getByTestId("piano-totale").textContent).toBe("30 % · CHF 5'535.00");

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi rata" }));
    fireEvent.change(screen.getByLabelText("Percentuale, Acconto 2"), { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText("Momento, Acconto 2"), { target: { value: "posa" } });

    expect(screen.getByTestId("piano-totale").textContent).toBe("70 % · CHF 12'915.00");
    expect(screen.getByText(/Acconto 2: 40 % prima della posa/)).toBeTruthy();
    expect(onPiano.mock.calls.at(-1)[0].rate[1]).toMatchObject({ n: 2, percentuale: 40, momento: "posa" });
  });

  it("importo fisso in CHF e rata tolta: rate rinumerate", () => {
    const onPiano = jest.fn();
    render(<Harness onPiano={onPiano} />);
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi rata" }));
    fireEvent.change(screen.getByLabelText("Tipo, Acconto 2"), { target: { value: "chf" } });
    fireEvent.change(screen.getByLabelText("Importo CHF, Acconto 2"), { target: { value: "5000" } });
    expect(onPiano.mock.calls.at(-1)[0].rate[1]).toMatchObject({ importo: 5000, percentuale: null });

    fireEvent.click(screen.getByRole("button", { name: "Togli Acconto 1" }));
    const ultimo = onPiano.mock.calls.at(-1)[0] as PianoPagamento;
    expect(ultimo.rate).toEqual([expect.objectContaining({ n: 1, importo: 5000 })]);
  });

  it("piano oltre il 100 %: errore visibile", () => {
    render(<Harness onPiano={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi rata" }));
    fireEvent.change(screen.getByLabelText("Percentuale, Acconto 2"), { target: { value: "80" } });
    expect(within(screen.getByRole("alert")).getByText(/supera il 100 %/)).toBeTruthy();
  });
});
