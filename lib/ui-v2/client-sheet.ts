/**
 * Scheda cliente UI v2 (Pacchetto 5): classificazione delle card del cliente,
 * indicatori e prossime date. Solo flag delle Kanban e `column_type`, nessun
 * nome di Kanban o colonna nel codice.
 */
import { describeDueDate, toDayKey } from "@/lib/ui-v2/format";
import { formatDateCH } from "@/lib/ui-v2/format";

export type ClientSheetKanban = {
  id: number | string;
  title?: string | null;
  identifier?: string | null;
  is_offer_kanban?: boolean | null;
  is_work_kanban?: boolean | null;
  is_production_kanban?: boolean | null;
  is_invoicing_kanban?: boolean | null;
  columns?: Array<{
    id: number | string;
    title?: string | null;
    identifier?: string | null;
    column_type?: string | null;
  }> | null;
};

export type ClientSheetTask = {
  id: number;
  unique_code?: string | null;
  name?: string | null;
  sellPrice?: number | string | null;
  archived?: boolean | null;
  kanbanId?: number | string | null;
  kanbanColumnId?: number | string | null;
  deliveryDate?: string | null;
  termine_produzione?: string | null;
  produzione_data_fine?: string | null;
  posa_data_inizio?: string | null;
  posa_data_fine?: string | null;
  data_fatturazione?: string | null;
  offer_send_date?: string | null;
  created_at?: string | null;
};

/** Gruppo per i filtri: Offerte e trattative, Lavori, Fatture, altro. */
export type ClientTaskGroup = "offer" | "work" | "invoice" | "other";

export type ClientTaskRow = {
  task: ClientSheetTask;
  group: ClientTaskGroup;
  open: boolean;
  closedReason: "won" | "lost" | "archived" | null;
  phase: string;
  value: number;
  next: { label: string; detail: string; overdue: boolean; sortKey: string };
};

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function day(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = value.split("T")[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

function fmt(value: string | null | undefined): string {
  return value ? (formatDateCH(value) ?? "") : "";
}

export function groupOfKanban(kanban: ClientSheetKanban | undefined): ClientTaskGroup {
  if (!kanban) return "other";
  if (kanban.is_invoicing_kanban) return "invoice";
  if (kanban.is_offer_kanban) return "offer";
  if (kanban.is_work_kanban || kanban.is_production_kanban) return "work";
  return "other";
}

export function classifyClientTask(
  task: ClientSheetTask,
  kanbans: ClientSheetKanban[],
  today: Date = new Date(),
): ClientTaskRow {
  const kanban = kanbans.find((k) => String(k.id) === String(task.kanbanId));
  const column = kanban?.columns?.find((c) => String(c.id) === String(task.kanbanColumnId));
  const group = groupOfKanban(kanban);
  const columnType = column?.column_type ?? null;
  const closedReason = task.archived
    ? "archived"
    : columnType === "won"
      ? "won"
      : columnType === "lost"
        ? "lost"
        : null;
  const phase =
    [kanban?.title?.trim(), column?.title?.trim()].filter(Boolean).join(" · ") || "Nessuna Kanban";

  return {
    task,
    group,
    open: closedReason === null,
    closedReason,
    phase,
    value: toNumber(task.sellPrice),
    next: nextStepOf(task, group, closedReason, today),
  };
}

function nextStepOf(
  task: ClientSheetTask,
  group: ClientTaskGroup,
  closedReason: ClientTaskRow["closedReason"],
  today: Date,
): ClientTaskRow["next"] {
  const make = (label: string, date: string | null, detail = "") => {
    const due = date ? describeDueDate(date, today) : null;
    return {
      label: date ? `${label} ${fmt(date)}` : label,
      detail: detail || (due && closedReason === null ? due.text : ""),
      overdue: Boolean(due?.overdue && closedReason === null),
      sortKey: date ?? "9999-12-31",
    };
  };
  if (closedReason === "archived") return { label: "Archiviata", detail: "", overdue: false, sortKey: "9999-12-31" };
  if (closedReason === "lost") return { label: "Persa", detail: "", overdue: false, sortKey: "9999-12-31" };
  if (closedReason === "won") return { label: "Vinta", detail: "", overdue: false, sortKey: "9999-12-31" };

  if (group === "offer") {
    const sent = day(task.offer_send_date);
    return sent
      ? { label: `Inviata il ${fmt(sent)}`, detail: "", overdue: false, sortKey: sent }
      : { label: "Da inviare", detail: "", overdue: false, sortKey: "9999-12-31" };
  }
  if (group === "invoice") {
    const inv = day(task.data_fatturazione);
    return inv ? make("Fatturazione", inv) : { label: "Da emettere", detail: "", overdue: false, sortKey: "9999-12-31" };
  }
  const posaStart = day(task.posa_data_inizio);
  const termine = day(task.termine_produzione) ?? day(task.produzione_data_fine);
  const delivery = day(task.deliveryDate);
  if (termine) return make("Termine", termine, posaStart ? `posa ${fmt(posaStart)}` : "");
  if (delivery) return make("Consegna", delivery);
  if (posaStart) return make("Posa", posaStart);
  return { label: "Nessuna data", detail: "", overdue: false, sortKey: "9999-12-31" };
}

/** Aperte per prime (in ritardo, poi per data del prossimo passo), poi le chiuse dalla più recente. */
export function sortClientRows(rows: ClientTaskRow[]): ClientTaskRow[] {
  return [...rows].sort((a, b) => {
    if (a.open !== b.open) return a.open ? -1 : 1;
    if (a.open) {
      if (a.next.overdue !== b.next.overdue) return a.next.overdue ? -1 : 1;
      return a.next.sortKey.localeCompare(b.next.sortKey);
    }
    return String(b.task.created_at ?? "").localeCompare(String(a.task.created_at ?? ""));
  });
}

export type ClientKpis = {
  openOffers: { count: number; value: number };
  openWorks: { count: number; value: number; overdue: number };
  invoicing: { count: number; value: number };
  offers: { won: number; lost: number; total: number };
};

export function computeClientKpis(rows: ClientTaskRow[]): ClientKpis {
  const open = rows.filter((r) => r.open);
  const sum = (list: ClientTaskRow[]) => list.reduce((s, r) => s + r.value, 0);
  const offers = open.filter((r) => r.group === "offer");
  const works = open.filter((r) => r.group === "work");
  const invoices = open.filter((r) => r.group === "invoice");
  return {
    openOffers: { count: offers.length, value: sum(offers) },
    openWorks: { count: works.length, value: sum(works), overdue: works.filter((r) => r.next.overdue).length },
    invoicing: { count: invoices.length, value: sum(invoices) },
    offers: {
      won: rows.filter((r) => r.closedReason === "won").length,
      lost: rows.filter((r) => r.closedReason === "lost").length,
      total: rows.length,
    },
  };
}

export type UpcomingDate = {
  key: string;
  date: string;
  kind: string;
  taskId: number;
  code: string;
  detail: string;
  overdue: boolean;
};

/** Date delle card aperte: consegne, termini di produzione, pose, fatturazioni. */
export function upcomingClientDates(
  rows: ClientTaskRow[],
  today: Date = new Date(),
  limit = 6,
): UpcomingDate[] {
  const todayKey = toDayKey(today) ?? "";
  const out: UpcomingDate[] = [];
  for (const row of rows) {
    if (!row.open) continue;
    const t = row.task;
    const add = (value: string | null | undefined, kind: string, detailOverride?: string) => {
      const d = day(value);
      if (!d) return;
      const due = describeDueDate(d, today);
      out.push({
        key: `${t.id}-${kind}`,
        date: d,
        kind,
        taskId: t.id,
        code: t.unique_code ?? String(t.id),
        detail: detailOverride ?? due?.text ?? "",
        overdue: Boolean(due?.overdue),
      });
    };
    add(t.deliveryDate, "Consegna");
    add(t.termine_produzione, "Termine di produzione");
    const posaEnd = day(t.posa_data_fine);
    const posaStart = day(t.posa_data_inizio);
    if (posaStart) {
      add(posaStart, "Posa", posaEnd && posaEnd !== posaStart ? `fino al ${fmt(posaEnd)}` : undefined);
    }
    add(t.data_fatturazione, "Fatturazione");
  }
  // Le scadute restano in testa: sono le prime cose da guardare.
  return out
    .filter((d) => d.overdue || d.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}
