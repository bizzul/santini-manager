/**
 * @jest-environment jsdom
 *
 * Punto C19: i campi data di UI v2 si leggono e si scrivono in gg.mm.aaaa,
 * qualunque sia la lingua del browser; il valore resta aaaa-mm-gg.
 */
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { DateInputV2 } from "../date-input";
import { parseDateCH } from "@/lib/ui-v2/format";

describe("parseDateCH", () => {
  it.each([
    ["04.12.2026", "2026-12-04"],
    ["4.12.26", "2026-12-04"],
    ["04/12/2026", "2026-12-04"],
    ["04122026", "2026-12-04"],
    ["31.02.2027", null],
    ["domani", null],
  ])("%s -> %s", (testo, atteso) => {
    expect(parseDateCH(testo)).toBe(atteso);
  });
});

function Campo({ iniziale, onCambio }: { iniziale: string; onCambio: (v: string) => void }) {
  const [v, setV] = useState(iniziale);
  return (
    <DateInputV2
      aria-label="Data di posa"
      value={v}
      onValueChange={(x) => {
        setV(x);
        onCambio(x);
      }}
    />
  );
}

describe("DateInputV2", () => {
  it("mostra gg.mm.aaaa e restituisce aaaa-mm-gg", () => {
    const onCambio = jest.fn();
    render(<Campo iniziale="2026-12-04" onCambio={onCambio} />);
    const campo = screen.getByRole("textbox", { name: "Data di posa" }) as HTMLInputElement;
    expect(campo.value).toBe("04.12.2026");
    fireEvent.change(campo, { target: { value: "2.4.27" } });
    fireEvent.blur(campo);
    expect(onCambio).toHaveBeenCalledWith("2027-04-02");
    expect(campo.value).toBe("02.04.2027");
  });

  it("testo non valido: torna alla data di prima, nessun cambio", () => {
    const onCambio = jest.fn();
    render(<Campo iniziale="2026-12-04" onCambio={onCambio} />);
    const campo = screen.getByRole("textbox", { name: "Data di posa" }) as HTMLInputElement;
    fireEvent.change(campo, { target: { value: "31.02.2027" } });
    fireEvent.blur(campo);
    expect(onCambio).not.toHaveBeenCalled();
    expect(campo.value).toBe("04.12.2026");
  });
});
