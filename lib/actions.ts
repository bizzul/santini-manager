"use server";

import { createClient } from "@/utils/supabase/server";
import { createServiceClient } from "@/utils/supabase/server";
import {
  addDomainToVercel,
  removeDomainFromVercelProject,
  validDomainRegex,
} from "@/lib/domains";
import { customAlphabet } from "nanoid";
import { revalidateTag } from "next/cache";
import { withSiteAuth } from "./auth";
import { v4 as uuidv4 } from "uuid";
import { logger } from "@/lib/logger";

// Define types for our database tables
interface Site {
  id: string;
  name: string;
  description: string;
  subdomain: string;
  customDomain?: string | null;
  userId: string;
  image?: string;
  imageBlurhash?: string;
  logo?: string;
}

const nanoid = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  7,
);

export const createSite = async (formData: FormData) => {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return {
      error: "Not authenticated",
    };
  }

  const name = formData.get("name") as string;
  const description = formData.get("description") as string;
  const subdomain = formData.get("subdomain") as string;

  // Get the user's organization_id from the tenants table
  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("organization_id")
    .eq("user_id", user.id)
    .single();

  if (tenantError || !tenant) {
    return {
      error: "User is not associated with any organization",
    };
  }

  try {
    const { data: response, error } = await supabase
      .from("sites")
      .insert({
        name,
        description,
        subdomain,
        organization_id: tenant.organization_id,
      })
      .select()
      .single();

    if (error) throw error;

    revalidateTag(
      `${subdomain}-metadata`,
    );
    return response;
  } catch (error: any) {
    if (error.code === "23505") { // Supabase unique constraint error
      return {
        error: `This subdomain is already taken`,
      };
    } else {
      return {
        error: error.message,
      };
    }
  }
};

export const updateSite = withSiteAuth(
  async (formData: FormData, site: Site, key: string) => {
    const supabase = await createClient();
    const value = formData.get(key) as string;

    try {
      let response;

      if (key === "customDomain") {
        if (value.includes("vercel.app")) {
          return {
            error: "Cannot use vercel.pub subdomain as your custom domain",
          };
        } else if (validDomainRegex.test(value)) {
          const { data, error } = await supabase
            .from("sites")
            .update({ custom_domain: value })
            .eq("id", site.id)
            .select()
            .single();

          if (error) throw error;
          response = data;

          await Promise.all([
            addDomainToVercel(value),
          ]);
        } else if (value === "") {
          const { data, error } = await supabase
            .from("sites")
            .update({ custom_domain: null })
            .eq("id", site.id)
            .select()
            .single();

          if (error) throw error;
          response = data;
        }

        if (site.customDomain && site.customDomain !== value) {
          await removeDomainFromVercelProject(site.customDomain);
        }
      } else if (key === "image" || key === "logo") {
        const file = formData.get(key) as File;
        const fileExt = file.type.split("/")[1];
        const fileName = `${uuidv4()}.${fileExt}`;
        const bucket = key === "image" ? "site-images" : "site-logos";

        // Upload file to Supabase Storage
        const { data: uploadData, error: uploadError } = await supabase
          .storage
          .from(bucket)
          .upload(fileName, file);

        if (uploadError) throw uploadError;

        // Get public URL for the uploaded file
        const { data: { publicUrl: url } } = supabase
          .storage
          .from(bucket)
          .getPublicUrl(fileName);

        // Delete old file if it exists
        if (site[key as "image" | "logo"]) {
          const oldFileName = site[key as "image" | "logo"]?.split("/").pop();
          if (oldFileName) {
            await supabase
              .storage
              .from(bucket)
              .remove([oldFileName]);
          }
        }

        const { data, error } = await supabase
          .from("sites")
          .update({
            [key]: url,
          })
          .eq("id", site.id)
          .select()
          .single();

        if (error) throw error;
        response = data;
      } else {
        const { data, error } = await supabase
          .from("sites")
          .update({ [key]: value })
          .eq("id", site.id)
          .select()
          .single();

        if (error) throw error;
        response = data;
      }

      revalidateTag(
        `${site.subdomain}-metadata`,
      );
      if (site.customDomain) {
        revalidateTag(`${site.customDomain}-metadata`);
      }

      return response;
    } catch (error: any) {
      if (error.code === "23505") { // Supabase unique constraint error
        return {
          error: `This ${key} is already taken`,
        };
      } else {
        return {
          error: error.message,
        };
      }
    }
  },
);

export const deleteSite = withSiteAuth(
  async (_: FormData, site: Site) => {
    const supabase = await createClient();

    try {
      const { data: response, error } = await supabase
        .from("sites")
        .delete()
        .eq("id", site.id)
        .select()
        .single();

      if (error) throw error;

      revalidateTag(
        `${site.subdomain}-metadata`,
      );
      if (site.customDomain) {
        revalidateTag(`${site.customDomain}-metadata`);
      }

      return response;
    } catch (error: any) {
      return {
        error: error.message,
      };
    }
  },
);

// Update user password using service client (for invitations)
export async function updateUserPassword(userId: string, newPassword: string) {
  try {
    // Solo l'utente loggato puo' impostare la propria password (completamento
    // invito). Prima chiunque poteva chiamare questa action con l'id di un
    // altro utente e cambiargli la password con il service role.
    const sessionClient = await createClient();
    const {
      data: { user: sessionUser },
    } = await sessionClient.auth.getUser();
    if (!sessionUser || sessionUser.id !== userId) {
      return {
        success: false,
        message: "Sessione non valida per l'impostazione della password",
      };
    }
    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return { success: false, message: "Password troppo corta" };
    }

    const supabaseService = await createServiceClient();

    // Update the user's password AND confirm their email using admin privileges
    const { error } = await supabaseService.auth.admin.updateUserById(
      userId,
      {
        password: newPassword,
        email_confirm: true, // This confirms the user's email
      },
    );

    if (error) {
      return {
        success: false,
        message: `Failed to update password: ${error.message}`,
      };
    }

    // Also try to confirm the user's email explicitly
    try {
      const { error: confirmError } = await supabaseService.auth.admin
        .updateUserById(
          userId,
          {
            email_confirm: true, // Ensure email is confirmed
          },
        );

      if (confirmError) {
        logger.warn("Warning: Could not confirm email:", confirmError.message);
      }
    } catch (confirmError) {
      logger.warn("Warning: Could not confirm email:", confirmError);
    }

    return {
      success: true,
      message: "Password updated successfully and email confirmed",
    };
  } catch (error) {
    return {
      success: false,
      message: `Error updating password: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    };
  }
}

/**
 * Completamento invito: aggiorna nome, cognome e stato del profilo
 * dell'utente LOGGATO (sessione creata dal link d'invito). Sostituisce
 * l'aggiornamento diretto da browser, che richiedeva al ruolo anon i permessi
 * di lettura e scrittura su "User".
 */
export async function completeSignupProfile(input: {
  firstName: string;
  lastName: string;
}): Promise<{ success: boolean; authId?: string; message?: string }> {
  const firstName = String(input?.firstName ?? "").trim();
  const lastName = String(input?.lastName ?? "").trim();
  if (!firstName || !lastName) {
    return { success: false, message: "Nome e cognome sono obbligatori" };
  }

  const sessionClient = await createClient();
  const {
    data: { user },
  } = await sessionClient.auth.getUser();
  if (!user) {
    return {
      success: false,
      message:
        "Il link d'invito non e' piu' valido. Chiedi all'amministratore un nuovo invito.",
    };
  }

  const supabaseService = createServiceClient();
  const { data, error } = await supabaseService
    .from("User")
    .update({ given_name: firstName, family_name: lastName, enabled: true })
    .eq("authId", user.id)
    .select("authId");

  if (error) {
    return { success: false, message: `Errore nell'aggiornamento del profilo: ${error.message}` };
  }
  if (!data || data.length === 0) {
    // Come prima della modifica: il profilo mancante non blocca l'impostazione
    // della password (la riga "User" viene creata al momento dell'invito).
    logger.warn("completeSignupProfile: nessuna riga User per", user.id);
  }

  return { success: true, authId: user.id };
}
