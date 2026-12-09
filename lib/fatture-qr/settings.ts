/**
 * Flag per spazio della QR-fattura svizzera sulle fatture del generatore
 * documenti.
 *
 * Client-safe: nessun import server qui. Chiave in `site_settings`.
 * Assente = disattivato (funzione additiva, si accende spazio per spazio).
 */
export const FATTURE_QR_SETTING_KEY = "fatture_qr_enabled";

export function parseFattureQrEnabled(value: unknown): boolean {
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }
  if (
    value &&
    typeof value === "object" &&
    "enabled" in (value as Record<string, unknown>)
  ) {
    return Boolean((value as { enabled?: unknown }).enabled);
  }
  return false;
}
