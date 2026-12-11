import { getKanbanCardDate, isKanbanCardLate } from "@/lib/kanban-card-date";

export type KanbanProjectCountRow = {
  kanbanId?: number | string | null;
};

export function tallyProjectsByKanbanId(
  rows: Array<KanbanProjectCountRow | null | undefined>,
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const row of rows) {
    if (row?.kanbanId == null || row.kanbanId === "") continue;
    const key = String(row.kanbanId);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return counts;
}

export function withProjectCounts<T extends { id?: number | string | null }>(
  kanbans: T[],
  counts: Map<string, number>,
): Array<T & { projectCount: number }> {
  return kanbans.map((kanban) => ({
    ...kanban,
    projectCount:
      kanban.id == null ? 0 : (counts.get(String(kanban.id)) ?? 0),
  }));
}


export type KanbanOpenCountTask = {
  kanbanId?: number | string | null;
  kanbanColumnId?: number | string | null;
  deliveryDate?: string | null;
  produzione_data_fine?: string | null;
  termine_produzione?: string | null;
};

export type KanbanOpenCountBoard = {
  id?: number | string | null;
  is_production_kanban?: boolean | null;
  identifier?: string | null;
  title?: string | null;
  columns?: Array<{
    id?: number | string | null;
    column_type?: string | null;
    identifier?: string | null;
  }> | null;
};

export type KanbanOpenCounts = { open: number; late: number };

/**
 * Card aperte per Kanban (UI v2, menù laterale): righe non archiviate (il
 * filtro `archived = false` sta nella query) fuori dalle colonne `won` e
 * `lost`. Il ritardo si conta solo nelle Kanban di produzione, con la stessa
 * regola del badge della card. `projectCount` resta com'è (lo usa la dashboard).
 */
export function tallyOpenAndLateByKanban(
  rows: Array<KanbanOpenCountTask | null | undefined>,
  kanbans: KanbanOpenCountBoard[],
  today: Date = new Date(),
): Map<string, KanbanOpenCounts> {
  const boards = new Map(kanbans.map((k) => [String(k.id), k]));
  const columns = new Map<string, { column_type?: string | null; identifier?: string | null }>();
  for (const k of kanbans) {
    for (const c of k.columns ?? []) columns.set(String(c.id), c);
  }
  const out = new Map<string, KanbanOpenCounts>();
  for (const row of rows) {
    if (row?.kanbanId == null || row.kanbanId === "") continue;
    const key = String(row.kanbanId);
    const column = row.kanbanColumnId != null ? columns.get(String(row.kanbanColumnId)) : undefined;
    if (column?.column_type === "won" || column?.column_type === "lost") continue;
    const entry = out.get(key) ?? { open: 0, late: 0 };
    entry.open += 1;
    const board = boards.get(key);
    if (board?.is_production_kanban) {
      const cardDate = getKanbanCardDate(row, board);
      if (isKanbanCardLate(cardDate, column?.identifier, today)) entry.late += 1;
    }
    out.set(key, entry);
  }
  return out;
}

export function withOpenCounts<T extends { id?: number | string | null }>(
  kanbans: T[],
  counts: Map<string, KanbanOpenCounts>,
): Array<T & { openCount: number; lateCount: number }> {
  return kanbans.map((kanban) => {
    const entry = kanban.id == null ? undefined : counts.get(String(kanban.id));
    return { ...kanban, openCount: entry?.open ?? 0, lateCount: entry?.late ?? 0 };
  });
}
