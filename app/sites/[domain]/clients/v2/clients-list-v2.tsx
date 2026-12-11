"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Ellipsis, Loader2, Pencil, Trash2, UserRound } from "lucide-react";
import {
  DataListV2,
  ListPageV2,
  RowActionsV2,
  TwoLineCell,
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
import type { RowVisualInsight } from "@/types/supabase";
import { formatDateOr, pluralize } from "@/lib/ui-v2/format";
import type { ClientWithAction } from "../columns";
import { createClientEditHandler } from "../columns";
import DialogEdit from "../dialogEdit";
import DialogDelete from "../dialogDelete";
import { batchDeleteClients } from "../actions/delete-item.action";
import { formatPhoneCH } from "@/lib/ui-v2/phone";

type ClientRowV2 = ClientWithAction & {
  activeProjects: number;
  totalProjects: number;
};

export function clientDisplayName(client: ClientWithAction): string {
  if (client.clientType === "BUSINESS") {
    return client.businessName?.trim() || "Nome mancante";
  }
  const name = `${client.individualLastName || ""} ${client.individualFirstName || ""}`.trim();
  return name || client.businessName?.trim() || "Nome mancante";
}

const LANGUAGE_LABEL: Record<string, string> = {
  it: "Italiano",
  de: "Tedesco",
  fr: "Francese",
  en: "Inglese",
};

const MISSING_OPTIONS = [
  { value: "phone", label: "Telefono mancante" },
  { value: "email", label: "E-mail mancante" },
  { value: "address", label: "Indirizzo mancante" },
  { value: "code", label: "Codice mancante" },
] as const;

function phoneOf(c: ClientWithAction) {
  return c.mobilePhone || c.phone || c.landlinePhone || "";
}

function isMissing(c: ClientWithAction, key: (typeof MISSING_OPTIONS)[number]["value"]) {
  if (key === "phone") return !phoneOf(c).trim();
  if (key === "email") return !c.email?.trim();
  if (key === "address") return !c.address?.trim() || c.address.trim() === "N/A";
  return !c.code?.trim();
}

function ClientRowActions({ client, domain }: { client: ClientRowV2; domain: string }) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<ClientRowV2 | null>(null);
  const name = clientDisplayName(client);
  return (
    <RowActionsV2>
      <Link
        href={`/sites/${domain}/clients?edit=${client.id}`}
        scroll={false}
        aria-label={`Modifica ${name}`}
        title={`Modifica ${name}`}
        className={V2_ICON_LINK_CLASS}
      >
        <Pencil aria-hidden="true" className="size-4" />
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <V2IconButton label={`Altre azioni per ${name}`}>
            <Ellipsis />
          </V2IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[180px]">
          <DropdownMenuItem onClick={() => navigator.clipboard.writeText(String(client.id))}>
            Copia ID
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setSelected(client);
              setDeleteOpen(true);
            }}
          >
            Elimina
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {selected ? (
        <DialogDelete
          isOpen={deleteOpen}
          data={selected}
          setData={setSelected as any}
          setOpen={setDeleteOpen}
        />
      ) : null}
    </RowActionsV2>
  );
}

/**
 * Lista Clienti v2 (mockup `08-clienti-lista.html`). Solo con il flag acceso;
 * la lista attuale resta in `clients-page-client.tsx`.
 */
export function ClientsListV2({
  clients,
  domain,
  rowInsights,
  title,
  subtitle,
  actions,
}: {
  clients: ClientWithAction[];
  domain: string;
  rowInsights: Record<number, RowVisualInsight>;
  title: string;
  subtitle: string;
  actions: React.ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const handleEdit = useMemo(() => createClientEditHandler(domain), [domain]);

  const rows = useMemo<ClientRowV2[]>(
    () =>
      clients.map((client) => {
        const insight = rowInsights[client.id];
        return {
          ...client,
          activeProjects: insight ? insight.offers.open + insight.projects.active : 0,
          totalProjects: insight ? insight.offers.total + insight.projects.total : 0,
        };
      }),
    [clients, rowInsights],
  );

  const [kind, setKind] = useState("all");
  const [onlyActive, setOnlyActive] = useState(false);
  const [cities, setCities] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [missing, setMissing] = useState<string[]>([]);

  const kindCounts = countBy(rows, (r) => (r.clientType === "BUSINESS" ? "business" : "individual"));
  const withActive = rows.filter((r) => r.activeProjects > 0).length;

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (kind === "business" && r.clientType !== "BUSINESS") return false;
        if (kind === "individual" && r.clientType === "BUSINESS") return false;
        if (onlyActive && r.activeProjects === 0) return false;
        if (cities.length && !cities.includes(r.city?.trim() || "")) return false;
        if (languages.length && !languages.includes(r.clientLanguage || "")) return false;
        if (missing.length && !missing.some((m) => isMissing(r, m as any))) return false;
        return true;
      }),
    [rows, kind, onlyActive, cities, languages, missing],
  );

  const columns = useMemo<ColumnDef<ClientRowV2, any>[]>(
    () => [
      selectColumnV2<ClientRowV2>(clientDisplayName),
      {
        id: "client",
        accessorFn: (r) => clientDisplayName(r),
        meta: { label: "Cliente", rowHeader: true, width: "26%" },
        enableHiding: false,
        cell: ({ row }) => {
          const c = row.original;
          const business = c.clientType === "BUSINESS";
          const name = clientDisplayName(c);
          return (
            <div className="flex min-w-0 items-center gap-3">
              <span
                title={business ? "Azienda" : "Privato"}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[color:var(--v2-control-bg)] text-muted-foreground"
              >
                {business ? (
                  <Building2 aria-hidden="true" className="size-4" />
                ) : (
                  <UserRound aria-hidden="true" className="size-4" />
                )}
                <span className="sr-only">{business ? "Azienda" : "Privato"}</span>
              </span>
              <TwoLineCell
                primary={
                  <Link
                    href={`/sites/${domain}/clients/${c.id}`}
                    className="font-semibold text-foreground underline-offset-2 hover:underline"
                  >
                    {name}
                  </Link>
                }
                secondary={`${business ? "Azienda" : "Privato"} · ${c.code?.trim() || "Codice mancante"}`}
              />
            </div>
          );
        },
      },
      {
        id: "contact",
        accessorFn: (r) => phoneOf(r) || r.email || "",
        meta: { label: "Contatto", width: "22%" },
        enableSorting: false,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex min-w-0 flex-col">
              <EditableCell
                value={c.mobilePhone}
                row={row}
                field="mobilePhone"
                type="text"
                formatter={(v) => formatPhoneCH(v)}
                onSave={handleEdit}
                placeholder="Telefono mancante"
                className="min-h-0"
              />
              {c.email ? (
                <a
                  href={`mailto:${c.email}`}
                  className="truncate text-[length:var(--v2-fs-secondary)] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {c.email}
                </a>
              ) : (
                <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                  E-mail mancante
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "location",
        accessorFn: (r) => `${r.city || ""}`,
        meta: { label: "Località", width: "20%" },
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex min-w-0 flex-col">
              <div className="flex min-w-0 items-center gap-1">
                <EditableCell
                  value={c.zipCode}
                  row={row}
                  field="zipCode"
                  type="number"
                  onSave={handleEdit}
                  placeholder="CAP"
                  className="min-h-0 shrink-0"
                />
                <EditableCell
                  value={c.city}
                  row={row}
                  field="city"
                  type="text"
                  onSave={handleEdit}
                  placeholder="Località mancante"
                  className="min-h-0 min-w-0"
                />
              </div>
              <EditableCell
                value={c.address === "N/A" ? "" : c.address}
                row={row}
                field="address"
                type="text"
                onSave={handleEdit}
                placeholder="Indirizzo mancante"
                className="min-h-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
              />
            </div>
          );
        },
      },
      {
        id: "projects",
        accessorFn: (r) => r.activeProjects,
        meta: { label: "Progetti", width: "12%" },
        cell: ({ row }) => (
          <TwoLineCell
            primary={pluralize(row.original.activeProjects, "attivo", "attivi")}
            secondary={`${row.original.totalProjects} in totale`}
          />
        ),
      },
      {
        id: "modified",
        accessorFn: (r) => r.lastAction?.createdAt || r.updated_at || "",
        meta: { label: "Ultima modifica", width: "12%" },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {formatDateOr(row.original.lastAction?.createdAt || row.original.updated_at, "Mai")}
          </span>
        ),
      },
      {
        id: "actions",
        meta: { label: "Azioni", align: "right", width: "8%" },
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => <ClientRowActions client={row.original} domain={domain} />,
      },
    ],
    [domain, handleEdit],
  );

  const { table, search, setSearch } = useListTableV2({
    data: filtered,
    columns,
    getRowId: (r) => String(r.id),
    initialSorting: [{ id: "client", desc: false }],
    searchText: (r) =>
      [
        clientDisplayName(r),
        r.businessName,
        r.code,
        r.city,
        r.zipCode,
        r.address,
        phoneOf(r),
        r.email,
      ]
        .filter(Boolean)
        .join(" "),
  });

  const cityOptions = useMemo(() => {
    const counts = countBy(rows, (r) => r.city?.trim() || null);
    return Object.keys(counts)
      .sort((a, b) => a.localeCompare(b, "it"))
      .map((city) => ({ value: city, label: city, count: counts[city] }));
  }, [rows]);
  const languageOptions = useMemo(() => {
    const counts = countBy(rows, (r) => r.clientLanguage || null);
    return Object.keys(counts).map((lang) => ({
      value: lang,
      label: LANGUAGE_LABEL[lang] ?? lang.toUpperCase(),
      count: counts[lang],
    }));
  }, [rows]);
  const missingOptions = MISSING_OPTIONS.map((o) => ({
    ...o,
    count: rows.filter((r) => isMissing(r, o.value)).length,
  }));

  const filters: FilterDefV2[] = [
    { id: "city", label: "Località", options: cityOptions, value: cities, onChange: setCities },
    { id: "lang", label: "Lingua", options: languageOptions, value: languages, onChange: setLanguages },
    {
      id: "missing",
      label: "Dati mancanti",
      options: missingOptions,
      value: missing,
      onChange: setMissing,
    },
  ];

  const resetFilters = () => {
    setSearch("");
    setCities([]);
    setLanguages([]);
    setMissing([]);
    setKind("all");
    setOnlyActive(false);
  };

  // ?edit=<id>: stessa finestra di modifica di oggi (usata anche dalla scheda cliente)
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<ClientWithAction | null>(null);
  useEffect(() => {
    const id = Number.parseInt(searchParams.get("edit") ?? "", 10);
    if (!Number.isFinite(id)) return;
    const client = clients.find((c) => c.id === id);
    if (client) {
      setEditing(client);
      setEditOpen(true);
    }
  }, [searchParams, clients]);
  const closeEdit = () => {
    setEditOpen(false);
    setEditing(null);
    if (searchParams.get("edit")) {
      const returnTo = searchParams.get("returnTo");
      if (returnTo && returnTo.startsWith("/")) {
        router.replace(returnTo, { scroll: false });
        return;
      }
      router.replace(`/sites/${domain}/clients`, { scroll: false });
    }
  };

  const [deleting, setDeleting] = useState(false);
  const [confirmIds, setConfirmIds] = useState<number[] | null>(null);
  const runBatchDelete = async () => {
    if (!confirmIds?.length) return;
    setDeleting(true);
    try {
      const result = await batchDeleteClients(confirmIds, domain);
      if (result.success) {
        toast({ description: `${result.deleted ?? 0} clienti eliminati.` });
        table.resetRowSelection();
        router.refresh();
      } else {
        toast({ variant: "destructive", description: result.message || "Errore durante l'eliminazione." });
      }
    } catch {
      toast({ variant: "destructive", description: "Errore durante l'eliminazione." });
    } finally {
      setDeleting(false);
      setConfirmIds(null);
    }
  };

  return (
    <ListPageV2
      title={title}
      count={`${pluralize(rows.length, "cliente", "clienti")} · ${withActive} con progetti attivi`}
      subtitle={subtitle}
      actions={<div className="v2-header-actions flex flex-wrap items-center gap-2">{actions}</div>}
    >
      <DataListV2
        table={table}
        totalCount={rows.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Cerca per nome, località, telefono, e-mail…",
          label: "Cerca nei clienti",
        }}
        quickFilters={{
          label: "Tipo di cliente",
          value: kind,
          onChange: setKind,
          options: [
            { value: "all", label: "Tutti", count: rows.length },
            { value: "individual", label: "Privati", count: kindCounts.individual ?? 0 },
            { value: "business", label: "Aziende", count: kindCounts.business ?? 0 },
          ],
        }}
        toggleFilter={{
          label: "Con progetti attivi",
          count: withActive,
          pressed: onlyActive,
          onChange: setOnlyActive,
        }}
        filters={filters}
        onResetFilters={resetFilters}
        empty={{
          title: "Nessun cliente registrato",
          description: "Aggiungi il primo cliente o importa un elenco da CSV.",
        }}
        bulkActions={(selected) => (
          <V2Button
            variant="danger"
            icon={deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
            disabled={deleting}
            onClick={() => setConfirmIds(selected.map((r) => r.original.id))}
          >
            Elimina
          </V2Button>
        )}
        minTableWidth={980}
      />

      <AlertDialog open={confirmIds !== null} onOpenChange={(open) => !open && setConfirmIds(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminare i clienti selezionati?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmIds?.length === 1
                ? "Il cliente selezionato verrà eliminato. L'operazione non si può annullare."
                : `I ${confirmIds?.length ?? 0} clienti selezionati verranno eliminati. L'operazione non si può annullare.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annulla</AlertDialogCancel>
            <AlertDialogAction
              onClick={runBatchDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Elimina
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editing ? (
        <DialogEdit
          isOpen={editOpen}
          data={editing}
          setData={setEditing as any}
          setOpen={(next: any) => {
            if (!next) closeEdit();
            else setEditOpen(true);
          }}
        />
      ) : null}
    </ListPageV2>
  );
}

