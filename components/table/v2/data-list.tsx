"use client";

import type { ReactNode } from "react";
import {
  flexRender,
  type Column,
  type Row,
  type Table,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Columns3,
  ListFilter,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MobileTableCards } from "@/components/table/responsive-data-table";
import { V2Button } from "./controls";
import {
  ListEmptyState,
  ListError,
  ListLoading,
  ListNoResults,
  type EmptyStateV2Props,
} from "./list-states";
import { PaginationV2 } from "./pagination";
import { activeFilterLabel, resultsLabel } from "./list-utils";

/**
 * Metadati di colonna letti da `DataListV2` (in `columnDef.meta`).
 * - `label`: testo dell'intestazione e del menù "Colonne".
 * - `align`: allineamento (gli importi a destra).
 * - `width`: larghezza in CSS (es. "24%").
 * - `rowHeader`: la cella è l'intestazione di riga (`<th scope="row">`).
 */
export type ColumnMetaV2 = {
  label?: string;
  align?: "left" | "right" | "center";
  width?: string;
  rowHeader?: boolean;
};

export type QuickFilterOptionV2 = { value: string; label: string; count?: number };

export type QuickFiltersV2 = {
  /** Nome del gruppo per i lettori di schermo, es. "Tipo". */
  label: string;
  options: QuickFilterOptionV2[];
  value: string;
  onChange: (value: string) => void;
};

export type ToggleFilterV2 = {
  label: string;
  count?: number;
  pressed: boolean;
  onChange: (pressed: boolean) => void;
};

export type FilterOptionV2 = {
  value: string;
  label: string;
  count?: number;
  /** Pallino colorato (es. colore categoria da DB). */
  color?: string | null;
};

export type FilterDefV2 = {
  id: string;
  label: string;
  options: FilterOptionV2[];
  value: string[];
  onChange: (values: string[]) => void;
  /** Filtro secondario: si sceglie dal menù "Filtro" finché non è attivo. */
  secondary?: boolean;
};

export type DataListV2Props<TData> = {
  table: Table<TData>;
  /** Righe totali prima dei filtri: decide fra "vuoto" e "nessun risultato". */
  totalCount: number;
  search: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    label: string;
  };
  quickFilters?: QuickFiltersV2;
  toggleFilter?: ToggleFilterV2;
  filters?: FilterDefV2[];
  onResetFilters?: () => void;
  /** Azioni sulla selezione multipla (la barra prende il posto dei filtri). */
  bulkActions?: (rows: Row<TData>[]) => ReactNode;
  status?: "ready" | "loading" | "error";
  error?: { title: ReactNode; description?: ReactNode; onRetry?: () => void };
  empty: EmptyStateV2Props;
  /** Testo sotto "Nessun risultato", es. quanti sono negli archiviati. */
  noResultsDescription?: ReactNode;
  /** Larghezza minima della tabella prima dello scorrimento orizzontale. */
  minTableWidth?: number;
  /** Mostra il menù "Colonne" (default: sì). */
  columnMenu?: boolean;
  className?: string;
};

function metaOf<TData>(column: Column<TData, unknown>): ColumnMetaV2 {
  return (column.columnDef.meta ?? {}) as ColumnMetaV2;
}

/**
 * Testo della colonna (intestazione e menù "Colonne"): prima `meta.label`,
 * poi `header` se è un testo, l'id tecnico solo come ultima scelta.
 */
export function columnLabelV2(def: {
  id?: string;
  header?: unknown;
  meta?: unknown;
}): string {
  const label = (def.meta as ColumnMetaV2 | undefined)?.label;
  if (typeof label === "string" && label.trim()) return label;
  if (typeof def.header === "string" && def.header.trim()) return def.header;
  return def.id ?? "";
}

function columnLabel<TData>(column: Column<TData, unknown>): string {
  return columnLabelV2({ id: column.id, header: column.columnDef.header, meta: column.columnDef.meta });
}

/**
 * Vero se la colonna ha un'intestazione propria da rendere (es. la casella
 * "Seleziona tutte"). TanStack dà a ogni colonna con accessore un `header`
 * predefinito che restituisce l'id ("client", "contact"…): quello non conta.
 */
function hasCustomHeader<TData>(table: Table<TData>, column: Column<TData, unknown>): boolean {
  const header = column.columnDef.header;
  if (typeof header !== "function") return false;
  return header !== table._getDefaultColumnDef().header;
}

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp aria-hidden="true" className="size-4" />;
  if (direction === "desc") return <ArrowDown aria-hidden="true" className="size-4" />;
  return <ArrowUpDown aria-hidden="true" className="size-4 opacity-60" />;
}

function FilterMenuItems({ filter }: { filter: FilterDefV2 }) {
  return (
    <>
      {filter.options.map((option) => {
        const checked = filter.value.includes(option.value);
        return (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={checked}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(next) =>
              filter.onChange(
                next
                  ? [...filter.value, option.value]
                  : filter.value.filter((v) => v !== option.value),
              )
            }
            className="gap-2 text-[length:var(--v2-fs-control)]"
          >
            {option.color ? (
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: option.color }}
              />
            ) : null}
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            {option.count !== undefined ? (
              <span className="tabular-nums text-muted-foreground">{option.count}</span>
            ) : null}
          </DropdownMenuCheckboxItem>
        );
      })}
    </>
  );
}

function FilterButton({ filter }: { filter: FilterDefV2 }) {
  const selected = filter.options.filter((o) => filter.value.includes(o.value));
  const active = selected.length > 0;
  const color = selected.length === 1 ? selected[0].color : null;

  if (!active) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <V2Button>
            {filter.label}
            <ChevronDown aria-hidden="true" className="size-4" />
          </V2Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[60vh] min-w-[14rem] overflow-y-auto">
          <FilterMenuItems filter={filter} />
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  // Pastiglia del filtro attivo: apre il menù e si rimuove con la X.
  return (
    <span className="inline-flex min-h-10 items-stretch overflow-hidden rounded-[var(--radius-control)] border border-[color:var(--v2-accent)] bg-[color-mix(in_srgb,var(--v2-accent)_12%,transparent)] text-[length:var(--v2-fs-control)] font-medium text-foreground">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-2 pl-3 pr-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--focus-ring))]"
          >
            {color ? (
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: color }}
              />
            ) : null}
            {activeFilterLabel(
              filter.label,
              selected.map((o) => o.label),
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[60vh] min-w-[14rem] overflow-y-auto">
          <FilterMenuItems filter={filter} />
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        aria-label={`Rimuovi filtro ${filter.label}`}
        title={`Rimuovi filtro ${filter.label}`}
        onClick={() => filter.onChange([])}
        className="inline-flex items-center px-2 text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--focus-ring))]"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </span>
  );
}

function QuickFilters({ config }: { config: QuickFiltersV2 }) {
  return (
    <div
      role="group"
      aria-label={config.label}
      className="flex flex-wrap gap-0.5 rounded-[10px] bg-[color:var(--v2-field-bg)] p-[3px]"
    >
      {config.options.map((option) => {
        const pressed = option.value === config.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => config.onChange(option.value)}
            className={cn(
              "min-h-[34px] whitespace-nowrap rounded-[7px] px-3 text-[length:var(--v2-fs-control)] transition-colors",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--focus-ring))]",
              pressed
                ? "bg-primary font-semibold text-primary-foreground"
                : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {option.count !== undefined ? (
              <span className={cn("ml-1 tabular-nums", pressed && "font-medium opacity-70")}>
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Lista v2 condivisa (mockup `01-modello-tabella.html`): filtri rapidi con
 * conteggi, ricerca, filtri a tendina con pastiglie, tabella con intestazione
 * fissa, barra di selezione multipla, piede, e i 4 stati (vuoto, nessun
 * risultato, caricamento, errore). La tabella resta TanStack lato browser.
 */
export function DataListV2<TData>({
  table,
  totalCount,
  search,
  quickFilters,
  toggleFilter,
  filters = [],
  onResetFilters,
  bulkActions,
  status = "ready",
  error,
  empty,
  noResultsDescription,
  minTableWidth = 1040,
  columnMenu = true,
  className,
}: DataListV2Props<TData>) {
  const filteredCount = table.getFilteredRowModel().rows.length;
  const selectedRows = table.getFilteredSelectedRowModel().rows;
  const selectedCount = selectedRows.length;
  const visibleFilters = filters.filter((f) => !f.secondary || f.value.length > 0);
  const hiddenFilters = filters.filter((f) => f.secondary && f.value.length === 0);
  const hasActiveFilters =
    Boolean(search.value.trim()) || filters.some((f) => f.value.length > 0);
  const hideableColumns = table.getAllLeafColumns().filter((c) => c.getCanHide());
  const isEmpty = status === "ready" && totalCount === 0;
  const noResults = status === "ready" && totalCount > 0 && filteredCount === 0;
  const showTable = status === "ready" && !isEmpty && !noResults;

  return (
    <section
      className={cn(
        "overflow-hidden rounded-[var(--radius-card)] border border-[color:var(--v2-divider)] bg-card text-card-foreground shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {quickFilters || toggleFilter ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--v2-divider)] px-4 py-3">
          {quickFilters ? <QuickFilters config={quickFilters} /> : <span />}
          {toggleFilter ? (
            <button
              type="button"
              aria-pressed={toggleFilter.pressed}
              onClick={() => toggleFilter.onChange(!toggleFilter.pressed)}
              className={cn(
                "min-h-10 whitespace-nowrap rounded-[var(--radius-control)] border px-3 text-[length:var(--v2-fs-control)] font-medium transition-colors",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--focus-ring))]",
                toggleFilter.pressed
                  ? "border-[color:var(--v2-accent)] bg-[color-mix(in_srgb,var(--v2-accent)_12%,transparent)] text-foreground"
                  : "border-[hsl(var(--control-border))] bg-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {toggleFilter.label}
              {toggleFilter.count !== undefined ? ` ${toggleFilter.count}` : ""}
            </button>
          ) : null}
        </div>
      ) : null}

      {selectedCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--v2-accent)] bg-[color:var(--v2-row-selected)] px-4 py-2.5">
          <span className="font-semibold">
            {selectedCount === 1 ? "1 selezionato" : `${selectedCount} selezionati`}
          </span>
          <span className="text-[length:var(--v2-fs-control)] text-muted-foreground">
            su {filteredCount}
            {selectedCount < filteredCount ? (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={() => table.toggleAllRowsSelected(true)}
                  className="text-[color:var(--v2-accent)] underline-offset-2 hover:underline"
                >
                  seleziona tutti i {filteredCount}
                </button>
              </>
            ) : null}
          </span>
          <span className="flex-1" />
          {bulkActions?.(selectedRows)}
          <V2Button variant="ghost" onClick={() => table.resetRowSelection()}>
            Deseleziona
          </V2Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--v2-divider)] px-4 py-3">
          <label className="relative flex min-w-0 max-w-[380px] flex-[1_1_280px] items-center">
            <span className="pointer-events-none absolute left-3 inline-flex text-muted-foreground">
              <Search aria-hidden="true" className="size-4" />
            </span>
            <input
              type="search"
              aria-label={search.label}
              placeholder={search.placeholder}
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
              className="h-10 w-full rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] bg-[color:var(--v2-field-bg)] pl-9 pr-3 text-[length:var(--v2-fs-body)] text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[hsl(var(--focus-ring))]"
            />
          </label>
          {visibleFilters.map((filter) => (
            <FilterButton key={filter.id} filter={filter} />
          ))}
          {hiddenFilters.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <V2Button variant="dashed" icon={<ListFilter />}>
                  Filtro
                </V2Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-[12rem]">
                {hiddenFilters.map((filter) => (
                  <DropdownMenuSub key={filter.id}>
                    <DropdownMenuSubTrigger className="text-[length:var(--v2-fs-control)]">
                      {filter.label}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="max-h-[60vh] min-w-[14rem] overflow-y-auto">
                      <FilterMenuItems filter={filter} />
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {hasActiveFilters && onResetFilters ? (
            <V2Button variant="link" onClick={onResetFilters}>
              Azzera filtri
            </V2Button>
          ) : null}
          <span className="flex-1" />
          <span className="text-[length:var(--v2-fs-control)] text-muted-foreground" aria-live="polite">
            {resultsLabel(filteredCount)}
          </span>
          {columnMenu && hideableColumns.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <V2Button icon={<Columns3 />}>Colonne</V2Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[12rem]">
                <DropdownMenuLabel className="text-[length:var(--v2-fs-secondary)]">
                  Colonne visibili
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {hideableColumns.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onSelect={(event) => event.preventDefault()}
                    onCheckedChange={(value) => column.toggleVisibility(!!value)}
                    className="text-[length:var(--v2-fs-control)]"
                  >
                    {columnLabel(column)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      )}

      {status === "loading" ? <ListLoading /> : null}
      {status === "error" && error ? (
        <ListError title={error.title} description={error.description} onRetry={error.onRetry} />
      ) : null}
      {isEmpty ? <ListEmptyState {...empty} /> : null}
      {noResults ? (
        <ListNoResults
          query={search.value}
          description={noResultsDescription}
          onReset={onResetFilters}
        />
      ) : null}

      {showTable ? (
        <>
          <div className="max-h-[calc(100dvh-9rem)] overflow-auto max-md:hidden">
            <table className="v2-table w-full" style={{ minWidth: minTableWidth }}>
              <colgroup>
                {table.getVisibleLeafColumns().map((column) => (
                  <col key={column.id} style={{ width: metaOf(column).width }} />
                ))}
              </colgroup>
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const column = header.column;
                      const meta = metaOf(column);
                      const canSort = column.getCanSort();
                      const sorted = column.getIsSorted();
                      const content = header.isPlaceholder
                        ? null
                        : hasCustomHeader(table, column)
                          ? flexRender(column.columnDef.header, header.getContext())
                          : columnLabel(column);
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={
                            sorted === "asc"
                              ? "ascending"
                              : sorted === "desc"
                                ? "descending"
                                : canSort
                                  ? "none"
                                  : undefined
                          }
                          style={{ textAlign: meta.align }}
                        >
                          {canSort ? (
                            <button
                              type="button"
                              onClick={column.getToggleSortingHandler()}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-sm font-semibold hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--focus-ring))]",
                                sorted && "text-foreground",
                                meta.align === "right" && "flex-row-reverse",
                              )}
                            >
                              {content}
                              <SortIcon direction={sorted} />
                            </button>
                          ) : (
                            content
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                    {row.getVisibleCells().map((cell) => {
                      const meta = metaOf(cell.column);
                      const content = flexRender(cell.column.columnDef.cell, cell.getContext());
                      return meta.rowHeader ? (
                        <th key={cell.id} scope="row" style={{ textAlign: meta.align }}>
                          {content}
                        </th>
                      ) : (
                        <td key={cell.id} style={{ textAlign: meta.align }}>
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-3 md:hidden">
            <MobileTableCards table={table} />
          </div>
          <PaginationV2 table={table} />
        </>
      ) : null}
    </section>
  );
}

/** Raggruppa più azioni di riga (Modifica, Altre azioni) allineate a destra. */
export function RowActionsV2({ children }: { children: ReactNode }) {
  return <div className="inline-flex items-center justify-end gap-0.5">{children}</div>;
}

