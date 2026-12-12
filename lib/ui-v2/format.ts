/**
 * Formattatori condivisi di UI v2 (lotto 1).
 *
 * - Importi: `CHF 18'450.00`, apostrofo come separatore delle migliaia.
 *   Riusa `formatSwissAmount` (formattazione manuale, identica su server e
 *   browser: niente errori di idratazione da apostrofi diversi di Intl).
 * - Date: `gg.mm.aaaa`, nel fuso dell'app (Europe/Zurich) tramite
 *   `toDateString` di `lib/utils.ts`.
 * - Valore mancante: si scrive in chiaro ("Non definita"), mai un trattino.
 */
import { formatSwissAmount } from "@/lib/format-swiss-number";
import { toDateString } from "@/lib/utils";

export type DateInput = Date | string | null | undefined;

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** `18450` -> `"18'450.00"`; con `decimals: 0` -> `"18'450"`. Null se manca. */
export function formatAmount(
  value: number | string | null | undefined,
  options?: { decimals?: 0 | 2 },
): string | null {
  const n = toFiniteNumber(value);
  if (n === null) return null;
  if (options?.decimals === 0) {
    return formatSwissAmount(Math.round(n)).replace(/\.00$/, "");
  }
  return formatSwissAmount(n);
}

/** `18450` -> `"CHF 18'450.00"`. Con valore mancante restituisce `fallback`. */
export function formatCHFv2(
  value: number | string | null | undefined,
  options?: { decimals?: 0 | 2; fallback?: string },
): string {
  const amount = formatAmount(value, options);
  if (amount === null) return options?.fallback ?? "Non definito";
  return `CHF ${amount}`;
}

/** Data a giorno intero in formato `aaaa-mm-gg`, nel fuso dell'app. */
export function toDayKey(value: DateInput): string | null {
  if (!value) return null;
  return toDateString(value);
}

/** `2026-12-18` o Date -> `"18.12.2026"`. Null se la data manca o non è valida. */
export function formatDateCH(value: DateInput): string | null {
  const key = toDayKey(value);
  if (!key) return null;
  const [y, m, d] = key.split("-");
  return `${d}.${m}.${y}`;
}

/**
 * Data scritta a mano in `gg.mm.aaaa` (anche `g.m.aa`, `gg/mm/aaaa`,
 * `ggmmaaaa`) -> `aaaa-mm-gg`. Null se non è una data vera.
 */
export function parseDateCH(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(t);
  if (!m) m = /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  let y = Number(m[3]);
  if (m[3].length === 2) y += 2000;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Come `formatDateCH`, ma con il testo in chiaro quando la data manca. */
export function formatDateOr(value: DateInput, fallback = "Non definita"): string {
  return formatDateCH(value) ?? fallback;
}

/** Giorni di calendario da `from` a `to` (positivo se `to` è dopo). */
export function daysBetween(from: DateInput, to: DateInput): number | null {
  const a = toDayKey(from);
  const b = toDayKey(to);
  if (!a || !b) return null;
  const ms = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) -
    Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  return Math.round(ms / 86_400_000);
}

/**
 * Distanza di una scadenza da oggi, in parole:
 * "oggi", "domani", "tra 7 giorni", "ieri", "in ritardo di 2 giorni".
 */
export function describeDueDate(
  due: DateInput,
  today: DateInput = new Date(),
): { text: string; overdue: boolean } | null {
  const diff = daysBetween(today, due);
  if (diff === null) return null;
  if (diff === 0) return { text: "oggi", overdue: false };
  if (diff === 1) return { text: "domani", overdue: false };
  if (diff > 1) return { text: `tra ${diff} giorni`, overdue: false };
  const late = Math.abs(diff);
  return {
    text: late === 1 ? "in ritardo di 1 giorno" : `in ritardo di ${late} giorni`,
    overdue: true,
  };
}

/** "1 attivo" / "4 attivi": numero con il nome al singolare o al plurale. */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
