// Keep this file server-only: it imports `@/utils/supabase/server` which
// relies on `next/headers` and therefore cannot be included in a client
// bundle. Do not re-export anything from here via `lib/ui-version-settings.ts`.
import { createClient } from "@/utils/supabase/server";
import { cache } from "react";
import { UI_V2_SETTING_KEY, parseUiV2Enabled } from "./ui-version-settings";

/**
 * Interruttore locale per lo sviluppo di UI v2: con `UI_V2_FORCE=1` il flag
 * vale acceso per ogni spazio, senza leggere `site_settings`.
 * Solo lato server (mai `NEXT_PUBLIC_`), solo in `.env.local`, mai su Vercel.
 * Vedi docs/FEATURE-FLAGS.md.
 */
export function isUiV2ForcedByEnv(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.UI_V2_FORCE === "1";
}

/**
 * Server-only reader for the per-site UI v2 toggle.
 * Wrapped with `React.cache()` so repeated reads in one request cost a
 * single Supabase round-trip. Any failure falls back to `false` (UI attuale).
 */
export const getUiV2EnabledForSite = cache(
  async (siteId: string): Promise<boolean> => {
    if (isUiV2ForcedByEnv()) return true;
    if (!siteId) return false;

    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("site_settings")
        .select("setting_value")
        .eq("site_id", siteId)
        .eq("setting_key", UI_V2_SETTING_KEY)
        .maybeSingle();

      return parseUiV2Enabled(data?.setting_value);
    } catch (error) {
      console.error("[ui-version-settings] failed to read", UI_V2_SETTING_KEY, error);
      return false;
    }
  },
);
