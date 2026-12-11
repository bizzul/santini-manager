/**
 * Flag per spazio dell'impaginazione PDF v2 dei documenti (UI v2, lotto 2).
 *
 * Separato da `ui_v2_enabled`: il PDF va ai clienti, quindi cambiare
 * l'interfaccia non deve cambiare i documenti spediti.
 *
 * Client-safe: nessun import server qui. Il lettore server sta in
 * `lib/documenti-layout-settings.server.ts`.
 *
 * Attivazione per spazio: riga in `site_settings` con
 *   setting_key   = 'documenti_layout_v2_enabled'
 *   setting_value = true
 * Assente / false = impaginazione attuale, invariata.
 */
import { parseUiV2Enabled } from "@/lib/ui-version-settings";

export const DOCUMENTI_LAYOUT_V2_SETTING_KEY = "documenti_layout_v2_enabled";

/** Accetta `true`, `"true"` o `{ enabled: true }`, come gli altri flag per spazio. */
export function parseDocumentiLayoutV2Enabled(value: unknown): boolean {
  return parseUiV2Enabled(value);
}
