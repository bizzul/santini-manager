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
import {
  descrizioneRata,
  importoRata,
  parsePianoPagamento,
  rataFatturata,
  type RataFatturata,
} from "@/lib/documenti/piano-pagamento";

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
  /** Conferma: piano di pagamento (colonna facoltativa, migration 20261211150000). */
  piano_pagamento?: unknown;
  /** Fattura v2: dati congelati (colonna facoltativa, migration 20261211140000). */
  fatturazione?: unknown;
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

/** Conferma a cui una fattura v2 è collegata (registrata); null se non registrata. */
function confermaRegistrata(d: DocumentoRiepilogo): string | null {
  const f = d.fatturazione as { conferma?: { id?: unknown } } | null | undefined;
  return f && typeof f === "object" && typeof f.conferma?.id === "string" ? f.conferma.id : null;
}

/**
 * Acconti emessi per questa conferma: quelli che la registrano, più quelli
 * salvati prima della registrazione (della stessa card, come prima).
 */
export function accontiDellaConferma(
  docs: DocumentoRiepilogo[],
  confermaId: string,
  options: { excludeId?: string | null; before?: string | null } = {},
): DocumentoRiepilogo[] {
  return accontiEmessi(docs, options).filter((d) => {
    const id = confermaRegistrata(d);
    return id == null || id === confermaId;
  });
}

/** Rata registrata in una fattura d'acconto, se c'è. */
function rataRegistrata(d: DocumentoRiepilogo): number | null {
  const f = d.fatturazione as { acconto?: { rata?: { n?: unknown } | null } | null } | null | undefined;
  const n = Number(f?.acconto?.rata?.n);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const MESSAGGIO_RATE_FATTURATE =
  "Tutte le rate d'acconto del piano di pagamento della conferma d'ordine sono già fatturate. " +
  "Resta da emettere la fattura finale (saldo).";

export const MESSAGGIO_PIANO_SENZA_RATE =
  "Il piano di pagamento della conferma d'ordine non prevede acconti: si emette solo la fattura finale.";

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

export type AccontoCalcolato = { percentuale: number | null; netto: number; rata: RataFatturata | null };

/**
 * Acconto da fatturare sulla conferma.
 * - Con piano di pagamento: la prima rata non ancora fatturata (netto della
 *   conferma × %, o importo fisso). Rate tutte fatturate: errore.
 * - Senza piano: come prima, la percentuale dal testo delle condizioni.
 */
export function accontoDaConferma(
  conferma: DocumentoRiepilogo,
  documentiCard: DocumentoRiepilogo[],
  options: { excludeId?: string | null } = {},
): AccontoCalcolato {
  const piano = parsePianoPagamento(conferma.piano_pagamento);
  if (!piano || piano.rate.length === 0) {
    if (piano && piano.rate.length === 0) throw new FatturaV2Error(MESSAGGIO_PIANO_SENZA_RATE);
    return { ...computeAcconto(conferma), rata: null };
  }
  const emessi = accontiDellaConferma(documentiCard, conferma.id, { excludeId: options.excludeId });
  const fatturate = new Set<number>();
  for (const a of emessi) {
    const n = rataRegistrata(a);
    if (n != null) fatturate.add(n);
  }
  // Acconti senza rata registrata: occupano le prime rate libere, in ordine.
  for (const a of emessi) {
    if (rataRegistrata(a) != null) continue;
    const libera = piano.rate.find((r) => !fatturate.has(r.n));
    if (libera) fatturate.add(libera.n);
  }
  const prossima = piano.rate.find((r) => !fatturate.has(r.n));
  if (!prossima) throw new FatturaV2Error(MESSAGGIO_RATE_FATTURATE);
  return {
    percentuale: prossima.percentuale,
    netto: importoRata(prossima, num(conferma.tot_netto)),
    rata: rataFatturata(piano, prossima),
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
    const { percentuale, netto, rata } = accontoDaConferma(conferma, args.documentiCard, {
      excludeId: args.documentoId,
    });
    return {
      tipo: "FATTURA_ACCONTO",
      conferma,
      righe: [
        {
          descrizione: rata
            ? `${descrizioneRata(rata)}, conferma d'ordine ${conferma.numero ?? ""}`.trim()
            : accontoRigaDescrizione(percentuale ?? 0, conferma.numero),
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
    acconti: accontiDellaConferma(args.documentiCard, conferma.id, { excludeId: args.documentoId }),
  });
  return { tipo: "FATTURA_FINALE", righe: args.righe, conferma, totali: finaleStoredTotals(totals) };
}

// ---------- Fattura congelata all'emissione (colonna documenti.fatturazione) ----------
//
// Correzione dell'11.12.2026: al salvataggio la fattura copia le posizioni
// della conferma (solo testo breve) in `righe_documento` e registra in
// `documenti.fatturazione` i dati della conferma e degli acconti. Il PDF legge
// solo la fattura: modificare la conferma dopo l'emissione non la cambia.
// Finché la migration 20261211140000 non è applicata si salva come prima.

/** Acconto come lo registra la fattura (IVA inclusa in `totale`). */
export type AccontoRegistrato = {
  id: string;
  numero: string | null;
  data: string | null;
  netto: number;
  iva: number;
  totale: number;
};

export type FatturazioneV2 = {
  versione: 1;
  conferma: {
    id: string;
    numero: string | null;
    data: string | null;
    netto: number;
    iva: number;
    totale: number;
    condizioni: string[];
  };
  /** Le prime N posizioni della fattura (per `posizione`) sono copiate dalla conferma. */
  righeConferma: number;
  /** Solo acconto: percentuale (null per un importo fisso), importo netto e rata del piano. */
  acconto: { percentuale: number | null; netto: number; rata: RataFatturata | null } | null;
  /** Acconto: fatture d'acconto precedenti; finale: acconti dedotti. */
  acconti: AccontoRegistrato[];
};

/** Riga di `righe_documento` senza documento, spazio e posizione. */
export type RigaDocumentoRow = {
  art?: string | null;
  descrizione: string;
  descrizione_estesa?: string | null;
  misure?: string | null;
  unita?: string | null;
  quantita?: number | string | null;
  prezzo_unitario?: number | string | null;
  sconto?: number | string | null;
  totale_riga?: number | string | null;
  articolo_id?: string | null;
  articolo_source?: string | null;
  is_trasporto?: boolean | null;
  immagine_url?: string | null;
  configurazione?: unknown;
  calcolo?: unknown;
};

const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Legge `documenti.fatturazione`; null se assente o non riconosciuta. */
export function parseFatturazioneV2(value: unknown): FatturazioneV2 | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<FatturazioneV2>;
  if (v.versione !== 1 || !v.conferma || typeof v.conferma.id !== "string") return null;
  const n = Number(v.righeConferma);
  return {
    versione: 1,
    conferma: {
      id: v.conferma.id,
      numero: v.conferma.numero ?? null,
      data: v.conferma.data ?? null,
      netto: num(v.conferma.netto),
      iva: num(v.conferma.iva),
      totale: num(v.conferma.totale),
      condizioni: Array.isArray(v.conferma.condizioni) ? v.conferma.condizioni.map(String) : [],
    },
    righeConferma: Number.isInteger(n) && n > 0 ? n : 0,
    acconto: v.acconto
      ? {
          percentuale: numOrNull(v.acconto.percentuale),
          netto: num(v.acconto.netto),
          rata: v.acconto.rata && typeof v.acconto.rata === "object" ? (v.acconto.rata as RataFatturata) : null,
        }
      : null,
    acconti: Array.isArray(v.acconti)
      ? v.acconti.map((a) => ({
          id: String(a.id),
          numero: a.numero ?? null,
          data: a.data ?? null,
          netto: num(a.netto),
          iva: num(a.iva),
          totale: num(a.totale),
        }))
      : [],
  };
}

/**
 * Posizioni della conferma copiate nella fattura: solo il testo breve (niente
 * testo lungo, immagine, configurazione o calcolo); quantità, prezzi, sconto
 * e totale restano quelli della conferma.
 */
export function copiaRigheConferma(righe: RigaDocumentoRow[]): RigaDocumentoRow[] {
  return righe.map(copiaRiga);
}

function copiaRiga(r: RigaDocumentoRow): RigaDocumentoRow {
  return {
    art: r.art ?? null,
    descrizione: r.descrizione ?? "",
    descrizione_estesa: null,
    misure: r.misure ?? null,
    unita: r.unita ?? null,
    quantita: numOrNull(r.quantita),
    prezzo_unitario: numOrNull(r.prezzo_unitario),
    sconto: numOrNull(r.sconto),
    totale_riga: numOrNull(r.totale_riga),
    articolo_id: r.articolo_id ?? null,
    articolo_source: r.articolo_source ?? null,
    is_trasporto: Boolean(r.is_trasporto),
    immagine_url: null,
    configurazione: null,
    calcolo: null,
  };
}

const accontoRegistrato = (d: DocumentoRiepilogo): AccontoRegistrato => ({
  id: d.id,
  numero: d.numero ?? null,
  data: d.created_at ?? null,
  netto: roundCurrency(num(d.tot_netto)),
  iva: roundCurrency(num(d.iva)),
  totale: roundCurrency(num(d.totale_chf)),
});

/** Acconti registrati nella forma dei documenti (per i calcoli esistenti). */
export function accontiComeDocumenti(acconti: AccontoRegistrato[]): DocumentoRiepilogo[] {
  return acconti.map((a) => ({
    id: a.id,
    tipo_documento: "FATTURA_ACCONTO",
    numero: a.numero,
    created_at: a.data,
    status: "final",
    tot_netto: a.netto,
    iva: a.iva,
    totale_chf: a.totale,
  }));
}

/** Conferma registrata nella forma di un documento (per i calcoli esistenti). */
export function confermaComeDocumento(c: FatturazioneV2["conferma"]): DocumentoRiepilogo {
  return {
    id: c.id,
    tipo_documento: "CONFERMA",
    numero: c.numero,
    created_at: c.data,
    status: "final",
    tot_netto: c.netto,
    iva: c.iva,
    totale_chf: c.totale,
    condizioni_pagamento: c.condizioni,
  };
}

export type FatturaCongelata = {
  /** Tutte le posizioni da salvare, in ordine: prima le copie, poi i supplementi. */
  righeRows: (RigaDocumentoRow & { posizione: number })[];
  totali: { totNetto: number; iva: number; totaleCHF: number };
  fatturazione: FatturazioneV2;
};

/**
 * Prepara la fattura congelata.
 * - Nuova fattura: conferma definitiva della card, sue posizioni copiate,
 *   acconti emessi finora.
 * - Modifica di una fattura già congelata (`esistente`): conferma, copie e
 *   acconti restano quelli registrati; cambiano solo i supplementi.
 * `supplementi`: righe della finale già nel formato di `righe_documento`
 * (ignorate per l'acconto).
 */
export function prepareFatturaV2Congelata(args: {
  tipo: FatturaV2Tipo;
  taskId: number | null | undefined;
  documentiCard: DocumentoRiepilogo[];
  documentoId?: string | null;
  righeConferma: RigaDocumentoRow[];
  supplementi: RigaDocumentoRow[];
  esistente?: { fatturazione: FatturazioneV2; righe: RigaDocumentoRow[] } | null;
}): FatturaCongelata {
  if (args.taskId == null) throw new FatturaV2Error(MESSAGGIO_SENZA_PROGETTO);

  let fatturazione: FatturazioneV2;
  let copie: RigaDocumentoRow[];
  if (args.esistente) {
    fatturazione = args.esistente.fatturazione;
    copie = args.esistente.righe.slice(0, fatturazione.righeConferma);
  } else {
    const conferma = requireConferma(args.documentiCard);
    copie = copiaRigheConferma(args.righeConferma);
    const acconto =
      args.tipo === "FATTURA_ACCONTO"
        ? accontoDaConferma(conferma, args.documentiCard, { excludeId: args.documentoId })
        : null;
    fatturazione = {
      versione: 1,
      conferma: {
        id: conferma.id,
        numero: conferma.numero ?? null,
        data: conferma.created_at ?? null,
        netto: roundCurrency(num(conferma.tot_netto)),
        iva: roundCurrency(num(conferma.iva)),
        totale: roundCurrency(num(conferma.totale_chf)),
        condizioni: (conferma.condizioni_pagamento ?? []).map(String),
      },
      righeConferma: copie.length,
      acconto,
      acconti: accontiDellaConferma(args.documentiCard, conferma.id, { excludeId: args.documentoId }).map(
        accontoRegistrato,
      ),
    };
  }

  if (args.tipo === "FATTURA_ACCONTO") {
    const netto = fatturazione.acconto?.netto ?? 0;
    const totali = calcolaTotaliDocumento([{ quantita: 1, prezzoUnitario: netto, sconto: null }], "FATTURA_ACCONTO");
    return { righeRows: numera(copie), totali, fatturazione };
  }

  const totals = computeFinaleTotals({
    conferma: confermaComeDocumento(fatturazione.conferma),
    supplementi: args.supplementi.map((r) => ({
      quantita: num(r.quantita),
      prezzoUnitario: num(r.prezzo_unitario),
      totaleRiga: numOrNull(r.totale_riga),
    })),
    acconti: accontiComeDocumenti(fatturazione.acconti),
  });
  return {
    righeRows: numera([...copie, ...args.supplementi]),
    totali: finaleStoredTotals(totals),
    fatturazione,
  };
}

const numera = (righe: RigaDocumentoRow[]) => righe.map((r, i) => ({ ...r, posizione: i + 1 }));

/**
 * Ingresso del PDF da una fattura congelata: posizioni e importi letti solo
 * dalla fattura (`righe` ordinate per posizione).
 */
export function fatturaDaCongelata<R>(
  fatturazione: FatturazioneV2,
  righe: R[],
): {
  conferma: DocumentoRiepilogo;
  righeConferma: R[];
  supplementi: R[];
  documentiCard: DocumentoRiepilogo[];
  acconto: FatturazioneV2["acconto"];
} {
  return {
    acconto: fatturazione.acconto,
    conferma: confermaComeDocumento(fatturazione.conferma),
    righeConferma: righe.slice(0, fatturazione.righeConferma),
    supplementi: righe.slice(fatturazione.righeConferma),
    documentiCard: accontiComeDocumenti(fatturazione.acconti),
  };
}
