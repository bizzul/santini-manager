/**
 * Storico della scheda progetto (UI v2): testo leggibile per le azioni della
 * tabella `Action`. Le colonne si mostrano con il titolo, non con
 * l'identificativo tecnico.
 */
import { formatDateCH } from "@/lib/ui-v2/format";

export type HistoryAction = {
  id?: number | string;
  type?: string | null;
  createdAt?: string | null;
  data?: Record<string, unknown> | null;
  User?: { given_name?: string | null; family_name?: string | null } | null;
};

export type HistoryContext = {
  kanbans: Array<{
    id?: number | string | null;
    title?: string | null;
    columns?: Array<{ identifier?: string | null; title?: string | null }> | null;
  }>;
};

export type HistoryEntry = {
  key: string;
  /** Testo prima del valore in evidenza. */
  lead: string;
  /** Valore in evidenza (colonna, Kanban, nota). */
  value: string;
  /** Data e ora gg.mm.aaaa hh:mm e autore. */
  meta: string;
  createdAt: string;
};

/** Tipi di azione resi nello storico della scheda. */
export const PROJECT_HISTORY_TYPES = [
  "move_task",
  "move_task_kanban",
  "add_note",
  "task_update",
  "task_create",
] as const;

const NOTE_KIND: Record<string, string> = {
  call: "Chiamata",
  email: "Email",
  meeting: "Incontro",
  visit: "Visita",
};

function columnTitle(raw: unknown, ctx: HistoryContext): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return "";
  for (const kanban of ctx.kanbans) {
    for (const column of kanban.columns ?? []) {
      if (column.identifier === value) return column.title?.trim() || value;
    }
  }
  return value;
}

function kanbanTitle(raw: unknown, ctx: HistoryContext): string {
  if (raw == null || raw === "") return "";
  const found = ctx.kanbans.find((k) => String(k.id) === String(raw));
  return found?.title?.trim() || `Kanban ${String(raw)}`;
}

/**
 * `Action.createdAt` è un timestamp senza fuso salvato in UTC: lo si legge
 * come UTC e lo si mostra nell'ora di Zurigo.
 */
function asUtcDate(value: string): Date | null {
  if (!value) return null;
  const normalized = /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

const TIME_FORMAT = new Intl.DateTimeFormat("de-CH", {
  timeZone: "Europe/Zurich",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function describeHistoryAction(
  action: HistoryAction,
  ctx: HistoryContext,
): HistoryEntry | null {
  const data = action.data ?? {};
  let lead = "";
  let value = "";
  switch (action.type) {
    case "move_task": {
      const to = columnTitle(data.toColumn, ctx);
      lead = "Spostata in";
      value = to || "colonna non indicata";
      break;
    }
    case "move_task_kanban": {
      lead = "Passata a";
      value = kanbanTitle(data.toKanban, ctx) || "altra Kanban";
      break;
    }
    case "add_note": {
      const kind = typeof data.contactType === "string" ? NOTE_KIND[data.contactType] : undefined;
      lead = kind ? `${kind}:` : "Nota:";
      value = typeof data.note === "string" ? data.note.trim() : "";
      break;
    }
    case "task_update":
      lead = "Progetto";
      value = "aggiornato";
      break;
    case "task_create":
      lead = "Progetto";
      value = "creato";
      break;
    default:
      return null;
  }
  const createdAt = action.createdAt ?? "";
  const author = [action.User?.given_name, action.User?.family_name]
    .filter((p) => typeof p === "string" && p.trim())
    .join(" ");
  const date = asUtcDate(createdAt);
  const when = date
    ? [formatDateCH(date) ?? "", TIME_FORMAT.format(date)].filter(Boolean).join(" ")
    : "";
  return {
    key: String(action.id ?? `${action.type}-${createdAt}`),
    lead,
    value,
    meta: [when, author].filter(Boolean).join(" · "),
    createdAt,
  };
}

/** Storico in ordine dal più recente, solo azioni riconosciute. */
export function buildProjectHistory(
  actions: HistoryAction[],
  ctx: HistoryContext,
): HistoryEntry[] {
  return actions
    .map((a) => describeHistoryAction(a, ctx))
    .filter((e): e is HistoryEntry => e !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
