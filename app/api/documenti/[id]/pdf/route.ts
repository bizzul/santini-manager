import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteContext, getSiteContextFromDomain } from "@/lib/site-context";
import { getSiteDocumentTemplateForType } from "@/lib/documenti/get-site-document-template";
import { savePdfToProjectDocuments } from "@/lib/documenti/save-pdf-to-project-documents";
import { updateDocumentPdfPaths } from "@/lib/documenti/save-document";
import { mapAiProviderError } from "@/lib/ai/map-ai-errors";
import { isFattureQrEnabledForSite } from "@/lib/fatture-qr/settings.server";
import type { AnyDocumentTypeId } from "@/lib/documenti/document-types";
import { renderDocumentPdf } from "@/lib/documenti/render-document-pdf.server";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { FatturaV2Error } from "@/lib/documenti/layout-v2/fatture";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const siteDomain = req.headers.get("x-site-domain");
    let siteId: string | null = null;

    if (siteDomain) {
      const context = await getSiteContextFromDomain(siteDomain);
      siteId = context.siteId;
    } else {
      const context = await getSiteContext(req);
      siteId = context.siteId;
    }

    if (!siteId) {
      return NextResponse.json({ error: "Site ID required" }, { status: 400 });
    }

    const serviceClient = createServiceClient();

    const { data: doc, error: docError } = await serviceClient
      .from("documenti")
      .select("*")
      .eq("id", id)
      .eq("site_id", siteId)
      .single();

    if (docError || !doc) {
      console.error("[DocumentiPDF] Documento non trovato:", {
        id,
        siteId,
        docError: docError?.message,
      });
      return NextResponse.json(
        {
          error: "Documento non trovato",
          message:
            "Il documento salvato non è leggibile per questo sito. Verifica i permessi o riprova il salvataggio.",
          errors: [
            `Documento ID: ${id}`,
            `Site ID: ${siteId}`,
            docError?.message
              ? `Dettaglio database: ${docError.message}`
              : "Nessun record trovato con questo ID nel sito corrente.",
          ],
        },
        { status: 404 },
      );
    }

    const { data: righe } = await serviceClient
      .from("righe_documento")
      .select("*")
      .eq("documento_id", id)
      .order("posizione", { ascending: true });

    const template = await getSiteDocumentTemplateForType(
      siteId,
      doc.tipo_documento as AnyDocumentTypeId,
    );

    // Salvataggio nello storage, percorsi del documento, copia nei documenti
    // del progetto e risposta: uguale per tutti i renderer.
    const storeAndRespond = async (
      bytes: Uint8Array,
      filename: string,
      qrBillStatus: "added" | "skipped" | "error" | null,
    ) => {
      const storagePath = `${siteId}/documenti/${id}/${filename}`;

      const { error: uploadError } = await serviceClient.storage
        .from("documents")
        .upload(storagePath, Buffer.from(bytes), {
          contentType: "application/pdf",
          upsert: true,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const {
        data: { publicUrl },
      } = serviceClient.storage.from("documents").getPublicUrl(storagePath);

      await updateDocumentPdfPaths(
        serviceClient,
        id,
        siteId,
        publicUrl,
        storagePath,
      );

      if (siteDomain) {
        revalidatePath(`/sites/${siteDomain}/documenti`);
      }

      if (doc.task_id) {
        try {
          await savePdfToProjectDocuments({
            supabase: serviceClient,
            siteId,
            taskId: doc.task_id,
            filename,
            pdfBytes: bytes,
          });
        } catch (projectError) {
          console.error(
            "[DocumentiPDF] Salvataggio PDF nei documenti di progetto fallito:",
            {
              documentoId: id,
              taskId: doc.task_id,
              error:
                projectError instanceof Error
                  ? projectError.message
                  : projectError,
            },
          );
        }
      }

      return new NextResponse(Buffer.from(bytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          ...(qrBillStatus ? { "X-Fdm-Qr-Bill": qrBillStatus } : {}),
        },
      });
    };

    // Disegno (stessa funzione dell'anteprima del generatore v2). Fattura v2
    // senza conferma definitiva: errore chiaro, nessun PDF.
    let rendered;
    try {
      rendered = await renderDocumentPdf({
        supabase: serviceClient,
        siteId,
        doc,
        righe: righe ?? [],
        template,
        isQrEnabled: () => isFattureQrEnabledForSite(serviceClient, siteId),
        uiV2: await getUiV2EnabledForSite(siteId),
      });
    } catch (error) {
      if (error instanceof FatturaV2Error) {
        return NextResponse.json(
          { error: error.message, message: error.message, errors: [error.message] },
          { status: 422 },
        );
      }
      throw error;
    }

    // ?anteprima=1: solo il PDF, nessuna scrittura (niente storage, niente
    // percorsi in `documenti`, niente copia nei documenti del progetto).
    if (req.nextUrl.searchParams.get("anteprima") === "1") {
      return new NextResponse(Buffer.from(rendered.bytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${rendered.filename}"`,
          "Cache-Control": "no-store",
          "X-Fdm-Anteprima": "1",
          ...(rendered.qrBillStatus ? { "X-Fdm-Qr-Bill": rendered.qrBillStatus } : {}),
        },
      });
    }

    return await storeAndRespond(rendered.bytes, rendered.filename, rendered.qrBillStatus);
  } catch (error) {
    console.error("PDF generation failed:", error);
    const mapped = mapAiProviderError(error);
    return NextResponse.json(
      {
        error: mapped.error ?? "Errore nella generazione del PDF",
        message: mapped.message,
      },
      { status: mapped.status ?? 500 },
    );
  }
}
