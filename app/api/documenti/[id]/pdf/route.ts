import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteContext, getSiteContextFromDomain } from "@/lib/site-context";
import { getSiteDocumentTemplateForType } from "@/lib/documenti/get-site-document-template";
import { generateDocumentPdfBytes } from "@/lib/documenti/generate-document-pdf";
import { generatePdfmeDocumentBytes } from "@/lib/documenti/generate-pdfme-pdf";
import { hasPdfmeOverlay } from "@/lib/documenti/default-pdfme-template";
import { savePdfToProjectDocuments } from "@/lib/documenti/save-pdf-to-project-documents";
import { updateDocumentPdfPaths } from "@/lib/documenti/save-document";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";
import { mapAiProviderError } from "@/lib/ai/map-ai-errors";
import { isFattureQrEnabledForSite } from "@/lib/fatture-qr/settings.server";
import { buildQrBillDataFromDocument } from "@/lib/fatture-qr/build-from-document";
import { appendQrBillPage } from "@/lib/fatture-qr/draw-qr-bill";
import { chooseDocumentRenderer } from "@/lib/documenti/layout-v2/choose-renderer";
import { isLayoutV2DocType } from "@/lib/documenti/layout-v2/build-input";
import { generateLayoutV2DocumentBytes } from "@/lib/documenti/layout-v2/generate.server";
import { getDocumentiLayoutV2EnabledForSite } from "@/lib/documenti-layout-settings.server";
import { isUiV2DocumentType, type AnyDocumentTypeId } from "@/lib/documenti/document-types";
import { generateFatturaV2DocumentBytes } from "@/lib/documenti/layout-v2/generate-fattura.server";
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

    const documento: DocumentoArricchito = {
      tipoDocumento: doc.tipo_documento,
      destinatario: {
        ...(doc.destinatario as DocumentoArricchito["destinatario"]),
        clienteId: doc.cliente_id,
        isNuovo: false,
      },
      oggetto: doc.oggetto ?? "",
      corpoTesto: doc.corpo_testo,
      righe: (righe ?? []).map((r) => ({
        descrizione: r.descrizione,
        descrizioneEstesa: r.descrizione_estesa ?? null,
        misure: r.misure,
        unita: r.unita,
        quantita: Number(r.quantita),
        prezzoUnitario: Number(r.prezzo_unitario),
        sconto: r.sconto != null ? Number(r.sconto) : null,
        isTrasporto: r.is_trasporto,
        articoloId: r.articolo_id,
        isNuovo: false,
        art: r.art,
        totaleRiga: r.totale_riga != null ? Number(r.totale_riga) : undefined,
        immagineUrl: r.immagine_url ?? null,
      })),
      condizioniPagamento: doc.condizioni_pagamento ?? [],
      termineFornitura: doc.termine_fornitura,
      note: doc.note,
      totali:
        doc.tot_netto != null
          ? {
              totNetto: Number(doc.tot_netto),
              iva: Number(doc.iva),
              totaleCHF: Number(doc.totale_chf),
            }
          : undefined,
      allegati: doc.allegati ?? [],
    };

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

    // Impaginazione v2 solo con il flag documenti_layout_v2_enabled e per i
    // tipi che la prevedono; altrimenti la scelta di oggi, invariata.
    const renderer = chooseDocumentRenderer({
      layoutV2Enabled: isLayoutV2DocType(doc.tipo_documento)
        ? await getDocumentiLayoutV2EnabledForSite(siteId)
        : false,
      tipoDocumento: doc.tipo_documento,
      hasPdfmeOverlay: hasPdfmeOverlay(template),
    });

    // Fatture di UI v2: righe dalla conferma d'ordine, polizza QR nella
    // pagina dei pagamenti. Senza conferma definitiva: errore, nessun PDF.
    if (renderer === "v2-fattura" && isUiV2DocumentType(doc.tipo_documento)) {
      try {
        const fattura = await generateFatturaV2DocumentBytes({
          supabase: serviceClient,
          siteId,
          doc: { ...doc, tipo_documento: doc.tipo_documento },
          righe: righe ?? [],
          template,
          qrEnabled: await isFattureQrEnabledForSite(serviceClient, siteId),
        });
        return await storeAndRespond(fattura.bytes, fattura.filename, fattura.qrBillStatus);
      } catch (error) {
        if (error instanceof FatturaV2Error) {
          return NextResponse.json(
            { error: error.message, message: error.message, errors: [error.message] },
            { status: 422 },
          );
        }
        throw error;
      }
    }

    const { bytes: documentBytes, filename } =
      renderer === "v2" && isLayoutV2DocType(doc.tipo_documento)
        ? await generateLayoutV2DocumentBytes({
            supabase: serviceClient,
            siteId,
            doc: { ...doc, tipo_documento: doc.tipo_documento },
            righe: righe ?? [],
            template,
          })
        : renderer === "pdfme"
          ? await generatePdfmeDocumentBytes({
              documento,
              template,
              numero: doc.numero,
              createdAt: doc.created_at,
            })
          : await generateDocumentPdfBytes({
              documento,
              righe: righe ?? undefined,
              template,
              numero: doc.numero,
              createdAt: doc.created_at,
            });

    // QR-fattura: solo tipo FATTURA, solo se lo spazio ha il flag attivo.
    // Qualsiasi problema lascia uscire la fattura senza sezione pagamento.
    let bytes = documentBytes;
    let qrBillStatus: "added" | "skipped" | "error" | null = null;

    if (
      doc.tipo_documento === "FATTURA" &&
      (await isFattureQrEnabledForSite(serviceClient, siteId))
    ) {
      try {
        if (!doc.numero) {
          qrBillStatus = "skipped";
          console.warn("[DocumentiPDF] QR-fattura saltata: fattura senza numero", {
            documentoId: id,
          });
        } else {
          let debtorCountry: string | null = null;
          if (doc.cliente_id) {
            const { data: cliente } = await serviceClient
              .from("Client")
              .select("countryCode")
              .eq("id", doc.cliente_id)
              .eq("site_id", siteId)
              .maybeSingle();
            debtorCountry = cliente?.countryCode ?? null;
          }

          const qrBill = buildQrBillDataFromDocument({
            template,
            numero: doc.numero,
            totaleCHF: doc.totale_chf != null ? Number(doc.totale_chf) : null,
            destinatario: documento.destinatario,
            debtorCountry,
          });

          if (qrBill.ok) {
            bytes = await appendQrBillPage(documentBytes, qrBill.data, {
              caption: `Fattura N° ${doc.numero} — sezione pagamento`,
            });
            qrBillStatus = "added";
          } else {
            qrBillStatus = "skipped";
            console.warn("[DocumentiPDF] QR-fattura saltata:", {
              documentoId: id,
              reasons: qrBill.reasons,
            });
          }
        }
      } catch (qrError) {
        qrBillStatus = "error";
        console.error("[DocumentiPDF] QR-fattura fallita:", {
          documentoId: id,
          error: qrError instanceof Error ? qrError.message : qrError,
        });
      }
    }

    return await storeAndRespond(bytes, filename, qrBillStatus);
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
