/**
 * @jest-environment jsdom
 *
 * Punto B13: nel generatore v2 «Categorie da offrire» ha una sola card e un
 * solo titolo (quello del riquadro del passo 1). Senza `incorporato` il
 * selettore resta quello di oggi, con la sua card e il suo titolo.
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import { CategorieSelector } from "../categorie-selector";

jest.mock("@/lib/documenti/offerta-template", () => ({
  ...jest.requireActual("@/lib/documenti/offerta-template"),
  fetchOffertaTemplates: jest.fn(async () => [
    { id: "t1", categoria: "ZZTEST Finestre", righe: [{}, {}] },
    { id: "t2", categoria: "ZZTEST Porte", righe: [{}] },
  ]),
}));

describe("CategorieSelector", () => {
  it("incorporato: nessun titolo proprio, solo il riepilogo e le categorie", async () => {
    render(<CategorieSelector domain="zztest" value={["t1"]} onChange={jest.fn()} incorporato />);
    expect(await screen.findByText("ZZTEST Finestre")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Categorie da offrire" })).toBeNull();
    expect(screen.getByText("1 selezionate · 2 righe base")).toBeTruthy();
  });

  it("senza incorporato: card e titolo di oggi", async () => {
    render(<CategorieSelector domain="zztest" value={[]} onChange={jest.fn()} />);
    expect(await screen.findByRole("heading", { name: "Categorie da offrire" })).toBeTruthy();
  });
});
