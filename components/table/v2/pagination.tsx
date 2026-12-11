"use client";

import type { Table } from "@tanstack/react-table";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { V2Button, V2IconButton } from "./controls";
import { pageRangeLabel } from "./list-utils";

export const PAGE_SIZE_OPTIONS_V2 = [10, 25, 50, 100] as const;

/** Piede: intervallo, righe per pagina (25 predefinite), precedente e successiva. */
export function PaginationV2<TData>({ table }: { table: Table<TData> }) {
  const { pageIndex, pageSize } = table.getState().pagination;
  const total = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(1, table.getPageCount());

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--v2-divider)] px-4 py-2.5 text-[length:var(--v2-fs-control)] text-muted-foreground">
      <span aria-live="polite">{pageRangeLabel(pageIndex, pageSize, total)}</span>
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true">Righe per pagina</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <V2Button size="sm" aria-label={`Righe per pagina: ${pageSize}`}>
              {pageSize}
              <ChevronDown aria-hidden="true" className="size-4" />
            </V2Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[6rem]">
            <DropdownMenuRadioGroup
              value={String(pageSize)}
              onValueChange={(value) => table.setPageSize(Number(value))}
            >
              {PAGE_SIZE_OPTIONS_V2.map((size) => (
                <DropdownMenuRadioItem key={size} value={String(size)}>
                  {size}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex items-center gap-1">
          <V2IconButton
            label="Pagina precedente"
            bordered
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft />
          </V2IconButton>
          <span className="px-2 text-foreground">
            Pagina {Math.min(pageIndex + 1, pageCount)} di {pageCount}
          </span>
          <V2IconButton
            label="Pagina successiva"
            bordered
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRight />
          </V2IconButton>
        </div>
      </div>
    </div>
  );
}
