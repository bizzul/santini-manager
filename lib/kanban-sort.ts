/**
 * Ordinamento delle card Kanban scelto dall'utente.
 *
 * "default" mantiene l'ordinamento automatico di ogni colonna (data, priorità
 * Trattativa, codice per le colonne di spedizione). Le modalità per valore
 * usano `sellPrice`; le card senza valore restano sempre in fondo e a parità
 * di valore decide l'ordinamento predefinito della colonna (tie-breaker del
 * chiamante).
 */
export type KanbanSortMode = "default" | "value_desc" | "value_asc";

export type KanbanValueSortMode = Exclude<KanbanSortMode, "default">;

export const KANBAN_SORT_QUERY_PARAM = "sort";

export const KANBAN_SORT_MODES: KanbanSortMode[] = [
  "default",
  "value_desc",
  "value_asc",
];

export const KANBAN_SORT_LABELS: Record<KanbanSortMode, string> = {
  default: "Predefinito",
  value_desc: "Valore ↓ (più alto)",
  value_asc: "Valore ↑ (più basso)",
};

export function parseKanbanSortMode(
  raw: string | null | undefined,
): KanbanSortMode {
  return KANBAN_SORT_MODES.includes(raw as KanbanSortMode)
    ? (raw as KanbanSortMode)
    : "default";
}

/** Valore della card: numero finito > 0, altrimenti null ("senza valore"). */
export function getCardValue(
  card: { sellPrice?: unknown } | null | undefined,
): number | null {
  const raw = card?.sellPrice;
  if (raw === null || raw === undefined || raw === "") return null;
  const value = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Confronta due card per valore. Le card senza valore vanno in fondo in
 * entrambe le direzioni. Ritorna 0 a parità di valore: il chiamante applica
 * il proprio tie-breaker.
 */
export function compareByValue(
  a: { sellPrice?: unknown } | null | undefined,
  b: { sellPrice?: unknown } | null | undefined,
  mode: KanbanValueSortMode,
): number {
  const valueA = getCardValue(a);
  const valueB = getCardValue(b);

  if (valueA === null && valueB === null) return 0;
  if (valueA === null) return 1;
  if (valueB === null) return -1;

  return mode === "value_desc" ? valueB - valueA : valueA - valueB;
}
