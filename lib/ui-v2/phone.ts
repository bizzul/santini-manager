/**
 * Numeri di telefono svizzeri per la lettura (UI v2): `+41 78 888 39 20`.
 * Solo visualizzazione: il valore salvato non cambia. I numeri che non si
 * riconoscono come svizzeri restano come sono stati scritti.
 */

/** Cifre del numero svizzero (9, senza prefisso né zero iniziale), o null. */
function cifreSvizzere(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  if (/[^\d\s+().\-/]/.test(t)) return null;
  const plus = t.startsWith("+");
  const d = t.replace(/\D/g, "");
  if (plus && d.startsWith("41")) return d.slice(2).replace(/^0/, "").length === 9 ? d.slice(2).replace(/^0/, "") : null;
  if (plus) return null;
  if (d.startsWith("0041")) return d.slice(4).replace(/^0/, "").length === 9 ? d.slice(4).replace(/^0/, "") : null;
  if (d.length === 10 && d.startsWith("0") && !d.startsWith("00")) return d.slice(1);
  if (d.length === 11 && d.startsWith("41")) return d.slice(2);
  return null;
}

/** `0788883920` -> `+41 78 888 39 20`; altrimenti il testo com'è. */
export function formatPhoneCH(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  const c = cifreSvizzere(value);
  if (!c) return value;
  return `+41 ${c.slice(0, 2)} ${c.slice(2, 5)} ${c.slice(5, 7)} ${c.slice(7, 9)}`;
}

/** Destinazione del link `tel:` (senza spazi). */
export function telHref(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  const c = cifreSvizzere(value);
  return `tel:${c ? `+41${c}` : value.replace(/\s+/g, "")}`;
}
