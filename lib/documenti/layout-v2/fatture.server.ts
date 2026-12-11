// Solo server, sola lettura: i documenti della card che servono alle
// fatture di UI v2 (conferma d'ordine, fatture d'acconto).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentoRiepilogo } from "./fatture";

export async function loadDocumentiCard(
  supabase: SupabaseClient,
  siteId: string,
  taskId: number | null | undefined,
): Promise<DocumentoRiepilogo[]> {
  if (taskId == null) return [];
  const { data, error } = await supabase
    .from("documenti")
    .select("id, tipo_documento, numero, created_at, status, tot_netto, iva, totale_chf, condizioni_pagamento")
    .eq("site_id", siteId)
    .eq("task_id", taskId)
    .in("tipo_documento", ["CONFERMA", "FATTURA_ACCONTO"])
    .neq("status", "cancelled");
  if (error) throw new Error(`Documenti del progetto non letti: ${error.message}`);
  return (data ?? []) as DocumentoRiepilogo[];
}
