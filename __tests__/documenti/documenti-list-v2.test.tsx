/**
 * @jest-environment jsdom
 *
 * Elenco Documenti v2 (mockup 24): dati ZZTEST in memoria. DataListV2
 * disegna tabella e schede per il telefono: per questo i getAll.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { DocumentiListV2 } from "@/app/sites/[domain]/documenti/v2/documenti-list-v2";
import type { DocumentListSource } from "@/lib/documenti/list-v2/documenti-list";

const doc = (over: Partial<DocumentListSource>): DocumentListSource => ({
  id: "zz",
  tipo_documento: "OFFERTA",
  numero: "26 - 214",
  oggetto: "ZZTEST Residenza Al Lago",
  status: "final",
  task_id: 7,
  totale_chf: 19944.45,
  created_at: "2026-09-02T08:00:00Z",
  destinatario: { ragioneSociale: "ZZTEST Immobiliare SA" },
  ...over,
});

const DOCS = [
  doc({ id: "a", tipo_documento: "FATTURA_ACCONTO", numero: "26 - 240", totale_chf: 5983.34, created_at: "2026-10-01T08:00:00Z" }),
  doc({ id: "b", tipo_documento: "CONFERMA", numero: "26 - 231", created_at: "2026-09-24T08:00:00Z" }),
  doc({ id: "c" }),
  doc({
    id: "d",
    tipo_documento: "LETTERA_UFFICIALE",
    numero: null,
    status: "draft",
    totale_chf: null,
    task_id: null,
    oggetto: "ZZTEST Sopralluogo",
    destinatario: { ragioneSociale: "ZZTEST Condominio Ai Pini" },
  }),
];

function setup() {
  const actions = {
    onNew: jest.fn(),
    onView: jest.fn(),
    onDownload: jest.fn(),
    onRegenerate: jest.fn(),
    onEdit: jest.fn(),
    onMail: jest.fn(),
  };
  render(
    <DocumentiListV2
      documenti={DOCS}
      projects={{ 7: { id: 7, code: "26-214", statusText: "Fatture · Inviata" } }}
      domain="zztest"
      busyDocumentId={null}
      actions={actions}
    />,
  );
  return actions;
}

describe("DocumentiListV2", () => {
  it("righe con data gg.mm.aaaa, importo con apostrofo e progetto collegato", () => {
    setup();
    expect(screen.getByText("4 documenti")).toBeTruthy();
    expect(screen.getAllByRole("rowheader")).toHaveLength(4);
    expect(screen.getAllByText("01.10.2026").length).toBeGreaterThan(0);
    expect(screen.getAllByText("5'983.34").length).toBeGreaterThan(0);
    const links = screen.getAllByRole("link", { name: "26-214" });
    expect(links[0].getAttribute("href")).toBe("/sites/zztest/projects?edit=7");
    expect(screen.getAllByText("Nessun progetto").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Nessun importo").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Senza numero").length).toBeGreaterThan(0);
  });

  it("ordinate dalla più recente", () => {
    setup();
    const headers = screen.getAllByRole("rowheader").map((h) => h.textContent);
    expect(headers[0]).toContain("26 - 240");
  });

  it("filtro per tipo con conteggi", () => {
    setup();
    const group = screen.getByRole("group", { name: "Tipo" });
    fireEvent.click(within(group).getByRole("button", { name: /Fatture/ }));
    expect(screen.getAllByRole("rowheader")).toHaveLength(1);
    expect(within(group).getByRole("button", { name: /Lettere/ }).textContent).toBe("Lettere1");
  });

  it("ricerca su cliente e progetto", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Cerca nei documenti"), { target: { value: "ai pini" } });
    expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  });

  it("azioni: apri dal numero, scarica il PDF", () => {
    const actions = setup();
    fireEvent.click(screen.getAllByRole("button", { name: "26 - 231" })[0]);
    expect(actions.onView).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Scarica il PDF di Conferma d'ordine 26 - 231" })[0]);
    expect(actions.onDownload).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Nuovo documento" })[0]);
    expect(actions.onNew).toHaveBeenCalled();
  });
});
