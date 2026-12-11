/**
 * Linea di avanzamento della scheda progetto (UI v2, Pacchetto 4).
 *
 * Otto passi uguali per tutti gli spazi. Le fonti sono solo i dati esistenti:
 * posizione della card e flag delle Kanban, `column_type`, azioni
 * `move_task_kanban`, date della card, tabella `documenti` e, quando esisterà,
 * `documenti_incassi`. Quando un dato non
 * esiste il passo resta "non registrato": niente deduzioni.
 */
import { formatAmount, formatDateCH, toDayKey } from "@/lib/ui-v2/format";
import { statoAcconti } from "@/lib/documenti/incassi";

export type ProgressStepId =
  | "offerta"
  | "conferma"
  | "acconto"
  | "avor"
  | "produzione"
  | "posa"
  | "collaudo"
  | "fattura";

export type ProgressStatus = "done" | "current" | "todo" | "unrecorded";

export type ProgressStep = {
  id: ProgressStepId;
  label: string;
  status: ProgressStatus;
  /** Data o testo breve sotto il nome del passo. */
  detail: string;
};

export const PROGRESS_STEP_LABELS: Record<ProgressStepId, string> = {
  offerta: "Offerta",
  conferma: "Conferma d'ordine",
  acconto: "Acconto",
  avor: "AVOR",
  produzione: "Produzione / Ordinazione",
  posa: "Posa",
  collaudo: "Collaudo",
  fattura: "Fattura finale",
};

export const PROGRESS_STATUS_LABEL: Record<ProgressStatus, string> = {
  done: "Fatto",
  current: "In corso",
  todo: "Da fare",
  unrecorded: "Non registrato",
};

export type ProgressColumn = {
  id?: number | string | null;
  title?: string | null;
  identifier?: string | null;
  column_type?: string | null;
};

export type ProgressKanban = {
  id?: number | string | null;
  title?: string | null;
  is_offer_kanban?: boolean | null;
  is_work_kanban?: boolean | null;
  is_production_kanban?: boolean | null;
  is_invoicing_kanban?: boolean | null;
  columns?: ProgressColumn[] | null;
};

export type ProgressTask = {
  kanbanId?: number | string | null;
  kanbanColumnId?: number | string | null;
  offer_send_date?: string | null;
  termine_produzione?: string | null;
  produzione_data_fine?: string | null;
  posa_data_inizio?: string | null;
  posa_data_fine?: string | null;
  data_fatturazione?: string | null;
};

export type ProgressAction = {
  type?: string | null;
  createdAt?: string | null;
  data?: Record<string, unknown> | null;
};

export type ProgressDocument = {
  id?: string | number | null;
  tipo_documento?: string | null;
  /** `documenti.status`: draft, final, cancelled. */
  status?: string | null;
  created_at?: string | null;
  /** `documenti.totale_chf` (IVA inclusa): serve a dire se l'acconto è pagato. */
  totale_chf?: number | string | null;
};

/**
 * Incasso registrato su un documento (proposta `documenti_incassi`,
 * docs/ui-v2/DB-LOTTO2.md §4). La tabella non è ancora applicata: finché
 * non c'è, nessuno passa incassi e l'Acconto si ferma a "in corso".
 */
export type ProgressPayment = {
  documento_id?: string | number | null;
  data_incasso?: string | null;
  /** CHF IVA inclusa. */
  importo?: number | string | null;
};

/** Tipo di documento della fattura d'acconto (in `UI_V2_DOCUMENT_TYPES`, solo con UI v2). */
export const ACCONTO_DOCUMENT_TYPE = "FATTURA_ACCONTO";

export type ProgressInput = {
  task: ProgressTask;
  kanbans: ProgressKanban[];
  actions?: ProgressAction[];
  documents?: ProgressDocument[];
  payments?: ProgressPayment[];
  today?: Date;
};

/** Fase del flusso secondo i flag della Kanban e il tipo della colonna. */
type Stage = "offer" | "work" | "production" | "invoicing" | null;

const STAGE_ORDER: Record<Exclude<Stage, null>, number> = {
  offer: 0,
  work: 1,
  production: 2,
  invoicing: 3,
};

function kanbanStage(kanban: ProgressKanban | undefined): Stage {
  if (!kanban) return null;
  if (kanban.is_invoicing_kanban) return "invoicing";
  if (kanban.is_production_kanban) return "production";
  if (kanban.is_work_kanban) return "work";
  if (kanban.is_offer_kanban) return "offer";
  return null;
}

/** Fase effettiva: le colonne di passaggio (won, production, invoicing) spostano avanti. */
function effectiveStage(stage: Stage, columnType: string | null | undefined): number | null {
  if (stage === null) return null;
  const base = STAGE_ORDER[stage];
  if (stage === "offer" && columnType === "won") return 1;
  if (stage === "work" && columnType === "production") return 2;
  if (stage === "production" && columnType === "invoicing") return 3;
  return base;
}

function dateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = value.split("T")[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

function fmt(value: string | null | undefined): string {
  return value ? (formatDateCH(value) ?? "") : "";
}

function earliestDocument(
  documents: ProgressDocument[],
  type: string,
): ProgressDocument | undefined {
  return documents
    .filter((d) => d.tipo_documento === type)
    .sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")))[0];
}

/** Documenti del tipo indicato, esclusi gli annullati, dal più vecchio. */
function liveDocuments(documents: ProgressDocument[], type: string): ProgressDocument[] {
  return documents
    .filter((d) => d.tipo_documento === type && d.status !== "cancelled")
    .sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")));
}

/** Prima volta che la card è entrata in una Kanban della fase indicata. */
function firstEntryInto(
  actions: ProgressAction[],
  kanbans: ProgressKanban[],
  stage: Exclude<Stage, null>,
): string | null {
  const ids = new Set(
    kanbans.filter((k) => kanbanStage(k) === stage).map((k) => String(k.id)),
  );
  const dates = actions
    .filter(
      (a) =>
        a.type === "move_task_kanban" &&
        a.data?.toKanban != null &&
        ids.has(String(a.data.toKanban)),
    )
    .map((a) => dateOnly(a.createdAt))
    .filter((d): d is string => Boolean(d))
    .sort();
  return dates[0] ?? null;
}

function dayRange(start: string | null, end: string | null): string {
  if (start && end && start !== end) {
    return `${fmt(start)} – ${fmt(end)}`;
  }
  return fmt(start ?? end);
}

export function computeProjectProgress(input: ProgressInput): ProgressStep[] {
  const { task, kanbans } = input;
  const actions = input.actions ?? [];
  const documents = input.documents ?? [];
  const todayKey = toDayKey(input.today ?? new Date()) ?? "";

  const kanban = kanbans.find((k) => String(k.id) === String(task.kanbanId));
  const column = kanban?.columns?.find(
    (c) => String(c.id) === String(task.kanbanColumnId),
  );
  const stage = effectiveStage(kanbanStage(kanban), column?.column_type);
  const columnTitle = column?.title?.trim() || "";

  const step = (id: ProgressStepId, status: ProgressStatus, detail: string): ProgressStep => ({
    id,
    label: PROGRESS_STEP_LABELS[id],
    status,
    detail: detail || PROGRESS_STATUS_LABEL[status],
  });

  // 1. Offerta
  const offerSent = dateOnly(task.offer_send_date);
  const offerDoc = earliestDocument(documents, "OFFERTA");
  let offerta: ProgressStep;
  if (kanbanStage(kanban) === "offer" && column?.column_type === "lost") {
    offerta = step("offerta", "done", "Persa");
  } else if (offerSent) {
    offerta = step("offerta", "done", `Inviata ${fmt(offerSent)}`);
  } else if (stage !== null && stage > 0) {
    offerta = step(
      "offerta",
      "done",
      offerDoc?.created_at ? fmt(offerDoc.created_at) : "",
    );
  } else if (offerDoc?.created_at) {
    offerta = step("offerta", "current", `Documento ${fmt(offerDoc.created_at)}`);
  } else if (stage === 0) {
    offerta = step("offerta", "current", columnTitle);
  } else {
    offerta = step("offerta", "todo", "");
  }

  // 2. Conferma d'ordine: documento CONFERMA collegato alla card.
  //    Fatto solo in stato final; in bozza è in corso; gli annullati non contano.
  const confermaDocs = liveDocuments(documents, "CONFERMA");
  const confermaFinal = confermaDocs.find((d) => d.status === "final");
  let conferma: ProgressStep;
  if (confermaFinal) {
    conferma = step("conferma", "done", fmt(confermaFinal.created_at));
  } else if (confermaDocs.length > 0) {
    const draftDate = fmt(confermaDocs[0].created_at);
    conferma = step("conferma", "current", draftDate ? `Bozza ${draftDate}` : "Bozza");
  } else {
    conferma = step("conferma", "unrecorded", "");
  }

  // 3. Acconto: fatture d'acconto collegate alla card (FATTURA_ACCONTO).
  //    Fatto quando tutte quelle emesse (final) sono pagate per intero
  //    (incassi ≥ totale, tolleranza 0.05 CHF); con un pagamento parziale in
  //    corso con «Incassato 1'000.00 di 5'983.34»; senza fattura non registrato.
  const accontoDocs = liveDocuments(documents, ACCONTO_DOCUMENT_TYPE);
  const emesse = accontoDocs.filter((d) => d.status === "final");
  const incassiAcconto = statoAcconti(emesse, input.payments ?? []);
  let acconto: ProgressStep;
  if (accontoDocs.length === 0) {
    acconto = step("acconto", "unrecorded", "");
  } else if (incassiAcconto.stato === "pagato") {
    acconto = step("acconto", "done", `Incassato ${fmt(incassiAcconto.dataSaldo)}`);
  } else if (incassiAcconto.stato === "parziale") {
    acconto = step(
      "acconto",
      "current",
      `Incassato ${formatAmount(incassiAcconto.incassato)} di ${formatAmount(incassiAcconto.totale)}`,
    );
  } else {
    const issued = fmt(accontoDocs[0].created_at);
    acconto = step("acconto", "current", issued ? `Emessa ${issued}` : "");
  }

  // 4. AVOR
  const avorEntry = firstEntryInto(actions, kanbans, "work");
  let avor: ProgressStep;
  if (stage === 1 && kanbanStage(kanban) === "work") {
    avor = step("avor", "current", [columnTitle, avorEntry ? `dal ${fmt(avorEntry)}` : ""].filter(Boolean).join(" · "));
  } else if (stage !== null && stage > 1) {
    avor = step("avor", "done", avorEntry ? `dal ${fmt(avorEntry)}` : "");
  } else {
    avor = step("avor", "todo", "");
  }

  // 5. Produzione / Ordinazione
  const productionDue = dateOnly(task.termine_produzione) ?? dateOnly(task.produzione_data_fine);
  const dueText = productionDue ? `entro ${fmt(productionDue)}` : "";
  let produzione: ProgressStep;
  if (stage === 2) {
    const inProductionKanban = kanbanStage(kanban) === "production";
    produzione = step(
      "produzione",
      "current",
      [inProductionKanban ? columnTitle : "", dueText].filter(Boolean).join(" · "),
    );
  } else if (stage !== null && stage > 2) {
    produzione = step("produzione", "done", productionDue ? fmt(productionDue) : "");
  } else {
    produzione = step("produzione", "todo", dueText);
  }

  // 6. Posa: solo dalle date della card.
  const posaStart = dateOnly(task.posa_data_inizio);
  const posaEnd = dateOnly(task.posa_data_fine) ?? posaStart;
  let posa: ProgressStep;
  if (!posaStart && !posaEnd) {
    posa = step("posa", "todo", "Da pianificare");
  } else if (posaEnd && posaEnd < todayKey) {
    posa = step("posa", "done", dayRange(posaStart, posaEnd));
  } else if (posaStart && posaStart <= todayKey) {
    posa = step("posa", "current", dayRange(posaStart, posaEnd));
  } else {
    posa = step("posa", "todo", dayRange(posaStart, posaEnd));
  }

  // 7. Collaudo: nessun dato nel modello di oggi.
  const collaudo = step("collaudo", "unrecorded", "");

  // 8. Fattura finale
  const invoiceDate = dateOnly(task.data_fatturazione);
  const invoiceDoc = earliestDocument(documents, "FATTURA");
  let fattura: ProgressStep;
  if (invoiceDoc) {
    fattura = step("fattura", "done", fmt(invoiceDoc.created_at));
  } else if (invoiceDate && invoiceDate <= todayKey) {
    fattura = step("fattura", "done", fmt(invoiceDate));
  } else if (stage === 3) {
    fattura = step(
      "fattura",
      "current",
      [kanbanStage(kanban) === "invoicing" ? columnTitle : "", invoiceDate ? `prevista ${fmt(invoiceDate)}` : ""]
        .filter(Boolean)
        .join(" · "),
    );
  } else if (invoiceDate) {
    fattura = step("fattura", "todo", `Prevista ${fmt(invoiceDate)}`);
  } else {
    fattura = step("fattura", "todo", "Da emettere");
  }

  return [offerta, conferma, acconto, avor, produzione, posa, collaudo, fattura];
}
