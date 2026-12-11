/**
 * Configurazione estensibile dei tipi documento.
 * Per aggiungere un nuovo tipo: inserire una voce in DOCUMENT_TYPES.
 */

export type DocumentCategory = "commercial" | "letter";

export type DocumentTypeId =
  | "OFFERTA"
  | "CONFERMA"
  | "FATTURA"
  | "PREVENTIVO"
  | "LETTERA_UFFICIALE"
  | "RISPOSTA_COMUNICAZIONE"
  | "SOLLECITO_PAGAMENTO"
  | "COMUNICAZIONE_GENERICA";

/**
 * Tipi aggiunti con UI v2 (lotto 2). Non sono in `DOCUMENT_TYPES`: compaiono
 * solo attraverso `getVisibleDocumentTypes({ uiV2: true })`, così con
 * `ui_v2_enabled` spento gli elenchi restano quelli di oggi.
 */
export type UiV2DocumentTypeId = "FATTURA_ACCONTO" | "FATTURA_FINALE";

/** Qualsiasi tipo noto, compresi quelli di UI v2. */
export type AnyDocumentTypeId = DocumentTypeId | UiV2DocumentTypeId;

export interface DocumentTypeConfig {
  id: AnyDocumentTypeId;
  label: string;
  category: DocumentCategory;
  hasLineItems: boolean;
  hasNumber: boolean;
  showDiscount: boolean;
  destinatarioLabel: string;
  promptInstructions: string;
}

export const DOCUMENT_TYPES: DocumentTypeConfig[] = [
  {
    id: "OFFERTA",
    label: "Offerta",
    category: "commercial",
    hasLineItems: true,
    hasNumber: true,
    showDiscount: true,
    destinatarioLabel: "Cliente:",
    promptInstructions:
      "Redigi un'offerta commerciale formale in italiano svizzero. Estrai righe articolo con quantita', prezzo unitario e sconto % se menzionati. Includi condizioni di pagamento e termine di fornitura se indicati. NON calcolare totali.",
  },
  {
    id: "CONFERMA",
    label: "Conferma d'ordine",
    category: "commercial",
    hasLineItems: true,
    hasNumber: true,
    showDiscount: true,
    destinatarioLabel: "Cliente:",
    promptInstructions:
      "Redigi una conferma d'ordine formale. Struttura come offerta commerciale con righe articolo, condizioni di pagamento e termine di fornitura. NON calcolare totali.",
  },
  {
    id: "FATTURA",
    label: "Fattura",
    category: "commercial",
    hasLineItems: true,
    hasNumber: true,
    showDiscount: false,
    destinatarioLabel: "Cliente:",
    promptInstructions:
      "Redigi una fattura formale. Righe articolo senza sconto percentuale (sconto sempre null). Includi condizioni di pagamento se indicate. NON calcolare totali ne IVA.",
  },
  {
    id: "PREVENTIVO",
    label: "Preventivo",
    category: "commercial",
    hasLineItems: true,
    hasNumber: true,
    showDiscount: true,
    destinatarioLabel: "Cliente:",
    promptInstructions:
      "Redigi un preventivo commerciale non vincolante. Tono professionale ma meno formale di un'offerta vincolante. Righe articolo con prezzi indicativi. NON calcolare totali.",
  },
  {
    id: "LETTERA_UFFICIALE",
    label: "Lettera ufficiale",
    category: "letter",
    hasLineItems: false,
    hasNumber: false,
    showDiscount: false,
    destinatarioLabel: "Destinatario:",
    promptInstructions:
      "Redigi una lettera ufficiale su carta intestata. Tono formale e professionale. Struttura: intestazione destinatario, oggetto, corpo con paragrafi chiari, formula di cortesia conclusiva. NON usare tabelle articoli.",
  },
  {
    id: "RISPOSTA_COMUNICAZIONE",
    label: "Risposta a comunicazione",
    category: "letter",
    hasLineItems: false,
    hasNumber: false,
    showDiscount: false,
    destinatarioLabel: "Destinatario:",
    promptInstructions:
      "Redigi una risposta formale a una comunicazione in entrata. Riferisciti al contenuto descritto dall'utente. Tono professionale e cortese. Struttura a paragrafi, senza tabelle.",
  },
  {
    id: "SOLLECITO_PAGAMENTO",
    label: "Sollecito di pagamento",
    category: "letter",
    hasLineItems: false,
    hasNumber: false,
    showDiscount: false,
    destinatarioLabel: "Destinatario:",
    promptInstructions:
      "Redigi un sollecito di pagamento formale ma fermo. Indica l'importo dovuto e i riferimenti se forniti dall'utente. Richiedi il saldo entro un termine ragionevole. Tono professionale.",
  },
  {
    id: "COMUNICAZIONE_GENERICA",
    label: "Comunicazione / circolare",
    category: "letter",
    hasLineItems: false,
    hasNumber: false,
    showDiscount: false,
    destinatarioLabel: "Destinatario:",
    promptInstructions:
      "Redigi una comunicazione generica o circolare aziendale. Tono chiaro e diretto. Struttura a paragrafi. Adatta il registro al contesto descritto dall'utente.",
  },
];

export const DOCUMENT_TYPE_IDS = DOCUMENT_TYPES.map((t) => t.id) as [
  DocumentTypeId,
  ...DocumentTypeId[],
];

/** Fatture con l'impaginazione v2: righe dalla conferma d'ordine, polizza QR. */
export const UI_V2_DOCUMENT_TYPES: DocumentTypeConfig[] = [
  {
    id: "FATTURA_ACCONTO",
    label: "Fattura d'acconto",
    category: "commercial",
    hasLineItems: true,
    hasNumber: true,
    showDiscount: false,
    destinatarioLabel: "Cliente:",
    promptInstructions:
      "Redigi una fattura d'acconto. Le posizioni e l'importo dell'acconto vengono dalla conferma d'ordine del progetto: non estrarre righe articolo. Includi condizioni di pagamento se indicate. NON calcolare totali ne IVA.",
  },
  {
    id: "FATTURA_FINALE",
    label: "Fattura finale",
    category: "commercial",
    hasLineItems: true,
    hasNumber: true,
    showDiscount: false,
    destinatarioLabel: "Cliente:",
    promptInstructions:
      "Redigi la fattura finale di un progetto. Le posizioni dell'ordine vengono dalla conferma d'ordine: estrai come righe SOLO i supplementi (lavori o materiali in piu' rispetto all'ordine), senza sconto. Includi condizioni di pagamento se indicate. NON calcolare totali ne IVA.",
  },
];

export const UI_V2_DOCUMENT_TYPE_IDS = UI_V2_DOCUMENT_TYPES.map(
  (t) => t.id,
) as UiV2DocumentTypeId[];

/** Tutti gli id accettati in salvataggio e generazione (i nuovi solo con UI v2). */
export const ALL_DOCUMENT_TYPE_IDS = [
  ...DOCUMENT_TYPE_IDS,
  ...UI_V2_DOCUMENT_TYPE_IDS,
] as [AnyDocumentTypeId, ...AnyDocumentTypeId[]];

/**
 * Tipo da cui prendere il template dello spazio. Le fatture di UI v2 usano
 * quello della fattura (dal template servono solo logo, mittente e banca).
 */
export function templateDocumentTypeOf(id: AnyDocumentTypeId): DocumentTypeId {
  return id === "FATTURA_ACCONTO" || id === "FATTURA_FINALE" ? "FATTURA" : id;
}

export function isUiV2DocumentType(id: string | null | undefined): id is UiV2DocumentTypeId {
  return (UI_V2_DOCUMENT_TYPE_IDS as readonly string[]).includes(id ?? "");
}

/**
 * Tipi da mostrare negli elenchi (creazione, revisione, menù «Genera»).
 * - UI v2 spenta: esattamente `DOCUMENT_TYPES`, come oggi.
 * - UI v2 accesa: in più fattura d'acconto e fattura finale.
 * - `letterhead: true` (finestra della carta intestata): i tipi nuovi non
 *   usano la carta intestata pdfme, quindi non compaiono.
 */
export function getVisibleDocumentTypes(options: {
  uiV2: boolean;
  letterhead?: boolean;
}): DocumentTypeConfig[] {
  if (!options.uiV2 || options.letterhead) return DOCUMENT_TYPES;
  return [...DOCUMENT_TYPES, ...UI_V2_DOCUMENT_TYPES];
}

export function getDocumentTypeConfig(
  id: string,
): DocumentTypeConfig | undefined {
  return (
    DOCUMENT_TYPES.find((t) => t.id === id) ??
    UI_V2_DOCUMENT_TYPES.find((t) => t.id === id)
  );
}

export function isCommercialType(id: string): boolean {
  return getDocumentTypeConfig(id)?.category === "commercial";
}

export function isLetterType(id: string): boolean {
  return getDocumentTypeConfig(id)?.category === "letter";
}

export function getDocumentTypeLabel(id: string): string {
  return getDocumentTypeConfig(id)?.label ?? id;
}

export function getDocumentDestinatarioLabel(id: string): string {
  return getDocumentTypeConfig(id)?.destinatarioLabel ?? "Destinatario:";
}
