import { render, screen, fireEvent } from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataListV2, columnLabelV2, selectColumnV2, useListTableV2 } from "@/components/table/v2";

type Row = { id: number; code: string; client: string; value: number };

const columns: ColumnDef<Row, any>[] = [
  selectColumnV2<Row>((r) => r.code),
  { id: "code", accessorKey: "code", meta: { label: "Codice", rowHeader: true } },
  { id: "client", accessorKey: "client", meta: { label: "Cliente" }, enableSorting: false },
  { id: "value", accessorFn: (r) => r.value, header: "Valore CHF" },
  { id: "modified", accessorFn: (r) => r.value },
];

function Harness({ data, status }: { data: Row[]; status?: "ready" | "loading" | "error" }) {
  const { table, search, setSearch } = useListTableV2({
    data,
    columns,
    searchText: (r) => `${r.code} ${r.client}`,
  });
  return (
    <DataListV2
      table={table}
      totalCount={data.length}
      status={status}
      search={{ value: search, onChange: setSearch, placeholder: "Cerca", label: "Cerca nei progetti" }}
      onResetFilters={() => setSearch("")}
      empty={{ title: "Nessun progetto registrato" }}
      error={{ title: "Non riesco a caricare i progetti", onRetry: () => undefined }}
      bulkActions={() => <button type="button">Archivia</button>}
    />
  );
}

const rows: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  code: `26-${100 + i}`,
  client: i === 3 ? "Bernasconi Luca" : `Cliente ${i}`,
  value: i * 100,
}));

describe("DataListV2", () => {
  it("mostra 25 righe, intestazioni di riga e piede", () => {
    render(<Harness data={rows} />);
    expect(screen.getAllByRole("rowheader")).toHaveLength(25);
    expect(screen.getByText("1–25 di 30")).toBeTruthy();
    expect(screen.getByText("30 risultati")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pagina successiva" })).toHaveProperty("disabled", false);
  });

  it("ricerca e stato nessun risultato", () => {
    render(<Harness data={rows} />);
    fireEvent.change(screen.getByLabelText("Cerca nei progetti"), { target: { value: "bernasconi" } });
    expect(screen.getByText("1 risultato")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cerca nei progetti"), { target: { value: "gudo" } });
    expect(screen.getByText("Nessun risultato per «gudo»")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Azzera filtri" })[0]);
    expect(screen.getByText("30 risultati")).toBeTruthy();
  });

  it("la barra di selezione prende il posto dei filtri", () => {
    render(<Harness data={rows} />);
    fireEvent.click(screen.getAllByLabelText("Seleziona 26-100")[0]);
    expect(screen.getByText("1 selezionato")).toBeTruthy();
    expect(screen.queryByLabelText("Cerca nei progetti")).toBeNull();
    expect(screen.getByRole("button", { name: "Archivia" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Deseleziona" }));
    expect(screen.getByLabelText("Cerca nei progetti")).toBeTruthy();
  });

  it("stati vuoto, caricamento, errore", () => {
    const { rerender } = render(<Harness data={[]} />);
    expect(screen.getByText("Nessun progetto registrato")).toBeTruthy();
    rerender(<Harness data={rows} status="loading" />);
    expect(screen.getAllByRole("status", { name: "Caricamento in corso" }).length).toBeGreaterThan(0);
    rerender(<Harness data={rows} status="error" />);
    expect(screen.getByRole("alert").textContent).toContain("Non riesco a caricare i progetti");
    expect(screen.getByRole("button", { name: "Riprova" })).toBeTruthy();
  });

  it("intestazioni con l'etichetta, non con l'id della colonna", () => {
    render(<Harness data={rows} />);
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(headers).toEqual(["", "Codice", "Cliente", "Valore CHF", "modified"]);
    expect(screen.getByLabelText("Seleziona tutte le righe")).toBeTruthy();
  });
});

describe("columnLabelV2", () => {
  it("prima meta.label, poi header di testo, poi id", () => {
    expect(columnLabelV2({ id: "client", header: "Cliente vecchio", meta: { label: "Cliente" } })).toBe("Cliente");
    expect(columnLabelV2({ id: "client", header: "Cliente" })).toBe("Cliente");
    expect(columnLabelV2({ id: "client", header: () => "x", meta: {} })).toBe("client");
    expect(columnLabelV2({ id: "client", meta: { label: "  " } })).toBe("client");
  });
});
