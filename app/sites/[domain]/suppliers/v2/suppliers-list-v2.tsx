"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Ellipsis, Pencil } from "lucide-react";
import {
  DataListV2,
  ListPageV2,
  RowActionsV2,
  V2IconButton,
  countBy,
  selectColumnV2,
  useListTableV2,
  type FilterDefV2,
} from "@/components/table/v2";
import { pluralize as pluralizeWords } from "@/lib/ui-v2/format";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EditableCell } from "@/components/table/editable-cell";
import { RowVisualHub } from "@/components/table/row-visual-hub";
import type { RowVisualInsight } from "@/types/supabase";
import { createSupplierEditHandler, type SupplierWithAction } from "../columns";
import DialogEdit from "../dialogEdit";
import DialogDelete from "../dialogDelete";

function SupplierRowActions({ supplier }: { supplier: SupplierWithAction }) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<SupplierWithAction | null>(null);
  return (
    <RowActionsV2>
      <V2IconButton
        label={`Modifica ${supplier.name}`}
        onClick={() => {
          setSelected(supplier);
          setEditOpen(true);
        }}
      >
        <Pencil />
      </V2IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <V2IconButton label={`Altre azioni per ${supplier.name}`}>
            <Ellipsis />
          </V2IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[180px]">
          <DropdownMenuItem onClick={() => navigator.clipboard.writeText(String(supplier.id))}>
            Copia ID
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setSelected(supplier);
              setDeleteOpen(true);
            }}
          >
            Elimina
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {selected ? (
        <>
          <DialogEdit isOpen={editOpen} data={selected} setData={setSelected as any} setOpen={setEditOpen} />
          <DialogDelete isOpen={deleteOpen} data={selected} setData={setSelected as any} setOpen={setDeleteOpen} />
        </>
      ) : null}
    </RowActionsV2>
  );
}

/** Lista Fornitori v2 (mockup `11-fornitori.html`): da 11 colonne a 6. */
export function SuppliersListV2({
  suppliers,
  domain,
  rowInsights,
  title,
  subtitle,
  actions,
}: {
  suppliers: SupplierWithAction[];
  domain: string;
  rowInsights: Record<number, RowVisualInsight>;
  title: string;
  subtitle: string;
  actions: ReactNode;
}) {
  const handleEdit = useMemo(() => createSupplierEditHandler(domain), [domain]);
  const [categories, setCategories] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>([]);

  const filtered = useMemo(
    () =>
      suppliers.filter((s) => {
        if (categories.length && !categories.includes(String(s.supplier_category?.id ?? "none"))) return false;
        if (places.length && !places.includes(s.location?.trim() || "")) return false;
        return true;
      }),
    [suppliers, categories, places],
  );

  const columns = useMemo<ColumnDef<SupplierWithAction, any>[]>(
    () => [
      selectColumnV2<SupplierWithAction>((s) => s.name),
      {
        id: "name",
        accessorFn: (s) => s.name,
        meta: { label: "Fornitore", rowHeader: true, width: "22%" },
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <EditableCell
              value={row.original.name}
              row={row}
              field="name"
              type="text"
              onSave={handleEdit}
              placeholder="Nome mancante"
              className="min-h-0 font-semibold"
            />
            <EditableCell
              value={row.original.short_name}
              row={row}
              field="short_name"
              type="text"
              onSave={handleEdit}
              placeholder="Sigla non indicata"
              className="min-h-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
            />
          </div>
        ),
      },
      {
        id: "category",
        accessorFn: (s) => s.supplier_category?.name ?? "",
        meta: { label: "Categoria", width: "22%" },
        cell: ({ row }) => {
          const category = row.original.supplier_category;
          return (
            <div className="flex min-w-0 flex-col">
              {category ? (
                <span className="flex min-w-0 items-center gap-2">
                  {category.code ? (
                    <span className="shrink-0 rounded-md border border-[hsl(var(--control-border))] px-1.5 text-[length:var(--v2-fs-secondary)] font-semibold text-muted-foreground">
                      {category.code}
                    </span>
                  ) : null}
                  <span className="truncate">{category.name}</span>
                </span>
              ) : (
                <span className="text-muted-foreground">Categoria non indicata</span>
              )}
              <EditableCell
                value={row.original.description}
                row={row}
                field="description"
                type="text"
                onSave={handleEdit}
                placeholder="Descrizione mancante"
                className="min-h-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
              />
            </div>
          );
        },
      },
      {
        id: "place",
        accessorFn: (s) => s.location ?? "",
        meta: { label: "Località", width: "18%" },
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <div className="flex min-w-0 items-center gap-1">
              <EditableCell value={row.original.cap} row={row} field="cap" type="number" onSave={handleEdit} placeholder="CAP" className="min-h-0 shrink-0" />
              <EditableCell value={row.original.location} row={row} field="location" type="text" onSave={handleEdit} placeholder="Località mancante" className="min-h-0 min-w-0" />
            </div>
            <EditableCell
              value={row.original.address}
              row={row}
              field="address"
              type="text"
              onSave={handleEdit}
              placeholder="Indirizzo mancante"
              className="min-h-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
            />
          </div>
        ),
      },
      {
        id: "contacts",
        accessorFn: (s) => s.email ?? "",
        meta: { label: "Contatti", width: "20%" },
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <EditableCell value={row.original.email} row={row} field="email" type="text" onSave={handleEdit} placeholder="E-mail mancante" className="min-h-0" />
            <EditableCell
              value={row.original.website}
              row={row}
              field="website"
              type="text"
              onSave={handleEdit}
              placeholder="Sito non indicato"
              className="min-h-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
            />
          </div>
        ),
      },
      {
        id: "documents",
        accessorFn: (s) => rowInsights[s.id]?.documents.total ?? 0,
        meta: { label: "Documenti e accordi", width: "10%" },
        cell: ({ row }) => (
          <RowVisualHub
            compact
            insight={rowInsights[row.original.id]}
            label={`Documenti e accordi di ${row.original.name}`}
          />
        ),
      },
      {
        id: "actions",
        meta: { label: "Azioni", align: "right", width: "8%" },
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => <SupplierRowActions supplier={row.original} />,
      },
    ],
    [handleEdit, rowInsights],
  );

  const { table, search, setSearch } = useListTableV2({
    data: filtered,
    columns,
    getRowId: (s) => String(s.id),
    initialSorting: [{ id: "name", desc: false }],
    searchText: (s) =>
      [s.name, s.short_name, s.description, s.supplier_category?.name, s.supplier_category?.code, s.location, s.cap, s.address, s.email, s.website, s.phone, s.contact]
        .filter(Boolean)
        .join(" "),
  });

  const categoryOptions = useMemo(() => {
    const counts = countBy(suppliers, (s) => String(s.supplier_category?.id ?? "none"));
    const byId = new Map(suppliers.map((s) => [String(s.supplier_category?.id ?? "none"), s.supplier_category]));
    return Object.keys(counts)
      .map((id) => ({
        value: id,
        label: byId.get(id)?.name ?? "Senza categoria",
        count: counts[id],
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "it"));
  }, [suppliers]);
  const placeOptions = useMemo(() => {
    const counts = countBy(suppliers, (s) => s.location?.trim() || null);
    return Object.keys(counts)
      .sort((a, b) => a.localeCompare(b, "it"))
      .map((p) => ({ value: p, label: p, count: counts[p] }));
  }, [suppliers]);

  const filters: FilterDefV2[] = [
    { id: "category", label: "Categoria", options: categoryOptions, value: categories, onChange: setCategories },
    { id: "place", label: "Località", options: placeOptions, value: places, onChange: setPlaces },
  ];

  return (
    <ListPageV2
      title={title}
      count={pluralizeWords(suppliers.length, "fornitore", "fornitori")}
      subtitle={subtitle}
      actions={<div className="v2-header-actions flex flex-wrap items-center gap-2">{actions}</div>}
    >
      <DataListV2
        table={table}
        totalCount={suppliers.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Cerca per nome, categoria, località…",
          label: "Cerca nei fornitori",
        }}
        filters={filters}
        onResetFilters={() => {
          setSearch("");
          setCategories([]);
          setPlaces([]);
        }}
        empty={{
          title: "Nessun fornitore registrato",
          description: "Premi «Aggiungi fornitore» per aggiungere il primo fornitore.",
        }}
        minTableWidth={980}
      />
    </ListPageV2>
  );
}
