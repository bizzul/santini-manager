/**
 * Elenco Documenti v2 (mockup `24-documenti-lista.html`): regole pure,
 * senza React né database. Gruppi per tipo, stato, periodo e righe pronte
 * per la tabella.
 */
import { getDocumentTypeLabel, isCommercialType } from "@/lib/documenti/document-types";
import { formatAmount, formatDateCH, toDayKey } from "@/lib/ui-v2/format";

export type DocumentGroupV2 = "offerte" | "conferme" | "fatture" | "lettere";

export const DOCUMENT_GROUP_LABEL: Record<DocumentGroupV2, string> = {
  offerte: "Offerte",
  conferme: "Conferme",
  fatture: "Fatture",
  lettere: "Lettere",
};

export const DOCUMENT_GROUP_ORDER: DocumentGroupV2[] = ["offerte", "conferme", "fatture", "lettere"];

const GROUP_BY_TYPE: Record<string, DocumentGroupV2> = {
  OFFERTA: "offerte",
  PREVENTIVO: "offerte",
  CONFERMA: "conferme",
  FATTURA: "fatture",
  FATTURA_ACCONTO: "fatture",
  FATTURA_FINALE: "fatture",
  LETTERA_UFFICIALE: "lettere",
  RISPOSTA_COMUNICAZIONE: "lettere",
  SOLLECITO_PAGAMENTO: "lettere",
  COMUNICAZIONE_GENERICA: "lettere",
};

/** Gruppo del filtro rapido; un tipo sconosciuto va fra le lettere. */
export function documentGroupOf(tipo: string): DocumentGroupV2 {
  return GROUP_BY_TYPE[tipo] ?? "lettere";
}

export type DocumentStatusV2 = "draft" | "final" | "cancelled";

/** Stati della colonna `documenti.status` (vincolo `documenti_status_check`). */
export const DOCUMENT_STATUS_LABEL: Record<DocumentStatusV2, string> = {
  draft: "Bozza",
  final: "Definitivo",
  cancelled: "Annullato",
};

export function documentStatusOf(status: string | null | undefined): DocumentStatusV2 {
  return status === "draft" || status === "cancelled" ? status : "final";
}

export function documentStatusTone(status: DocumentStatusV2): "waiting" | "done" | "neutral" {
  if (status === "draft") return "waiting";
  if (status === "final") return "done";
  return "neutral";
}

export type DocumentPeriodV2 = "month" | "year" | "older";

/** Periodo esclusivo (i conteggi dei filtri si sommano al totale). */
export function documentPeriodOf(createdAt: string | null | undefined, today: Date = new Date()): DocumentPeriodV2 {
  const day = toDayKey(createdAt ?? null);
  const now = toDayKey(today)!;
  if (!day) return "older";
  if (day.slice(0, 7) === now.slice(0, 7)) return "month";
  if (day.slice(0, 4) === now.slice(0, 4)) return "year";
  return "older";
}

export function documentPeriodLabels(today: Date = new Date()): Record<DocumentPeriodV2, string> {
  const year = Number(toDayKey(today)!.slice(0, 4));
  return {
    month: "Questo mese",
    year: `Altri mesi del ${year}`,
    older: `${year - 1} e prima`,
  };
}

/** Progetto collegato (card), letto a parte: codice e «Kanban · Colonna». */
export type DocumentProjectV2 = { id: number; code: string | null; statusText: string | null };

export type DocumentListSource = {
  id: string;
  tipo_documento: string;
  numero: string | null;
  oggetto: string | null;
  status: string;
  task_id?: number | null;
  totale_chf: number | null;
  created_at: string;
  destinatario: { ragioneSociale?: string | null } | null;
};

export type DocumentRowV2<T extends DocumentListSource = DocumentListSource> = {
  doc: T;
  typeLabel: string;
  group: DocumentGroupV2;
  numberText: string;
  dateText: string;
  clientName: string;
  objectText: string;
  project: DocumentProjectV2 | null;
  totalText: string | null;
  /** Testo al posto del totale: «Da quotare» (commerciale senza totale) o «Nessun importo». */
  totalMissing: string | null;
  status: DocumentStatusV2;
  statusLabel: string;
};

export function buildDocumentRows<T extends DocumentListSource>(
  docs: T[],
  projects: Record<number, DocumentProjectV2>,
): DocumentRowV2<T>[] {
  return docs.map((doc) => {
    const status = documentStatusOf(doc.status);
    const total = formatAmount(doc.totale_chf);
    const commercial = isCommercialType(doc.tipo_documento);
    return {
      doc,
      typeLabel: getDocumentTypeLabel(doc.tipo_documento),
      group: documentGroupOf(doc.tipo_documento),
      numberText: doc.numero?.trim() || "Senza numero",
      dateText: formatDateCH(doc.created_at) ?? "Data non indicata",
      clientName: doc.destinatario?.ragioneSociale?.trim() || "Destinatario non indicato",
      objectText: doc.oggetto?.trim() || "",
      project: doc.task_id != null ? (projects[doc.task_id] ?? { id: doc.task_id, code: null, statusText: null }) : null,
      totalText: commercial && total !== null ? total : null,
      totalMissing: commercial ? (total === null ? "Da quotare" : null) : "Nessun importo",
      status,
      statusLabel: DOCUMENT_STATUS_LABEL[status],
    };
  });
}

/** Testo su cui cerca la ricerca: tipo, numero, cliente, oggetto, progetto, data. */
export function documentSearchText(row: DocumentRowV2): string {
  return [
    row.typeLabel,
    row.doc.numero,
    row.clientName,
    row.objectText,
    row.project?.code,
    row.project?.statusText,
    row.dateText,
    row.statusLabel,
  ]
    .filter(Boolean)
    .join(" ");
}
