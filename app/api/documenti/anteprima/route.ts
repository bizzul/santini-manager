// Anteprima del generatore v2 (UI v2): disegna il PDF del documento in
// preparazione con lo stesso renderer della rotta PDF. Solo letture: nessun
// numero assegnato, nulla salvato nel database o nello storage.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteContext, getSiteContextFromDomain } from "@/lib/site-context";
import { DocumentoArricchitoSchema } from "@/validation/documenti/extracted-document";
import { getSiteDocumentTemplateForType } from "@/lib/documenti/get-site-document-template";
import { generateDocumentPdfBytes } from "@/lib/documenti/generate-document-pdf";
import { generatePdfmeDocumentBytes } from "@/lib/documenti/generate-pdfme-pdf";
import { hasPdfmeOverlay } from "@/lib/documenti/default-pdfme-template";
import { chooseDocumentRenderer } from "@/lib/documenti/layout-v2/choose-renderer";
import { isLayoutV2DocType } from "@/lib/documenti/layout-v2/build-input";
import { generateLayoutV2DocumentBytes, loadCategorie } from "@/lib/documenti/layout-v2/generate.server";
import { generateFatturaV2DocumentBytes } from "@/lib/documenti/layout-v2/generate-fattura.server";
import { FatturaV2Error, prepareFatturaV2ForSave } from "@/lib/documenti/layout-v2/fatture";
import { loadDocumentiCard } from "@/lib/documenti/layout-v2/fatture.server";
import { getDocumentiLayoutV2EnabledForSite } from "@/lib/documenti-layout-settings.server";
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

    // Fatture di UI v2: stesse regole del salvataggio (conferma della card).
    let totaliOverride: { totNetto: number; iva: number; totaleCHF: number } | undefined;
    if (isUiV2DocumentType(documento.tipoDocumento)) {
      const prepared = prepareFatturaV2ForSave({
        tipo: documento.tipoDocumento,
        taskId,
        righe: documento.righe,
        documentiCard: await loadDocumentiCard(serviceClient, siteId, taskId),
        documentoId,
      });
      if (prepared.tipo === "FATTURA_ACCONTO") documento = { ...documento, righe: prepared.righe };
      else totaliOverride = prepared.totali;
    }

    const { righeConTotali, totali, destinatario, righeRows } = prepareDocumentoForPersist(documento, {
      totaliOverride,
    });
    const docRow = {
      id: documentoId,
      tipo_documento: documento.tipoDocumento,
      numero: null,
      created_at: createdAt,
      oggetto: documento.oggetto,
      destinatario,
      condizioni_pagamento: documento.condizioniPagamento ?? [],
      termine_fornitura: documento.termineFornitura ?? null,
      note: documento.note ?? null,
      tot_netto: totali?.totNetto ?? null,
      iva: totali?.iva ?? null,
      totale_chf: totali?.totaleCHF ?? null,
      task_id: taskId,
      cliente_id: documento.destinatario.clienteId,
    };

    const renderer = chooseDocumentRenderer({
      layoutV2Enabled: isLayoutV2DocType(documento.tipoDocumento)
        ? await getDocumentiLayoutV2EnabledForSite(siteId)
        : false,
      tipoDocumento: documento.tipoDocumento,
      hasPdfmeOverlay: hasPdfmeOverlay(template),
    });

    let bytes: Uint8Array;
    if (renderer === "v2-fattura" && isUiV2DocumentType(documento.tipoDocumento)) {
      // Senza numero la polizza QR non si disegna: compare nel PDF salvato.
      ({ bytes } = await generateFatturaV2DocumentBytes({
        supabase: serviceClient,
        siteId,
        doc: { ...docRow, tipo_documento: documento.tipoDocumento },
        righe: righeRows,
        template,
        qrEnabled: false,
      }));
    } else if (renderer === "v2" && isLayoutV2DocType(documento.tipoDocumento)) {
      ({ bytes } = await generateLayoutV2DocumentBytes({
        supabase: serviceClient,
        siteId,
        doc: { ...docRow, tipo_documento: documento.tipoDocumento },
        righe: righeRows,
        template,
      }));
    } else {
      const documentoPdf: DocumentoArricchito = {
        ...documento,
        righe: righeConTotali,
        totali,
        destinatario: { ...documento.destinatario, ...destinatario },
      };
      ({ bytes } =
        renderer === "pdfme"
          ? await generatePdfmeDocumentBytes({ documento: documentoPdf, template, numero: null, createdAt })
          : await generateDocumentPdfBytes({
              documento: documentoPdf,
              righe: righeRows.length ? righeRows : undefined,
              template,
              numero: null,
              createdAt,
            }));
    }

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
