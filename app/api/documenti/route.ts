import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { getSiteContext, getSiteContextFromDomain } from "@/lib/site-context";
import { SaveDocumentRequestSchema } from "@/validation/documenti/extracted-document";
import {
  ORIGINE_GENERATORE_V2,
  MESSAGGIO_BOZZA_FATTURE,
  MESSAGGIO_GIA_DEFINITIVO,
  aggiornamentoCardV2,
  bloccoSalvataggioV2,
} from "@/lib/documenti/offerta-v2";
import {
  createOfferTaskFromDocument,
  offerNameFromDocument,
  OfferKanbanNotConfiguredError,
  shouldCreateOfferTaskForDocument,
} from "@/lib/documenti/create-offer-task-from-document";
import { fetchSiteDocumenti } from "@/lib/documenti/fetch-site-documenti";
import { saveDocumento } from "@/lib/documenti/save-document";
import { logger } from "@/lib/logger";
import { isUiV2DocumentType } from "@/lib/documenti/document-types";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { FatturaV2Error } from "@/lib/documenti/layout-v2/fatture";
import { hasDocumentiColumn, hasFatturazioneColumn } from "@/lib/documenti/layout-v2/fatture.server";
import { prepareDocumentoForPersist } from "@/lib/documenti/document-persist-rows";
import {
  PianoPagamentoError,
  preparaPianoConferma,
  type PianoPagamento,
} from "@/lib/documenti/piano-pagamento";
import { prepareFatturaV2Save, type FatturaV2SaveOptions } from "@/lib/documenti/layout-v2/fatture-save.server";

const log = logger.scope("DocumentiAPI");

export async function GET(req: NextRequest) {
  try {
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
    const data = await fetchSiteDocumenti(serviceClient, siteId);

    return NextResponse.json(data);
  } catch (error) {
    log.error("GET documenti failed", error);
    return NextResponse.json(
      { error: "Errore nel recupero documenti" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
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

    const body = await req.json();
    const parsed = SaveDocumentRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validazione fallita", details: parsed.error.errors },
        { status: 400 },
      );
    }

    const {
      sourceText,
      taskId,
      documentoId,
      totali: _ignoredTotali,
      stato,
      origine,
      ...documentoRichiesta
    } = parsed.data;
    let documento = documentoRichiesta;

    const serviceClient = createServiceClient();

    // Generatore v2 (L2-6): offerta solo con cliente dall'anagrafica, «Salva
    // bozza», card nella colonna «Elaborazione». Le richieste di oggi non
    // mandano `origine`: per loro nulla cambia.
    const generatoreV2 = origine === ORIGINE_GENERATORE_V2;
    const bozza = generatoreV2 && stato === "bozza";
    let statoEsistente: string | null = null;
    if (generatoreV2) {
      const rifiuta = (status: number, message: string) =>
        NextResponse.json({ error: message, message, errors: [message] }, { status });
      if (!(await getUiV2EnabledForSite(siteId))) {
        return rifiuta(400, "Il generatore v2 non è attivo in questo spazio.");
      }
      const blocco = bloccoSalvataggioV2(documento);
      if (blocco) return rifiuta(422, blocco);
      if (bozza && isUiV2DocumentType(documento.tipoDocumento)) return rifiuta(422, MESSAGGIO_BOZZA_FATTURE);
      if (documentoId) {
        const { data: esistente } = await serviceClient
          .from("documenti")
          .select("status")
          .eq("id", documentoId)
          .eq("site_id", siteId)
          .maybeSingle();
        statoEsistente = (esistente?.status as string | null) ?? null;
        if (bozza && statoEsistente === "final") return rifiuta(409, MESSAGGIO_GIA_DEFINITIVO);
      }
    }

    // Conferma d'ordine con piano di pagamento (UI v2): piano valido (≤ 100 %),
    // testo «Pagamento» composto dal piano. Il piano si registra solo se ci
    // sono le colonne piano_pagamento e fatturazione (migration non applicate):
    // finché mancano vale il comportamento a una rata (prima % del testo).
    let pianoDaRegistrare: PianoPagamento | undefined;
    if (documento.tipoDocumento === "CONFERMA" && documento.pianoPagamento != null) {
      try {
        const netto = prepareDocumentoForPersist(documento).totali?.totNetto ?? null;
        const out = preparaPianoConferma(documento, netto);
        documento = out.documento;
        const [colPiano, colFatturazione] = await Promise.all([
          hasDocumentiColumn(serviceClient, "piano_pagamento"),
          hasDocumentiColumn(serviceClient, "fatturazione"),
        ]);
        if (out.piano && colPiano && colFatturazione) pianoDaRegistrare = out.piano;
      } catch (error) {
        if (error instanceof PianoPagamentoError) {
          return NextResponse.json(
            { error: error.message, message: error.message, errors: [error.message] },
            { status: 422 },
          );
        }
        throw error;
      }
    }

    let resolvedTaskId = taskId ?? null;
    let offerCode: string | null = null;
    let offerCreated = false;

    // In modifica di un documento esistente non si crea mai una nuova card:
    // si mantiene il collegamento gia' presente.
    if (documentoId && resolvedTaskId == null) {
      const { data: existing } = await serviceClient
        .from("documenti")
        .select("task_id")
        .eq("id", documentoId)
        .eq("site_id", siteId)
        .maybeSingle();
      resolvedTaskId = existing?.task_id ?? null;
    }

    if (
      !documentoId &&
      shouldCreateOfferTaskForDocument(documento, resolvedTaskId)
    ) {
      const offerTask = generatoreV2
        ? await createOfferTaskFromDocument(serviceClient, siteId, documento, { generatoreV2: { bozza } })
        : await createOfferTaskFromDocument(serviceClient, siteId, documento);
      resolvedTaskId = offerTask.taskId;
      offerCode = offerTask.uniqueCode;
      offerCreated = true;
    }

    // Fatture di UI v2: solo con ui_v2_enabled; righe e totali dalla
    // conferma d'ordine definitiva della card. Senza conferma: nessun documento.
    // Con la colonna documenti.fatturazione la fattura si congela (posizioni
    // della conferma copiate, dati registrati); senza, si salva come prima.
    let fattura: FatturaV2SaveOptions = { documento };
    if (isUiV2DocumentType(documento.tipoDocumento)) {
      if (!(await getUiV2EnabledForSite(siteId))) {
        const message = "Questo tipo di documento non è disponibile in questo spazio.";
        return NextResponse.json({ error: message, message, errors: [message] }, { status: 400 });
      }
      try {
        fattura = await prepareFatturaV2Save({
          supabase: serviceClient,
          siteId,
          documento: { ...documento, tipoDocumento: documento.tipoDocumento },
          taskId: resolvedTaskId,
          documentoId,
          congela: await hasFatturazioneColumn(serviceClient),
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
    }

    const saved = await saveDocumento(serviceClient, siteId, fattura.documento, {
      sourceText,
      taskId: resolvedTaskId,
      status: bozza ? "draft" : "final",
      documentoId,
      ...(fattura.totaliOverride ? { totaliOverride: fattura.totaliOverride } : {}),
      ...(fattura.righeRowsOverride ? { righeRowsOverride: fattura.righeRowsOverride } : {}),
      ...(fattura.fatturazione ? { fatturazione: fattura.fatturazione } : {}),
      ...(pianoDaRegistrare ? { pianoPagamento: pianoDaRegistrare } : {}),
    });

    // Generatore v2: risalvando un'offerta, la card collegata (task_id del
    // documento) segue il documento qualunque sia la sua colonna: titolo,
    // valore, cliente, indirizzo. La colonna non cambia mai; «Bozza» lo
    // toglie solo lo spostamento della card, come oggi.
    if (generatoreV2 && documentoId && resolvedTaskId != null && documento.tipoDocumento === "OFFERTA") {
      const { error: cardError } = await serviceClient
        .from("Task")
        .update(aggiornamentoCardV2(documento, { nome: offerNameFromDocument(documento) }))
        .eq("id", resolvedTaskId)
        .eq("site_id", siteId);
      if (cardError) log.warn("Card dell'offerta non aggiornata", cardError.message);
    }

    if (siteDomain) {
      revalidatePath(`/sites/${siteDomain}/documenti`);
    }

    return NextResponse.json({
      success: true,
      documento: {
        ...saved,
        taskId: resolvedTaskId,
        offerCode,
        offerCreated,
        status: bozza ? "draft" : "final",
      },
    });
  } catch (error) {
    log.error("POST documenti failed", error);

    if (error instanceof OfferKanbanNotConfiguredError) {
      return NextResponse.json(
        {
          error: error.message,
          message: error.message,
          errors: [error.message],
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Errore durante il salvataggio del documento",
        message:
          error instanceof Error
            ? error.message
            : "Errore durante il salvataggio del documento",
      },
      { status: 500 },
    );
  }
}
