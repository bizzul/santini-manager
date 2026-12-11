/**
 * Funzioni pure del modello di lista v2 (testate in
 * `__tests__/table/list-utils-v2.test.ts`).
 */

/** "1–25 di 38"; "0 di 0" se non ci sono righe. */
export function pageRangeLabel(pageIndex: number, pageSize: number, total: number): string {
  if (total <= 0) return "0 di 0";
  const start = pageIndex * pageSize + 1;
  const end = Math.min(total, (pageIndex + 1) * pageSize);
  return `${Math.min(start, total)}–${end} di ${total}`;
}

/** "1 risultato" / "38 risultati". */
export function resultsLabel(count: number): string {
  return count === 1 ? "1 risultato" : `${count} risultati`;
}

/** Testo del filtro attivo: "Categoria: Porte", "Categoria: Porte +2". */
export function activeFilterLabel(label: string, selectedLabels: string[]): string {
  if (!selectedLabels.length) return label;
  const [first, ...rest] = selectedLabels;
  return rest.length ? `${label}: ${first} +${rest.length}` : `${label}: ${first}`;
}

/** Testo semplice per la ricerca: minuscolo, senza accenti, spazi compattati. */
export function normalizeSearchText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Vero se ogni parola della ricerca compare nel testo della riga.
 * "gudo bern" trova "Bernasconi Luca · Casa a Gudo".
 */
export function matchesSearch(haystack: string, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const text = normalizeSearchText(haystack);
  return q.split(" ").every((word) => text.includes(word));
}

/** Conta le righe per valore, per i conteggi dei filtri rapidi. */
export function countBy<T>(rows: T[], key: (row: T) => string | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const k = key(row);
    if (k === null || k === undefined) continue;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
