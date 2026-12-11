// Anteprima del generatore v2 (UI v2): disegna il PDF del documento in
// preparazione con lo stesso renderer della rotta PDF. Solo letture: nessun
// numero assegnato, nulla salvato nel database o nello storage.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteContext, getSiteContextFromDomain } from "@/lib/site-context";
import { DocumentoArricchitoSchema } from "@/validation/documenti/extracted-document";
import { getSiteDocumentTemplateForType } from "@/lib/documenti/get-site-document-template";
import { loadCategorie } from "@/lib/documenti/layout-v2/generate.server";
import { renderDocumentPdf } from "@/lib/documenti/render-document-pdf.server";
import { FatturaV2Error } from "@/lib/documenti/layout-v2/fatture";
import { prepareFatturaV2Save, type FatturaV2SaveOptions } from "@/lib/documenti/layout-v2/fatture-save.server";
import { PianoPagamentoError, preparaPianoConferma } from "@/lib/documenti/piano-pagamento";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { isUiV2DocumentType } from "@/lib/documenti/document-types";
import { prepareDocumentoForPersist } from "@/lib/documenti/document-persist-rows";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";

const AnteprimaRequestSchema = z.object({
  documento: DocumentoArricchitoSchema,
  taskId: z.number().int().nullable().optional(),
  documentoId: z.string().nullable().optional(),
});

const json = (status: number, message: string) =>
  NextResponse.json({ error: message, message, errors: [message] }, { status });

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return json(401, "Accesso richiesto.");

    const siteDomain = req.headers.get("x-site-domain");
    const { siteId } = siteDomain ? await getSiteContextFromDomain(siteDomain) : await getSiteContext(req);
    if (!siteId) return json(400, "Spazio non indicato.");
    if (!(await getUiV2EnabledForSite(siteId))) return json(403, "Anteprima non disponibile in questo spazio.");

    const parsed = AnteprimaRequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json(400, "Anteprima non disponibile: dati del documento incompleti.");
    const { taskId = null, documentoId = null } = parsed.data;
    let documento: DocumentoArricchito = parsed.data.documento;

    const serviceClient = createServiceClient();
    const template = await getSiteDocumentTemplateForType(siteId, documento.tipoDocumento);
    const createdAt = new Date().toISOString();

    // Conferma con piano di pagamento: stesse regole del salvataggio.
    if (documento.tipoDocumento === "CONFERMA" && documento.pianoPagamento != null) {
      try {
        const netto = prepareDocumentoForPersist(documento).totali?.totNetto ?? null;
        documento = preparaPianoConferma(documento, netto).documento;
      } catch (error) {
        if (error instanceof PianoPagamentoError) return json(422, error.message);
        throw error;
      }
    }

    // Fatture di UI v2: stesse regole del salvataggio, fattura congelata in
    // memoria (posizioni della conferma copiate; nulla si scrive).
    let fattura: FatturaV2SaveOptions = { documento };
    if (isUiV2DocumentType(documento.tipoDocumento)) {
      fattura = await prepareFatturaV2Save({
        supabase: serviceClient,
        siteId,
        documento: { ...documento, tipoDocumento: documento.tipoDocumento },
        taskId,
        documentoId,
        congela: true,
      });
      documento = fattura.documento;
    }

    const prepared = prepareDocumentoForPersist(documento, { totaliOverride: fattura.totaliOverride });
    const { totali, destinatario } = prepared;
    const righeRows = (fattura.righeRowsOverride ?? prepared.righeRows) as typeof prepared.righeRows;
    const docRow = {
      id: documentoId,
      tipo_documento: documento.tipoDocumento,
      numero: null,
      created_at: createdAt,
      oggetto: documento.oggetto,
      corpo_testo: documento.corpoTesto ?? null,
      allegati: documento.allegati ?? [],
      destinatario,
      condizioni_pagamento: documento.condizioniPagamento ?? [],
      termine_fornitura: documento.termineFornitura ?? null,
      note: documento.note ?? null,
      tot_netto: totali?.totNetto ?? null,
      iva: totali?.iva ?? null,
      totale_chf: totali?.totaleCHF ?? null,
      task_id: taskId,
      fatturazione: fattura.fatturazione ?? null,
      // Nuova offerta: la card nasce al salvataggio; intanto l'indirizzo dei
      // lavori scritto nel generatore si stampa come quello della card.
      indirizzo_lavori: taskId == null ? (documento.indirizzoLavori?.trim() || null) : null,
      cliente_id: documento.destinatario.clienteId,
    };

    // Stessa funzione della rotta PDF; senza numero la polizza QR non si
    // disegna (compare nel PDF salvato).
    const { bytes, renderer } = await renderDocumentPdf({
      supabase: serviceClient,
      siteId,
      doc: docRow,
      righe: righeRows,
      template,
      isQrEnabled: async () => false,
      uiV2: true,
    });

    // Capitoli delle posizioni (categoria del prodotto), per raggrupparle nel
    // generatore come nel PDF.
    const capitoli = Object.fromEntries(await loadCategorie(serviceClient, siteId, righeRows).catch(() => new Map()));

    return NextResponse.json(
      { pdf: Buffer.from(bytes).toString("base64"), renderer, capitoli },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof FatturaV2Error) return json(422, error.message);
    console.error("[Documenti anteprima] errore:", error);
    return json(500, "Anteprima non disponibile in questo momento.");
  }
}
