// Solo server: disegna la fattura d'acconto o finale v2. Nessuna scrittura.
// Fattura congelata (`documenti.fatturazione`): posizioni e importi solo dalla
// fattura. Fattura salvata prima della colonna: legge conferma e acconti
// della card come allora.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPdfLogoBuffer } from "@/lib/pdf-report-branding";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import { buildQrBillDataFromDocument } from "@/lib/fatture-qr/build-from-document";
import type { LayoutV2RigaRow } from "./build-input";
import { buildFatturaV2Input, fatturaQrMessage } from "./fattura-model";
import {
  FatturaV2Error,
  MESSAGGIO_SENZA_CONFERMA,
  fatturaDaCongelata,
  parseFatturazioneV2,
  pickConfermaForInvoice,
  type FatturaV2Tipo,
} from "./fatture";
import { loadDocumentiCard } from "./fatture.server";
import { renderFatturaV2Pdf } from "./render-fattura";

type FatturaDocRow = Parameters<typeof buildFatturaV2Input>[0]["doc"] & {
  tipo_documento: FatturaV2Tipo;
  task_id?: number | null;
  cliente_id?: number | null;
  fatturazione?: unknown;
};

async function datiFattura(
  supabase: SupabaseClient,
  siteId: string,
  doc: FatturaDocRow,
  righe: LayoutV2RigaRow[],
) {
  const congelata = parseFatturazioneV2(doc.fatturazione);
  if (congelata) {
    const d = fatturaDaCongelata(congelata, righe);
    return {
      conferma: d.conferma,
      righeConferma: d.righeConferma,
      righe: d.supplementi,
      documentiCard: d.documentiCard,
      accontoRegistrato: d.acconto ? { percentuale: d.acconto.percentuale, rata: d.acconto.rata } : null,
    };
  }
  const documentiCard = await loadDocumentiCard(supabase, siteId, doc.task_id);
  const conferma = pickConfermaForInvoice(documentiCard);
  if (!conferma) throw new FatturaV2Error(MESSAGGIO_SENZA_CONFERMA);
  const { data, error } = await supabase
    .from("righe_documento")
    .select("*")
    .eq("documento_id", conferma.id)
    .order("posizione", { ascending: true });
  if (error) throw new Error(`Posizioni della conferma d'ordine non lette: ${error.message}`);
  return { conferma, righeConferma: (data ?? []) as LayoutV2RigaRow[], righe, documentiCard, accontoRegistrato: null };
}

async function loadTask(supabase: SupabaseClient, siteId: string, taskId: number | null | undefined) {
  if (taskId == null) return null;
  const { data, error } = await supabase
    .from("Task")
    .select("luogo, unique_code")
    .eq("id", taskId)
    .eq("site_id", siteId)
    .maybeSingle();
  if (error) console.warn("[DocumentiPDF v2] card non letta:", error.message);
  if (!data) return null;
  // `Task.data_collaudo` esiste solo dopo la migration 20261211130000 (non
  // applicata): finché manca la colonna la lettura fallisce e il collaudo
  // non si stampa.
  const { data: collaudo, error: collaudoError } = await supabase
    .from("Task")
    .select("data_collaudo")
    .eq("id", taskId)
    .eq("site_id", siteId)
    .maybeSingle();
  if (collaudoError && collaudoError.code !== "42703") {
    console.warn("[DocumentiPDF v2] data di collaudo non letta:", collaudoError.message);
  }
  return {
    luogo: (data.luogo as string | null) ?? null,
    unique_code: (data.unique_code as string | null) ?? null,
    data_collaudo: collaudoError ? null : ((collaudo as { data_collaudo?: string | null } | null)?.data_collaudo ?? null),
  };
}

export async function generateFatturaV2DocumentBytes(args: {
  supabase: SupabaseClient;
  siteId: string;
  doc: FatturaDocRow;
  righe: LayoutV2RigaRow[];
  template: DocumentTemplate;
  qrEnabled: boolean;
}): Promise<{ bytes: Uint8Array; filename: string; qrBillStatus: "added" | "skipped" | null }> {
  const { supabase, siteId, doc, righe, template } = args;


  const [dati, task, logo, cliente] = await Promise.all([
    datiFattura(supabase, siteId, doc, righe),
    loadTask(supabase, siteId, doc.task_id),
    getPdfLogoBuffer(template.logoUrl).catch(() => null),
    doc.cliente_id
      ? supabase.from("Client").select("countryCode").eq("id", doc.cliente_id).eq("site_id", siteId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const input = buildFatturaV2Input({
    doc,
    righe: dati.righe,
    conferma: dati.conferma,
    righeConferma: dati.righeConferma,
    documentiCard: dati.documentiCard,
    accontoRegistrato: dati.accontoRegistrato,
    task,
    template,
    logoPng: logo ? new Uint8Array(logo) : null,
  });

  // Polizza QR: solo con fatture_qr_enabled e numero; importo = da pagare.
  let qrBillStatus: "added" | "skipped" | null = null;
  if (args.qrEnabled) {
    qrBillStatus = "skipped";
    if (doc.numero) {
      const qr = buildQrBillDataFromDocument({
        template,
        numero: doc.numero,
        totaleCHF: input.daPagare,
        destinatario: input.destinatario,
        debtorCountry: (cliente.data as { countryCode?: string | null } | null)?.countryCode ?? null,
      });
      if (qr.ok) {
        input.qr = { ...qr.data, message: fatturaQrMessage(input) };
        qrBillStatus = "added";
      } else {
        console.warn("[DocumentiPDF v2] polizza QR saltata:", { reasons: qr.reasons });
      }
    }
  }

  const { bytes, filename } = await renderFatturaV2Pdf(input);
  return { bytes, filename, qrBillStatus };
}
