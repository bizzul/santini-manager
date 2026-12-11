import type { SupabaseClient } from "@supabase/supabase-js";
import { generateDocumentNumber } from "@/lib/documenti/generate-document-number";
import { prepareDocumentoForPersist } from "@/lib/documenti/document-persist-rows";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";

export interface SavedDocumentResult {
  id: string;
  numero: string;
  anno: number;
  taskId?: number | null;
  offerCode?: string | null;
  offerCreated?: boolean;
}

export async function saveDocumento(
  supabase: SupabaseClient,
  siteId: string,
  documento: DocumentoArricchito,
  options?: {
    sourceText?: string;
    taskId?: number | null;
    status?: "draft" | "final";
    documentoId?: string;
    /**
     * Totali da registrare al posto di quelli calcolati dalle righe. Solo per
     * la fattura finale di UI v2 (righe = supplementi, totale = saldo).
     */
    totaliOverride?: { totNetto: number; iva: number; totaleCHF: number };
    /**
     * Righe da registrare al posto di quelle calcolate dal documento. Solo per
     * le fatture v2 congelate (posizioni copiate dalla conferma + supplementi).
     */
    righeRowsOverride?: Record<string, unknown>[];
    /**
     * Fatture v2: dati congelati all'emissione (`documenti.fatturazione`).
     * Da passare solo se la colonna esiste (migration 20261211140000).
     */
    fatturazione?: unknown;
    /**
     * Conferma d'ordine v2: piano di pagamento (`documenti.piano_pagamento`).
     * Da passare solo se la colonna esiste (migration 20261211150000).
     */
    pianoPagamento?: unknown;
  },
): Promise<SavedDocumentResult> {
  const { typeConfig, isCommercial, righeConTotali, totali, destinatario, righeRows } =
    prepareDocumentoForPersist(documento, { totaliOverride: options?.totaliOverride });

  const status = options?.status ?? "final";
  let numero: string | null = null;
  let anno: number | null = null;

  if (options?.documentoId) {
    const { data: existing } = await supabase
      .from("documenti")
      .select("numero, anno")
      .eq("id", options.documentoId)
      .eq("site_id", siteId)
      .single();
    numero = existing?.numero ?? null;
    anno = existing?.anno ?? null;
    // Bozza che diventa definitiva (generatore v2): il numero si assegna ora.
    if (!numero && status === "final" && (typeConfig?.hasNumber ?? true)) {
      const generated = await generateDocumentNumber(siteId);
      numero = generated.numero;
      anno = generated.anno;
    }
  } else if (status === "final" && (typeConfig?.hasNumber ?? true)) {
    const generated = await generateDocumentNumber(siteId);
    numero = generated.numero;
    anno = generated.anno;
  }

  const payload = {
    site_id: siteId,
    task_id: options?.taskId ?? null,
    tipo_documento: documento.tipoDocumento,
    numero,
    anno,
    cliente_id: documento.destinatario.clienteId,
    destinatario,
    oggetto: documento.oggetto,
    corpo_testo: documento.corpoTesto ?? null,
    condizioni_pagamento: documento.condizioniPagamento ?? [],
    termine_fornitura: documento.termineFornitura ?? null,
    note: documento.note ?? null,
    tot_netto: totali?.totNetto ?? null,
    iva: totali?.iva ?? null,
    totale_chf: totali?.totaleCHF ?? null,
    source_text: options?.sourceText ?? null,
    allegati: documento.allegati ?? [],
    status,
    ...(options?.fatturazione !== undefined ? { fatturazione: options.fatturazione } : {}),
    ...(options?.pianoPagamento !== undefined ? { piano_pagamento: options.pianoPagamento } : {}),
  };

  // In aggiornamento senza taskId esplicito non si azzera il collegamento.
  if (options?.documentoId && options.taskId == null) {
    delete (payload as { task_id?: number | null }).task_id;
  }

  let savedRow: { id: string; numero: string | null; anno: number | null };

  if (options?.documentoId) {
    const { data: updated, error } = await supabase
      .from("documenti")
      .update(payload)
      .eq("id", options.documentoId)
      .eq("site_id", siteId)
      .select("id, numero, anno")
      .single();

    if (error || !updated) {
      throw new Error(error?.message ?? "Aggiornamento documento fallito");
    }

    savedRow = updated;
    await supabase
      .from("righe_documento")
      .delete()
      .eq("documento_id", updated.id);
  } else {
    const { data: inserted, error: docError } = await supabase
      .from("documenti")
      .insert(payload)
      .select("id, numero, anno")
      .single();

    if (docError || !inserted) {
      throw new Error(docError?.message ?? "Creazione documento fallita");
    }

    savedRow = inserted;
  }

  const righeDaRegistrare = options?.righeRowsOverride ?? righeRows;
  if (isCommercial && (options?.righeRowsOverride ? righeDaRegistrare.length > 0 : righeConTotali.length > 0)) {
    const OPTIONAL_RIGA_COLUMNS = [
      "immagine_url",
      "descrizione_estesa",
      "configurazione",
      "calcolo",
    ] as const;

    const righePayload = righeDaRegistrare.map((row) => ({
      documento_id: savedRow.id,
      site_id: siteId,
      ...row,
    }));

    let righeError: { message: string } | null = null;
    let attempt: Record<string, unknown>[] = righePayload;
    const droppedColumns = new Set<string>();

    for (let i = 0; i <= OPTIONAL_RIGA_COLUMNS.length; i += 1) {
      const { error } = await supabase
        .from("righe_documento")
        .insert(attempt);
      righeError = error;
      if (!error) break;

      const missing = OPTIONAL_RIGA_COLUMNS.find(
        (col) => error.message.includes(col) && !droppedColumns.has(col),
      );
      if (!missing) break;

      droppedColumns.add(missing);
      attempt = attempt.map((row) => {
        const next = { ...row };
        delete next[missing];
        return next;
      });
    }

    if (righeError) {
      if (!options?.documentoId) {
        await supabase.from("documenti").delete().eq("id", savedRow.id);
      }
      throw new Error(righeError.message);
    }
  }

  return {
    id: savedRow.id,
    numero: savedRow.numero ?? "",
    anno: savedRow.anno ?? new Date().getFullYear(),
  };
}

export async function updateDocumentPdfPaths(
  supabase: SupabaseClient,
  documentoId: string,
  siteId: string,
  pdfUrl: string,
  pdfStoragePath: string,
): Promise<void> {
  const { error } = await supabase
    .from("documenti")
    .update({ pdf_url: pdfUrl, pdf_storage_path: pdfStoragePath })
    .eq("id", documentoId)
    .eq("site_id", siteId);

  if (error) {
    throw new Error(error.message);
  }
}
