// Solo server: importa `@/utils/supabase/server` (next/headers).
// Non re-esportare nulla da qui in `lib/documenti-layout-settings.ts`.
import { createClient } from "@/utils/supabase/server";
import { cache } from "react";
import {
  DOCUMENTI_LAYOUT_V2_SETTING_KEY,
  parseDocumentiLayoutV2Enabled,
} from "./documenti-layout-settings";

/**
 * Interruttore locale: con `DOCUMENTI_LAYOUT_V2_FORCE=1` l'impaginazione v2
 * vale accesa per ogni spazio, senza leggere `site_settings`.
 * Solo lato server (mai `NEXT_PUBLIC_`), solo in `.env.local`, mai su Vercel.
 * Vedi docs/FEATURE-FLAGS.md.
 */
export function isDocumentiLayoutV2ForcedByEnv(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.DOCUMENTI_LAYOUT_V2_FORCE === "1";
}

/**
 * Lettore server del flag `documenti_layout_v2_enabled`, con `React.cache()`
 * (una sola lettura per richiesta). Qualsiasi errore vale spento:
 * il documento esce con l'impaginazione di oggi.
 */
export const getDocumentiLayoutV2EnabledForSite = cache(
  async (siteId: string): Promise<boolean> => {
    if (isDocumentiLayoutV2ForcedByEnv()) return true;
    if (!siteId) return false;

    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("site_settings")
        .select("setting_value")
        .eq("site_id", siteId)
        .eq("setting_key", DOCUMENTI_LAYOUT_V2_SETTING_KEY)
        .maybeSingle();

      if (error) {
        console.error("[documenti-layout-settings] lettura fallita", DOCUMENTI_LAYOUT_V2_SETTING_KEY, error);
        return false;
      }
      return parseDocumentiLayoutV2Enabled(data?.setting_value);
    } catch (error) {
      console.error("[documenti-layout-settings] lettura fallita", DOCUMENTI_LAYOUT_V2_SETTING_KEY, error);
      return false;
    }
  },
);
