"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataListV2,
  ListPageV2,
  RowActionsV2,
  StatusBadgeV2,
  countBy,
  useListTableV2,
  type FilterDefV2,
  type StatusToneV2,
} from "@/components/table/v2";
import { formatDateOr, pluralize } from "@/lib/ui-v2/format";
import { ASSISTANT_REGISTRY } from "@/assistants/hub/AssistantRegistry";
import type { Collaborator } from "../columns";
import type { AssistantCollaboratorProfileRecord } from "../actions";
import { CollaboratorActions } from "../collaborator-actions";
import { AgentActions } from "../agent-actions";
import { AddCollaboratorDialog } from "../add-collaborator-dialog";
import { AddDraftCollaboratorDialog } from "../add-draft-collaborator-dialog";
import { AddAgentDialog } from "../add-agent-dialog";

function roleKey(c: Collaborator): string {
  if (c.is_org_admin || c.role === "org_admin") return "org_admin";
  return c.role || "none";
}

const ROLE_LABEL: Record<string, string> = {
  org_admin: "Admin organizzazione",
  admin: "Amministratore",
  user: "Utente",
  agent: "Agente AI",
  none: "Ruolo non indicato",
};

type StatusKey = "agent" | "draft" | "active" | "disabled";

function statusKey(c: Collaborator): StatusKey {
  if (c.is_virtual_agent) return "agent";
  if (c.activation_status === "draft") return "draft";
  return c.enabled ? "active" : "disabled";
}

const STATUS: Record<StatusKey, { label: string; tone: StatusToneV2 }> = {
  agent: { label: "Agente attivo", tone: "invoiced" },
  draft: { label: "Bozza", tone: "waiting" },
  active: { label: "Attivo", tone: "done" },
  disabled: { label: "Disabilitato", tone: "late" },
};

function fullName(c: Collaborator) {
  return [c.given_name, c.family_name].filter(Boolean).join(" ") || "Nome mancante";
}

function initialsOf(c: Collaborator) {
  return (
    c.initials ||
    `${c.given_name?.charAt(0) || ""}${c.family_name?.charAt(0) || ""}`.toUpperCase() ||
    "?"
  );
}

/** Lista Collaboratori v2 (mockup `10-collaboratori.html`): 7 colonne su una riga. */
export function CollaboratorsListV2({
  data,
  domain,
  siteId,
  isAdmin,
  currentUserRole,
  agentProfiles,
}: {
  data: Collaborator[];
  domain: string;
  siteId: string;
  isAdmin: boolean;
  currentUserRole?: string;
  agentProfiles?: Partial<Record<"vera" | "mira" | "aura", AssistantCollaboratorProfileRecord>>;
}) {
  // Agenti virtuali: stessa costruzione della lista di oggi.
  const rows = useMemo<Collaborator[]>(() => {
    const agents: Collaborator[] = Object.values(ASSISTANT_REGISTRY).map((assistant, index) => {
      const profile = agentProfiles?.[assistant.id];
      const displayName = profile?.displayName || assistant.displayName;
      const [first, ...rest] = displayName.split(" ").filter(Boolean);
      return {
        id: -(index + 1),
        authId: null,
        email: `${assistant.id}.agent@manager.local`,
        given_name: first || displayName,
        family_name: rest.join(" ") || null,
        initials: profile?.initials || displayName.slice(0, 2).toUpperCase(),
        picture: profile?.picture || `/api/assistant/avatar?assistant=${assistant.id}&variant=launcher`,
        color:
          profile?.color ||
          (assistant.id === "vera" ? "#4f46e5" : assistant.id === "mira" ? "#0ea5e9" : "#f43f5e"),
        role: "agent",
        company_role: profile?.roleSummary || assistant.roleSummary,
        site_role: "agent",
        is_org_admin: false,
        enabled: profile?.enabled ?? true,
        joined_site_at: null,
        assigned_roles: [],
        is_virtual_agent: true,
        assistant_id: assistant.id,
      };
    });
    return [...data, ...agents];
  }, [data, agentProfiles]);

  const [roles, setRoles] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (c) =>
          (!roles.length || roles.includes(roleKey(c))) &&
          (!statuses.length || statuses.includes(statusKey(c))),
      ),
    [rows, roles, statuses],
  );

  const columns = useMemo<ColumnDef<Collaborator, any>[]>(() => {
    const cols: ColumnDef<Collaborator, any>[] = [
      {
        id: "name",
        accessorFn: (c) => fullName(c),
        meta: { label: "Nome", rowHeader: true, width: "20%" },
        enableHiding: false,
        cell: ({ row }) => {
          const c = row.original;
          const name = fullName(c);
          return (
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[length:var(--v2-fs-secondary)] font-semibold"
                // Colore del collaboratore da DB: testo chiaro fisso come nell'avatar di oggi.
                style={{ backgroundColor: c.color || "#6366f1", color: "#fff" }}
              >
                {initialsOf(c)}
              </span>
              {c.is_virtual_agent || Number(c.id) <= 0 ? (
                <span className="truncate font-semibold">{name}</span>
              ) : (
                <Link
                  href={`/sites/${domain}/collaborators/${c.id}`}
                  className="truncate font-semibold text-foreground underline-offset-2 hover:underline"
                >
                  {name}
                </Link>
              )}
            </div>
          );
        },
      },
      {
        id: "email",
        accessorFn: (c) => c.email,
        meta: { label: "E-mail", width: "24%" },
        cell: ({ row }) =>
          row.original.is_virtual_agent ? (
            <span className="block truncate text-muted-foreground">{row.original.email}</span>
          ) : (
            <a
              href={`mailto:${row.original.email}`}
              className="block truncate underline-offset-2 hover:underline"
            >
              {row.original.email}
            </a>
          ),
      },
      {
        id: "company_role",
        accessorFn: (c) => c.company_role ?? "",
        meta: { label: "Ruolo aziendale", width: "16%" },
        cell: ({ row }) =>
          row.original.company_role ? (
            <span className="block truncate" title={row.original.company_role}>
              {row.original.company_role}
            </span>
          ) : (
            <span className="text-muted-foreground">Non indicato</span>
          ),
      },
      {
        id: "role",
        accessorFn: (c) => ROLE_LABEL[roleKey(c)] ?? roleKey(c),
        meta: { label: "Ruolo di sistema", width: "14%" },
        cell: ({ row }) => (
          <StatusBadgeV2 tone={row.original.is_virtual_agent ? "invoiced" : "neutral"}>
            {ROLE_LABEL[roleKey(row.original)] ?? roleKey(row.original)}
          </StatusBadgeV2>
        ),
      },
      {
        id: "status",
        accessorFn: (c) => STATUS[statusKey(c)].label,
        meta: { label: "Stato", width: "11%" },
        cell: ({ row }) => {
          const s = STATUS[statusKey(row.original)];
          return <StatusBadgeV2 tone={s.tone}>{s.label}</StatusBadgeV2>;
        },
      },
      {
        id: "joined",
        accessorFn: (c) => c.joined_site_at ?? "",
        meta: { label: "Aggiunto il", width: "10%" },
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {formatDateOr(row.original.joined_site_at, "Non indicata")}
          </span>
        ),
      },
    ];
    if (isAdmin) {
      cols.push({
        id: "actions",
        meta: { label: "Azioni", align: "right", width: "5%" },
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <RowActionsV2>
            {row.original.is_virtual_agent ? (
              <AgentActions collaborator={row.original} siteId={siteId} domain={domain} />
            ) : (
              <CollaboratorActions
                collaborator={row.original}
                siteId={siteId}
                domain={domain}
                isAdmin={isAdmin}
                currentUserRole={currentUserRole}
              />
            )}
          </RowActionsV2>
        ),
      });
    }
    return cols;
  }, [domain, siteId, isAdmin, currentUserRole]);

  const { table, search, setSearch } = useListTableV2({
    data: filtered,
    columns,
    getRowId: (c) => String(c.id),
    enableRowSelection: false,
    searchText: (c) =>
      [fullName(c), c.email, c.company_role, ROLE_LABEL[roleKey(c)]].filter(Boolean).join(" "),
  });

  const roleCounts = countBy(rows, roleKey);
  const statusCounts = countBy(rows, statusKey);
  const filters: FilterDefV2[] = [
    {
      id: "role",
      label: "Ruolo",
      options: Object.keys(roleCounts).map((k) => ({ value: k, label: ROLE_LABEL[k] ?? k, count: roleCounts[k] })),
      value: roles,
      onChange: setRoles,
    },
    {
      id: "status",
      label: "Stato",
      options: (Object.keys(STATUS) as StatusKey[])
        .filter((k) => statusCounts[k])
        .map((k) => ({ value: k, label: STATUS[k].label, count: statusCounts[k] })),
      value: statuses,
      onChange: setStatuses,
    },
  ];

  const people = rows.filter((c) => !c.is_virtual_agent);
  const active = people.filter((c) => statusKey(c) === "active").length;

  return (
    <ListPageV2
      title="Collaboratori"
      count={`${pluralize(people.length, "collaboratore", "collaboratori")} · ${pluralize(active, "attivo", "attivi")}`}
      subtitle={
        isAdmin
          ? "Collaboratori collegati a questo spazio."
          : "Collaboratori collegati a questo spazio (sola lettura)."
      }
      actions={
        isAdmin ? (
          <div className="v2-header-actions flex flex-wrap items-center gap-2">
            <AddAgentDialog siteId={siteId} domain={domain} />
            <AddDraftCollaboratorDialog siteId={siteId} domain={domain} />
            <AddCollaboratorDialog siteId={siteId} domain={domain} />
          </div>
        ) : null
      }
    >
      <DataListV2
        table={table}
        totalCount={rows.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Cerca per nome, e-mail o ruolo…",
          label: "Cerca nei collaboratori",
        }}
        filters={filters}
        onResetFilters={() => {
          setSearch("");
          setRoles([]);
          setStatuses([]);
        }}
        empty={{ title: "Nessun collaboratore collegato" }}
        minTableWidth={960}
      />
    </ListPageV2>
  );
}
