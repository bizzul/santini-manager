"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/utils/supabase/server";
import { requireActionUser } from "@/lib/server-action-auth";

export const removeItem = async (
  formData: { id: number | string },
  domain?: string
) => {
  try {
    const id = Number(formData?.id ?? formData);
    if (!id || Number.isNaN(id)) {
      return { message: "ID non valido" };
    }
    const supabase = createServiceClient();

    // Solo un utente dello spazio a cui appartiene la riga puo' eliminarla.
    const { data: target } = await supabase
      .from("Errortracking")
      .select("site_id")
      .eq("id", id)
      .maybeSingle();
    const access = await requireActionUser(target?.site_id ?? null);
    if (!access.ok) {
      return { message: access.message };
    }
    if (!target) {
      return { message: "Elemento non trovato" };
    }

    // Unlink File records first (FK constraint: File.errortrackingId -> Errortracking.id)
    await supabase
      .from("File")
      .update({ errortrackingId: null })
      .eq("errortrackingId", id);

    const { error } = await supabase
      .from("Errortracking")
      .delete()
      .eq("id", id);

    if (error) {
      return { message: `Errore eliminazione: ${error.message}` };
    }

    revalidatePath("/errortracking");
    if (domain) {
      revalidatePath(`/sites/${domain}/errortracking`);
    }
    return { success: true };
  } catch (e: any) {
    return { message: `Errore: ${e?.message || e}` };
  }
};
