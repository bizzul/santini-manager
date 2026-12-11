/**
 * Card del Kanban UI v2 (Pacchetto 6, mockup 04 e 05): un solo avviso per
 * card, riga di colonna con numero e valore, regola della barra.
 * Gli stati di partenza sono quelli che `Card.tsx` calcola già.
 */
import { formatAmount } from "@/lib/ui-v2/format";

export type CardAlertTone = "late" | "waiting" | "done" | "neutral";
export type CardAlert = { text: string; tone: CardAlertTone } | null;

export type CardAlertInput = {
  isDraft?: boolean;
  /** `column_type` della colonna della card. */
  columnType?: string | null;
  /** Stato a 4 livelli di `Card.tsx` (deliveryTimeInfo). */
  timeState: "normal" | "atRisk" | "late" | "critical";
  daysDelta: number;
  /** Badge della Kanban fatture di `Card.tsx` (fattureBadgeInfo). */
  invoiceBadge?: { hide: boolean; state: "neutral" | "ok" | "late"; days: number } | null;
};

function days(n: number): string {
  return n === 1 ? "1 giorno" : `${n} giorni`;
}

/** Colonne chiuse: niente avviso di ritardo. */
export function isClosedColumnType(columnType: string | null | undefined): boolean {
  return columnType === "won" || columnType === "lost";
}

export function cardAlertV2(input: CardAlertInput): CardAlert {
  if (input.isDraft) return { text: "Bozza", tone: "neutral" };
  if (isClosedColumnType(input.columnType)) return null;
  if (input.invoiceBadge) {
    if (input.invoiceBadge.hide) return null;
    const tone: CardAlertTone =
      input.invoiceBadge.state === "late" ? "late" : input.invoiceBadge.state === "ok" ? "done" : "neutral";
    return { text: input.invoiceBadge.days === 0 ? "da oggi" : `da ${days(input.invoiceBadge.days)}`, tone };
  }
  switch (input.timeState) {
    case "critical":
    case "late":
      return { text: `in ritardo di ${days(input.daysDelta)}`, tone: "late" };
    case "atRisk":
      return {
        text: input.daysDelta === 0 ? "oggi" : input.daysDelta === 1 ? "domani" : `tra ${days(input.daysDelta)}`,
        tone: "waiting",
      };
    default:
      return null;
  }
}

/** "CHF 14'110": importo intero in franchi; nulla se manca o è zero. */
export function cardValueV2(value: unknown): string | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n === 0) return null;
  const text = formatAmount(Math.round(n), { decimals: 0 });
  return text ? `CHF ${text}` : null;
}

/** Riga unica sotto il titolo della colonna: "67 offerte · CHF 1'578'029". */
export function columnSummaryV2(count: number, isOffer: boolean, value: unknown): string {
  const noun = isOffer ? (count === 1 ? "offerta" : "offerte") : count === 1 ? "progetto" : "progetti";
  const amount = cardValueV2(value);
  return amount ? `${count} ${noun} · ${amount}` : `${count} ${noun}`;
}

/** Barra di avanzamento: campo della configurazione card, mai nelle colonne chiuse. */
export function showProgressBarV2(enabled: boolean, columnType: string | null | undefined): boolean {
  return enabled && !isClosedColumnType(columnType);
}

/**
 * Collaboratori in fondo alla card: al massimo `max` pastiglie, il resto
 * riassunto in "+N" (con i nomi nascosti per il titolo al passaggio del mouse).
 */
export function cardPeopleV2<T>(
  people: readonly T[],
  max = 3,
): { shown: T[]; hidden: T[]; moreLabel: string | null } {
  const limit = Math.max(0, Math.floor(max));
  if (people.length <= limit) return { shown: [...people], hidden: [], moreLabel: null };
  const shown = people.slice(0, limit);
  const hidden = people.slice(limit);
  return { shown, hidden, moreLabel: `+${hidden.length}` };
}

/** Iniziali per la pastiglia: al massimo due lettere, "?" se mancano. */
export function cardInitialsV2(initials: string | null | undefined, name?: string | null): string {
  const clean = (initials ?? "").replace(/\s+/g, "").toUpperCase();
  if (clean) return clean.slice(0, 2);
  const parts = (name ?? "").split(/\s+/).filter((p) => /^[A-Za-zÀ-ÖØ-öø-ÿ]/.test(p));
  if (!parts.length) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
