/**
 * Piano di pagamento della conferma d'ordine (UI v2, correzione L2
 * dell'11.12.2026): funzioni pure.
 *
 * - Rate: percentuale del netto della conferma oppure importo fisso in CHF,
 *   con il momento in cui si fatturano. Il saldo è il resto.
 * - Somma delle rate ≤ 100 %, altrimenti errore.
 * - Il testo «Pagamento» stampato si compone dal piano.
 * - Gli acconti si deducono IVA inclusa (decisione di Matteo).
 * Una conferma senza piano strutturato si comporta come prima: la prima
 * percentuale trovata nel testo delle condizioni.
 */
import { roundCurrency } from "@/lib/documenti/calcolo-totali";

export const MOMENTI_RATA = ["conferma", "produzione", "posa", "collaudo", "data"] as const;
export type MomentoRata = (typeof MOMENTI_RATA)[number];

export type RataPiano = {
  n: number;
  /** Vuota: «Acconto n». */
  etichetta: string;
  /** Una delle due: percentuale del netto della conferma, o importo CHF. */
  percentuale: number | null;
  importo: number | null;
  momento: MomentoRata;
  /** Solo con momento «data» (aaaa-mm-gg). */
  data?: string | null;
};

export type PianoPagamento = {
  versione: 1;
  rate: RataPiano[];
  saldo: { momento: MomentoRata; data?: string | null; giorni?: number | null };
};

export class PianoPagamentoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PianoPagamentoError";
  }
}

export const MOMENTO_LABEL: Record<MomentoRata, string> = {
  conferma: "alla conferma d'ordine",
  produzione: "all'inizio della produzione",
  posa: "prima della posa",
  collaudo: "a collaudo",
  data: "entro il",
};

/** Per le scelte dell'editor. */
export const MOMENTO_OPZIONI: { value: MomentoRata; label: string }[] = [
  { value: "conferma", label: "Alla conferma" },
  { value: "produzione", label: "Inizio produzione" },
  { value: "posa", label: "Prima della posa" },
  { value: "collaudo", label: "A collaudo" },
  { value: "data", label: "Entro una data" },
];

const isMomento = (v: unknown): v is MomentoRata => MOMENTI_RATA.includes(v as MomentoRata);

const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const dateCH = (iso: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};

/** CHF 18'450.00 → «18'450.00». */
export function chf(n: number): string {
  const [int, dec] = roundCurrency(n).toFixed(2).split(".");
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, "'")}.${dec}`;
}

const pct = (p: number) => (Number.isInteger(p) ? String(p) : String(roundCurrency(p)));

/** Legge un piano salvato; null se assente o non riconosciuto. */
export function parsePianoPagamento(value: unknown): PianoPagamento | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<PianoPagamento>;
  if (v.versione !== 1 || !Array.isArray(v.rate)) return null;
  const rate = v.rate.map((r, i) => ({
    n: i + 1,
    etichetta: typeof r?.etichetta === "string" ? r.etichetta : "",
    percentuale: numOrNull(r?.percentuale),
    importo: numOrNull(r?.importo),
    momento: isMomento(r?.momento) ? r.momento : "conferma",
    data: typeof r?.data === "string" ? r.data : null,
  }));
  const saldo = v.saldo && typeof v.saldo === "object" ? v.saldo : { momento: "collaudo" as const };
  return {
    versione: 1,
    rate,
    saldo: {
      momento: isMomento(saldo.momento) ? saldo.momento : "collaudo",
      data: typeof saldo.data === "string" ? saldo.data : null,
      giorni: numOrNull(saldo.giorni),
    },
  };
}

export function etichettaRata(r: Pick<RataPiano, "n" | "etichetta">): string {
  return r.etichetta.trim() || `Acconto ${r.n}`;
}

function momentoTesto(momento: MomentoRata, data?: string | null): string {
  return momento === "data" ? `${MOMENTO_LABEL.data} ${dateCH(data) || "…"}` : MOMENTO_LABEL[momento];
}

/** «40 %» oppure «CHF 5'000.00». */
export function quotaRata(r: Pick<RataPiano, "percentuale" | "importo">): string {
  if (r.percentuale != null) return `${pct(r.percentuale)} %`;
  return `CHF ${chf(r.importo ?? 0)}`;
}

/** Importo netto di una rata: netto della conferma × % (o importo fisso). */
export function importoRata(r: Pick<RataPiano, "percentuale" | "importo">, nettoConferma: number): number {
  if (r.percentuale != null) return roundCurrency((nettoConferma * r.percentuale) / 100);
  return roundCurrency(r.importo ?? 0);
}

/** Quota di una rata in percentuale del netto (importi fissi convertiti, se il netto è noto). */
function percentualeRata(r: RataPiano, nettoConferma: number | null): number | null {
  if (r.percentuale != null) return r.percentuale;
  if (nettoConferma && nettoConferma > 0) return ((r.importo ?? 0) / nettoConferma) * 100;
  return null;
}

export type TotalePiano = {
  /** Somma delle rate in %, se calcolabile (importi fissi: serve il netto). */
  percentuale: number | null;
  /** Somma delle rate in CHF (netto), se il netto è noto o tutte sono importi. */
  importo: number | null;
  saldoPercentuale: number | null;
  saldoImporto: number | null;
};

export function totalePiano(piano: PianoPagamento, nettoConferma: number | null): TotalePiano {
  const perc = piano.rate.map((r) => percentualeRata(r, nettoConferma));
  const percentuale = perc.every((p) => p != null) ? roundCurrency(perc.reduce((s, p) => s + (p ?? 0), 0)) : null;
  const importo =
    nettoConferma != null
      ? roundCurrency(piano.rate.reduce((s, r) => s + importoRata(r, nettoConferma), 0))
      : piano.rate.every((r) => r.percentuale == null)
        ? roundCurrency(piano.rate.reduce((s, r) => s + (r.importo ?? 0), 0))
        : null;
  return {
    percentuale,
    importo,
    saldoPercentuale: percentuale != null ? roundCurrency(100 - percentuale) : null,
    saldoImporto: nettoConferma != null && importo != null ? roundCurrency(nettoConferma - importo) : null,
  };
}

export const MESSAGGIO_PIANO_OLTRE_100 =
  "Il piano di pagamento supera il 100 % del netto della conferma: riduci le rate (il saldo è il resto).";

/** Errori del piano (lista vuota = valido). */
export function erroriPiano(piano: PianoPagamento, nettoConferma: number | null = null): string[] {
  const errori: string[] = [];
  for (const r of piano.rate) {
    const nome = etichettaRata(r);
    const haPct = r.percentuale != null;
    const haImporto = r.importo != null;
    if (haPct === haImporto) {
      errori.push(`${nome}: indica una percentuale oppure un importo.`);
      continue;
    }
    if (haPct && !(r.percentuale! > 0 && r.percentuale! <= 100)) {
      errori.push(`${nome}: la percentuale va da 0 a 100.`);
    }
    if (haImporto && !(r.importo! > 0)) errori.push(`${nome}: l'importo deve essere maggiore di zero.`);
    if (r.momento === "data" && !dateCH(r.data)) errori.push(`${nome}: manca la data.`);
  }
  const tot = totalePiano(piano, nettoConferma);
  const oltre =
    (tot.percentuale != null && tot.percentuale > 100) ||
    (nettoConferma != null && tot.importo != null && tot.importo > roundCurrency(nettoConferma));
  if (oltre) errori.push(MESSAGGIO_PIANO_OLTRE_100);
  return errori;
}

/** Errore se il piano non è valido. */
export function validaPiano(piano: PianoPagamento, nettoConferma: number | null = null): void {
  const errori = erroriPiano(piano, nettoConferma);
  if (errori.length) throw new PianoPagamentoError(errori[0]);
}

/**
 * Testo «Pagamento» stampato, una riga per rata più il saldo:
 * «Acconto 1: 30 % alla conferma d'ordine», «Saldo: 30 % a collaudo, 30 giorni netto».
 */
export function testoPagamento(piano: PianoPagamento): string[] {
  const righe = piano.rate.map((r) => `${etichettaRata(r)}: ${quotaRata(r)} ${momentoTesto(r.momento, r.data)}`);
  const tot = totalePiano(piano, null);
  const quotaSaldo = tot.saldoPercentuale != null && piano.rate.length ? `${pct(tot.saldoPercentuale)} % ` : "";
  const giorni = piano.saldo.giorni ? `, ${piano.saldo.giorni} giorni netto` : "";
  righe.push(`Saldo: ${quotaSaldo}${momentoTesto(piano.saldo.momento, piano.saldo.data)}${giorni}`);
  return righe;
}

function momentoDaTesto(line: string): MomentoRata | null {
  if (/collaud/i.test(line)) return "collaudo";
  if (/posa|montaggio/i.test(line)) return "posa";
  if (/produzion/i.test(line)) return "produzione";
  if (/ordin|conferm/i.test(line)) return "conferma";
  return null;
}

/**
 * Piano proposto dal modello dello spazio (`condizioniDefault`) o dal testo
 * delle condizioni: ogni riga con una percentuale che non parla di saldo è
 * una rata; il saldo prende momento e giorni dalla sua riga.
 */
export function pianoDaCondizioni(lines: string[] | null | undefined): PianoPagamento {
  const righe = (lines ?? []).map((l) => String(l ?? ""));
  const rate: RataPiano[] = [];
  for (const line of righe) {
    if (/saldo/i.test(line)) continue;
    const m = /(\d{1,3}(?:[.,]\d{1,2})?)\s*%/.exec(line);
    if (!m) continue;
    const p = Number(m[1].replace(",", "."));
    if (!(p > 0 && p <= 100)) continue;
    rate.push({
      n: rate.length + 1,
      etichetta: "",
      percentuale: p,
      importo: null,
      momento: momentoDaTesto(line) ?? "conferma",
      data: null,
    });
  }
  const saldoLine = righe.find((l) => /saldo/i.test(l)) ?? "";
  const giorni = /(\d{1,3})\s*giorni/i.exec(saldoLine);
  return {
    versione: 1,
    rate,
    saldo: {
      momento: momentoDaTesto(saldoLine) ?? "collaudo",
      data: null,
      giorni: giorni ? Number(giorni[1]) : null,
    },
  };
}

/** Rate rinumerate 1..n (dopo aver tolto o aggiunto). */
export function rinumera(piano: PianoPagamento): PianoPagamento {
  return { ...piano, rate: piano.rate.map((r, i) => ({ ...r, n: i + 1 })) };
}

/** Rata registrata nella fattura d'acconto. */
export type RataFatturata = {
  n: number;
  /** Parti del piano: rate + saldo. */
  di: number;
  etichetta: string;
  percentuale: number | null;
  importo: number | null;
  momento: MomentoRata;
  data: string | null;
};

export function rataFatturata(piano: PianoPagamento, r: RataPiano): RataFatturata {
  return {
    n: r.n,
    di: piano.rate.length + 1,
    etichetta: etichettaRata(r),
    percentuale: r.percentuale,
    importo: r.importo,
    momento: r.momento,
    data: r.data ?? null,
  };
}

/** «Acconto 2 di 3 · 40 % prima della posa». */
export function descrizioneRata(r: RataFatturata): string {
  return `Acconto ${r.n} di ${r.di} · ${quotaRata(r)} ${momentoTesto(r.momento, r.data)}`;
}

/**
 * Conferma d'ordine con piano (salvataggio e anteprima): piano rinumerato e
 * valido sul netto della conferma, testo «Pagamento» composto dal piano.
 * Senza piano, o per gli altri tipi: documento invariato, piano null.
 */
export function preparaPianoConferma<
  D extends { tipoDocumento: string; condizioniPagamento?: string[]; pianoPagamento?: unknown },
>(documento: D, nettoConferma: number | null): { documento: D; piano: PianoPagamento | null } {
  if (documento.tipoDocumento !== "CONFERMA" || documento.pianoPagamento == null) {
    return { documento, piano: null };
  }
  const letto = parsePianoPagamento(documento.pianoPagamento);
  if (!letto) throw new PianoPagamentoError("Piano di pagamento non leggibile: ricontrolla le rate.");
  const piano = rinumera(letto);
  validaPiano(piano, nettoConferma);
  return { documento: { ...documento, condizioniPagamento: testoPagamento(piano), pianoPagamento: piano }, piano };
}
