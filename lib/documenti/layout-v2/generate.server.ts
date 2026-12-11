// Solo server: legge dal database (sola lettura) i dati in più che servono
// all'impaginazione v2, poi disegna il PDF. Nessuna scrittura.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPdfLogoBuffer } from "@/lib/pdf-report-branding";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import {
  buildLayoutV2Input,
  sellProductIdOfRiga,
  type LayoutV2DocRow,
  type LayoutV2RigaRow,
  type LayoutV2TaskRow,
} from "./build-input";
import { renderLayoutV2Pdf } from "./render";
import type { LayoutV2DocType } from "./types";

type DocRow = LayoutV2DocRow & {
  tipo_documento: LayoutV2DocType;
  task_id?: number | null;
  /**
   * Solo anteprima di una nuova offerta (card non ancora nata): indirizzo dei
   * lavori scritto nel generatore, stampato come `Task.luogo`.
   */
  indirizzo_lavori?: string | null;
};

async function loadTask(supabase: SupabaseClient, siteId: string, taskId: number | null | undefined) {
  if (!taskId) return null;
  const { data, error } = await supabase
    .from("Task")
    .select("luogo, termine_produzione, posa_data_inizio, posa_data_fine")
    .eq("id", taskId)
    .eq("site_id", siteId)
    .maybeSingle();
  if (error) console.warn("[DocumentiPDF v2] card non letta:", error.message);
  return (data as LayoutV2TaskRow | null) ?? null;
}

export async function loadCategorie(supabase: SupabaseClient, siteId: string, righe: LayoutV2RigaRow[]) {
  const map = new Map<string, string>();
  const ids = Array.from(new Set(righe.map(sellProductIdOfRiga).filter((v): v is string => Boolean(v))));
  if (!ids.length) return map;
  const { data: products, error } = await supabase
    .from("SellProduct")
    .select("id, category_id")
    .eq("site_id", siteId)
    .in("id", ids.map(Number));
  if (error || !products?.length) {
    if (error) console.warn("[DocumentiPDF v2] prodotti non letti:", error.message);
    return map;
  }
  const catIds = Array.from(new Set(products.map((p) => p.category_id).filter((v) => v != null)));
  if (!catIds.length) return map;
  const { data: cats, error: catError } = await supabase
    .from("sellproduct_categories")
    .select("id, name")
    .eq("site_id", siteId)
    .in("id", catIds);
  if (catError) console.warn("[DocumentiPDF v2] categorie non lette:", catError.message);
  const nameById = new Map((cats ?? []).map((c) => [String(c.id), String(c.name ?? "").trim()]));
  for (const p of products) {
    const name = p.category_id != null ? nameById.get(String(p.category_id)) : undefined;
    if (name) map.set(String(p.id), name);
  }
  return map;
}

/** Offerta della stessa card, la più recente non annullata fino alla data della conferma. */
async function loadOffertaRiferimento(supabase: SupabaseClient, siteId: string, doc: DocRow) {
  if (doc.tipo_documento !== "CONFERMA" || !doc.task_id) return null;
  let query = supabase
    .from("documenti")
    .select("numero, created_at, status")
    .eq("site_id", siteId)
    .eq("task_id", doc.task_id)
    .eq("tipo_documento", "OFFERTA")
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(1);
  if (doc.created_at) query = query.lte("created_at", doc.created_at);
  const { data, error } = await query;
  if (error) console.warn("[DocumentiPDF v2] offerta di riferimento non letta:", error.message);
  const row = data?.[0];
  return row ? { numero: row.numero ?? null, data: row.created_at ?? null } : null;
}

export async function generateLayoutV2DocumentBytes(args: {
  supabase: SupabaseClient;
  siteId: string;
  doc: DocRow;
  righe: LayoutV2RigaRow[];
  template: DocumentTemplate;
}): Promise<{ bytes: Uint8Array; filename: string }> {
  const { supabase, siteId, doc, righe, template } = args;
  // Le letture in più sono facoltative: se una fallisce, quel dato non si stampa.
  const safe = async <T,>(p: Promise<T>, fallback: T): Promise<T> => {
    try {
      return await p;
    } catch (error) {
      console.warn("[DocumentiPDF v2] lettura facoltativa fallita:", error);
      return fallback;
    }
  };
  const [taskLetto, categorie, offerta, logo] = await Promise.all([
    safe(loadTask(supabase, siteId, doc.task_id), null),
    safe(loadCategorie(supabase, siteId, righe), new Map<string, string>()),
    safe(loadOffertaRiferimento(supabase, siteId, doc), null),
    safe(getPdfLogoBuffer(template.logoUrl), null),
  ]);
  const indirizzo = doc.indirizzo_lavori?.trim();
  const task = taskLetto ?? (!doc.task_id && indirizzo ? { luogo: indirizzo } : null);
  const input = buildLayoutV2Input({
    doc,
    righe,
    template,
    task,
    categoriaBySellProductId: categorie,
    offertaRiferimento: offerta,
    logoPng: logo ? new Uint8Array(logo) : null,
  });
  const { bytes, filename } = await renderLayoutV2Pdf(input);
  return { bytes, filename };
}
