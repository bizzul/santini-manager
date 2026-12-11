import type { Template } from "@pdfme/common";
import type { DocumentTypeId } from "@/lib/documenti/document-types";
import {
  getDocumentDestinatarioLabel,
  getDocumentTypeLabel,
} from "@/lib/documenti/document-types";
import {
  DEFAULT_DOCUMENT_PAGE_FORMAT,
  type DocumentPageFormat,
} from "@/lib/documenti/page-format";
import type {
  ReferenceDocument,
  TemplateStructureMap,
} from "@/lib/documenti/template-structure-types";

export interface LetterheadBasePdf {
  url: string;
  storagePath: string;
  mimeType: string;
  pages?: number;
  width?: number;
  height?: number;
}

export interface MittenteTemplate {
  ragioneSociale: string;
  via: string;
  cap: string;
  citta: string;
  iva: string;
  /**
   * Facoltativi (lotto 2, impaginazione v2): testata e piede del PDF v2.
   * Chiavi esatte in `document_template_config.mittente`. Se mancano, la
   * riga non si stampa. Il renderer attuale non li usa.
   */
  telefono?: string;
  email?: string;
  sito?: string;
}

/** Testo facoltativo del template: stringa senza spazi ai lati, oppure assente. */
function optionalTemplateText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Solo le chiavi presenti: un template senza questi campi resta identico. */
export function optionalMittenteContacts(
  mittente: Partial<MittenteTemplate> | null | undefined,
): Pick<MittenteTemplate, "telefono" | "email" | "sito"> {
  const out: Pick<MittenteTemplate, "telefono" | "email" | "sito"> = {};
  const telefono = optionalTemplateText(mittente?.telefono);
  const email = optionalTemplateText(mittente?.email);
  const sito = optionalTemplateText(mittente?.sito);
  if (telefono) out.telefono = telefono;
  if (email) out.email = email;
  if (sito) out.sito = sito;
  return out;
}

/**
 * Testi dei documenti personalizzabili per spazio (lotto 2, impaginazione v2).
 * Chiave `testiDocumenti` in `document_template_config`, JSON facoltativo:
 * un testo assente o vuoto lascia il testo predefinito del renderer v2.
 * Il renderer attuale non li usa.
 */
export interface TestiDocumentoTipo {
  /** Testo d'apertura dopo l'appellativo. */
  apertura?: string;
  /** Titolo del riquadro di accettazione del cliente. */
  accettazione?: string;
  /** Frase sotto il titolo di accettazione. */
  notaAccettazione?: string;
  /** Solo offerta: validità, es. «30 giorni dalla data dell'offerta.». */
  validita?: string;
  /** Solo fatture: frase di chiusura sopra la polizza QR. */
  chiusura?: string;
}

export interface TestiDocumentiTemplate {
  /** Saluti sopra il nome della ditta (comuni a tutti i tipi). */
  saluti?: string;
  /** Nome di chi firma, sotto la ditta, es. «Paola Medici, ufficio tecnico». */
  firmatario?: string;
  OFFERTA?: TestiDocumentoTipo;
  CONFERMA?: TestiDocumentoTipo;
  FATTURA_ACCONTO?: TestiDocumentoTipo;
  FATTURA_FINALE?: TestiDocumentoTipo;
}

export const TESTI_DOCUMENTI_TIPI = ["OFFERTA", "CONFERMA", "FATTURA_ACCONTO", "FATTURA_FINALE"] as const;

function optionalTestiTipo(value: unknown): TestiDocumentoTipo | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const out: TestiDocumentoTipo = {};
  for (const key of ["apertura", "accettazione", "notaAccettazione", "validita", "chiusura"] as const) {
    const text = optionalTemplateText(v[key]);
    if (text) out[key] = text;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Solo i testi compilati; nessuna chiave se non ce n'è nessuno. */
export function optionalTestiDocumenti(
  value: unknown,
): { testiDocumenti?: TestiDocumentiTemplate } {
  if (!value || typeof value !== "object") return {};
  const v = value as Record<string, unknown>;
  const out: TestiDocumentiTemplate = {};
  const saluti = optionalTemplateText(v.saluti);
  if (saluti) out.saluti = saluti;
  const firmatario = optionalTemplateText(v.firmatario);
  if (firmatario) out.firmatario = firmatario;
  for (const tipo of TESTI_DOCUMENTI_TIPI) {
    const t = optionalTestiTipo(v[tipo]);
    if (t) out[tipo] = t;
  }
  return Object.keys(out).length ? { testiDocumenti: out } : {};
}

export interface BancaTemplate {
  nome: string;
  iban: string;
}

export interface ColoriTemplate {
  primario?: string;
  secondario?: string;
  testo?: string;
}

export type LetterheadLayoutPresetId = "santini" | "matris" | "lettera";

/** Overlay carta intestata per un singolo tipo documento. */
export interface DocumentTypeTemplateEntry {
  letterheadBasePdf?: LetterheadBasePdf | null;
  pdfmeTemplate?: Template | null;
  letterheadLayoutPreset?: LetterheadLayoutPresetId | null;
}

export interface DocumentTemplateConfig {
  mittente?: Partial<MittenteTemplate>;
  banca?: Partial<BancaTemplate>;
  logoUrl?: string | null;
  logoPath?: string | null;
  colori?: ColoriTemplate;
  condizioniDefault?: string[];
  termineFornituraDefault?: string | null;
  templateModelText?: string | null;
  referenceDocument?: ReferenceDocument | null;
  structureMap?: TemplateStructureMap | null;
  structureAnalyzedAt?: string | null;
  /** PDF sfondo carta intestata caricato dal cliente. */
  letterheadBasePdf?: LetterheadBasePdf | null;
  /** Template pdfme (schemas + basePdf) per overlay campi dinamici. */
  pdfmeTemplate?: Template | null;
  /** Preset layout campi (santini, matris, lettera) — legacy, usare templatesByType. */
  letterheadLayoutPreset?: LetterheadLayoutPresetId | null;
  /** Modello carta intestata per ogni tipo documento. */
  templatesByType?: Partial<Record<DocumentTypeId, DocumentTypeTemplateEntry>>;
  /** Testi personalizzati dell'impaginazione v2 (facoltativi). */
  testiDocumenti?: TestiDocumentiTemplate;
}

export interface DocumentTemplate {
  mittente: MittenteTemplate;
  banca: BancaTemplate;
  logoUrl: string | null;
  logoPath: string | null;
  colori: ColoriTemplate;
  condizioniDefault: string[];
  termineFornituraDefault: string | null;
  templateModelText: string | null;
  referenceDocument: ReferenceDocument | null;
  structureMap: TemplateStructureMap | null;
  structureAnalyzedAt: string | null;
  letterheadBasePdf: LetterheadBasePdf | null;
  pdfmeTemplate: Template | null;
  pageFormat: DocumentPageFormat;
  /** Presente solo se lo spazio ha compilato almeno un testo. */
  testiDocumenti?: TestiDocumentiTemplate;
}

/** Default neutro: nessun dato tenant hardcoded. */
export const DEFAULT_DOCUMENT_TEMPLATE: DocumentTemplate = {
  mittente: {
    ragioneSociale: "",
    via: "",
    cap: "",
    citta: "",
    iva: "",
  },
  banca: {
    nome: "",
    iban: "",
  },
  logoUrl: null,
  logoPath: null,
  templateModelText: null,
  referenceDocument: null,
  structureMap: null,
  structureAnalyzedAt: null,
  letterheadBasePdf: null,
  pdfmeTemplate: null,
  colori: {
    primario: "#1e3a5f",
    secondario: "#64748b",
    testo: "#0f172a",
  },
  condizioniDefault: [],
  termineFornituraDefault: null,
  pageFormat: DEFAULT_DOCUMENT_PAGE_FORMAT,
};

/** Seed opzionale per il sito Matris (configurazione per-tenant, non default globale). */
export const MATRIS_DOCUMENT_TEMPLATE_SEED: DocumentTemplateConfig = {
  mittente: {
    ragioneSociale: "Matris pro SA",
    via: "Via Parco 4",
    cap: "6500",
    citta: "Bellinzona",
    iva: "CHE-312.965.779",
  },
  banca: {
    nome: "Banca Raiffeisen Lugano",
    iban: "CH81 8080 8007 2268 3378 1",
  },
  condizioniDefault: ["- 50% all'ordine", "- saldo: 10 giorni netto"],
  termineFornituraDefault: "- 3-4 settimane dalla conferma d'ordine",
};

/** @deprecated Usare DEFAULT_DOCUMENT_TEMPLATE */
export const DEFAULT_MATRIS_TEMPLATE = DEFAULT_DOCUMENT_TEMPLATE;

export function getTipoDocumentoLabel(tipo: string): string {
  return getDocumentTypeLabel(tipo);
}

export function getDestinatarioLabel(tipo: string): string {
  return getDocumentDestinatarioLabel(tipo);
}

export function mergeDocumentTemplate(
  config: DocumentTemplateConfig | null | undefined,
  siteLogo?: string | null,
): DocumentTemplate {
  const base = DEFAULT_DOCUMENT_TEMPLATE;
  const cfg = config ?? {};

  return {
    mittente: {
      ragioneSociale:
        cfg.mittente?.ragioneSociale ?? base.mittente.ragioneSociale,
      via: cfg.mittente?.via ?? base.mittente.via,
      cap: cfg.mittente?.cap ?? base.mittente.cap,
      citta: cfg.mittente?.citta ?? base.mittente.citta,
      iva: cfg.mittente?.iva ?? base.mittente.iva,
      ...optionalMittenteContacts(cfg.mittente),
    },
    banca: {
      nome: cfg.banca?.nome ?? base.banca.nome,
      iban: cfg.banca?.iban ?? base.banca.iban,
    },
    logoUrl: cfg.logoUrl ?? siteLogo ?? base.logoUrl,
    logoPath: cfg.logoPath ?? base.logoPath,
    templateModelText: cfg.templateModelText ?? base.templateModelText,
    referenceDocument: cfg.referenceDocument ?? base.referenceDocument,
    structureMap: cfg.structureMap ?? base.structureMap,
    structureAnalyzedAt: cfg.structureAnalyzedAt ?? base.structureAnalyzedAt,
    letterheadBasePdf: cfg.letterheadBasePdf ?? base.letterheadBasePdf,
    pdfmeTemplate: cfg.pdfmeTemplate ?? base.pdfmeTemplate,
    colori: {
      primario: cfg.colori?.primario ?? base.colori.primario,
      secondario: cfg.colori?.secondario ?? base.colori.secondario,
      testo: cfg.colori?.testo ?? base.colori.testo,
    },
    condizioniDefault:
      cfg.condizioniDefault?.length
        ? cfg.condizioniDefault
        : base.condizioniDefault,
    termineFornituraDefault:
      cfg.termineFornituraDefault ?? base.termineFornituraDefault,
    pageFormat: DEFAULT_DOCUMENT_PAGE_FORMAT,
    ...optionalTestiDocumenti(cfg.testiDocumenti),
  };
}

export {
  getDocumentTemplateIssues,
  getDocumentTemplateMissingLabels,
  isDocumentTemplateConfigured,
} from "@/lib/documenti/resolve-site-document-template";
