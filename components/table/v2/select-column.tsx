"use client";

import type { ColumnDef } from "@tanstack/react-table";

const CHECKBOX =
  "size-4 cursor-pointer accent-[color:var(--v2-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--focus-ring))]";

/** Colonna di selezione multipla con etichette leggibili ("Seleziona 26-412"). */
export function selectColumnV2<TData>(
  rowLabel: (row: TData) => string,
): ColumnDef<TData, unknown> {
  return {
    id: "select",
    meta: { label: "Selezione", width: "44px" },
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => (
      <input
        type="checkbox"
        className={CHECKBOX}
        aria-label="Seleziona tutte le righe"
        checked={table.getIsAllPageRowsSelected()}
        ref={(el) => {
          if (el) el.indeterminate = table.getIsSomePageRowsSelected();
        }}
        onChange={(event) => table.toggleAllPageRowsSelected(event.target.checked)}
      />
    ),
    cell: ({ row }) => (
      <input
        type="checkbox"
        className={CHECKBOX}
        aria-label={`Seleziona ${rowLabel(row.original)}`}
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onChange={(event) => row.toggleSelected(event.target.checked)}
      />
    ),
  };
}
