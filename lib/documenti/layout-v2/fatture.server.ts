// Solo server, sola lettura: i documenti della card che servono alle
// fatture di UI v2 (conferma d'ordine, fatture d'acconto).
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseFatturazioneV2, type DocumentoRiepilogo, type FatturazioneV2, type RigaDocumentoRow } from "./fatture";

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

/**
 * `documenti.fatturazione` esiste? (migration 20261211140000, non applicata.)
 * Solo una SELECT: senza la colonna PostgREST risponde 42703.
 */
export async function hasFatturazioneColumn(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from("documenti").select("fatturazione").limit(1);
  if (!error) return true;
  if (error.code !== "42703" && !/fatturazione/.test(error.message ?? "")) {
    console.warn("[fatture v2] controllo della colonna fatturazione fallito:", error.message);
  }
  return false;
}

/** Posizioni di un documento, in ordine (sola lettura). */
export async function loadRigheDocumento(
  supabase: SupabaseClient,
  documentoId: string,
): Promise<RigaDocumentoRow[]> {
  const { data, error } = await supabase
    .from("righe_documento")
    .select("*")
    .eq("documento_id", documentoId)
    .order("posizione", { ascending: true });
  if (error) throw new Error(`Posizioni del documento non lette: ${error.message}`);
  return (data ?? []) as RigaDocumentoRow[];
}

/** Fattura esistente già congelata (in modifica), altrimenti null. */
export async function loadFatturaCongelata(
  supabase: SupabaseClient,
  siteId: string,
  documentoId: string | null | undefined,
): Promise<{ fatturazione: FatturazioneV2; righe: RigaDocumentoRow[] } | null> {
  if (!documentoId) return null;
  const { data, error } = await supabase
    .from("documenti")
    .select("fatturazione")
    .eq("id", documentoId)
    .eq("site_id", siteId)
    .maybeSingle();
  if (error) throw new Error(`Fattura non letta: ${error.message}`);
  const fatturazione = parseFatturazioneV2((data as { fatturazione?: unknown } | null)?.fatturazione);
  if (!fatturazione) return null;
  return { fatturazione, righe: await loadRigheDocumento(supabase, documentoId) };
}
