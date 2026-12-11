"use server";

import { createClient } from "@/utils/supabase/server";
import { requireServerSiteContext } from "@/lib/server-data";
import { PROJECT_HISTORY_TYPES } from "@/lib/ui-v2/project-history";

/**
 * Scheda progetto UI v2: azioni e documenti di un progetto, in sola lettura.
 * `move_task`, `move_task_kanban` e `add_note` hanno l'id in `Action.taskId`;
 * `task_update` e `task_create` lo hanno in `data.task`.
 */
export async function getProjectSheetData(domain: string, taskId: number) {
  if (!domain || !Number.isFinite(taskId)) {
    return { actions: [], documents: [] };
  }
  const { siteId } = await requireServerSiteContext(domain);
  const supabase = await createClient();
  const actionSelect =
    "id, type, createdAt, data, User:user_id (given_name, family_name)";

  const [byTaskId, byDataTask, documents] = await Promise.all([
    supabase
      .from("Action")
      .select(actionSelect)
      .eq("site_id", siteId)
      .eq("taskId", taskId)
      .in("type", ["move_task", "move_task_kanban", "add_note"])
      .order("createdAt", { ascending: false })
      .limit(300),
    supabase
      .from("Action")
      .select(actionSelect)
      .eq("site_id", siteId)
      .in("type", ["task_update", "task_create"])
      .eq("data->>task", String(taskId))
      .order("createdAt", { ascending: false })
      .limit(300),
    supabase
      .from("documenti")
      .select("id, tipo_documento, numero, status, created_at")
      .eq("site_id", siteId)
      .eq("task_id", taskId)
      .order("created_at", { ascending: true }),
  ]);

  const known = new Set<string>(PROJECT_HISTORY_TYPES);
  const actions = [...(byTaskId.data ?? []), ...(byDataTask.data ?? [])].filter(
    (a: any) => known.has(a.type),
  );

  return {
    actions: actions as any[],
    documents: (documents.data ?? []) as Array<{
      id: string;
      tipo_documento: string | null;
      numero: string | null;
      /** draft, final, cancelled: la Conferma d'ordine è "fatta" solo con final. */
      status: string | null;
      created_at: string | null;
    }>,
    errors: [byTaskId.error, byDataTask.error, documents.error]
      .filter(Boolean)
      .map((e: any) => e.message as string),
  };
}
