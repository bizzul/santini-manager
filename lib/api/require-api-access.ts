import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { resolveApiAuth } from "@/utils/supabase/api-auth";

type RequestLike = { headers: { get(name: string): string | null } };

export type ApiAccessResult =
  | { ok: true; user: User }
  | { ok: false; response: NextResponse };

/**
 * Guardia minima per le route `/api` che non avevano alcun controllo.
 *
 * - Senza utente (ne' Bearer token valido ne' cookie di sessione): 401.
 * - Con `siteId`: verifica che l'utente appartenga allo spazio con la stessa
 *   funzione usata dalle policy RLS (`user_can_access_site`, che include il
 *   superadmin). Se no: 403.
 *
 * Serve soprattutto alle route che leggono con il service role, che bypassa
 * la RLS: senza questo controllo chiunque conosca un site_id potrebbe leggere
 * i dati di quello spazio.
 */
export async function requireApiAccess(
  request: RequestLike,
  siteId?: string | null,
): Promise<ApiAccessResult> {
  const { supabase, user } = await resolveApiAuth(request);

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Autenticazione richiesta" },
        { status: 401 },
      ),
    };
  }

  if (siteId) {
    const { data: allowed, error } = await supabase.rpc(
      "user_can_access_site",
      { target_site_id: siteId },
    );
    if (error || allowed !== true) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Accesso allo spazio non consentito" },
          { status: 403 },
        ),
      };
    }
  }

  return { ok: true, user };
}
