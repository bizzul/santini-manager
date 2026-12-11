import "server-only";
import { createClient } from "@/utils/supabase/server";
import { PROJECT_HISTORY_TYPES } from "@/lib/ui-v2/project-history";

const TASK_SELECT =
  "id, unique_code, name, sellPrice, archived, kanbanId, kanbanColumnId, deliveryDate, termine_produzione, produzione_data_fine, posa_data_inizio, posa_data_fine, data_fatturazione, offer_send_date, created_at";

const ACTION_SELECT = "id, type, createdAt, data, taskId, User:user_id (given_name, family_name)";

/**
 * Scheda cliente UI v2: cliente, sue card, Kanban dello spazio e azioni delle
 * card. Solo letture, sempre filtrate per spazio.
 */
export async function fetchClientSheet(siteId: string, clientId: number) {
  const supabase = await createClient();
  const { data: client } = await supabase
    .from("Client")
    .select("*")
    .eq("site_id", siteId)
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return null;

  const [tasksResult, kanbansResult] = await Promise.all([
    supabase
      .from("Task")
      .select(TASK_SELECT)
      .eq("site_id", siteId)
      .eq("clientId", clientId)
      .order("created_at", { ascending: false }),
    supabase
      .from("Kanban")
      .select(
        "id, title, identifier, is_offer_kanban, is_work_kanban, is_production_kanban, is_invoicing_kanban, columns:KanbanColumn(id, title, identifier, column_type, position)",
      )
      .eq("site_id", siteId),
  ]);
  const tasks = tasksResult.data ?? [];
  const taskIds = tasks.map((t) => t.id as number);

  let actions: any[] = [];
  if (taskIds.length > 0) {
    const [byTaskId, byDataTask] = await Promise.all([
      supabase
        .from("Action")
        .select(ACTION_SELECT)
        .eq("site_id", siteId)
        .in("taskId", taskIds)
        .in("type", ["move_task", "move_task_kanban", "add_note"])
        .order("createdAt", { ascending: false })
        .limit(500),
      supabase
        .from("Action")
        .select(ACTION_SELECT)
        .eq("site_id", siteId)
        .in("type", ["task_update", "task_create"])
        .in("data->>task", taskIds.map(String))
        .order("createdAt", { ascending: false })
        .limit(500),
    ]);
    const known = new Set<string>(PROJECT_HISTORY_TYPES);
    actions = [...(byTaskId.data ?? []), ...(byDataTask.data ?? [])]
      .filter((a: any) => known.has(a.type))
      .map((a: any) => ({
        ...a,
        // id della card per lo storico: in `taskId` o in `data.task`
        cardId: a.taskId ?? Number(a.data?.task ?? NaN),
      }));
  }

  return {
    client,
    tasks,
    kanbans: kanbansResult.data ?? [],
    actions,
  };
}

export type ClientSheetData = NonNullable<Awaited<ReturnType<typeof fetchClientSheet>>>;
