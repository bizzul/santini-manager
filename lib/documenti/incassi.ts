/**
 * Incassi dei documenti (L2-7): funzioni pure sulle righe della tabella
 * `documenti_incassi` (supabase/migrations/20261211160000_documenti_incassi.sql,
 * PRONTA, NON APPLICATA). Nessuna lettura dal database qui: finché la
 * migration non è applicata nessun codice legge la tabella.
 *
 * Abilita il passo «Acconto» = fatto: le righe diventano i `payments` di
 * `computeProjectProgress` (lib/ui-v2/project-progress.ts).
 *
 * Decisione di Matteo (11.12.2026): una fattura è pagata quando la somma
 * degli incassi non annullati raggiunge il totale (IVA inclusa), con una
 * tolleranza di 0.05 CHF. Con più acconti il passo è fatto quando tutte le
 * fatture d'acconto emesse sono pagate.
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

/** Tolleranza sul saldo: arrotondamenti e spese bancarie minime. */
export const TOLLERANZA_INCASSO_CHF = 0.05;
const TOLLERANZA_CENTS = cents(TOLLERANZA_INCASSO_CHF);
const DATA = /^\d{4}-\d{2}-\d{2}/;

function importoDi(r: { importo?: number | string | null }): number | null {
  const n = typeof r.importo === "string" ? Number(r.importo) : r.importo;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** Incassi che contano: non annullati, con data e importo positivo. */
export function incassiValidi<
  R extends { data_incasso?: string | null; importo?: number | string | null; deleted_at?: string | null },
>(righe: R[]): R[] {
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
    importo: importoDi(r),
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
  const stato: StatoIncasso =
    incassato === 0 ? "da_incassare" : residuo <= TOLLERANZA_CENTS ? "incassato" : "parziale";
  const date = suoi.map((r) => (r.data_incasso ?? "").slice(0, 10)).sort();
  return { incassato: incassato / 100, residuo: residuo / 100, stato, ultimoIncasso: date.at(-1) ?? null };
}

export type FatturaDaIncassare = { id?: string | number | null; totale_chf?: number | string | null };
export type IncassoLike = {
  documento_id?: string | number | null;
  data_incasso?: string | null;
  importo?: number | string | null;
  deleted_at?: string | null;
};

export type StatoAcconti = {
  /** pagato: tutte le fatture saldate (tolleranza 0.05 CHF). */
  stato: "nessuna_fattura" | "da_incassare" | "parziale" | "pagato";
  /** Somme su tutte le fatture, in CHF. */
  incassato: number;
  totale: number;
  /** Solo se pagato: data (aaaa-mm-gg) in cui l'ultima fattura è stata saldata. */
  dataSaldo: string | null;
};

/**
 * Stato degli incassi di un gruppo di fatture (le fatture d'acconto emesse
 * di una card). Una fattura senza totale non si può dire pagata.
 */
export function statoAcconti(fatture: FatturaDaIncassare[], incassi: IncassoLike[]): StatoAcconti {
  if (!fatture.length) return { stato: "nessuna_fattura", incassato: 0, totale: 0, dataSaldo: null };
  const validi = incassiValidi(incassi);
  let incassato = 0;
  let totale = 0;
  let tuttePagate = true;
  let dataSaldo: string | null = null;
  for (const f of fatture) {
    const tot = Number(f.totale_chf);
    const totCents = f.totale_chf != null && Number.isFinite(tot) && tot > 0 ? cents(tot) : null;
    const suoi = validi
      .filter((r) => f.id != null && r.documento_id != null && String(r.documento_id) === String(f.id))
      .map((r) => ({ data: (r.data_incasso ?? "").slice(0, 10), cents: cents(importoDi(r)!) }))
      .sort((a, b) => a.data.localeCompare(b.data));
    let somma = 0;
    let saldataIl: string | null = null;
    for (const r of suoi) {
      somma += r.cents;
      if (!saldataIl && totCents != null && somma >= totCents - TOLLERANZA_CENTS) saldataIl = r.data;
    }
    incassato += somma;
    totale += totCents ?? 0;
    if (!saldataIl) tuttePagate = false;
    else if (!dataSaldo || saldataIl > dataSaldo) dataSaldo = saldataIl;
  }
  return {
    stato: tuttePagate ? "pagato" : incassato > 0 ? "parziale" : "da_incassare",
    incassato: incassato / 100,
    totale: totale / 100,
    dataSaldo: tuttePagate ? dataSaldo : null,
  };
}
