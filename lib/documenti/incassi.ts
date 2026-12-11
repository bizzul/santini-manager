/**
 * Incassi dei documenti (L2-7): funzioni pure sulle righe della tabella
 * `documenti_incassi` (supabase/migrations/20261211160000_documenti_incassi.sql,
 * PRONTA, NON APPLICATA). Nessuna lettura dal database qui: finché la
 * migration non è applicata nessun codice legge la tabella.
 *
 * Abilita il passo «Acconto» = fatto: le righe diventano i `payments` di
 * `computeProjectProgress` (lib/ui-v2/project-progress.ts).
 */
import type { ProgressPayment } from "@/lib/ui-v2/project-progress";

/** Riga di `public.documenti_incassi` (nomi delle colonne della migration). */
export type IncassoRow = {
  id: string;
  site_id: string;
  documento_id: string;
  task_id: number | null;
  data_incasso: string | null;
  /** numeric(12,2): PostgREST lo restituisce come numero o stringa. */
  importo: number | string | null;
  note: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  deleted_at: string | null;
};

const cents = (n: number) => Math.round(n * 100);
const DATA = /^\d{4}-\d{2}-\d{2}/;

function importoDi(r: Pick<IncassoRow, "importo">): number | null {
  const n = typeof r.importo === "string" ? Number(r.importo) : r.importo;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** Incassi che contano: non annullati, con data e importo positivo. */
export function incassiValidi<R extends Pick<IncassoRow, "data_incasso" | "importo" | "deleted_at">>(righe: R[]): R[] {
  return righe.filter((r) => {
    const importo = importoDi(r);
    return r.deleted_at == null && DATA.test(r.data_incasso ?? "") && importo != null && importo > 0;
  });
}

/** Righe della tabella → `payments` della linea di avanzamento. */
export function pagamentiDaIncassi(righe: IncassoRow[]): ProgressPayment[] {
  return incassiValidi(righe).map((r) => ({
    documento_id: r.documento_id,
    data_incasso: (r.data_incasso ?? "").slice(0, 10),
  }));
}

export type StatoIncasso = "da_incassare" | "parziale" | "incassato";

export type RiepilogoIncassi = {
  incassato: number;
  residuo: number;
  stato: StatoIncasso;
  /** Data ISO (aaaa-mm-gg) dell'ultimo incasso; la formattazione gg.mm.aaaa è a valle. */
  ultimoIncasso: string | null;
};

/**
 * Incassato e residuo di un documento (totale IVA inclusa, in CHF).
 * Al centesimo: 0.1 + 0.2 non lascia residui di 0.0000001.
 */
export function riepilogoIncassi(
  documento: { id: string; totale_chf: number | string | null },
  righe: IncassoRow[],
): RiepilogoIncassi {
  const totale = cents(Number(documento.totale_chf ?? 0) || 0);
  const suoi = incassiValidi(righe).filter((r) => r.documento_id === documento.id);
  const incassato = suoi.reduce((s, r) => s + cents(importoDi(r)!), 0);
  const residuo = Math.max(totale - incassato, 0);
  const stato: StatoIncasso = incassato === 0 ? "da_incassare" : residuo === 0 ? "incassato" : "parziale";
  const date = suoi.map((r) => (r.data_incasso ?? "").slice(0, 10)).sort();
  return { incassato: incassato / 100, residuo: residuo / 100, stato, ultimoIncasso: date.at(-1) ?? null };
}
