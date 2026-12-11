/**
 * Fattura d'acconto e fattura finale (lotto 2, L2-3): funzioni pure.
 * Nessun accesso al database; gli importi usano solo `calcolo-totali.ts`.
 *
 * Decisioni dell'11.12.2026:
 * - acconto: percentuale letta dalle condizioni di pagamento della conferma;
 *   l'importo si calcola sul totale netto della conferma;
 * - finale: le righe salvate sono solo i supplementi; il totale registrato
 *   nel documento è il saldo;
 * - conferma: solo definitiva (`status = final`) della stessa card.
 */
import {
  calcolaTotaliDocumento,
  roundCurrency,
} from "@/lib/documenti/calcolo-totali";

export type FatturaV2Tipo = "FATTURA_ACCONTO" | "FATTURA_FINALE";

/** Errore che blocca la fattura: il messaggio va mostrato così com'è. */
export class FatturaV2Error extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FatturaV2Error";
  }
}

export type DocumentoRiepilogo = {
  id: string;
  tipo_documento: string;
  numero?: string | null;
  created_at?: string | null;
  status?: string | null;
  tot_netto?: number | string | null;
  iva?: number | string | null;
  totale_chf?: number | string | null;
  condizioni_pagamento?: string[] | null;
};

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const byCreatedAt = (a: DocumentoRiepilogo, b: DocumentoRiepilogo) =>
  String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""));

/**
 * Percentuale d'acconto dalle condizioni di pagamento della conferma.
 * Si cerca la prima percentuale (1–100) in una riga che parla di acconto,
 * ordine o conferma, es. «30 % alla conferma d'ordine (fattura d'acconto)».
 * Senza una riga così: null (la fattura non si crea).
 */
export function accontoPercentFromConditions(lines: string[] | null | undefined): number | null {
  const righe = (lines ?? []).map((l) => String(l ?? ""));
  const pertinenti = [
    ...righe.filter((l) => /accont/i.test(l)),
    ...righe.filter((l) => !/accont/i.test(l) && /ordin|conferm/i.test(l)),
  ];
  for (const line of pertinenti) {
    const m = /(\d{1,3}(?:[.,]\d{1,2})?)\s*%/.exec(line);
    if (!m) continue;
    const pct = Number(m[1].replace(",", "."));
    if (pct > 0 && pct <= 100) return pct;
  }
  return null;
}

/** Giorni di pagamento dalle condizioni della fattura, es. «30 giorni netto». */
export function paymentDaysFromConditions(lines: string[] | null | undefined): number | null {
  for (const line of lines ?? []) {
    const m = /(\d{1,3})\s*giorni/i.exec(String(line ?? ""));
    if (m) {
      const days = Number(m[1]);
      if (days > 0) return days;
    }
  }
  return null;
}

/** Data ISO (aaaa-mm-gg) + giorni, senza fuso orario. */
export function addDaysISO(dateISO: string | null | undefined, days: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateISO ?? ""));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

/** Conferma d'ordine per le fatture: la definitiva più recente della card. */
export function pickConfermaForInvoice(docs: DocumentoRiepilogo[]): DocumentoRiepilogo | null {
  const finali = docs
    .filter((d) => d.tipo_documento === "CONFERMA" && d.status === "final")
    .sort(byCreatedAt);
  return finali.length ? finali[finali.length - 1] : null;
}

/** Fatture d'acconto emesse (definitive) della card, in ordine di data. */
export function accontiEmessi(
  docs: DocumentoRiepilogo[],
  options: { excludeId?: string | null; before?: string | null } = {},
): DocumentoRiepilogo[] {
  return docs
    .filter((d) => d.tipo_documento === "FATTURA_ACCONTO" && d.status === "final")
    .filter((d) => !options.excludeId || d.id !== options.excludeId)
    .filter((d) => !options.before || String(d.created_at ?? "") < options.before)
    .sort(byCreatedAt);
}

export const MESSAGGIO_SENZA_CONFERMA =
  "Per creare la fattura serve una conferma d'ordine definitiva collegata allo stesso progetto. " +
  "Salva prima la conferma d'ordine (non in bozza) e riprova.";

export const MESSAGGIO_SENZA_PROGETTO =
  "La fattura d'acconto e la fattura finale si creano da un progetto: collega il documento al progetto e riprova.";

export const MESSAGGIO_SENZA_PERCENTUALE =
  "Nelle condizioni di pagamento della conferma d'ordine non c'è la percentuale d'acconto " +
  "(es. «30 % alla conferma d'ordine»). Aggiungila alla conferma e riprova.";

/** Conferma obbligatoria; altrimenti errore chiaro e nessun documento. */
export function requireConferma(docs: DocumentoRiepilogo[]): DocumentoRiepilogo {
  const conferma = pickConfermaForInvoice(docs);
  if (!conferma) throw new FatturaV2Error(MESSAGGIO_SENZA_CONFERMA);
  return conferma;
}

/** Percentuale e importo netto dell'acconto (arrotondato al centesimo). */
export function computeAcconto(conferma: DocumentoRiepilogo): {
  percentuale: number;
  netto: number;
} {
  const percentuale = accontoPercentFromConditions(conferma.condizioni_pagamento);
  if (percentuale == null) throw new FatturaV2Error(MESSAGGIO_SENZA_PERCENTUALE);
  return {
    percentuale,
    netto: roundCurrency((num(conferma.tot_netto) * percentuale) / 100),
  };
}

export function formatPercent(pct: number): string {
  return Number.isInteger(pct) ? String(pct) : String(pct).replace(/0+$/, "");
}

/** Riga salvata nella fattura d'acconto: una sola, con l'importo calcolato. */
export function accontoRigaDescrizione(percentuale: number, confermaNumero: string | null | undefined): string {
  const n = (confermaNumero ?? "").trim();
  return `Acconto ${formatPercent(percentuale)} % sulla conferma d'ordine${n ? ` ${n}` : ""}`;
}

export type FinaleTotals = {
  /** Netto della conferma. */
  ordineNetto: number;
  supplementiNetto: number;
  /** Conferma + supplementi, netto. */
  lavoriNetto: number;
  iva: number;
  /** Totale lavori IVA inclusa. */
  lavoriTotale: number;
  acconti: { id: string; numero: string | null; data: string | null; totale: number; iva: number }[];
  accontiTotale: number;
  accontiIva: number;
  /** Saldo da pagare: totale lavori IVA inclusa meno acconti (IVA inclusa). */
  saldo: number;
};

/**
 * Totali della fattura finale, con il calcolo esistente: conferma e
 * supplementi formano il totale lavori, l'IVA si calcola sul totale, gli
 * acconti si deducono IVA inclusa (metodo del mockup, da confermare col
 * fiduciario).
 */
export function computeFinaleTotals(args: {
  conferma: DocumentoRiepilogo;
  supplementi: { quantita: number; prezzoUnitario: number; totaleRiga?: number | null }[];
  acconti: DocumentoRiepilogo[];
}): FinaleTotals {
  const ordineNetto = roundCurrency(num(args.conferma.tot_netto));
  const supplementiNetto = roundCurrency(
    args.supplementi.reduce(
      (sum, r) => sum + (r.totaleRiga != null ? num(r.totaleRiga) : num(r.quantita) * num(r.prezzoUnitario)),
      0,
    ),
  );
  const lavori = calcolaTotaliDocumento(
    [
      { quantita: 1, prezzoUnitario: ordineNetto, sconto: null },
      { quantita: 1, prezzoUnitario: supplementiNetto, sconto: null },
    ],
    "FATTURA_FINALE",
  );
  const acconti = args.acconti.map((a) => ({
    id: a.id,
    numero: a.numero ?? null,
    data: a.created_at ?? null,
    totale: roundCurrency(num(a.totale_chf)),
    iva: roundCurrency(num(a.iva)),
  }));
  const accontiTotale = roundCurrency(acconti.reduce((s, a) => s + a.totale, 0));
  const accontiIva = roundCurrency(acconti.reduce((s, a) => s + a.iva, 0));
  return {
    ordineNetto,
    supplementiNetto,
    lavoriNetto: lavori.totNetto,
    iva: lavori.iva,
    lavoriTotale: lavori.totaleCHF,
    acconti,
    accontiTotale,
    accontiIva,
    saldo: roundCurrency(lavori.totaleCHF - accontiTotale),
  };
}

/**
 * Totali da registrare nella fattura finale: netto e IVA dei lavori,
 * `totaleCHF` = saldo (decisione dell'11.12.2026: l'elenco mostra il saldo).
 */
export function finaleStoredTotals(t: FinaleTotals): { totNetto: number; iva: number; totaleCHF: number } {
  return { totNetto: t.lavoriNetto, iva: t.iva, totaleCHF: t.saldo };
}

export type SituazioneRiga = { label: string; detail: string; amount: number; strong?: boolean };

/** Riga minima salvabile (forma di `RigaArricchita`). */
export type RigaDaSalvare = {
  descrizione: string;
  misure: string | null;
  unita: "forfait";
  quantita: number;
  prezzoUnitario: number;
  sconto: null;
  isTrasporto: false;
  articoloId: null;
  articoloSource: "none";
  isNuovo: false;
};

/**
 * Prepara una fattura d'acconto o finale per il salvataggio.
 * - acconto: sostituisce le righe con la riga d'acconto calcolata;
 * - finale: lascia le righe (supplementi) e restituisce i totali da registrare.
 * Errori (`FatturaV2Error`): progetto mancante, conferma mancante,
 * percentuale d'acconto mancante.
 */
export function prepareFatturaV2ForSave<
  R extends { quantita: number; prezzoUnitario: number; sconto?: number | null },
>(args: {
  tipo: FatturaV2Tipo;
  taskId: number | null | undefined;
  righe: R[];
  /** Documenti della stessa card (qualsiasi tipo). */
  documentiCard: DocumentoRiepilogo[];
  /** In modifica: il documento stesso, escluso dagli acconti. */
  documentoId?: string | null;
}):
  | { tipo: "FATTURA_ACCONTO"; righe: RigaDaSalvare[]; conferma: DocumentoRiepilogo }
  | {
      tipo: "FATTURA_FINALE";
      righe: R[];
      conferma: DocumentoRiepilogo;
      totali: { totNetto: number; iva: number; totaleCHF: number };
    } {
  if (args.taskId == null) throw new FatturaV2Error(MESSAGGIO_SENZA_PROGETTO);
  const conferma = requireConferma(args.documentiCard);

  if (args.tipo === "FATTURA_ACCONTO") {
    const { percentuale, netto } = computeAcconto(conferma);
    return {
      tipo: "FATTURA_ACCONTO",
      conferma,
      righe: [
        {
          descrizione: accontoRigaDescrizione(percentuale, conferma.numero),
          misure: null,
          unita: "forfait",
          quantita: 1,
          prezzoUnitario: netto,
          sconto: null,
          isTrasporto: false,
          articoloId: null,
          articoloSource: "none",
          isNuovo: false,
        },
      ],
    };
  }

  const totals = computeFinaleTotals({
    conferma,
    supplementi: args.righe.map((r) => ({ quantita: r.quantita, prezzoUnitario: r.prezzoUnitario })),
    acconti: accontiEmessi(args.documentiCard, { excludeId: args.documentoId }),
  });
  return { tipo: "FATTURA_FINALE", righe: args.righe, conferma, totali: finaleStoredTotals(totals) };
}
