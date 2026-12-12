/**
 * Card del Kanban UI v2 (Pacchetto 6, mockup 04 e 05): un solo avviso per
 * card, riga di colonna con numero e valore, regola della barra.
 * Gli stati di partenza sono quelli che `Card.tsx` calcola già.
 */
import { formatAmount } from "@/lib/ui-v2/format";

export type CardAlertTone = "late" | "waiting" | "done" | "neutral";
/**
 * Badge della card: testo corto («14 g», «oggi», «Bozza») e, quando il testo
 * è abbreviato, la frase intera per tooltip e lettori di schermo.
 */
export type CardAlert = { text: string; tone: CardAlertTone; label?: string } | null;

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

/**
 * Un solo badge, corto, perché la testata della card stia su una riga
 * (controllo a schermo dell'11.12.2026): ritardo «14 g» rosso, scadenza oggi
 * «oggi» ambra; in tempo nessun badge (resta la data).
 */
export function cardAlertV2(input: CardAlertInput): CardAlert {
  if (input.isDraft) return { text: "Bozza", tone: "neutral" };
  if (isClosedColumnType(input.columnType)) return null;
  if (input.invoiceBadge) {
    if (input.invoiceBadge.hide) return null;
    const tone: CardAlertTone =
      input.invoiceBadge.state === "late" ? "late" : input.invoiceBadge.state === "ok" ? "done" : "neutral";
    const n = input.invoiceBadge.days;
    return n === 0
      ? { text: "oggi", tone, label: "Da oggi" }
      : { text: `${n} g`, tone, label: `Da ${days(n)}` };
  }
  switch (input.timeState) {
    case "critical":
    case "late": {
      const n = Math.max(1, Math.abs(input.daysDelta));
      return { text: `${n} g`, tone: "late", label: `In ritardo di ${days(n)}` };
    }
    case "atRisk":
      return input.daysDelta === 0 ? { text: "oggi", tone: "waiting", label: "Scade oggi" } : null;
    default:
      return null;
  }
}

/** Data della testata: «18.12»; la settimana va nel tooltip («Settimana 51»). */
export function cardDateV2(
  date: Date | string | null | undefined,
): { text: string; title: string | null } | null {
  if (!date) return null;
  const d = date instanceof Date ? new Date(date) : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const text = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
  return { text, title: `Settimana ${isoWeek(d)} · ${text}.${d.getFullYear()}` };
}

function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Bordo sinistro della card v2: sempre il colore della categoria del
 * prodotto, su tutte le board, anche con «colori categoria» spento
 * (grigio neutro se manca). Bozza, ritardo e «oggi» non colorano il bordo:
 * restano nel badge della testata. Null = Fatture OUT, dove restano la card
 * piena e il semaforo readiness.
 */
export function cardBorderV2(input: {
  invoicing: boolean;
  categoryColor?: string | null;
}): string | null {
  if (input.invoicing) return null;
  return input.categoryColor || CARD_BORDER_NEUTRAL_V2;
}

export const CARD_BORDER_NEUTRAL_V2 = "#64748b";

const DAY_MS = 86400000;
const startOfDay = (v: Date | string) => {
  const d = v instanceof Date ? new Date(v) : new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * Colonna Trattativa: quando ricontattare il cliente. Data scelta
 * nell'ultimo contatto, altrimenti contatto + `giorniDopoContatto`, altrimenti
 * invio + `giorniDopoInvio` (regole di oggi della colonna).
 * Badge: scaduto «21 g» rosso, oggi «oggi» ambra, futuro «tra 7 g» neutro.
 */
export function cardRicontattoV2(
  input: {
    sentDate?: string | Date | null;
    ultimoContatto?: { contactDate?: string | null; followUpUntil?: string | null } | null;
    giorniDopoContatto: number;
    giorniDopoInvio: number;
  },
  now: Date = new Date(),
): { text: string; alert: NonNullable<CardAlert> } | null {
  const oggi = startOfDay(now);
  if (!oggi) return null;
  let data: Date | null = null;
  const c = input.ultimoContatto;
  if (c?.followUpUntil) data = startOfDay(c.followUpUntil);
  else if (c?.contactDate) {
    const d = startOfDay(c.contactDate);
    if (d) data = new Date(d.getTime() + input.giorniDopoContatto * DAY_MS);
  } else if (input.sentDate) {
    const d = startOfDay(input.sentDate);
    if (d) data = new Date(d.getTime() + input.giorniDopoInvio * DAY_MS);
  }
  if (!data) return null;
  const delta = Math.round((data.getTime() - oggi.getTime()) / DAY_MS);
  const text = `Ricontatto ${String(data.getDate()).padStart(2, "0")}.${String(data.getMonth() + 1).padStart(2, "0")}`;
  const alert: NonNullable<CardAlert> =
    delta < 0
      ? { text: `${-delta} g`, tone: "late", label: `Ricontatto scaduto da ${days(-delta)}` }
      : delta === 0
        ? { text: "oggi", tone: "waiting", label: "Ricontattare oggi" }
        : { text: `tra ${delta} g`, tone: "neutral", label: `Ricontatto tra ${days(delta)}` };
  return { text, alert };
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
