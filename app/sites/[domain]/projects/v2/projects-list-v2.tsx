"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Ellipsis, Loader2, Pencil } from "lucide-react";
import {
  DataListV2,
  KpiCardsV2,
  ListPageV2,
  RowActionsV2,
  StatusBadgeV2,
  V2Button,
  V2IconButton,
  V2_ICON_LINK_CLASS,
  countBy,
  selectColumnV2,
  useListTableV2,
  type FilterDefV2,
} from "@/components/table/v2";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import { EditableCell } from "@/components/table/editable-cell";
import { EditableSelectCell, type SelectOption } from "@/components/table/editable-select-cell";
import { EditableDateCell } from "@/components/table/editable-date-cell";
import { disableWeekendUnlessAllowed } from "@/lib/utils";
import { isSelectableSellProduct } from "@/lib/sell-product-active";
import {
  describeDueDate,
  formatAmount,
  formatCHFv2,
  formatDateCH,
} from "@/lib/ui-v2/format";
import {
  DELIVERY_BUCKET_LABEL,
  PROJECT_KIND_LABEL,
  deliveryBucket,
  isClosedColumn,
  isDeliveryOverdue,
  projectKindOf,
  projectStatusLabel,
  projectStatusTone,
  type DeliveryBucketV2,
  type KanbanFlagsV2,
  type ProjectKindV2,
} from "@/lib/ui-v2/project-list";
import type { Data } from "../page";
import {
  createProjectEditHandler,
  getClientLabel,
  type ProjectRow,
} from "../columns";
import DialogEdit from "../dialogEdit";
import { archiveItem } from "../actions/archived-item-action";
import { removeItem } from "../actions/delete-item.action";
import { bulkUnarchive } from "../actions/bulk-unarchive.action";

type KanbanLite = KanbanFlagsV2 & { id: number; title?: string | null };

type ProjectRowV2 = ProjectRow & {
  kind: ProjectKindV2;
  columnType: string | null;
  clientName: string;
  objectName: string;
  productName: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string | null;
  statusText: string;
};

function productOf(task: ProjectRow): any {
  return Array.isArray(task.SellProduct) ? task.SellProduct[0] : task.SellProduct;
}

function ProjectRowActions({
  project,
  domain,
  onDelete,
}: {
  project: ProjectRowV2;
  domain: string;
  onDelete: (p: ProjectRowV2) => void;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const code = project.unique_code || `progetto ${project.id}`;
  return (
    <RowActionsV2>
      <Link
        href={`/sites/${domain}/projects?edit=${project.id}`}
        scroll={false}
        aria-label={`Modifica ${code}`}
        title={`Modifica ${code}`}
        className={V2_ICON_LINK_CLASS}
      >
        <Pencil aria-hidden="true" />
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <V2IconButton label={`Altre azioni per ${code}`}>
            <Ellipsis />
          </V2IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[180px]">
          <DropdownMenuItem onClick={() => navigator.clipboard.writeText(String(project.id))}>
            Copia ID
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={async () => {
              await archiveItem(!project.archived, project.id);
              toast({ description: project.archived ? "Progetto ripristinato." : "Progetto archiviato." });
              router.refresh();
            }}
          >
            {project.archived ? "Disarchivia" : "Archivia"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDelete(project)}>Elimina</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </RowActionsV2>
  );
}

/**
 * Lista Progetti v2 (mockup `06-progetti-lista.html`). Rispetto a oggi:
 * filtri visibili anche su desktop (non più nel `<details>` chiuso) e
 * ordinamento funzionante su cliente, oggetto, prodotto, Kanban e colonna
 * (le colonne hanno una funzione di accesso al valore).
 */
export function ProjectsListV2({
  data,
  domain,
  title,
  subtitle,
  actions,
}: {
  data: Data;
  domain: string;
  title: string;
  subtitle: string;
  actions: ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const handleEdit = useMemo(() => createProjectEditHandler(domain), [domain]);
  const weekendDisabled = disableWeekendUnlessAllowed(domain);

  const kanbansById = useMemo(
    () => new Map((data.kanbans as KanbanLite[]).map((k) => [k.id, k])),
    [data.kanbans],
  );

  const allRows = useMemo<ProjectRowV2[]>(
    () =>
      (data.tasks as ProjectRow[]).map((task) => {
        const kanban = kanbansById.get(task.kanbanId ?? task.Kanban?.id ?? -1) ?? null;
        const product = productOf(task);
        const category = Array.isArray(product?.category) ? product.category[0] : product?.category;
        const columnType = (task.KanbanColumn as any)?.column_type ?? null;
        return {
          ...task,
          kind: projectKindOf(task.task_type, kanban),
          columnType,
          clientName: task.Client ? getClientLabel(task.Client) : "",
          objectName: (task.name ?? task.title ?? "").trim(),
          productName: product?.name ? [product.name, product.type].filter(Boolean).join(" ") : "",
          categoryId: category?.id != null ? String(category.id) : "none",
          categoryName: category?.name ?? "Senza categoria",
          categoryColor: category?.color ?? null,
          statusText:
            projectStatusLabel(task.Kanban?.title, task.KanbanColumn?.title) ?? "Stato non indicato",
        };
      }),
    [data.tasks, kanbansById],
  );

  const activeRows = useMemo(() => allRows.filter((r) => r.archived !== true), [allRows]);
  const archivedCount = allRows.length - activeRows.length;

  const [kindFilter, setKindFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [kanbanIds, setKanbanIds] = useState<string[]>([]);
  const [delivery, setDelivery] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);

  const baseRows = showArchived ? allRows.filter((r) => r.archived === true) : activeRows;
  const kindCounts = countBy(baseRows, (r) => r.kind);

  const filtered = useMemo(() => {
    const today = new Date();
    return baseRows.filter((r) => {
      if (kindFilter !== "all" && r.kind !== kindFilter) return false;
      if (categories.length && !categories.includes(r.categoryId)) return false;
      if (kanbanIds.length && !kanbanIds.includes(String(r.kanbanId ?? r.Kanban?.id ?? "none"))) return false;
      if (delivery.length && !delivery.includes(deliveryBucket(r.deliveryDate as any, today))) return false;
      if (countries.length && !countries.includes(String(r.Client?.countryCode || "").toUpperCase())) return false;
      return true;
    });
  }, [baseRows, kindFilter, categories, kanbanIds, delivery, countries]);

  const clientOptions: SelectOption[] = useMemo(
    () => (data.clients as any[]).map((c) => ({ value: c.id, label: getClientLabel(c) })),
    [data.clients],
  );
  const productOptions: SelectOption[] = useMemo(
    () =>
      (data.activeProducts as any[])
        .filter((p) => isSelectableSellProduct(p))
        .map((p) => ({ value: p.id, label: [p.name, p.type].filter(Boolean).join(" ") })),
    [data.activeProducts],
  );
  const kanbanOptions: SelectOption[] = useMemo(
    () => (data.kanbans as KanbanLite[]).map((k) => ({ value: k.id, label: k.title || "Senza nome" })),
    [data.kanbans],
  );
  const loadKanbanColumns = async (rowData: ProjectRow): Promise<SelectOption[]> => {
    const kanbanId = rowData.kanbanId ?? rowData.Kanban?.id;
    if (!kanbanId) return [];
    try {
      const response = await fetch(`/api/kanban-columns/${kanbanId}`);
      if (!response.ok) return [];
      const cols = await response.json();
      return (cols || []).map((col: any) => ({ value: col.id, label: col.title || "Senza nome" }));
    } catch {
      return [];
    }
  };

  const [toDelete, setToDelete] = useState<ProjectRowV2 | null>(null);

  const columns = useMemo<ColumnDef<ProjectRowV2, any>[]>(
    () => [
      selectColumnV2<ProjectRowV2>((r) => r.unique_code || `progetto ${r.id}`),
      {
        id: "code",
        accessorFn: (r) => r.unique_code ?? "",
        meta: { label: "Codice", rowHeader: true, width: "10%" },
        enableHiding: false,
        cell: ({ row }) => (
          <Link
            href={`/sites/${domain}/projects?edit=${row.original.id}`}
            scroll={false}
            className="whitespace-nowrap font-semibold text-foreground underline-offset-2 hover:underline"
          >
            {row.original.unique_code || "Codice mancante"}
          </Link>
        ),
      },
      {
        id: "client",
        accessorFn: (r) => `${r.clientName} ${r.objectName}`.trim(),
        meta: { label: "Cliente e oggetto", width: "24%" },
        cell: ({ row }) => {
          const r = row.original;
          const cap = r.Client?.zipCode;
          return (
            <div className="flex min-w-0 flex-col">
              <EditableSelectCell
                value={r.clientId ?? r.Client?.id}
                displayValue={r.clientName || undefined}
                row={row}
                field="clientId"
                options={clientOptions}
                onSave={handleEdit}
                placeholder="Cliente non indicato"
                className="min-h-0 font-medium"
              />
              <div className="flex min-w-0 items-baseline gap-1 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                <EditableCell
                  value={r.name ?? r.title}
                  row={row}
                  field="name"
                  type="text"
                  onSave={handleEdit}
                  placeholder="Oggetto non indicato"
                  className="min-h-0 min-w-0"
                />
                {cap ? <span className="shrink-0">· {cap}</span> : null}
              </div>
            </div>
          );
        },
      },
      {
        id: "product",
        accessorFn: (r) => r.productName,
        meta: { label: "Prodotto", width: "18%" },
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: row.original.categoryColor || "hsl(var(--muted-foreground))" }}
            />
            <EditableSelectCell
              value={row.original.sellProductId ?? productOf(row.original)?.id}
              displayValue={row.original.productName || undefined}
              row={row}
              field="productId"
              options={productOptions}
              onSave={handleEdit}
              placeholder="Prodotto non indicato"
              className="min-h-0 min-w-0"
            />
          </div>
        ),
      },
      {
        id: "status",
        accessorFn: (r) => r.statusText,
        meta: { label: "Stato", width: "15%" },
        cell: ({ row }) => (
          <StatusBadgeV2
            tone={projectStatusTone(row.original.kind, row.original.columnType)}
            title={row.original.statusText}
          >
            {row.original.statusText}
          </StatusBadgeV2>
        ),
      },
      {
        id: "delivery",
        accessorFn: (r) => (r.deliveryDate ? String(r.deliveryDate) : ""),
        meta: { label: "Consegna", width: "11%" },
        sortUndefined: "last",
        cell: ({ row }) => {
          const r = row.original;
          const due = r.deliveryDate as any;
          const rel = describeDueDate(due);
          const overdue = isDeliveryOverdue(r.kind, r.columnType, due);
          const showRelative = rel && r.kind === "work" && !isClosedColumn(r.columnType);
          return (
            <div className="flex flex-col">
              <EditableDateCell
                value={due}
                row={row}
                field="deliveryDate"
                onSave={handleEdit}
                disabled={weekendDisabled}
                placeholder="Non definita"
                formatDisplay={(d) => formatDateCH(d) ?? ""}
                className="min-h-0"
              />
              {showRelative ? (
                <span
                  className={
                    overdue
                      ? "text-[length:var(--v2-fs-secondary)] font-semibold text-[hsl(var(--status-late-fg))]"
                      : "text-[length:var(--v2-fs-secondary)] text-muted-foreground"
                  }
                >
                  {rel!.text}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "value",
        accessorFn: (r) => Number(r.sellPrice ?? 0),
        meta: { label: "Valore CHF", align: "right", width: "10%" },
        cell: ({ row }) => (
          <EditableCell
            value={row.original.sellPrice}
            row={row}
            field="sellPrice"
            type="number"
            onSave={handleEdit}
            formatter={(v) => formatAmount(v) ?? "Non definito"}
            placeholder="Non definito"
            className="min-h-0 justify-end tabular-nums"
          />
        ),
      },
      // Colonne facoltative (menù "Colonne"): modifica in linea di Kanban e
      // colonna, come nella lista di oggi.
      {
        id: "kanban",
        accessorFn: (r) => r.Kanban?.title ?? "",
        meta: { label: "Kanban", width: "12%" },
        cell: ({ row }) => (
          <EditableSelectCell
            value={row.original.kanbanId ?? row.original.Kanban?.id}
            displayValue={row.original.Kanban?.title || undefined}
            row={row}
            field="kanbanId"
            options={kanbanOptions}
            onSave={handleEdit}
            placeholder="Kanban non indicata"
            className="min-h-0"
          />
        ),
      },
      {
        id: "column",
        accessorFn: (r) => r.KanbanColumn?.title ?? "",
        meta: { label: "Colonna", width: "12%" },
        cell: ({ row }) => (
          <EditableSelectCell
            value={row.original.kanbanColumnId ?? row.original.KanbanColumn?.id}
            displayValue={row.original.KanbanColumn?.title || undefined}
            row={row}
            field="kanbanColumnId"
            getOptions={loadKanbanColumns}
            onSave={handleEdit}
            placeholder="Colonna non indicata"
            className="min-h-0"
          />
        ),
      },
      {
        id: "actions",
        meta: { label: "Azioni", align: "right", width: "9%" },
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ProjectRowActions project={row.original} domain={domain} onDelete={setToDelete} />
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [domain, handleEdit, clientOptions, productOptions, kanbanOptions],
  );

  const { table, search, setSearch } = useListTableV2({
    data: filtered,
    columns,
    getRowId: (r) => String(r.id),
    initialVisibility: { kanban: false, column: false },
    searchText: (r) =>
      [
        r.unique_code,
        r.clientName,
        r.objectName,
        r.productName,
        r.categoryName,
        r.statusText,
        r.Client?.zipCode,
        r.Client?.city,
        r.luogo,
      ]
        .filter(Boolean)
        .join(" "),
  });

  // Filtri a tendina
  const categoryOptions = useMemo(() => {
    const counts = countBy(baseRows, (r) => r.categoryId);
    const byId = new Map(baseRows.map((r) => [r.categoryId, r]));
    return Object.keys(counts)
      .map((id) => ({
        value: id,
        label: byId.get(id)?.categoryName ?? "Senza categoria",
        color: byId.get(id)?.categoryColor,
        count: counts[id],
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "it"));
  }, [baseRows]);
  const kanbanFilterOptions = useMemo(() => {
    const counts = countBy(baseRows, (r) => String(r.kanbanId ?? r.Kanban?.id ?? "none"));
    return Object.keys(counts)
      .map((id) => ({
        value: id,
        label: kanbansById.get(Number(id))?.title || "Senza Kanban",
        count: counts[id],
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "it"));
  }, [baseRows, kanbansById]);
  const deliveryOptions = useMemo(() => {
    const counts = countBy(baseRows, (r) => deliveryBucket(r.deliveryDate as any));
    return (Object.keys(DELIVERY_BUCKET_LABEL) as DeliveryBucketV2[]).map((k) => ({
      value: k,
      label: DELIVERY_BUCKET_LABEL[k],
      count: counts[k] ?? 0,
    }));
  }, [baseRows]);
  const countryOptions = useMemo(() => {
    const counts = countBy(baseRows, (r) => String(r.Client?.countryCode || "").toUpperCase() || null);
    return Object.keys(counts)
      .sort()
      .map((c) => ({ value: c, label: c, count: counts[c] }));
  }, [baseRows]);

  const filters: FilterDefV2[] = [
    { id: "category", label: "Categoria", options: categoryOptions, value: categories, onChange: setCategories },
    { id: "kanban", label: "Kanban", options: kanbanFilterOptions, value: kanbanIds, onChange: setKanbanIds },
    { id: "delivery", label: "Consegna", options: deliveryOptions, value: delivery, onChange: setDelivery },
    { id: "country", label: "Paese", options: countryOptions, value: countries, onChange: setCountries, secondary: true },
  ];

  const resetFilters = () => {
    setSearch("");
    setKindFilter("all");
    setCategories([]);
    setKanbanIds([]);
    setDelivery([]);
    setCountries([]);
  };

  // Indicatori: sempre sui progetti non archiviati
  const kpis = useMemo(() => {
    const today = new Date();
    const openWork = activeRows.filter((r) => r.kind === "work" && !isClosedColumn(r.columnType));
    const openOffers = activeRows.filter((r) => r.kind === "offer" && !isClosedColumn(r.columnType));
    const overdue = openWork.filter((r) => isDeliveryOverdue(r.kind, r.columnType, r.deliveryDate as any, today));
    const noDate = activeRows.filter((r) => !r.deliveryDate);
    const sum = (rows: ProjectRowV2[]) => rows.reduce((acc, r) => acc + Number(r.sellPrice ?? 0), 0);
    return [
      {
        label: "Lavori attivi",
        value: openWork.length,
        hint: `${formatCHFv2(sum(openWork), { decimals: 0 })} in portafoglio`,
      },
      {
        label: "Lavori con consegna scaduta",
        value: overdue.length,
        hint: `Su ${openWork.length} lavori attivi`,
        tone: overdue.length ? ("late" as const) : ("default" as const),
      },
      {
        label: "Offerte aperte",
        value: openOffers.length,
        hint: formatCHFv2(sum(openOffers), { decimals: 0 }),
      },
      {
        label: "Senza data di consegna",
        value: noDate.length,
        hint: `Su ${activeRows.length} progetti attivi`,
        tone: noDate.length ? ("waiting" as const) : ("default" as const),
      },
    ];
  }, [activeRows]);

  // ?edit=<id>: stessa finestra di modifica di oggi
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  useEffect(() => {
    const id = Number.parseInt(searchParams.get("edit") ?? "", 10);
    if (!Number.isFinite(id)) return;
    const task = (data.tasks as ProjectRow[]).find((t) => t.id === id);
    if (task) {
      setEditing(task);
      setEditOpen(true);
    }
  }, [searchParams, data.tasks]);
  const closeEdit = () => {
    setEditOpen(false);
    setEditing(null);
    if (searchParams.get("edit")) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("edit");
      const qs = params.toString();
      router.replace(qs ? `/sites/${domain}/projects?${qs}` : `/sites/${domain}/projects`, { scroll: false });
    }
  };

  const [bulkLoading, setBulkLoading] = useState(false);
  const runBulkUnarchive = async (ids: number[]) => {
    setBulkLoading(true);
    try {
      const result = await bulkUnarchive(ids);
      if (result.success) {
        toast({ description: `${result.count} progetti ripristinati.` });
        table.resetRowSelection();
        router.refresh();
      } else {
        toast({ variant: "destructive", description: result.message || "Errore durante il ripristino." });
      }
    } catch {
      toast({ variant: "destructive", description: "Errore durante il ripristino." });
    } finally {
      setBulkLoading(false);
    }
  };

  const runDelete = async () => {
    if (!toDelete) return;
    const response = await removeItem(toDelete.id, domain);
    if ("message" in response && response.message) {
      toast({ variant: "destructive", description: `Errore! ${response.message}` });
    } else {
      toast({ description: "Progetto eliminato." });
      router.refresh();
    }
    setToDelete(null);
  };

  const kindOrder: ProjectKindV2[] = ["offer", "work", "invoice", "internal"];

  return (
    <ListPageV2
      title={title}
      count={`${activeRows.length} attivi · ${allRows.length} in totale`}
      subtitle={subtitle}
      actions={<div className="v2-header-actions flex flex-wrap items-center gap-2">{actions}</div>}
      kpis={<KpiCardsV2 items={kpis} />}
    >
      <DataListV2
        table={table}
        totalCount={baseRows.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Cerca codice, cliente, oggetto, prodotto…",
          label: "Cerca nei progetti",
        }}
        quickFilters={{
          label: "Tipo",
          value: kindFilter,
          onChange: setKindFilter,
          options: [
            { value: "all", label: "Tutti", count: baseRows.length },
            ...kindOrder.map((k) => ({ value: k, label: PROJECT_KIND_LABEL[k], count: kindCounts[k] ?? 0 })),
          ],
        }}
        toggleFilter={{
          label: "Archiviati",
          count: archivedCount,
          pressed: showArchived,
          onChange: (next) => {
            setShowArchived(next);
            table.resetRowSelection();
          },
        }}
        filters={filters}
        onResetFilters={resetFilters}
        noResultsDescription={
          !showArchived && archivedCount
            ? "La ricerca vale per i progetti attivi: gli archiviati si vedono con «Archiviati»."
            : undefined
        }
        empty={{
          title: showArchived ? "Nessun progetto archiviato" : "Nessun progetto registrato",
          description: showArchived ? undefined : "Premi «Aggiungi progetto» per creare il primo progetto.",
        }}
        bulkActions={
          showArchived
            ? (selected) => (
                <V2Button
                  icon={bulkLoading ? <Loader2 className="animate-spin" /> : undefined}
                  disabled={bulkLoading}
                  onClick={() => runBulkUnarchive(selected.map((r) => r.original.id))}
                >
                  Disarchivia
                </V2Button>
              )
            : undefined
        }
        minTableWidth={1040}
      />

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminare {toDelete?.unique_code || "il progetto"}?</AlertDialogTitle>
            <AlertDialogDescription>
              Il progetto verrà eliminato. L&apos;operazione non si può annullare.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annulla</AlertDialogCancel>
            <AlertDialogAction
              onClick={runDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Elimina
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DialogEdit isOpen={editOpen} data={editing} setData={setEditing} setOpen={closeEdit as any} />
    </ListPageV2>
  );
}
