/**
 * @jest-environment jsdom
 *
 * Card Kanban v2 dopo il controllo a schermo dell'11.12.2026. jsdom non
 * misura: qui si prova la struttura (una riga di testata, valore che non si
 * restringe, luogo troncabile, nessuna riga vuota); le larghezze reali sono
 * nelle schermate del report.
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import { KanbanCardV2Body } from "../kanban-card-v2";

describe("KanbanCardV2Body", () => {
  it("testata su una riga: codice, data con la settimana nel tooltip, badge corto", () => {
    render(
      <KanbanCardV2Body
        code="7000-89"
        date={{ text: "18.12", title: "Settimana 51 · 18.12.2026" }}
        alert={{ text: "14 g", tone: "late", label: "In ritardo di 14 giorni" }}
      />,
    );
    const head = screen.getByTestId("card-head");
    expect(head.className).toContain("flex-nowrap");
    expect(head.textContent).toBe("7000-8918.1214 g");
    expect(screen.getByTitle("Settimana 51 · 18.12.2026").textContent).toBe("18.12");
    const badge = screen.getByLabelText("In ritardo di 14 giorni");
    expect(badge.getAttribute("title")).toBe("In ritardo di 14 giorni");
    expect(badge.getAttribute("data-tone")).toBe("late");
    expect(screen.queryByText(/S\.51/)).toBeNull();
  });

  it("luogo lungo: si tronca; il valore resta intero, a destra, senza andare a capo", () => {
    render(
      <KanbanCardV2Body
        code="7000-89"
        alert={null}
        location="Via della Stazione Vecchia 128, 6900 Lugano-Paradiso (cantiere nord)"
        pieces="22 pz"
        value="CHF 135'500"
      />,
    );
    const meta = screen.getByTestId("card-meta");
    const luogo = screen.getByTitle(/Via della Stazione Vecchia/);
    expect(luogo.className).toMatch(/\bmin-w-0\b/);
    expect(luogo.className).toMatch(/\btruncate\b/);
    expect(luogo.parentElement!.className).toMatch(/\bmin-w-0\b/);
    expect(luogo.parentElement!.className).toMatch(/\boverflow-hidden\b/);
    const valore = screen.getByText("CHF 135'500");
    expect(valore.className).toMatch(/\bshrink-0\b/);
    expect(valore.className).toMatch(/\bwhitespace-nowrap\b/);
    expect(meta.lastElementChild).toBe(valore);
  });

  it("senza dati facoltativi: solo la testata, nessuna riga vuota", () => {
    const { container } = render(<KanbanCardV2Body code="26-001" alert={null} />);
    const card = container.firstElementChild!;
    expect(card.children).toHaveLength(1);
    expect(screen.getByTestId("card-head").children).toHaveLength(1);
  });

  it("barra: traccia e riempimento del mockup, percentuale a destra; collaboratori 24 px, max 3 poi +N", () => {
    render(
      <KanbanCardV2Body
        code="26-377"
        alert={null}
        progress={{ percent: 20 }}
        people={[
          { id: 1, name: "Giulia Conti", initials: "GC" },
          { id: 2, name: "Andrea Monti", initials: "AM" },
          { id: 3, name: "Luca Ferrari", initials: "LF" },
          { id: 4, name: "Sara Bassi", initials: "SB" },
        ]}
      />,
    );
    const bar = screen.getByRole("progressbar", { name: "Avanzamento" });
    expect(bar.className).toContain("dark:bg-[#2B303A]");
    expect(bar.className).toContain("h-1.5");
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.className).toContain("bg-[#3AC586]");
    expect(fill.style.width).toBe("20%");
    const perc = screen.getByText("20%");
    expect(perc.className).toMatch(/\bshrink-0\b/);
    const people = screen.getByRole("list", { name: "Collaboratori" });
    expect(people.className).toMatch(/\bshrink-0\b/);
    expect(people.className).toMatch(/\bgap-1\b/);
    expect(people.children).toHaveLength(4);
    expect((people.children[0] as HTMLElement).className).toMatch(/\bsize-6\b/);
    expect(people.children[3].textContent).toContain("+1");
  });

  it("Trattativa: ricontatto nel piede con il suo badge", () => {
    render(
      <KanbanCardV2Body
        code="26-320"
        alert={null}
        ricontatto={{ text: "Ricontatto 20.11", alert: { text: "21 g", tone: "late", label: "Ricontatto scaduto da 21 giorni" } }}
      />,
    );
    const piede = screen.getByTestId("card-ricontatto");
    expect(piede.textContent).toBe("Ricontatto 20.1121 g");
    expect(screen.getByLabelText("Ricontatto scaduto da 21 giorni").getAttribute("data-tone")).toBe("late");
  });
});
