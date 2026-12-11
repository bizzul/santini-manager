"use client";

import { Client, type RowVisualInsight } from "@/types/supabase";
import { ColumnDef } from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/table/column-header";
import { DataTableRowActions } from "./data-table-row-actions";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatDistanceToNow } from "date-fns";
import { it, de } from "date-fns/locale";
import { EditableCell } from "@/components/table/editable-cell";
import { editItem } from "./actions/edit-item.action";
import { User, Factory } from "lucide-react";
import { ClientManagerSummaryTooltip } from "./client-manager-summary-tooltip";
import { ClientLogoCell } from "./client-logo-cell";
import { createTranslator, type Translator } from "@/lib/i18n";
import { DEFAULT_LOCALE, type AppLocale } from "@/lib/i18n/config";
import { toIntlLocale } from "@/lib/i18n/format";

// Extended Client type with lastAction
export type ClientWithAction = Client & {
  lastAction?: {
    createdAt: string;
    type: string;
    User?: {
      given_name: string | null;
      family_name: string | null;
      picture: string | null;
      initials: string | null;
    };
  } | null;
};

// Handler for inline editing clients
export const createClientEditHandler = (domain: string) => {
  return async (
    rowData: ClientWithAction,
    field: string,
    newValue: string | number | boolean | null
  ): Promise<{ success?: boolean; error?: string }> => {
    // Build complete form data with all current values plus the changed field
    // Use fallback values that satisfy validation requirements
    const formData = {
      id: rowData.id,
      individualTitle: rowData.individualTitle || "",
      businessName: rowData.businessName || "",
      individualFirstName: rowData.individualFirstName || "",
      individualLastName: rowData.individualLastName || "",
      // Required fields - use existing value or placeholder if empty
      address: rowData.address || "N/A",
      city: rowData.city || "N/A",
      clientType: rowData.clientType || "INDIVIDUAL",
      countryCode: rowData.countryCode || "CH",
      email: rowData.email || "",
      phone: rowData.mobilePhone || "",
      clientLanguage: rowData.clientLanguage || "it",
      // zipCode is required and must be a number
      zipCode: rowData.zipCode ?? 0,
      // Override with the changed field
      [field]: newValue,
    };

    // Map field names if needed
    if (field === "mobilePhone") {
      formData.phone = newValue as string;
    }

    // Ensure zipCode is always a number for validation
    if (field === "zipCode") {
      formData.zipCode =
        typeof newValue === "number"
          ? newValue
          : parseInt(String(newValue)) || 0;
    }

    try {
      const result = await editItem(formData as Client, rowData.id, domain);
      if (result?.error || result?.message) {
        return { error: result.error || result.message };
      }
      return { success: true };
    } catch (error: any) {
      console.error("Client inline edit error:", error);
      return { error: error.message || "Errore durante il salvataggio" };
    }
  };
};

export const createColumns = (
  domain: string,
  _rowInsights: Record<number, RowVisualInsight> = {},
  t: Translator = createTranslator(DEFAULT_LOCALE),
  locale: AppLocale = DEFAULT_LOCALE
): ColumnDef<ClientWithAction>[] => {
  const handleClientEdit = createClientEditHandler(domain);
  const dateFnsLocale = locale === "de" ? de : it;

  return [
    {
      id: "logo",
      header: () => <div className="h-14 w-14" aria-hidden="true" />,
      cell: ({ row }) => {
        const client = row.original;
        const displayName =
          client.clientType === "BUSINESS"
            ? client.businessName || ""
            : `${client.individualFirstName || ""} ${
                client.individualLastName || ""
              }`.trim();

        return (
          <ClientLogoCell
            domain={domain}
            clientId={client.id}
            logoUrl={client.logoUrl}
            displayName={displayName}
          />
        );
      },
      enableSorting: false,
      enableHiding: false,
    },
    {
      id: "select",
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && "indeterminate")
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label={t("clients.selectAll")}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={t("clients.selectRow")}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      accessorKey: "clientType",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnType")} />
      ),
      cell: ({ row }) => {
        const clientType = row.original.clientType;
        const isBusiness = clientType === "BUSINESS";

        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center justify-center">
                  {isBusiness ? (
                    <Factory className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <User className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p>{isBusiness ? t("clients.typeBusiness") : t("clients.typeIndividual")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
    },

    {
      id: "surname",
      accessorFn: (row) => {
        if (row.clientType === "BUSINESS") {
          return ""; // Business clients don't have surname
        } else {
          return row.individualLastName || "";
        }
      },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnSurname")} />
      ),
      cell: ({ row }) => {
        const value = row.getValue("surname") as string;
        return value || "-";
      },
    },
    {
      id: "name",
      accessorFn: (row) => {
        if (row.clientType === "BUSINESS") {
          return row.businessName || "";
        } else {
          return row.individualFirstName || "";
        }
      },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnName")} />
      ),
      cell: ({ row }) => {
        const value = row.getValue("name") as string;
        if (!value) return "-";

        return (
          <ClientManagerSummaryTooltip clientId={row.original.id} domain={domain}>
            <span className="cursor-help underline decoration-dotted underline-offset-4">
              {value}
            </span>
          </ClientManagerSummaryTooltip>
        );
      },
    },
    {
      accessorKey: "address",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnAddress")} />
      ),
      cell: ({ row }) => (
        <EditableCell
          value={row.original.address}
          row={row}
          field="address"
          type="text"
          onSave={handleClientEdit}
        />
      ),
    },
    {
      accessorKey: "zipCode",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnZip")} />
      ),
      cell: ({ row }) => (
        <EditableCell
          value={row.original.zipCode}
          row={row}
          field="zipCode"
          type="number"
          onSave={handleClientEdit}
        />
      ),
    },
    {
      accessorKey: "city",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnCity")} />
      ),
      cell: ({ row }) => (
        <EditableCell
          value={row.original.city}
          row={row}
          field="city"
          type="text"
          onSave={handleClientEdit}
        />
      ),
    },
    {
      accessorKey: "mobilePhone",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnPhone")} />
      ),
      cell: ({ row }) => (
        <EditableCell
          value={row.original.mobilePhone}
          row={row}
          field="mobilePhone"
          type="text"
          onSave={handleClientEdit}
        />
      ),
    },
    {
      id: "actions",
      header: t("clients.columnActions"),
      cell: ({ row }) => <DataTableRowActions row={row} />,
    },
    {
      accessorKey: "lastAction.createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnModified")} />
      ),
      size: 100,
      cell: ({ row }) => {
        const lastAction = row.original.lastAction;
        if (!lastAction?.createdAt) return "-";

        const date = new Date(lastAction.createdAt);
        const timeAgo = formatDistanceToNow(date, {
          addSuffix: true,
          locale: dateFnsLocale,
        });
        const fullDate = date.toLocaleDateString(toIntlLocale(locale), {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });

        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-xs text-muted-foreground cursor-help whitespace-nowrap">
                  {timeAgo}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <p>{fullDate}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
    },
    {
      accessorKey: "lastAction.User",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t("clients.columnBy")} />
      ),
      size: 60,
      cell: ({ row }) => {
        const lastAction = row.original.lastAction;
        const user = lastAction?.User;

        if (!user) return "-";

        const displayName =
          user.given_name && user.family_name
            ? `${user.given_name} ${user.family_name}`
            : user.given_name || t("clients.userFallback");

        // Generate initials from name
        const initials =
          user.initials ||
          (user.given_name && user.family_name
            ? `${user.given_name.charAt(0)}${user.family_name.charAt(0)}`
            : user.given_name?.charAt(0) || "U");

        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0 cursor-help">
                  <span className="text-xs font-medium text-primary">
                    {initials}
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p>{displayName}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      },
    },
  ];
};

// Legacy export for backward compatibility
export const columns = createColumns("");
