import { createClient } from "@/utils/supabase/server";
import type { User } from "@supabase/supabase-js";

export type ActionAccess =
  | { ok: true; user: User }
  | { ok: false; message: string };

/**
 * Guardia per le server action che usano il service role (che bypassa la RLS).
 * Una server action e' chiamabile da chiunque conosca il suo id: senza questo
 * controllo un visitatore non loggato potrebbe eseguirla.
 *
 * - Senza sessione: rifiuta.
 * - Con `siteId`: verifica l'appartenenza allo spazio con la stessa funzione
 *   delle policy RLS (`user_can_access_site`, superadmin incluso).
 */
export async function requireActionUser(siteId?: string | null): Promise<ActionAccess> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Sessione scaduta: effettua di nuovo l'accesso." };
  }

  if (siteId) {
    const { data: allowed, error } = await supabase.rpc("user_can_access_site", {
      target_site_id: siteId,
    });
    if (error || allowed !== true) {
      return { ok: false, message: "Accesso allo spazio non consentito." };
    }
  }

  return { ok: true, user };
}
