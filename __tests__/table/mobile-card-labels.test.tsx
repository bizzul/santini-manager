/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { MobileTableCards } from "@/components/table/responsive-data-table";

type Row = { unique_code: string; client: string; nome_oggetto: string; product: string };

const Header = ({ title }: { title: string; column?: unknown }) => <span>{title}</span>;

const columns: ColumnDef<Row>[] = [
  { accessorKey: "unique_code", header: ({ column }) => <Header column={column} title="Codice" /> },
  { accessorKey: "client", header: ({ column }) => <Header column={column} title="Cliente" /> },
  { accessorKey: "nome_oggetto", header: ({ column }) => <Header column={column} title="Nome oggetto" /> },
  { accessorKey: "product", header: () => <span>senza titolo</span> },
];

function Cards() {
  const table = useReactTable({
    data: [{ unique_code: "26-001", client: "Rossi", nome_oggetto: "Casa", product: "Porta" }],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
  return <MobileTableCards table={table} />;
}

describe("MobileTableCards", () => {
  it("usa il titolo dell'intestazione invece dell'id tecnico", () => {
    render(<Cards />);
    expect(screen.getByText("Cliente")).toBeTruthy();
    expect(screen.getByText("Nome oggetto")).toBeTruthy();
    expect(screen.queryByText("client")).toBeNull();
    expect(screen.queryByText("nome_oggetto")).toBeNull();
    // intestazione senza titolo: id reso leggibile
    expect(screen.getByText("Product")).toBeTruthy();
  });
});
