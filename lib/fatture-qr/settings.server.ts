// Server-only: usato dalle route API. Non re-esportare da `settings.ts`.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FATTURE_QR_SETTING_KEY,
  parseFattureQrEnabled,
} from "@/lib/fatture-qr/settings";

/**
 * Legge il flag `fatture_qr_enabled` dello spazio.
 * Qualsiasi errore di lettura equivale a "disattivato": la fattura esce
 * comunque, senza sezione pagamento.
 */
export async function isFattureQrEnabledForSite(
  supabase: SupabaseClient,
  siteId: string,
): Promise<boolean> {
  if (!siteId) return false;

  try {
    const { data } = await supabase
      .from("site_settings")
      .select("setting_value")
      .eq("site_id", siteId)
      .eq("setting_key", FATTURE_QR_SETTING_KEY)
      .maybeSingle();

    return parseFattureQrEnabled(data?.setting_value);
  } catch (error) {
    console.error(
      "[fatture-qr] lettura flag fallita",
      FATTURE_QR_SETTING_KEY,
      error,
    );
    return false;
  }
}
