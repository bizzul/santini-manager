/**
 * Storico della scheda progetto (UI v2): testo leggibile per le azioni della
 * tabella `Action`. Le colonne si mostrano con il titolo, non con
 * l'identificativo tecnico.
 */
import { formatCHFv2, formatDateCH, toDayKey } from "@/lib/ui-v2/format";
import { TASK_COMMENT_TYPE_META, TASK_COMMENT_TYPES } from "@/lib/task-typed-comments";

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
  /** Nome dei collaboratori per id (per «Collaboratore aggiunto: …»). */
  collaborators?: Array<{ id: string | number; name?: string | null }>;
};

/* -------------------------------------------------------------------------- */
/* Modifiche registrate in `Action.data.changes` (task_update, UI v2)         */
/* -------------------------------------------------------------------------- */

/** Una modifica: campo, valore prima e dopo (già pronti da descrivere). */
export type TaskChange = { campo: string; da?: unknown; a?: unknown };

const DATE_FIELDS: Record<string, string> = {
  deliveryDate: "Data di consegna",
  posa_data_inizio: "Data di posa",
  produzione_data_inizio: "Inizio produzione",
  termine_produzione: "Termine produzione",
  data_fatturazione: "Data di fatturazione",
};

const TEXT_FIELDS: Record<string, string> = {
  name: "Nome",
  luogo: "Luogo",
};

const COLLABORATOR_FIELDS = [
  "assigned_collaborator_ids",
  "produzione_collaborator_ids",
  "posa_collaborator_ids",
  "service_collaborator_ids",
] as const;

const dayOrNull = (v: unknown) => (v ? toDayKey(v as string) : null);
const numOrNull = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const textOrNull = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const idsOf = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

/**
 * Modifiche tra il progetto prima e i campi aggiornati (solo quelli presenti
 * in `update`). `colonna` è il titolo della nuova colonna, se cambiata.
 */
export function taskChanges(
  before: Record<string, unknown>,
  update: Record<string, unknown>,
  extra?: { colonna?: string | null },
): TaskChange[] {
  const out: TaskChange[] = [];
  const has = (k: string) => Object.prototype.hasOwnProperty.call(update, k);

  if (has("kanbanColumnId") && numOrNull(update.kanbanColumnId) !== numOrNull(before.kanbanColumnId) && extra?.colonna) {
    out.push({ campo: "colonna", a: extra.colonna });
  }
  if (has("kanbanId") && numOrNull(update.kanbanId) !== numOrNull(before.kanbanId) && update.kanbanId != null) {
    out.push({ campo: "kanban", a: update.kanbanId });
  }
  for (const k of Object.keys(DATE_FIELDS)) {
    if (has(k) && dayOrNull(update[k]) !== dayOrNull(before[k])) out.push({ campo: k, da: dayOrNull(before[k]), a: dayOrNull(update[k]) });
  }
  if (has("sellPrice") && numOrNull(update.sellPrice) !== numOrNull(before.sellPrice)) {
    out.push({ campo: "sellPrice", da: numOrNull(before.sellPrice), a: numOrNull(update.sellPrice) });
  }
  if (has("numero_pezzi") && numOrNull(update.numero_pezzi) !== numOrNull(before.numero_pezzi)) {
    out.push({ campo: "numero_pezzi", a: numOrNull(update.numero_pezzi) });
  }
  if (has("percent_status") && numOrNull(update.percent_status) !== numOrNull(before.percent_status)) {
    out.push({ campo: "percent_status", a: numOrNull(update.percent_status) });
  }
  for (const k of Object.keys(TEXT_FIELDS)) {
    if (has(k) && textOrNull(update[k]) !== textOrNull(before[k])) out.push({ campo: k, a: textOrNull(update[k]) });
  }
  if (has("clientId") && numOrNull(update.clientId) !== numOrNull(before.clientId)) {
    out.push({ campo: "clientId", a: numOrNull(update.clientId) });
  }
  if (has("archived") && Boolean(update.archived) !== Boolean(before.archived)) {
    out.push({ campo: "archived", a: Boolean(update.archived) });
  }
  if (COLLABORATOR_FIELDS.some(has)) {
    const prima = new Set(COLLABORATOR_FIELDS.flatMap((k) => idsOf(before[k])));
    const dopo = new Set(COLLABORATOR_FIELDS.flatMap((k) => idsOf(has(k) ? update[k] : before[k])));
    for (const id of Array.from(dopo)) if (!prima.has(id)) out.push({ campo: "collaboratore_aggiunto", a: id });
    for (const id of Array.from(prima)) if (!dopo.has(id)) out.push({ campo: "collaboratore_tolto", a: id });
  }
  if (has("typed_comments")) {
    const b = (before.typed_comments ?? {}) as Record<string, unknown>;
    const u = (update.typed_comments ?? {}) as Record<string, unknown>;
    for (const t of TASK_COMMENT_TYPES) {
      if (textOrNull(u[t]) !== textOrNull(b[t])) out.push({ campo: "commento", a: t });
    }
  }
  return out;
}

/** Una frase per modifica: testo prima del valore e valore in evidenza. */
export function describeTaskChange(change: TaskChange, ctx: HistoryContext): { lead: string; value: string } {
  const { campo, a } = change;
  if (campo === "colonna") return { lead: "Spostata in", value: String(a ?? "") };
  if (campo === "kanban") return { lead: "Passata a", value: kanbanTitle(a, ctx) };
  if (DATE_FIELDS[campo]) return { lead: `${DATE_FIELDS[campo]}:`, value: formatDateCH(a as string) ?? "tolta" };
  if (campo === "sellPrice") return { lead: "Valore:", value: formatCHFv2(a as number, { fallback: "tolto" }) };
  if (campo === "numero_pezzi") return { lead: "Pezzi:", value: a == null ? "tolti" : String(a) };
  if (campo === "percent_status") return { lead: "Avanzamento:", value: a == null ? "tolto" : `${a} %` };
  if (TEXT_FIELDS[campo]) return { lead: `${TEXT_FIELDS[campo]}:`, value: a == null ? "tolto" : String(a) };
  if (campo === "clientId") return { lead: "Cliente", value: "cambiato" };
  if (campo === "archived") return { lead: a ? "Archiviata" : "Ripristinata dall'archivio", value: "" };
  if (campo === "collaboratore_aggiunto" || campo === "collaboratore_tolto") {
    const nome = ctx.collaborators?.find((c) => String(c.id) === String(a))?.name?.trim();
    return { lead: campo === "collaboratore_aggiunto" ? "Collaboratore aggiunto:" : "Collaboratore tolto:", value: nome || "collaboratore non più in elenco" };
  }
  if (campo === "commento") {
    const meta = TASK_COMMENT_TYPE_META[a as keyof typeof TASK_COMMENT_TYPE_META];
    return { lead: "Commento aggiornato:", value: meta?.label ?? String(a ?? "") };
  }
  return { lead: "Modifica senza dettagli", value: "" };
}

export type HistoryEntry = {
  key: string;
  /** Chiave dell'azione da cui viene la voce (più voci per una modifica). */
  actionKey: string;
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
  return describeHistoryActionAll(action, ctx)[0] ?? null;
}

/**
 * Voci di un'azione: una per modifica registrata (task_update con
 * `changes`), altrimenti una sola. Mai «Progetto aggiornato» senza dettaglio:
 * le modifiche vecchie, senza dettagli registrati, dicono «Modifica senza
 * dettagli».
 */
export function describeHistoryActionAll(
  action: HistoryAction,
  ctx: HistoryContext,
): HistoryEntry[] {
  const data = action.data ?? {};
  let lead = "";
  let value = "";
  let frasi: Array<{ lead: string; value: string }> | null = null;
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
    case "task_update": {
      const changes = Array.isArray(data.changes) ? (data.changes as TaskChange[]) : [];
      if (changes.length) {
        frasi = changes.map((c) => describeTaskChange(c, ctx));
      } else if (data.action === "bulk_unarchive") {
        lead = "Ripristinata dall'archivio";
      } else {
        lead = "Modifica senza dettagli";
      }
      break;
    }
    case "task_create":
      lead = "Progetto";
      value = "creato";
      break;
    default:
      return [];
  }
  const createdAt = action.createdAt ?? "";
  const author = [action.User?.given_name, action.User?.family_name]
    .filter((p) => typeof p === "string" && p.trim())
    .join(" ");
  const date = asUtcDate(createdAt);
  const when = date
    ? [formatDateCH(date) ?? "", TIME_FORMAT.format(date)].filter(Boolean).join(" ")
    : "";
  const meta = [when, author].filter(Boolean).join(" · ");
  const key = String(action.id ?? `${action.type}-${createdAt}`);
  return (frasi ?? [{ lead, value }]).map((f, i) => ({
    key: i === 0 ? key : `${key}-${i}`,
    actionKey: key,
    lead: f.lead,
    value: f.value,
    meta,
    createdAt,
  }));
}

/** Storico in ordine dal più recente, solo azioni riconosciute. */
export function buildProjectHistory(
  actions: HistoryAction[],
  ctx: HistoryContext,
): HistoryEntry[] {
  return actions
    .flatMap((a) => describeHistoryActionAll(a, ctx))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
