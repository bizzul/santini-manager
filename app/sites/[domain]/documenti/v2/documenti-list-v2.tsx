"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, Ellipsis, Eye, Loader2, Mail, Pencil, RefreshCw } from "lucide-react";
import {
  DataListV2,
  ListPageV2,
  MissingValue,
  RowActionsV2,
  StatusBadgeV2,
  TwoLineCell,
  V2Button,
  V2IconButton,
  countBy,
  useListTableV2,
  type FilterDefV2,
} from "@/components/table/v2";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DOCUMENT_GROUP_LABEL,
  DOCUMENT_GROUP_ORDER,
  DOCUMENT_STATUS_LABEL,
  buildDocumentRows,
  documentPeriodLabels,
  documentPeriodOf,
  documentSearchText,
  documentStatusTone,
  type DocumentListSource,
  type DocumentPeriodV2,
  type DocumentProjectV2,
  type DocumentRowV2,
  type DocumentStatusV2,
} from "@/lib/documenti/list-v2/documenti-list";

export type DocumentiListV2Actions<T> = {
  onNew: () => void;
  onView: (doc: T) => void;
  onDownload: (doc: T) => void;
  onRegenerate: (doc: T) => void;
  onEdit: (doc: T) => void;
  onMail: (doc: T) => void;
};

/** Quanti documenti legge la pagina (`fetchSiteDocumenti`, i più recenti). */
const FETCH_LIMIT = 100;

function DocumentRowActions<T extends DocumentListSource>({
  row,
  busy,
  actions,
  soloAnteprima,
}: {
  row: DocumentRowV2<T>;
  busy: boolean;
  actions: DocumentiListV2Actions<T>;
  soloAnteprima: boolean;
}) {
  const name = `${row.typeLabel} ${row.doc.numero ?? ""}`.trim();
  return (
    <RowActionsV2>
      <V2IconButton
        label={soloAnteprima ? `Apri l'anteprima del PDF di ${name}` : `Scarica il PDF di ${name}`}
        disabled={busy}
        onClick={() => actions.onDownload(row.doc)}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Download />}
      </V2IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <V2IconButton label={`Altre azioni per ${name}`}>
            <Ellipsis />
          </V2IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[200px]">
          <DropdownMenuItem onClick={() => actions.onView(row.doc)}>
            <Eye className="mr-2 h-4 w-4" />
            Visualizza
          </DropdownMenuItem>
          {soloAnteprima ? null : (
            <DropdownMenuItem disabled={busy} onClick={() => actions.onRegenerate(row.doc)}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Rigenera PDF
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => actions.onEdit(row.doc)}>
            <Pencil className="mr-2 h-4 w-4" />
            Modifica
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => actions.onMail(row.doc)}>
            <Mail className="mr-2 h-4 w-4" />
            Invia via email
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </RowActionsV2>
  );
}

/**
 * Elenco Documenti v2 (mockup `24-documenti-lista.html`), solo con
 * `ui_v2_enabled`. Stessi dati e stesse azioni dell'elenco di oggi; in più
 * ricerca, filtro per tipo, stato e periodo, progetto collegato.
 */
export function DocumentiListV2<T extends DocumentListSource>({
  documenti,
  projects,
  domain,
  busyDocumentId,
  actions,
  pdfSoloAnteprima = false,
}: {
  documenti: T[];
  projects: Record<number, DocumentProjectV2>;
  domain: string;
  /** Documento con un PDF in preparazione. */
  busyDocumentId: string | null;
  actions: DocumentiListV2Actions<T>;
  /** DOCUMENTI_LAYOUT_V2_FORCE=1 in locale: i PDF si aprono solo in anteprima. */
  pdfSoloAnteprima?: boolean;
}) {
  const allRows = useMemo(() => buildDocumentRows(documenti, projects), [documenti, projects]);
  const periodLabels = useMemo(() => documentPeriodLabels(), []);

  const [group, setGroup] = useState("all");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [periods, setPeriods] = useState<string[]>([]);

  const groupCounts = countBy(allRows, (r) => r.group);
  const filtered = useMemo(
    () =>
      allRows.filter((r) => {
        if (group !== "all" && r.group !== group) return false;
        if (statuses.length && !statuses.includes(r.status)) return false;
        if (periods.length && !periods.includes(documentPeriodOf(r.doc.created_at))) return false;
        return true;
      }),
    [allRows, group, statuses, periods],
  );

  const columns = useMemo<ColumnDef<DocumentRowV2<T>, any>[]>(
    () => [
      {
        id: "document",
        accessorFn: (r) => r.doc.created_at,
        meta: { label: "Documento", rowHeader: true, width: "19%" },
        enableHiding: false,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">{r.typeLabel}</span>
              <button
                type="button"
                onClick={() => actions.onView(r.doc)}
                className="w-fit whitespace-nowrap text-left font-semibold text-foreground underline-offset-2 hover:underline"
              >
                {r.numberText}
              </button>
              <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground tabular-nums">
                {r.dateText}
              </span>
            </div>
          );
        },
      },
      {
        id: "client",
        accessorFn: (r) => `${r.clientName} ${r.objectText}`.trim(),
        meta: { label: "Cliente e oggetto", width: "30%" },
        cell: ({ row }) => (
          <TwoLineCell
            primary={<span className="font-medium">{row.original.clientName}</span>}
            secondary={row.original.objectText || "Oggetto non indicato"}
            secondaryTone={row.original.objectText ? "muted" : "missing"}
          />
        ),
      },
      {
        id: "project",
        accessorFn: (r) => r.project?.code ?? "",
        meta: { label: "Progetto", width: "19%" },
        sortUndefined: "last",
        cell: ({ row }) => {
          const p = row.original.project;
          if (!p) return <MissingValue>Nessun progetto</MissingValue>;
          return (
            <TwoLineCell
              primary={
                <Link
                  href={`/sites/${domain}/projects?edit=${p.id}`}
                  className="whitespace-nowrap font-medium text-foreground underline-offset-2 hover:underline"
                >
                  {p.code ?? `Progetto ${p.id}`}
                </Link>
              }
              secondary={p.statusText ?? undefined}
            />
          );
        },
      },
      {
        id: "total",
        accessorFn: (r) => (r.totalText === null ? null : Number(r.doc.totale_chf)),
        meta: { label: "Totale CHF", align: "right", width: "12%" },
        sortUndefined: "last",
        cell: ({ row }) =>
          row.original.totalText !== null ? (
            <span className="tabular-nums">{row.original.totalText}</span>
          ) : (
            <MissingValue>{row.original.totalMissing}</MissingValue>
          ),
      },
      {
        id: "status",
        accessorFn: (r) => r.statusLabel,
        meta: { label: "Stato", width: "11%" },
        cell: ({ row }) => (
          <StatusBadgeV2 tone={documentStatusTone(row.original.status)}>{row.original.statusLabel}</StatusBadgeV2>
        ),
      },
      {
        id: "actions",
        meta: { label: "Azioni", align: "right", width: "9%" },
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <DocumentRowActions
            row={row.original}
            busy={busyDocumentId === row.original.doc.id}
            actions={actions}
            soloAnteprima={pdfSoloAnteprima}
          />
        ),
      },
    ],
    [actions, busyDocumentId, domain, pdfSoloAnteprima],
  );

  const { table, search, setSearch } = useListTableV2({
    data: filtered,
    columns,
    getRowId: (r) => r.doc.id,
    enableRowSelection: false,
    initialSorting: [{ id: "document", desc: true }],
    searchText: documentSearchText,
  });

  const statusCounts = countBy(allRows, (r) => r.status);
  const periodCounts = countBy(allRows, (r) => documentPeriodOf(r.doc.created_at));
  const filters: FilterDefV2[] = [
    {
      id: "status",
      label: "Stato",
      options: (Object.keys(DOCUMENT_STATUS_LABEL) as DocumentStatusV2[]).map((s) => ({
        value: s,
        label: DOCUMENT_STATUS_LABEL[s],
        count: statusCounts[s] ?? 0,
      })),
      value: statuses,
      onChange: setStatuses,
    },
    {
      id: "period",
      label: "Periodo",
      options: (Object.keys(periodLabels) as DocumentPeriodV2[]).map((p) => ({
        value: p,
        label: periodLabels[p],
        count: periodCounts[p] ?? 0,
      })),
      value: periods,
      onChange: setPeriods,
    },
  ];

  const count =
    documenti.length >= FETCH_LIMIT
      ? `gli ultimi ${FETCH_LIMIT} documenti`
      : `${documenti.length} ${documenti.length === 1 ? "documento" : "documenti"}`;

  return (
    <ListPageV2
      title="Documenti"
      count={count}
      subtitle={
        pdfSoloAnteprima
          ? "Offerte, conferme d'ordine, fatture e lettere su carta intestata. PDF in sola anteprima (DOCUMENTI_LAYOUT_V2_FORCE): nulla si salva."
          : "Offerte, conferme d'ordine, fatture e lettere su carta intestata."
      }
      actions={
        <V2Button variant="primary" size="lg" onClick={actions.onNew}>
          Nuovo documento
        </V2Button>
      }
    >
      <DataListV2
        table={table}
        totalCount={allRows.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Cerca numero, cliente, oggetto, progetto…",
          label: "Cerca nei documenti",
        }}
        quickFilters={{
          label: "Tipo",
          value: group,
          onChange: setGroup,
          options: [
            { value: "all", label: "Tutti", count: allRows.length },
            ...DOCUMENT_GROUP_ORDER.map((g) => ({
              value: g,
              label: DOCUMENT_GROUP_LABEL[g],
              count: groupCounts[g] ?? 0,
            })),
          ],
        }}
        filters={filters}
        onResetFilters={() => {
          setSearch("");
          setGroup("all");
          setStatuses([]);
          setPeriods([]);
        }}
        empty={{
          title: "Nessun documento",
          description: "Premi «Nuovo documento» per creare il primo.",
          action: (
            <V2Button variant="primary" onClick={actions.onNew}>
              Nuovo documento
            </V2Button>
          ),
        }}
        minTableWidth={960}
      />
    </ListPageV2>
  );
}
