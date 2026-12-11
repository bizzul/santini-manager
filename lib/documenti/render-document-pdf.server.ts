// Solo server: disegna il PDF di un documento (salvato o in preparazione)
// con il renderer giusto. Solo letture: nessun upload, nessun aggiornamento
// di `documenti`, nessuna copia nei documenti del progetto. Le usano la
// rotta PDF (che poi salva, tranne in anteprima) e l'anteprima del
// generatore v2.
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateDocumentPdfBytes } from "@/lib/documenti/generate-document-pdf";
import { generatePdfmeDocumentBytes } from "@/lib/documenti/generate-pdfme-pdf";
import { hasPdfmeOverlay } from "@/lib/documenti/default-pdfme-template";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";
import { buildQrBillDataFromDocument } from "@/lib/fatture-qr/build-from-document";
import { appendQrBillPage } from "@/lib/fatture-qr/draw-qr-bill";
import { chooseDocumentRenderer, type DocumentRenderer } from "@/lib/documenti/layout-v2/choose-renderer";
import { isLayoutV2DocType } from "@/lib/documenti/layout-v2/build-input";
import { generateLayoutV2DocumentBytes } from "@/lib/documenti/layout-v2/generate.server";
import { generateFatturaV2DocumentBytes } from "@/lib/documenti/layout-v2/generate-fattura.server";
import { getDocumentiLayoutV2EnabledForSite } from "@/lib/documenti-layout-settings.server";
import { isCommercialType, isUiV2DocumentType } from "@/lib/documenti/document-types";

/** Riga di `documenti` (o la sua forma in memoria, senza id per l'anteprima). */
export type PdfDocRow = {
  id?: string | null;
  tipo_documento: string;
  numero?: string | null;
  created_at?: string | null;
  oggetto?: string | null;
  destinatario?: unknown;
  cliente_id?: number | null;
  task_id?: number | null;
  corpo_testo?: string | null;
  condizioni_pagamento?: string[] | null;
  termine_fornitura?: string | null;
  note?: string | null;
  tot_netto?: number | string | null;
  iva?: number | string | null;
  totale_chf?: number | string | null;
  allegati?: unknown;
  /** Fatture v2: dati congelati all'emissione (colonna facoltativa). */
  fatturazione?: unknown;
  /** Solo anteprima di una nuova offerta: indirizzo dei lavori (`Task.luogo` futuro). */
  indirizzo_lavori?: string | null;
};

/** Riga di `righe_documento` (o la sua forma in memoria). */
export type PdfRigaRow = {
  art?: string | null;
  descrizione: string;
  descrizione_estesa?: string | null;
  misure?: string | null;
  unita?: string | null;
  quantita?: number | string | null;
  prezzo_unitario?: number | string | null;
  sconto?: number | string | null;
  totale_riga?: number | string | null;
  articolo_id?: string | null;
  articolo_source?: string | null;
  is_trasporto?: boolean | null;
  immagine_url?: string | null;
  configurazione?: unknown;
  calcolo?: unknown;
};

export type RenderedDocumentPdf = {
  bytes: Uint8Array;
  filename: string;
  renderer: DocumentRenderer;
  qrBillStatus: "added" | "skipped" | "error" | null;
};

function documentoFromRows(doc: PdfDocRow, righe: PdfRigaRow[]): DocumentoArricchito {
  return {
    tipoDocumento: doc.tipo_documento,
    destinatario: {
      ...(doc.destinatario as DocumentoArricchito["destinatario"]),
      clienteId: doc.cliente_id ?? null,
      isNuovo: false,
    },
    oggetto: doc.oggetto ?? "",
    corpoTesto: doc.corpo_testo ?? null,
    righe: righe.map((r) => ({
      descrizione: r.descrizione,
      descrizioneEstesa: r.descrizione_estesa ?? null,
      misure: r.misure ?? null,
      unita: r.unita,
      quantita: Number(r.quantita),
      prezzoUnitario: Number(r.prezzo_unitario),
      sconto: r.sconto != null ? Number(r.sconto) : null,
      isTrasporto: Boolean(r.is_trasporto),
      articoloId: r.articolo_id ?? null,
      isNuovo: false,
      art: r.art ?? undefined,
      totaleRiga: r.totale_riga != null ? Number(r.totale_riga) : undefined,
      immagineUrl: r.immagine_url ?? null,
    })),
    condizioniPagamento: doc.condizioni_pagamento ?? [],
    termineFornitura: doc.termine_fornitura ?? null,
    note: doc.note ?? null,
    totali:
      doc.tot_netto != null
        ? { totNetto: Number(doc.tot_netto), iva: Number(doc.iva), totaleCHF: Number(doc.totale_chf) }
        : undefined,
    allegati: (doc.allegati as DocumentoArricchito["allegati"]) ?? [],
  } as DocumentoArricchito;
}

/**
 * PDF del documento. `isQrEnabled` si chiede solo per le fatture (come oggi).
 * Errori `FatturaV2Error` (fattura senza conferma…) passano a chi chiama.
 */
/** Nomi dei campi della prima pagina del modello pdfme (oggetto o lista). */
function pdfmeFieldNames(template: DocumentTemplate): string[] {
  const first = (template.pdfmeTemplate?.schemas?.[0] ?? null) as unknown;
  if (Array.isArray(first)) return first.map((f) => String((f as { name?: string })?.name ?? ""));
  return first && typeof first === "object" ? Object.keys(first) : [];
}

/**
 * Lettera (tipo non commerciale) su un modello pdfme commerciale, senza il
 * campo del testo: il PDF uscirebbe senza testo, con tabella e totali vuoti
 * (e pdfme si ferma sulla tabella). In UI v2 si disegna col renderer classico.
 */
export function letteraSuModelloCommerciale(tipo: string, template: DocumentTemplate): boolean {
  return !isCommercialType(tipo) && hasPdfmeOverlay(template) && !pdfmeFieldNames(template).includes("corpoTesto");
}

export async function renderDocumentPdf(args: {
  supabase: SupabaseClient;
  siteId: string;
  doc: PdfDocRow;
  righe: PdfRigaRow[];
  template: DocumentTemplate;
  isQrEnabled: () => Promise<boolean>;
  /** Solo UI v2: lettere su un modello commerciale col renderer classico. */
  uiV2?: boolean;
}): Promise<RenderedDocumentPdf> {
  const { supabase, siteId, doc, righe, template } = args;
  const tipo = doc.tipo_documento;

  const renderer = chooseDocumentRenderer({
    layoutV2Enabled: isLayoutV2DocType(tipo) ? await getDocumentiLayoutV2EnabledForSite(siteId) : false,
    tipoDocumento: tipo,
    hasPdfmeOverlay: hasPdfmeOverlay(template) && !(args.uiV2 && letteraSuModelloCommerciale(tipo, template)),
  });

  // Fatture di UI v2: righe e importi congelati nella fattura (o, per quelle
  // salvate prima della colonna `fatturazione`, letti dalla conferma).
  if (renderer === "v2-fattura" && isUiV2DocumentType(tipo)) {
    const fattura = await generateFatturaV2DocumentBytes({
      supabase,
      siteId,
      doc: { ...doc, tipo_documento: tipo } as never,
      righe: righe as never,
      template,
      qrEnabled: await args.isQrEnabled(),
    });
    return { bytes: fattura.bytes, filename: fattura.filename, renderer, qrBillStatus: fattura.qrBillStatus };
  }

  const documento = documentoFromRows(doc, righe);
  const { bytes: documentBytes, filename } =
    renderer === "v2" && isLayoutV2DocType(tipo)
      ? await generateLayoutV2DocumentBytes({
          supabase,
          siteId,
          doc: { ...doc, tipo_documento: tipo } as never,
          righe: righe as never,
          template,
        })
      : renderer === "pdfme"
        ? await generatePdfmeDocumentBytes({ documento, template, numero: doc.numero, createdAt: doc.created_at })
        : await generateDocumentPdfBytes({
            documento,
            righe: righe.length ? (righe as never) : undefined,
            template,
            numero: doc.numero,
            createdAt: doc.created_at,
          });

  // QR-fattura: solo tipo FATTURA, solo se lo spazio ha il flag attivo.
  // Qualsiasi problema lascia uscire la fattura senza sezione pagamento.
  let bytes = documentBytes;
  let qrBillStatus: RenderedDocumentPdf["qrBillStatus"] = null;
  if (tipo === "FATTURA" && (await args.isQrEnabled())) {
    try {
      if (!doc.numero) {
        qrBillStatus = "skipped";
        console.warn("[DocumentiPDF] QR-fattura saltata: fattura senza numero", { documentoId: doc.id });
      } else {
        let debtorCountry: string | null = null;
        if (doc.cliente_id) {
          const { data: cliente } = await supabase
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
          console.warn("[DocumentiPDF] QR-fattura saltata:", { documentoId: doc.id, reasons: qrBill.reasons });
        }
      }
    } catch (qrError) {
      qrBillStatus = "error";
      console.error("[DocumentiPDF] QR-fattura fallita:", {
        documentoId: doc.id,
        error: qrError instanceof Error ? qrError.message : qrError,
      });
    }
  }

  return { bytes, filename, renderer, qrBillStatus };
}
