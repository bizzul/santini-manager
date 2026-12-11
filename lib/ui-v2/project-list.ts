/**
 * Regole della lista Progetti v2 (mockup `06-progetti-lista.html`).
 * Nessun nome di Kanban o colonna scritto nel codice: si usano i flag delle
 * Kanban (`is_offer_kanban`, …) e `KanbanColumn.column_type`.
 */
import { daysBetween, toDayKey, type DateInput } from "./format";
import type { StatusToneV2 } from "@/components/table/v2/controls";

export type ProjectKindV2 = "offer" | "work" | "invoice" | "internal";

export const PROJECT_KIND_LABEL: Record<ProjectKindV2, string> = {
  offer: "Offerte",
  work: "Lavori",
  invoice: "Fatture",
  internal: "Interni",
};

export type KanbanFlagsV2 = {
  is_offer_kanban?: boolean | null;
  is_work_kanban?: boolean | null;
  is_production_kanban?: boolean | null;
  is_invoicing_kanban?: boolean | null;
};

/**
 * Tipo del progetto. Interni: `task_type = INTERNO`. Per gli altri conta la
 * Kanban in cui la card si trova adesso (flag), perché `task_type` non viene
 * sempre aggiornato quando la card passa da una Kanban all'altra. Senza
 * Kanban con flag si ricade su `task_type`.
 */
export function projectKindOf(
  taskType: string | null | undefined,
  kanban: KanbanFlagsV2 | null | undefined,
): ProjectKindV2 {
  const type = String(taskType ?? "").trim().toUpperCase();
  if (type === "INTERNO" || type === "INTERNAL") return "internal";
  if (kanban?.is_offer_kanban) return "offer";
  if (kanban?.is_invoicing_kanban) return "invoice";
  if (kanban?.is_work_kanban || kanban?.is_production_kanban) return "work";
  if (type === "OFFERTA" || type === "OFFER") return "offer";
  if (type === "FATTURA" || type === "INVOICE") return "invoice";
  return "work";
}

/** Card chiusa: colonna `won` o `lost`. */
export function isClosedColumn(columnType: string | null | undefined): boolean {
  return columnType === "won" || columnType === "lost";
}

/** Tono del badge "Kanban · Colonna". */
export function projectStatusTone(
  kind: ProjectKindV2,
  columnType: string | null | undefined,
): StatusToneV2 {
  if (columnType === "won") return "done";
  if (columnType === "lost") return "neutral";
  if (kind === "offer") return "waiting";
  if (kind === "invoice") return "invoiced";
  if (kind === "internal") return "neutral";
  return "progress";
}

/** "Kanban · Colonna"; se manca una parte, solo l'altra; altrimenti null. */
export function projectStatusLabel(
  kanbanTitle: string | null | undefined,
  columnTitle: string | null | undefined,
): string | null {
  const parts = [kanbanTitle, columnTitle].map((p) => p?.trim()).filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export type DeliveryBucketV2 = "late" | "week" | "month" | "later" | "none";

export const DELIVERY_BUCKET_LABEL: Record<DeliveryBucketV2, string> = {
  late: "In ritardo",
  week: "Entro 7 giorni",
  month: "Entro 30 giorni",
  later: "Oltre 30 giorni",
  none: "Senza data",
};

/** Fascia della consegna rispetto a oggi, per il filtro "Consegna". */
export function deliveryBucket(due: DateInput, today: DateInput = new Date()): DeliveryBucketV2 {
  if (!toDayKey(due)) return "none";
  const diff = daysBetween(today, due) ?? 0;
  if (diff < 0) return "late";
  if (diff <= 7) return "week";
  if (diff <= 30) return "month";
  return "later";
}

/**
 * La consegna conta come scaduta solo per i lavori aperti: non per offerte,
 * fatture, interni né per le card in colonne `won` / `lost`.
 */
export function isDeliveryOverdue(
  kind: ProjectKindV2,
  columnType: string | null | undefined,
  due: DateInput,
  today: DateInput = new Date(),
): boolean {
  if (kind !== "work" || isClosedColumn(columnType)) return false;
  return deliveryBucket(due, today) === "late";
}
