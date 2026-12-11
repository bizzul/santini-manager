"use client";

import { useState } from "react";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { matchesSearch } from "./list-utils";

/**
 * Tabella TanStack con le impostazioni del modello v2: 25 righe per pagina,
 * ordinamento, selezione, colonne nascondibili, ricerca su tutte le parole.
 * I filtri rapidi e a tendina si applicano a monte su `data`, così i conteggi
 * restano semplici da calcolare.
 */
export function useListTableV2<TData>({
  data,
  columns,
  searchText,
  initialSorting = [],
  initialVisibility = {},
  getRowId,
  enableRowSelection = true,
}: {
  data: TData[];
  columns: ColumnDef<TData, any>[];
  /** Testo su cui cercare per ogni riga (codice, nomi, località…). */
  searchText: (row: TData) => string;
  initialSorting?: SortingState;
  initialVisibility?: VisibilityState;
  getRowId?: (row: TData, index: number) => string;
  enableRowSelection?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [globalFilter, setGlobalFilter] = useState("");
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] =
    useState<VisibilityState>(initialVisibility);

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { sorting, globalFilter, rowSelection, columnVisibility },
    initialState: { pagination: { pageIndex: 0, pageSize: 25 } },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    globalFilterFn: (row, _columnId, query) =>
      matchesSearch(searchText(row.original), String(query ?? "")),
    // La ricerca si applica anche se la prima colonna non ha un valore.
    getColumnCanGlobalFilter: () => true,
    enableRowSelection,
    autoResetPageIndex: true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return { table, search: globalFilter, setSearch: setGlobalFilter };
}
