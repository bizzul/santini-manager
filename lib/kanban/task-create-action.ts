/**
 * Riga "task_create" nel registro azioni dopo la creazione di una card
 * (POST /api/kanban/tasks/create).
 *
 * L'id della card va in "taskId" (la colonna di "Action"; prima si scriveva
 * "task_id", che non esiste, e l'inserimento falliva) e resta anche in
 * data.task, dove lo legge lo storico v2.
 *
 * Non lancia mai: un errore qui non deve far fallire la creazione della card.
 */
type ActionInsertClient = {
  from: (table: "Action") => {
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: unknown }>;
  };
};

export function buildTaskCreateAction(input: {
  taskId: number;
  userId: string;
  siteId?: string | null;
}): Record<string, unknown> {
  const row: Record<string, unknown> = {
    type: "task_create",
    data: { task: input.taskId },
    user_id: input.userId,
    taskId: input.taskId,
  };
  if (input.siteId) row.site_id = input.siteId;
  return row;
}

export async function logTaskCreateAction(
  supabase: ActionInsertClient,
  input: { taskId: number; userId: string; siteId?: string | null },
): Promise<boolean> {
  try {
    const { error } = await supabase.from("Action").insert(buildTaskCreateAction(input));
    if (error) {
      console.error("Error creating action:", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Error creating action:", error);
    return false;
  }
}
