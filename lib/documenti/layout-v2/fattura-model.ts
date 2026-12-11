/**
 * Fattura d'acconto e fattura finale v2 (mockup 20–23): ingresso del
 * renderer e funzioni pure su cosa si stampa. Nessun disegno, nessun
 * accesso al database.
 */
import { calcolaTotaleRiga, roundCurrency } from "@/lib/documenti/calcolo-totali";
import type { QrBillData } from "@/lib/fatture-qr/payload";
import { formatIban, formatReference } from "@/lib/fatture-qr/reference";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import {
  accontiEmessi,
  accontoPercentFromConditions,
  addDaysISO,
  computeFinaleTotals,
  formatPercent,
  paymentDaysFromConditions,
  type DocumentoRiepilogo,
  type FatturaV2Tipo,
  type FinaleTotals,
} from "./fatture";
import { DOC_TYPE_TITLE, dateCH, money, salutationFor } from "./model";
import { descrizioneRata, quotaRata, type RataFatturata } from "@/lib/documenti/piano-pagamento";
import type { LayoutV2Banca, LayoutV2Destinatario, LayoutV2Mittente } from "./types";
import type { LayoutV2RigaRow } from "./build-input";

const clean = (v: string | null | undefined) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Posizione della fattura: solo testo breve (più una nota per i supplementi). */
export type FatturaV2Riga = {
  pos: string;
  art: string | null;
  descrizione: string;
  nota: string | null;
  quantita: number | null;
  unita: string | null;
  prezzoUnitario: number | null;
  sconto: number | null;
  totaleRiga: number;
};

export type FatturaV2Input = {
  tipo: FatturaV2Tipo;
  numero: string | null;
  data: string | null;
  oggetto: string | null;
  indirizzoCantiere: string | null;
  /** Codice del progetto (`Task.unique_code`). */
  progetto: string | null;
  destinatario: LayoutV2Destinatario;
  mittente: LayoutV2Mittente;
  banca: LayoutV2Banca;
  logoPng?: Uint8Array | null;
  accentColor?: string | null;
  testi: { apertura: string | null; chiusura: string | null };
  /** Scadenza = data + giorni dalle condizioni di pagamento della fattura. */
  scadenza: { data: string; giorni: number } | null;
  conferma: { numero: string | null; data: string | null; netto: number; totale: number };
  /** Solo finale: data di collaudo (`Task.data_collaudo`, se la colonna c'è). */
  collaudo: string | null;
  righeConferma: FatturaV2Riga[];
  supplementi: FatturaV2Riga[];
  /** Solo acconto. `rata`: rata del piano di pagamento, se la conferma ne ha uno. */
  acconto: { percentuale: number | null; netto: number; iva: number; totale: number; rata: RataFatturata | null } | null;
  /** Acconto: fatture d'acconto precedenti; finale: tutte quelle da dedurre. */
  acconti: { numero: string | null; data: string | null; totale: number; iva: number }[];
  /** Solo finale. */
  finale: FinaleTotals | null;
  /** Importo da pagare (acconto: totale; finale: saldo). */
  daPagare: number;
  /** Polizza QR: null se `fatture_qr_enabled` è spento o i dati non bastano. */
  qr: QrBillData | null;
};

function rigaFattura(r: LayoutV2RigaRow, pos: string, tipo: string, withNota: boolean): FatturaV2Riga {
  const quantita = num(r.quantita);
  const prezzoUnitario = num(r.prezzo_unitario);
  const sconto = num(r.sconto);
  return {
    pos,
    art: clean(r.art) || null,
    descrizione: r.descrizione ?? "",
    nota: withNota ? clean(r.descrizione_estesa) || null : null,
    quantita,
    unita: clean(r.unita) || null,
    prezzoUnitario,
    sconto: sconto && sconto !== 0 ? sconto : null,
    totaleRiga: num(r.totale_riga) ?? calcolaTotaleRiga(quantita ?? 0, prezzoUnitario ?? 0, sconto, tipo),
  };
}

/** Costruisce l'ingresso del renderer dai dati già letti (funzione pura). */
export function buildFatturaV2Input(args: {
  doc: {
    tipo_documento: FatturaV2Tipo;
    id?: string | null;
    numero?: string | null;
    created_at?: string | null;
    oggetto?: string | null;
    destinatario?: unknown;
    condizioni_pagamento?: string[] | null;
    tot_netto?: number | string | null;
    iva?: number | string | null;
    totale_chf?: number | string | null;
  };
  /** Righe salvate della fattura (finale: i supplementi). */
  righe: LayoutV2RigaRow[];
  conferma: DocumentoRiepilogo;
  righeConferma: LayoutV2RigaRow[];
  /** Documenti della card (per gli acconti). */
  documentiCard: DocumentoRiepilogo[];
  /** Fattura congelata: acconto registrato all'emissione (percentuale e rata). */
  accontoRegistrato?: { percentuale: number | null; rata: RataFatturata | null } | null;
  task?: { luogo?: string | null; unique_code?: string | null; data_collaudo?: string | null } | null;
  template: Pick<DocumentTemplate, "mittente" | "banca" | "colori" | "testiDocumenti">;
  logoPng?: Uint8Array | null;
  qr?: QrBillData | null;
}): FatturaV2Input {
  const { doc, template } = args;
  const tipo = doc.tipo_documento;
  const dest = (doc.destinatario ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const giorni = paymentDaysFromConditions(doc.condizioni_pagamento);
  const dataISO = str(doc.created_at)?.slice(0, 10) ?? null;
  const scadenzaData = giorni != null ? addDaysISO(dataISO, giorni) : null;

  const righeConferma = args.righeConferma.map((r, i) => rigaFattura(r, String(i + 1), "CONFERMA", false));
  const supplementi =
    tipo === "FATTURA_FINALE"
      ? args.righe.map((r, i) => rigaFattura(r, `S${i + 1}`, tipo, true))
      : [];

  const conferma = {
    numero: args.conferma.numero ?? null,
    data: args.conferma.created_at ?? null,
    netto: roundCurrency(num(args.conferma.tot_netto) ?? 0),
    totale: roundCurrency(num(args.conferma.totale_chf) ?? 0),
  };

  const accontiDocs =
    tipo === "FATTURA_ACCONTO"
      ? accontiEmessi(args.documentiCard, { excludeId: doc.id, before: doc.created_at })
      : accontiEmessi(args.documentiCard, { excludeId: doc.id });
  const acconti = accontiDocs.map((a) => ({
    numero: a.numero ?? null,
    data: a.created_at ?? null,
    totale: roundCurrency(num(a.totale_chf) ?? 0),
    iva: roundCurrency(num(a.iva) ?? 0),
  }));

  let acconto: FatturaV2Input["acconto"] = null;
  let finale: FinaleTotals | null = null;
  let daPagare = 0;
  if (tipo === "FATTURA_ACCONTO") {
    const netto = roundCurrency(num(doc.tot_netto) ?? 0);
    const registrato = args.accontoRegistrato;
    acconto = {
      percentuale: registrato
        ? registrato.percentuale
        : accontoPercentFromConditions(args.conferma.condizioni_pagamento),
      rata: registrato?.rata ?? null,
      netto,
      iva: roundCurrency(num(doc.iva) ?? 0),
      totale: roundCurrency(num(doc.totale_chf) ?? 0),
    };
    daPagare = acconto.totale;
  } else {
    finale = computeFinaleTotals({
      conferma: args.conferma,
      supplementi: supplementi.map((r) => ({
        quantita: r.quantita ?? 0,
        prezzoUnitario: r.prezzoUnitario ?? 0,
        totaleRiga: r.totaleRiga,
      })),
      acconti: accontiDocs,
    });
    daPagare = finale.saldo;
  }

  const testiTipo = template.testiDocumenti?.[tipo];
  return {
    tipo,
    numero: str(doc.numero),
    data: str(doc.created_at),
    oggetto: str(doc.oggetto),
    indirizzoCantiere: str(args.task?.luogo),
    progetto: str(args.task?.unique_code),
    destinatario: {
      ragioneSociale: str(dest.ragioneSociale) ?? "",
      aca: str(dest.aca),
      riferimento: str(dest.riferimento),
      via: str(dest.via),
      cap: str(dest.cap),
      citta: str(dest.citta),
    },
    mittente: {
      ragioneSociale: template.mittente.ragioneSociale,
      via: template.mittente.via,
      cap: template.mittente.cap,
      citta: template.mittente.citta,
      iva: template.mittente.iva,
      telefono: template.mittente.telefono ?? null,
      email: template.mittente.email ?? null,
      sito: template.mittente.sito ?? null,
    },
    banca: { nome: template.banca.nome, iban: template.banca.iban },
    logoPng: args.logoPng ?? null,
    accentColor: template.colori?.primario ?? null,
    testi: { apertura: testiTipo?.apertura ?? null, chiusura: testiTipo?.chiusura ?? null },
    scadenza: scadenzaData && giorni != null ? { data: scadenzaData, giorni } : null,
    conferma,
    collaudo: tipo === "FATTURA_FINALE" ? str(args.task?.data_collaudo) : null,
    righeConferma,
    supplementi,
    acconto,
    acconti,
    finale,
    daPagare,
    qr: args.qr ?? null,
  };
}

// ---------- Cosa si stampa ----------

const confermaRef = (input: FatturaV2Input) => {
  const n = clean(input.conferma.numero);
  const d = dateCH(input.conferma.data);
  return [n, d ? `del ${d}` : ""].filter(Boolean).join(" ");
};

/** Dati del documento (pag. 1, sinistra). Solo le righe con un valore. */
export function fatturaInfoRows(input: FatturaV2Input): { label: string; value: string; strong?: boolean }[] {
  const rows: { label: string; value: string; strong?: boolean }[] = [];
  if (clean(input.numero)) rows.push({ label: "Fattura N°", value: clean(input.numero), strong: true });
  if (dateCH(input.data)) rows.push({ label: "Data", value: dateCH(input.data) });
  if (input.scadenza) {
    rows.push({ label: "Scadenza", value: `${dateCH(input.scadenza.data)} · ${input.scadenza.giorni} giorni netto` });
  }
  if (clean(input.conferma.numero)) rows.push({ label: "Conferma d'ordine", value: confermaRef(input) });
  if (input.tipo === "FATTURA_ACCONTO" && input.acconto?.rata) {
    rows.push({ label: "Rata", value: descrizioneRata(input.acconto.rata) });
  }
  if (input.tipo === "FATTURA_FINALE" && dateCH(input.collaudo)) {
    rows.push({ label: "Collaudo", value: dateCH(input.collaudo) });
  }
  if (clean(input.indirizzoCantiere)) rows.push({ label: "Indirizzo", value: clean(input.indirizzoCantiere) });
  if (clean(input.destinatario.riferimento)) {
    rows.push({ label: "Vostro riferimento", value: clean(input.destinatario.riferimento) });
  }
  if (clean(input.mittente.iva)) rows.push({ label: "N° IVA", value: clean(input.mittente.iva) });
  return rows;
}

/** Titolo: solo tipo e numero (l'oggetto è nei dati del documento). */
export function fatturaTitle(input: Pick<FatturaV2Input, "tipo" | "numero">): string {
  return [DOC_TYPE_TITLE[input.tipo], clean(input.numero)].filter(Boolean).join(" ");
}

/** Testi predefiniti; lo spazio può sostituirli nel template (`testiDocumenti`). */
export function defaultFatturaOpening(input: FatturaV2Input): string {
  const ref = confermaRef(input);
  const daConferma = ref ? `come da conferma d'ordine ${ref} ` : "";
  if (input.tipo === "FATTURA_ACCONTO") {
    const pct = input.acconto?.percentuale;
    const rata = input.acconto?.rata;
    const quota = rata
      ? `${rata.n} di ${rata.di} (${quotaRata(rata)}) `
      : pct != null
        ? `del ${formatPercent(pct)} % `
        : "";
    // Dopo «Gentile …,» il testo comincia in minuscolo, come nell'offerta.
    return (
      `${daConferma}le inviamo la fattura d'acconto ${quota}sull'ordine riportato qui sotto. ` +
      "La ringraziamo per la fiducia e rimaniamo a disposizione per qualsiasi informazione."
    );
  }
  const collaudo = dateCH(input.collaudo);
  const conclusi = collaudo
    ? `i lavori sono stati conclusi e collaudati il ${collaudo}. `
    : "i lavori sono stati conclusi. ";
  const n = clean(input.conferma.numero);
  const dedotto = input.acconti.length
    ? input.acconti.length === 1
      ? ", dedotto l'acconto già versato"
      : ", dedotti gli acconti già versati"
    : "";
  return (
    conclusi +
    `Con piacere le inviamo la fattura del saldo${n ? ` della conferma d'ordine ${n}` : ""}${dedotto}. ` +
    "La ringraziamo molto per la collaborazione e rimaniamo a disposizione per qualsiasi informazione."
  );
}

export function fatturaOpening(input: FatturaV2Input): { salutation: string; body: string } {
  return {
    salutation: salutationFor(input.destinatario),
    body: clean(input.testi.apertura) || defaultFatturaOpening(input),
  };
}

/** Colonna Sc. % solo se una posizione ha uno sconto. */
export function fatturaHasDiscount(input: FatturaV2Input): boolean {
  return [...input.righeConferma, ...input.supplementi].some((r) => r.sconto != null);
}

export type TotaleRiga = { label: string; value: string; strong?: boolean; muted?: boolean };

/** Riquadro dei totali (pag. 1): righe normali, poi la riga finale in evidenza. */
export function fatturaTotals(input: FatturaV2Input): { rows: TotaleRiga[]; final: TotaleRiga; note: string | null } {
  if (input.tipo === "FATTURA_ACCONTO" && input.acconto) {
    const a = input.acconto;
    const pct = a.percentuale != null ? ` ${formatPercent(a.percentuale)} %` : "";
    const label = a.rata ? `Acconto ${a.rata.n} di ${a.rata.di} · ${quotaRata(a.rata)}` : `Acconto${pct}`;
    return {
      rows: [
        { label: "Totale ordine netto", value: money(input.conferma.netto) },
        { label, value: money(a.netto) },
        { label: "IVA 8.1 % sull'acconto", value: money(a.iva) },
      ],
      final: { label: "Da pagare CHF", value: money(a.totale), strong: true },
      note: null,
    };
  }
  const f = input.finale!;
  const rows: TotaleRiga[] = [
    { label: "Totale lavori netto", value: money(f.lavoriNetto) },
    { label: "IVA 8.1 %", value: money(f.iva) },
    { label: "Totale lavori IVA inclusa", value: money(f.lavoriTotale) },
    ...f.acconti.map((a) => ({
      label: `Dedotto acconto ${[clean(a.numero), dateCH(a.data) ? `del ${dateCH(a.data)}` : ""].filter(Boolean).join(" ")}`,
      value: `-${money(a.totale)}`,
    })),
  ];
  const note =
    f.accontiIva > 0
      ? `${f.acconti.length > 1 ? "Negli acconti erano compresi" : "Nell'acconto erano compresi"} CHF ${money(f.accontiIva)} di IVA.`
      : null;
  return { rows, final: { label: "Saldo da pagare CHF", value: money(f.saldo), strong: true }, note };
}

/** Frase sotto i totali della fattura d'acconto. */
export function fatturaPayableNote(input: FatturaV2Input): string | null {
  if (input.tipo !== "FATTURA_ACCONTO") return null;
  const entro = input.scadenza ? ` entro il ${dateCH(input.scadenza.data)}` : "";
  const qr = input.qr ? " con la polizza QR a pagina 2" : "";
  const first = entro || qr ? `Pagabile${entro}${qr}. ` : "";
  return `${first}Il saldo verrà fatturato dopo il collaudo; l'acconto sarà dedotto.`;
}

/** «Come pagare» (pagina dei pagamenti). */
export function comePagareRows(input: FatturaV2Input): { label: string; value: string; strong?: boolean }[] {
  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: "Importo", value: `CHF ${money(input.daPagare)}`, strong: true },
  ];
  if (input.scadenza) rows.push({ label: "Scadenza", value: dateCH(input.scadenza.data) });
  const luogo = [clean(input.mittente.cap), clean(input.mittente.citta)].filter(Boolean).join(" ");
  const favore = [clean(input.mittente.ragioneSociale), luogo].filter(Boolean).join(", ");
  if (favore) rows.push({ label: "A favore di", value: favore });
  const iban = clean(input.banca.iban);
  if (iban) {
    let ibanText = iban;
    try {
      ibanText = formatIban(iban.replace(/\s+/g, ""));
    } catch {
      ibanText = iban;
    }
    rows.push({ label: "Conto", value: [ibanText, clean(input.banca.nome)].filter(Boolean).join(" · ") });
  }
  if (input.qr && input.qr.referenceType !== "NON" && input.qr.reference) {
    rows.push({ label: "Riferimento", value: formatReference(input.qr.reference, input.qr.referenceType) });
  }
  return rows;
}

export const QR_HINT =
  "Con l'app della sua banca scansioni il codice QR qui sotto: importo e riferimento si compilano da soli.";

/** «Situazione della commessa» (IVA inclusa). */
export function situazioneRows(input: FatturaV2Input): { label: string; detail: string; amount: string; strong?: boolean }[] {
  const rows: { label: string; detail: string; amount: string; strong?: boolean }[] = [
    {
      label: `Conferma d'ordine ${clean(input.conferma.numero)}`.trim(),
      detail: dateCH(input.conferma.data),
      amount: money(input.conferma.totale),
    },
  ];
  const n = clean(input.numero);
  const scad = input.scadenza ? `scadenza ${dateCH(input.scadenza.data)}` : "";
  if (input.tipo === "FATTURA_ACCONTO" && input.acconto) {
    for (const a of input.acconti) {
      rows.push({
        label: `Fattura d'acconto ${clean(a.numero)}`.trim(),
        detail: dateCH(a.data) ? `del ${dateCH(a.data)}` : "",
        amount: money(a.totale),
      });
    }
    rows.push({ label: `Questa fattura d'acconto ${n}`.trim(), detail: scad, amount: money(input.acconto.totale) });
    const resto = roundCurrency(
      input.conferma.totale - input.acconti.reduce((s, a) => s + a.totale, 0) - input.acconto.totale,
    );
    const rata = input.acconto.rata;
    rows.push({
      label: "Resta da fatturare",
      detail:
        rata && rata.n < rata.di - 1
          ? "prossime rate e saldo, più eventuali supplementi"
          : "a collaudo, più eventuali supplementi",
      amount: money(resto),
      strong: true,
    });
    return rows;
  }
  const f = input.finale!;
  if (input.supplementi.length) {
    rows.push({
      label: "Supplementi confermati",
      detail: `${input.supplementi.length} ${input.supplementi.length === 1 ? "posizione" : "posizioni"}`,
      amount: money(roundCurrency(f.lavoriTotale - input.conferma.totale)),
    });
  }
  for (const a of f.acconti) {
    rows.push({
      label: `Acconto ${clean(a.numero)}`.trim(),
      detail: dateCH(a.data) ? `del ${dateCH(a.data)}` : "",
      amount: `-${money(a.totale)}`,
    });
  }
  rows.push({ label: `Saldo, questa fattura ${n}`.trim(), detail: scad, amount: money(f.saldo), strong: true });
  return rows;
}

export function situazioneTitle(input: FatturaV2Input): string {
  const p = clean(input.progetto);
  return `Situazione della commessa${p ? ` ${p}` : ""} (IVA inclusa)`;
}

/** Frase di chiusura della pagina dei pagamenti. */
export function fatturaClosing(input: FatturaV2Input): string {
  if (clean(input.testi.chiusura)) return clean(input.testi.chiusura);
  const tel = clean(input.mittente.telefono);
  if (input.tipo === "FATTURA_ACCONTO") {
    return `Grazie per la fiducia.${tel ? ` Per domande sulla fattura: ${tel}.` : ""}`;
  }
  return `Grazie per averci scelto.${tel ? ` Per assistenza: ${tel}.` : ""}`;
}

/** Testata ridotta: «Fattura d'acconto N · cliente · Progetto P». */
export function fatturaRunningHeader(input: FatturaV2Input): string {
  const p = clean(input.progetto);
  return [fatturaTitle(input), clean(input.destinatario.ragioneSociale), p ? `Progetto ${p}` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Messaggio della polizza QR: «Fattura d'acconto 26-214-A1». */
export function fatturaQrMessage(input: Pick<FatturaV2Input, "tipo" | "numero">): string {
  return fatturaTitle(input);
}
