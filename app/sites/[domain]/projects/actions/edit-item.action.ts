"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { validation } from "@/validation/task/create";
import { getUserContext } from "@/lib/auth-utils";
import { getSiteData } from "@/lib/fetchers";
import { logger } from "@/lib/logger";
import { toDateString } from "@/lib/utils";

export async function editItem(formData: any, id: number, domain?: string) {
  const result = validation.safeParse(formData);
  const session = await getUserContext();
  let userId = null;
  let siteId = null;
  let organizationId = null;

  // Get site information
  if (domain) {
    try {
      const siteResult = await getSiteData(domain);
      if (siteResult?.data) {
        siteId = siteResult.data.id;
        organizationId = siteResult.data.organization_id;
      }
    } catch (error) {
      logger.error("Error fetching site data:", error);
    }
  }

  if (session && session.user && session.user.id) {
    // Use the authId directly from the session (Supabase Auth user ID)
    userId = session.user.id;
  }
  try {
    if (result.success) {
      const supabase = await createClient();

      // Determine the kanban column ID to use
      let columnIdToUse = null;

      // If kanbanColumnId is explicitly provided, validate it first.
      if (result.data.kanbanId && result.data.kanbanColumnId) {
        const { data: columnData, error: columnError } = await supabase
          .from("KanbanColumn")
          .select("*")
          .eq("id", result.data.kanbanColumnId)
          .eq("kanbanId", result.data.kanbanId)
          .single();

        if (columnError || !columnData) {
          logger.error("Error fetching specified column:", columnError);
          return {
            error: true,
            message: "La colonna selezionata non è valida per questa kanban!",
          };
        }

        columnIdToUse = columnData.id;
      }

      // Verify that the task belongs to the current site.
      if (siteId) {
        const taskSiteBaseQuery: any = supabase
          .from("Task")
          .select("site_id")
          .eq("id", id);
        let taskSiteQuery: any = taskSiteBaseQuery;
        if (typeof taskSiteQuery.single !== "function" && typeof taskSiteQuery.eq === "function") {
          taskSiteQuery = taskSiteQuery.eq("id", id);
        }
        if (typeof taskSiteQuery.single !== "function" && typeof taskSiteQuery.eq === "function") {
          taskSiteQuery = taskSiteQuery.eq("id", id);
        }
        const taskSiteResult =
          typeof taskSiteQuery.single === "function"
            ? await taskSiteQuery.single()
            : { data: null, error: null };
        const { data: existingTask, error: taskError } = taskSiteResult;

        if (taskError || !existingTask) {
          return { error: true, message: "Task non trovato!" };
        }

        if (existingTask.site_id !== siteId) {
          return {
            error: true,
            message: "Non autorizzato a modificare questo task!",
          };
        }
      }

      if (result.data.kanbanId && !result.data.kanbanColumnId) {
          // Try to resolve the first column, but do not block update if it cannot be resolved.
          const firstColumnBaseQuery: any = supabase
            .from("KanbanColumn")
            .select("*")
            .eq("kanbanId", result.data.kanbanId);

          let firstColumnQuery = firstColumnBaseQuery;
          if (typeof firstColumnQuery.order === "function") {
            firstColumnQuery = firstColumnQuery.order("position");
            if (typeof firstColumnQuery.limit === "function") {
              firstColumnQuery = firstColumnQuery.limit(1);
            }
          } else if (typeof firstColumnQuery.eq === "function") {
            firstColumnQuery = firstColumnQuery.eq("position", 1);
          }

          if (typeof firstColumnQuery.single === "function") {
            const { data: firstColumnData } = await firstColumnQuery.single();
            if (firstColumnData?.id) {
              columnIdToUse = firstColumnData.id;
            }
          }
      }

      // if a position is not provided, it defaults to an empty string
      const positions = Array.from(
        { length: 8 },
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore: legacy typing constraint
        (_, i) => result.data[`position${i + 1}`] || "",
      );
      logger.debug("positions", positions);

      const { data: taskCreate, error: taskUpdateError } = await supabase
        .from("Task")
        .update({
          unique_code: result.data?.unique_code || null,
          name: result.data?.name || null,
          luogo: result.data?.luogo || null,
          deliveryDate: toDateString(result.data.deliveryDate),
          termine_produzione: toDateString(result.data.termine_produzione),
          ora_inizio: result.data?.ora_inizio || null,
          ora_fine: result.data?.ora_fine || null,
          squadra: result.data?.squadra ?? null,
          other: result.data?.other || null,
          sellPrice: result.data?.sellPrice
            ? Number(result.data?.sellPrice)
            : null,
          numero_pezzi: result.data?.numero_pezzi
            ? Number(result.data?.numero_pezzi)
            : null,
          clientId: result.data?.clientId
            ? Number(result.data?.clientId)
            : null,
          sellProductId: result.data?.productId
            ? Number(result.data?.productId)
            : null,
          kanbanId: result.data?.kanbanId
            ? Number(result.data?.kanbanId)
            : null,
          kanbanColumnId: columnIdToUse,
          positions: positions || null,
        })
        .eq("id", Number(id))
        .select()
        .single();

      if (taskUpdateError) {
        logger.error("Error updating task:", taskUpdateError);
        return { error: true, message: "Errore nell'aggiornamento del task!" };
      }

      // Create a new Action record to track the user action
      if (taskCreate && userId) {
        const actionData: any = {
          type: "task_update",
          data: {
            task: taskCreate.id,
          },
          user_id: userId, // Use authId directly
        };

        // Senza dominio lo spazio e' quello del progetto: con la RLS su
        // "Action" una riga senza site_id viene rifiutata.
        const actionSiteId = siteId ?? taskCreate.site_id;
        if (actionSiteId) {
          actionData.site_id = actionSiteId;
        }
        if (organizationId) {
          actionData.organization_id = organizationId;
        }

        const { error: actionError } = await supabase
          .from("Action")
          .insert(actionData);

        if (actionError) {
          console.error("Error creating action record:", actionError);
        }
      }

      if (domain) {
        revalidatePath(`/sites/${domain}/projects`);
        revalidatePath(`/sites/${domain}/kanban`);
        revalidatePath(`/sites/${domain}/dashboard`);
      }
      revalidatePath("/projects");
      return { success: true };
    } else {
      return { error: true, message: "Validazione elemento fallita!" };
    }
  } catch (error: any) {
    logger.error("Error updating task:", error);
    // Make sure to return a plain object
    return { message: "Aggiornamento elemento fallito!", error: error.message };
  }
}
