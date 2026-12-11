// Solo server, sola lettura: progetti (card) collegati ai documenti
// dell'elenco v2, con «Kanban · Colonna» per la colonna «Progetto».
import type { SupabaseClient } from "@supabase/supabase-js";
import { projectStatusLabel } from "@/lib/ui-v2/project-list";
import type { DocumentProjectV2 } from "./documenti-list";

type TaskRow = { id: number; unique_code: string | null; kanbanId: number | null; kanbanColumnId: number | null };
type KanbanRow = { id: number; title: string | null; columns: Array<{ id: number; title: string | null }> | null };

export async function fetchDocumentiProjects(
  supabase: SupabaseClient,
  siteId: string,
  taskIds: number[],
): Promise<Record<number, DocumentProjectV2>> {
  const ids = Array.from(new Set(taskIds.filter((id) => Number.isFinite(id))));
  if (!ids.length) return {};

  const { data: tasks, error } = await supabase
    .from("Task")
    .select("id, unique_code, kanbanId, kanbanColumnId")
    .eq("site_id", siteId)
    .in("id", ids);
  if (error) {
    console.warn("[Documenti v2] progetti non letti:", error.message);
    return {};
  }
  const rows = (tasks ?? []) as TaskRow[];

  const kanbanIds = Array.from(new Set(rows.map((t) => t.kanbanId).filter((id): id is number => id != null)));
  let kanbans: KanbanRow[] = [];
  if (kanbanIds.length) {
    const res = await supabase
      .from("Kanban")
      .select("id, title, columns:KanbanColumn(id, title)")
      .eq("site_id", siteId)
      .in("id", kanbanIds);
    if (res.error) console.warn("[Documenti v2] Kanban non letti:", res.error.message);
    kanbans = (res.data ?? []) as KanbanRow[];
  }
  const kanbanById = new Map(kanbans.map((k) => [k.id, k]));

  const out: Record<number, DocumentProjectV2> = {};
  for (const t of rows) {
    const kanban = t.kanbanId != null ? kanbanById.get(t.kanbanId) : undefined;
    const column = kanban?.columns?.find((c) => c.id === t.kanbanColumnId);
    out[t.id] = {
      id: t.id,
      code: t.unique_code?.trim() || null,
      statusText: projectStatusLabel(kanban?.title, column?.title),
    };
  }
  return out;
}
