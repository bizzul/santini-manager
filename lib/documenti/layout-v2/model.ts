/**
 * Funzioni pure dell'impaginazione v2: cosa si stampa, in che ordine.
 * Nessun disegno qui (vedi `render.ts`), così tutto è testabile.
 *
 * Regola generale: un dato che manca non si stampa (niente segnaposto,
 * niente deduzioni).
 */
import { formatSwissAmount } from "@/lib/format-swiss-number";
import { formatDateCH } from "@/lib/ui-v2/format";
import type {
  LayoutV2DocType,
  LayoutV2Input,
  LayoutV2Mittente,
  LayoutV2Riga,
} from "./types";

export const ALTRE_POSIZIONI = "Altre posizioni";

export const CONDITIONS_TITLE = "Date, pagamento e condizioni";

/** Tipi con impaginazione v2, comprese le fatture di UI v2. */
export type LayoutV2AnyDocType = LayoutV2DocType | "FATTURA_ACCONTO" | "FATTURA_FINALE";

export const DOC_TYPE_TITLE: Record<LayoutV2AnyDocType, string> = {
  OFFERTA: "Offerta",
  CONFERMA: "Conferma d'ordine",
  FATTURA_ACCONTO: "Fattura d'acconto",
  FATTURA_FINALE: "Fattura",
};

function clean(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/** `18450` -> `"18'450.00"`. */
export function money(value: number): string {
  return formatSwissAmount(value);
}

/** Data `gg.mm.aaaa`, stringa vuota se manca. */
export function dateCH(value: string | null | undefined): string {
  return value ? (formatDateCH(value) ?? "") : "";
}

/**
 * Punto di aggancio per la riga «Dati:» della posizione.
 * Oggi `righe_documento.configurazione` non ha un campo `dati` (vuota in tutte
 * le righe di Santini): la funzione restituisce null e la riga non si stampa.
 * Se un giorno `configurazione.dati` esiste (testo o elenco di testi), si usa.
 */
export function rigaDatiFromConfigurazione(configurazione: unknown): string | null {
  if (!configurazione || typeof configurazione !== "object") return null;
  const dati = (configurazione as { dati?: unknown }).dati;
  if (typeof dati === "string") return dati.trim() || null;
  if (Array.isArray(dati)) {
    const parts = dati
      .filter((d): d is string => typeof d === "string")
      .map((d) => d.trim())
      .filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }
  return null;
}

export type Capitolo = {
  numero: number;
  nome: string;
  righe: Array<LayoutV2Riga & { pos: number }>;
  subtotale: number;
};

/**
 * Posizioni raggruppate per capitolo (categoria del prodotto), nell'ordine in
 * cui il capitolo compare la prima volta; le righe senza categoria vanno in
 * «Altre posizioni», sempre per ultime. Le posizioni si numerano 1…n
 * nell'ordine stampato.
 */
export function groupRigheByCapitolo(righe: LayoutV2Riga[]): Capitolo[] {
  const order: string[] = [];
  const byName = new Map<string, LayoutV2Riga[]>();
  for (const riga of righe) {
    const nome = clean(riga.capitolo) || ALTRE_POSIZIONI;
    if (!byName.has(nome)) {
      byName.set(nome, []);
      if (nome !== ALTRE_POSIZIONI) order.push(nome);
    }
    byName.get(nome)!.push(riga);
  }
  if (byName.has(ALTRE_POSIZIONI)) order.push(ALTRE_POSIZIONI);

  let pos = 0;
  return order.map((nome, index) => {
    const list = byName.get(nome)!.map((r) => ({ ...r, pos: ++pos }));
    const subtotale = Math.round(list.reduce((sum, r) => sum + r.totaleRiga, 0) * 100) / 100;
    return { numero: index + 1, nome, righe: list, subtotale };
  });
}

/** Testata pag. 1, a destra: ditta (grassetto), indirizzo, telefono, e-mail. */
export function companyHeaderLines(m: LayoutV2Mittente): { text: string; bold?: boolean }[] {
  const lines: { text: string; bold?: boolean }[] = [];
  if (clean(m.ragioneSociale)) lines.push({ text: clean(m.ragioneSociale), bold: true });
  const luogo = [clean(m.cap), clean(m.citta)].filter(Boolean).join(" ");
  const indirizzo = [clean(m.via), luogo].filter(Boolean).join(" · ");
  if (indirizzo) lines.push({ text: indirizzo });
  if (clean(m.telefono)) lines.push({ text: `Tel. ${clean(m.telefono)}` });
  if (clean(m.email)) lines.push({ text: clean(m.email) });
  return lines;
}

/** Piede: [ditta · IVA], [IBAN], [«Tipo numero · Pagina n di m»]; il sito va a parte. */
export function footerParts(
  input: Pick<LayoutV2Input, "mittente" | "banca" | "numero"> & { tipo: LayoutV2AnyDocType },
  page: number,
  pages: number,
): { left: string; middle: string; right: string; sito: string } {
  const left = [clean(input.mittente.ragioneSociale), clean(input.mittente.iva)]
    .filter(Boolean)
    .join(" · ");
  const iban = clean(input.banca.iban);
  const docRef = [DOC_TYPE_TITLE[input.tipo], clean(input.numero)].filter(Boolean).join(" ");
  return {
    left,
    middle: iban ? `IBAN ${iban}` : "",
    right: `${docRef} · Pagina ${page} di ${pages}`,
    sito: clean(input.mittente.sito),
  };
}

/** Dati del documento (colonna di sinistra, pag. 1). Solo le righe con un valore. */
export function documentInfoRows(
  input: LayoutV2Input,
): { label: string; value: string; strong?: boolean }[] {
  const rows: { label: string; value: string; strong?: boolean }[] = [];
  const numero = clean(input.numero);
  if (numero) rows.push({ label: `${DOC_TYPE_TITLE[input.tipo]} N°`, value: numero, strong: true });
  const data = dateCH(input.data);
  if (data) rows.push({ label: "Data", value: data });
  if (input.tipo === "CONFERMA" && clean(input.destinatario.ordine)) {
    rows.push({ label: "Vostro ordine", value: clean(input.destinatario.ordine) });
  }
  if (input.tipo === "CONFERMA" && input.offertaRiferimento) {
    const n = clean(input.offertaRiferimento.numero);
    const d = dateCH(input.offertaRiferimento.data);
    const value = [n, d ? `del ${d}` : ""].filter(Boolean).join(" ");
    if (n) rows.push({ label: "Offerta", value });
  }
  if (clean(input.oggetto)) rows.push({ label: "Oggetto", value: clean(input.oggetto) });
  if (clean(input.indirizzoCantiere)) rows.push({ label: "Indirizzo", value: clean(input.indirizzoCantiere) });
  if (clean(input.destinatario.riferimento)) {
    rows.push({ label: "Vostro riferimento", value: clean(input.destinatario.riferimento) });
  }
  return rows;
}

/** Destinatario nella finestra della busta: niente riga mittente, niente «Referente». */
export function recipientLines(input: Pick<LayoutV2Input, "destinatario">): string[] {
  const d = input.destinatario;
  const luogo = [clean(d.cap), clean(d.citta)].filter(Boolean).join(" ");
  return [
    clean(d.ragioneSociale),
    clean(d.aca) ? `a.c.a. ${clean(d.aca)}` : "",
    clean(d.via),
    luogo,
  ].filter(Boolean);
}

/**
 * Titolo: solo tipo e numero, su una riga («Offerta 26 - 214»). L'oggetto
 * resta nella riga «Oggetto» dei dati del documento (correzione dell'11.12.2026).
 */
export function documentTitle(input: { tipo: LayoutV2AnyDocType; numero?: string | null }): string {
  return [DOC_TYPE_TITLE[input.tipo], clean(input.numero)].filter(Boolean).join(" ");
}

/** Testi predefiniti: valgono se lo spazio non ha scritto i suoi nel template. */
export const DEFAULT_OPENING_TEXT: Record<LayoutV2DocType, string> = {
  OFFERTA:
    "con piacere le inviamo l'offerta per la fornitura e posa delle seguenti posizioni. " +
    "La ringraziamo molto per la collaborazione e rimaniamo a disposizione per qualsiasi informazione.",
  CONFERMA:
    "la ringraziamo molto per l'ordine e con piacere le confermiamo la fornitura e posa delle seguenti posizioni. " +
    "Le chiediamo di verificare posizioni, misure e date e di ritornarci una copia firmata entro 5 giorni.",
};

/** Appellativo: «Gentile {a.c.a.},» oppure «Gentili signore e signori,». */
export function salutationFor(destinatario: Pick<LayoutV2Input["destinatario"], "aca">): string {
  const aca = clean(destinatario.aca);
  return aca ? `Gentile ${aca},` : "Gentili signore e signori,";
}

/** Apertura: appellativo e nome a capo, poi il testo. Nessuna frase su prezzi e IVA. */
export function openingText(input: LayoutV2Input): { salutation: string; body: string } {
  return {
    salutation: salutationFor(input.destinatario),
    body: clean(input.testi?.apertura) || DEFAULT_OPENING_TEXT[input.tipo],
  };
}

/** Blocco «Date, pagamento e condizioni» (offerta e conferma, come da specifica). */
export function conditionsBlock(
  input: LayoutV2Input,
): { title: string; rows: { label: string; value: string }[] } | null {
  const rows: { label: string; value: string }[] = [];
  if (input.tipo === "CONFERMA") {
    const prod = dateCH(input.produzioneEntro);
    if (prod) rows.push({ label: "Produzione", value: `pronta entro il ${prod}` });
    const inizio = dateCH(input.posaInizio);
    const fine = dateCH(input.posaFine);
    const posa = inizio && fine && inizio !== fine ? `${inizio} – ${fine}` : inizio || fine;
    if (posa) rows.push({ label: "Posa", value: posa });
  }
  const pagamento = (input.condizioniPagamento ?? []).map(clean).filter(Boolean);
  if (pagamento.length) rows.push({ label: "Pagamento", value: pagamento.join("\n") });
  if (clean(input.termineFornitura)) {
    rows.push({ label: "Termine di fornitura", value: clean(input.termineFornitura) });
  }
  if (input.tipo === "OFFERTA" && clean(input.testi?.validita)) {
    rows.push({ label: "Validità", value: clean(input.testi?.validita) });
  }
  if (clean(input.note)) rows.push({ label: "Note", value: clean(input.note) });
  if (!rows.length) return null;
  return {
    title: CONDITIONS_TITLE,
    rows,
  };
}

export const DEFAULT_SIGNATURE_TEXTS: {
  saluti: string;
} & Record<LayoutV2DocType, { accettazione: string; notaAccettazione: string | null }> = {
  saluti: "Con i migliori saluti",
  OFFERTA: {
    accettazione: "Accettazione dell'offerta",
    notaAccettazione: "Firmando accettate l'offerta e le condizioni indicate.",
  },
  CONFERMA: {
    accettazione: "Per accettazione della conferma d'ordine",
    notaAccettazione: null,
  },
};

/** Firme: saluti della ditta a sinistra, accettazione del cliente a destra. */
export function signatureTexts(input: LayoutV2Input): {
  greeting: string;
  company: string;
  /** Nome di chi firma; vuoto se lo spazio non l'ha scritto. */
  signer: string;
  acceptanceTitle: string;
  acceptanceNote: string | null;
} {
  const testi = input.testi ?? {};
  return {
    greeting: clean(testi.saluti) || DEFAULT_SIGNATURE_TEXTS.saluti,
    company: clean(input.mittente.ragioneSociale),
    signer: clean(testi.firmatario),
    acceptanceTitle: clean(testi.accettazione) || DEFAULT_SIGNATURE_TEXTS[input.tipo].accettazione,
    acceptanceNote: clean(testi.notaAccettazione) || DEFAULT_SIGNATURE_TEXTS[input.tipo].notaAccettazione,
  };
}

/** Testata ridotta delle pagine seguenti: «Tipo numero · cliente». */
export function runningHeader(input: LayoutV2Input): string {
  const doc = [DOC_TYPE_TITLE[input.tipo], clean(input.numero)].filter(Boolean).join(" ");
  return [doc, clean(input.destinatario.ragioneSociale)].filter(Boolean).join(" · ");
}

/** Nome del file: «offerta-26-214.pdf». */
export function layoutV2Filename(input: { tipo: LayoutV2AnyDocType; numero?: string | null }): string {
  const slug = `${DOC_TYPE_TITLE[input.tipo]} ${clean(input.numero)}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "documento"}.pdf`;
}
