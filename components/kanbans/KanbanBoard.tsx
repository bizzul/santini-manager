"use client";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import {
  useDroppable,
  DndContext,
  DragEndEvent,
  useSensor,
  useSensors,
  MouseSensor,
  TouchSensor,
  pointerWithin,
} from "@dnd-kit/core";
import dynamic from "next/dynamic";
import Card from "./Card";
import OfferMiniCard from "./OfferMiniCard";
import {
  KanbanDndLockProvider,
  useKanbanDndLock,
  useLockKanbanDnd,
} from "./kanban-dnd-lock";

// Modal/dialog-only components: lazy-loaded so they stay out of the initial
// kanban bundle and are fetched on first interaction (or only on offer boards).
const OfferFollowUpDialog = dynamic(() => import("./OfferFollowUpDialog"), {
  ssr: false,
});
const EditTaskKanban = dynamic(() => import("./editKanbanTask"), { ssr: false });
const DraftCompletionWizard = dynamic(() => import("./DraftCompletionWizard"), {
  ssr: false,
});
import {
  ArrowDownWideNarrow,
  Check,
  Plus,
  FileEdit,
  X,
  RotateCcw,
  Eraser,
} from "lucide-react";
import { getKanbanIcon } from "@/lib/kanban-icons";
import { Action, KanbanColumn, Task } from "@/types/supabase";
import { calculateCurrentValue } from "../../package/utils/various/calculateCurrentValue";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/dialog";
const CreateProductForm = dynamic(
  () => import("@/app/sites/[domain]/projects/createForm"),
  { ssr: false }
);
import { useToast } from "../ui/use-toast";
import { useSiteId } from "@/hooks/use-site-id";
import { useRealtimeKanban } from "@/hooks/use-realtime-kanban";
import { useRouter, useSearchParams } from "next/navigation";
import { logger } from "@/lib/logger";
import { ManagerGuideButton } from "@/components/manager-guide";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { saveState } from "@/app/sites/[domain]/kanban/actions/save-kanban-state.action";
import KanbanManagementModal from "./KanbanManagementModal";
import { saveKanban } from "@/app/sites/[domain]/kanban/actions/save-kanban.action";
import { saveKanbanCardConfig } from "@/app/sites/[domain]/kanban/actions/save-kanban-card-config.action";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  getOfferTrattativaSortPriority,
  isOfferDraftIncomplete,
  OFFER_LOSS_REASON_OPTIONS,
} from "@/lib/offers";
import {
  CARD_FIELD_LABELS,
  UI_V2_ONLY_CARD_FIELDS,
  DEFAULT_CARD_FIELD_CONFIG,
  type CardDisplayField,
  type CardDisplayMode,
  type CardFieldConfig,
} from "./card-display-config";

import { getTaskCategoryIds } from "@/lib/task-category-ids";
import { usesProductionEndDate } from "@/lib/kanban-card-date";
import {
  compareByValue,
  KANBAN_SORT_LABELS,
  KANBAN_SORT_MODES,
  KANBAN_SORT_QUERY_PARAM,
  parseKanbanSortMode,
  type KanbanSortMode,
} from "@/lib/kanban-sort";
import {
  getFatturazioneInviataAge,
  isFatturazioneInviataColumn,
  isFatturazioneKanban,
  resolveFatturazioneReadinessStato,
} from "@/lib/fatturazione-readiness";
import { isArchivedSellCategoryName } from "@/lib/sell-product-active";
import { cn } from "@/lib/utils";
import { FattureOutSummaryPrintButton } from "./FattureOutSummaryPrintButton";
import { useUiV2 } from "@/components/site-ui-version";
import Link from "next/link";
import { newOfferHref } from "@/lib/documenti/generatore-v2";
import { columnSummaryV2, cardValueV2 } from "@/lib/ui-v2/kanban-card";

/** Totali colonna in migliaia con separatore svizzero: 1525180 -> "1'525.18 K". */
function formatThousandsK(value: string | number): string {
  const n = Number.parseFloat(String(value));
  const k = Number.isFinite(n) ? n / 1000 : 0;
  // Formattazione manuale: toLocaleString("de-CH") usa apostrofi diversi tra
  // server e browser e causerebbe un errore di idratazione.
  const [intPart, decPart] = Math.abs(k).toFixed(2).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${k < 0 ? "-" : ""}${grouped}.${decPart} K`;
}


const normalizeCardFieldConfig = (
  rawConfig: unknown
): CardFieldConfig => {
  const config = (rawConfig ?? {}) as Partial<
    Record<CardDisplayMode, Partial<Record<CardDisplayField, unknown>>>
  >;

  return {
    normal: {
      ...DEFAULT_CARD_FIELD_CONFIG.normal,
      ...Object.fromEntries(
        Object.entries(config.normal || {}).filter(
          ([, value]) => typeof value === "boolean"
        )
      ),
    },
    small: {
      ...DEFAULT_CARD_FIELD_CONFIG.small,
      ...Object.fromEntries(
        Object.entries(config.small || {}).filter(
          ([, value]) => typeof value === "boolean"
        )
      ),
    },
  };
};

const Column = ({
  column,
  data,
  cards,
  moveCard,
  history,
  areAllTabsClosed,
  isPreviewMode,
  kanban,
  domain,
  isOfferKanban,
  isInvoicingKanban,
  onMiniCardClick,
  onTaskCreated,
  onTaskDeleted,
  cardFieldConfig,
  sortMode = "default",
}: any) => {
  const uiV2 = useUiV2();
  const [isMovingTask, setIsMovingTask] = useState(false);
  const [modalCreate, setModalCreate] = useState(false);
  const [modalCreateOffer, setModalCreateOffer] = useState(false);
  useLockKanbanDnd(modalCreate || modalCreateOffer);
  const [readinessFilter, setReadinessFilter] = useState<
    "all" | "pronto" | "in_attesa"
  >("all");
  const [expiryFilter, setExpiryFilter] = useState<"all" | "late" | "ok">(
    "all",
  );

  const newOfferResource = useMemo(
    () => ({
      unique_code: "",
      kanbanId: kanban?.id ?? null,
      kanbanColumnId: column.id,
      task_type: "OFFERTA",
      sellPrice: 0,
      name: "",
      luogo: "",
      other: "",
      clientId: null,
      sellProductId: null,
      offer_products: [],
      is_draft: false,
      files: [],
    }),
    [kanban?.id, column.id]
  );

  const getBaseTaskNumber = (taskTitle: string): string => {
    const match = taskTitle.match(/^\d{2}-\d{3}/);
    return match ? match[0] : taskTitle;
  };

  const groupTasksByBaseNumber = (tasks: Task[]): { [key: string]: Task[] } => {
    return tasks.reduce((acc: { [key: string]: Task[] }, task) => {
      // Card senza codice (es. bozze): contate come progetto a sé, senza crash
      const baseNumber = task.unique_code
        ? getBaseTaskNumber(task.unique_code)
        : `__senza_codice_${task.id}`;
      if (!acc[baseNumber]) {
        acc[baseNumber] = [];
      }
      acc[baseNumber].push(task);
      return acc;
    }, {});
  };

  // Calculate total number of tasks and total value
  const totalTasks = Object.keys(groupTasksByBaseNumber(cards)).length;
  const totalOffers = cards.length; // For offer kanban, count all cards

  const { isOver, setNodeRef } = useDroppable({
    id: `column-${column.id}`,
    data: {
      columnId: column.id,
      columnIdentifier: column.identifier,
      columnType: column.column_type || "normal",
      columnTitle: column.title,
    },
    disabled: isPreviewMode,
  });

  const wheelCleanupRef = useRef<(() => void) | null>(null);
  const setColumnBodyRef = useCallback(
    (node: HTMLElement | null) => {
      setNodeRef(node);
      wheelCleanupRef.current?.();
      wheelCleanupRef.current = null;
      if (!node) return;

      const onWheel = (event: WheelEvent) => {
        if (event.ctrlKey || event.deltaY === 0) return;
        const canScroll = node.scrollHeight > node.clientHeight + 1;
        if (!canScroll) return;

        const deltaY =
          event.deltaMode === 1
            ? event.deltaY * 16
            : event.deltaMode === 2
              ? event.deltaY * node.clientHeight
              : event.deltaY;
        const atTop = node.scrollTop <= 0 && deltaY < 0;
        const atBottom =
          node.scrollTop + node.clientHeight >= node.scrollHeight - 1 &&
          deltaY > 0;
        if (atTop || atBottom) return;

        node.scrollTop += deltaY;
        event.preventDefault();
        event.stopPropagation();
      };

      node.addEventListener("wheel", onWheel, { passive: false, capture: true });
      wheelCleanupRef.current = () => {
        node.removeEventListener("wheel", onWheel, { capture: true });
      };
    },
    [setNodeRef],
  );

  // Check if this is the "Trattativa" column in an offer kanban (for follow-up dialog)
  const isTrattativaColumn =
    isOfferKanban &&
    (column.identifier?.toUpperCase().includes("TRATTATIV") ||
      column.title?.toUpperCase().includes("TRATTATIV"));

  // Check if this column should show the create button
  // Uses is_creation_column flag, falls back to position === 1 for backwards compatibility
  const hasCreationColumnFlag =
    column.is_creation_column || column.isCreationColumn;
  const isCreationColumn =
    hasCreationColumnFlag ||
    // Fallback: if no column has the flag explicitly set, use first column
    (!kanban?.columns?.some(
      (c: any) => c.is_creation_column || c.isCreationColumn
    ) &&
      column.position === 1);

  // Check if this is the TODO column (first column) for offer kanbans
  // TODO column is used for quick add of draft offers
  const isTodoColumn = column.position === 1 && isOfferKanban;
  const isFattureToDoColumn = column.position === 1 && isInvoicingKanban;
  const isFattureInviataColumn =
    isInvoicingKanban && isFatturazioneInviataColumn(column);
  const hasReadinessData = cards.some(
    (card: any) => card?.fatturazioneReadiness,
  );
  const readyCount = isFattureToDoColumn
    ? cards.filter(
        (card: any) =>
          resolveFatturazioneReadinessStato(card?.fatturazioneReadiness) ===
          "pronto",
      ).length
    : 0;
  const waitingCount = isFattureToDoColumn ? cards.length - readyCount : 0;
  const lateCount = isFattureInviataColumn
    ? cards.filter(
        (card: any) =>
          getFatturazioneInviataAge(card, history).state === "late",
      ).length
    : 0;
  const notExpiredCount = isFattureInviataColumn
    ? cards.length - lateCount
    : 0;
  const visibleCards =
    isFattureToDoColumn && readinessFilter !== "all"
      ? cards.filter(
          (card: any) =>
            resolveFatturazioneReadinessStato(card?.fatturazioneReadiness) ===
            readinessFilter,
        )
      : isFattureInviataColumn && expiryFilter !== "all"
        ? cards.filter(
            (card: any) =>
              getFatturazioneInviataAge(card, history).state === expiryFilter,
          )
        : cards;

  const toggleReadinessFilter = (value: "pronto" | "in_attesa") => {
    setReadinessFilter((current) => (current === value ? "all" : value));
  };

  const toggleExpiryFilter = (value: "late" | "ok") => {
    setExpiryFilter((current) => (current === value ? "all" : value));
  };

  const statsCards = visibleCards;
  const totalValue = (
    isFattureToDoColumn
      ? statsCards.reduce(
          (total: number, card: any) => total + (card.sellPrice || 0),
          0,
        )
      : statsCards.reduce(
          (total: number, card: any) =>
            total + calculateCurrentValue(card, column.position),
          0,
        )
  ).toFixed(2);

  const totalColumn = statsCards
    .reduce((total: number, card: any) => total + (card.sellPrice || 0), 0)
    .toFixed(2);

  // Priorità a numero_pezzi rispetto alle posizioni
  const totalPositions = statsCards.reduce((sum: number, card: any) => {
    // Se numero_pezzi è definito, usa quello
    if (card.numero_pezzi && card.numero_pezzi > 0) {
      return sum + card.numero_pezzi;
    }
    // Altrimenti conta le posizioni riempite
    return (
      sum +
      (card.positions
        ? card.positions.filter((position: string) => position !== "").length
        : 0)
    );
  }, 0);

  const getSortTimestamp = (card: any, fields: string[]) => {
    for (const field of fields) {
      const value = card?.[field];
      if (!value) continue;

      const timestamp = new Date(value).getTime();
      if (!Number.isNaN(timestamp)) {
        return timestamp;
      }
    }

    return null;
  };

  const compareByDate = (a: any, b: any, fields: string[]) => {
    const timeA = getSortTimestamp(a, fields);
    const timeB = getSortTimestamp(b, fields);

    if (timeA === null && timeB === null) {
      return (
        (a.unique_code || "").localeCompare(b.unique_code || "") ||
        (a.id || 0) - (b.id || 0)
      );
    }

    if (timeA === null) return 1;
    if (timeB === null) return -1;

    return (
      timeA - timeB ||
      (a.unique_code || "").localeCompare(b.unique_code || "") ||
      (a.id || 0) - (b.id || 0)
    );
  };

  // Default sort based on column type (ordinamento predefinito, invariato)
  const compareDefault = (a: any, b: any): number => {
    // For "Trattativa": actionable offers first, then active follow-ups.
    if (isTrattativaColumn) {
      const priorityDiff =
        getOfferTrattativaSortPriority(a) - getOfferTrattativaSortPriority(b);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }

      return compareByDate(a, b, ["sent_date", "sentDate"]);
    }

    // Default sorting logic
    if ((column.identifier || "").includes("SPED")) {
      return (
        (a.unique_code || "").localeCompare(b.unique_code || "") ||
        (a.id || 0) - (b.id || 0)
      );
    }

    // Keep all other kanban cards aligned to the date shown on the card.
    if (usesProductionEndDate(kanban)) {
      return compareByDate(a, b, [
        "produzione_data_fine",
        "termine_produzione",
        "termineProduzione",
      ]);
    }
    return compareByDate(a, b, [
      "deliveryDate",
      "delivery_date",
      "termine_produzione",
      "termineProduzione",
    ]);
  };

  // Ordinamento scelto dall'utente: per valore con tie-breaker predefinito
  const sortCards = (cardsToSort: any[]) => {
    if (sortMode === "value_desc" || sortMode === "value_asc") {
      return [...cardsToSort].sort(
        (a: any, b: any) =>
          compareByValue(a, b, sortMode) || compareDefault(a, b),
      );
    }
    return [...cardsToSort].sort(compareDefault);
  };

  const invoiceTaskIds = (cardsToPrint: any[]) =>
    sortCards(cardsToPrint)
      .map((card: { id?: number }) => Number(card?.id))
      .filter((id: number) => Number.isFinite(id) && id > 0);

  const renderStat = (label: string, value: any) => (
    <div className="fdm-kanban-stat rounded-md border border-slate-700/70 bg-slate-900/40 px-2 py-1.5">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-sm font-semibold leading-tight">{value}</p>
    </div>
  );

  return (
    <div
      key={column.id}
      className="dashboard-panel flex h-full min-h-0 w-72 shrink-0 flex-col overflow-hidden p-0"
    >
      <div className="fdm-kanban-col-head shrink-0 border-b border-slate-700/70 bg-slate-900/40 px-4 py-3 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold leading-tight">
              <span className="truncate">{column.title}</span>
              {(() => {
                const IconComponent = getKanbanIcon(column.icon);
                return <IconComponent className="h-4 w-4 shrink-0" />;
              })()}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isFattureToDoColumn && hasReadinessData && (
              <button
                type="button"
                onClick={() =>
                  setReadinessFilter((current) =>
                    current === "pronto" ? "all" : "pronto",
                  )
                }
                className={`h-7 rounded-md border px-1.5 text-[9px] font-semibold uppercase tracking-wide transition-colors ${
                  readinessFilter === "pronto"
                    ? "border-success bg-success text-success-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
                title="Mostra solo le card confermate dal direttore"
              >
                Pronte
              </button>
            )}
            {isFattureToDoColumn && !isPreviewMode ? (
              <FattureOutSummaryPrintButton
                domain={domain}
                lane="todo"
                groups={[
                  {
                    title: "Pronte",
                    taskIds: invoiceTaskIds(
                      cards.filter(
                        (card: any) =>
                          resolveFatturazioneReadinessStato(
                            card?.fatturazioneReadiness,
                          ) === "pronto",
                      ),
                    ),
                  },
                  {
                    title: "Non pronte",
                    taskIds: invoiceTaskIds(
                      cards.filter(
                        (card: any) =>
                          resolveFatturazioneReadinessStato(
                            card?.fatturazioneReadiness,
                          ) !== "pronto",
                      ),
                    ),
                  },
                ]}
              />
            ) : null}
            {isFattureInviataColumn && !isPreviewMode ? (
              <FattureOutSummaryPrintButton
                domain={domain}
                lane="inviata"
                groups={[
                  {
                    title: "Scadute",
                    taskIds: invoiceTaskIds(
                      cards.filter(
                        (card: any) =>
                          getFatturazioneInviataAge(card, history).state ===
                          "late",
                      ),
                    ),
                  },
                  {
                    title: "Non scadute",
                    taskIds: invoiceTaskIds(
                      cards.filter(
                        (card: any) =>
                          getFatturazioneInviataAge(card, history).state !==
                          "late",
                      ),
                    ),
                  },
                ]}
              />
            ) : null}
            {isFattureInviataColumn && (
              <button
                type="button"
                onClick={() => toggleExpiryFilter("late")}
                className={`h-8 rounded-md border px-2 text-[10px] font-semibold uppercase tracking-wide transition-colors ${
                  expiryFilter === "late"
                    ? "border-red-600 bg-red-600 text-white"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
                title="Mostra solo le fatture scadute"
              >
                Scadute
              </button>
            )}
            {/* UI v2: strada unica, «Nuova offerta» apre il generatore e la
                card nasce col documento. Flag spento: scheda progetto di oggi. */}
            {uiV2 && isOfferKanban && (isCreationColumn || isTodoColumn) && domain ? (
              <Link
                href={newOfferHref(domain)}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="Crea nuova offerta"
                aria-label="Crea nuova offerta"
              >
                <Plus className="h-4 w-4" />
              </Link>
            ) : isOfferKanban && (isCreationColumn || isTodoColumn) ? (
              <Dialog
                open={modalCreateOffer}
                onOpenChange={setModalCreateOffer}
              >
                <DialogTrigger asChild>
                  <button
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border bg-red-600 text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setModalCreateOffer(true)}
                    title="Crea nuova offerta"
                    aria-label="Crea nuova offerta"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </DialogTrigger>
                <DialogContent
                  className="w-[95vw] max-w-[1040px] sm:max-w-[1040px] max-h-[90%] min-w-0 overflow-x-hidden overflow-y-auto !bg-background dark:!bg-muted"
                  onPointerDown={(event) => event.stopPropagation()}
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <DialogHeader className="pr-10">
                    <div className="flex items-center justify-between gap-3">
                      <DialogTitle>Nuova offerta</DialogTitle>
                      <ManagerGuideButton
                        label="Apri guida dettaglio progetto"
                        stepId="offer-details"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                      />
                    </div>
                    <DialogDescription>
                      Compila la scheda progetto. I dati restano salvati anche
                      quando sposti la card tra le colonne.
                    </DialogDescription>
                  </DialogHeader>
                  {modalCreateOffer && (
                    <EditTaskKanban
                      handleClose={() => setModalCreateOffer(false)}
                      setIsLocked={() => {}}
                      open={modalCreateOffer}
                      setOpenModal={setModalCreateOffer}
                      setOpen={setModalCreateOffer}
                      resource={newOfferResource}
                      history={[]}
                      domain={domain}
                      onTaskUpdated={() => {
                        if (onTaskCreated) {
                          onTaskCreated();
                        }
                      }}
                    />
                  )}
                </DialogContent>
              </Dialog>
            ) : isCreationColumn ? (
                <Dialog
                  open={modalCreate}
                  onOpenChange={() => setModalCreate(!modalCreate)}
                >
                  <DialogTrigger asChild>
                    <button
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border bg-background transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setModalCreate(true)}
                      aria-label="Crea nuovo progetto"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </DialogTrigger>
                  <DialogContent
                    className="flex max-h-[90vh] w-[95vw] max-w-[1100px] sm:max-w-[1100px] flex-col overflow-hidden p-0"
                    onPointerDown={(event) => event.stopPropagation()}
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    <DialogHeader className="border-b px-6 py-4">
                      <DialogTitle>Crea progetto</DialogTitle>
                      <DialogDescription>Crea un progetto nuovo</DialogDescription>
                    </DialogHeader>
                    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                      <CreateProductForm
                        data={data}
                        handleClose={(success?: boolean) => {
                          setModalCreate(false);
                          if (success && onTaskCreated) {
                            onTaskCreated();
                          }
                        }}
                        kanbanId={(kanban as any)?.id}
                        domain={domain}
                      />
                    </div>
                  </DialogContent>
                </Dialog>
              ) : null}
          </div>
        </div>
        {/* UI v2: una riga sola (numero e valore). Le colonne fatture con i
            filtri Pronte / Scadute tengono i loro contatori. */}
        {uiV2 && !isFattureToDoColumn && !isFattureInviataColumn ? (
          <p className="fdm-v2-col-summary mt-1 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
            {columnSummaryV2(isOfferKanban ? totalOffers : totalTasks, Boolean(isOfferKanban), totalColumn)}
          </p>
        ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          {isOfferKanban ? (
            <>
              {renderStat("Offerte", totalOffers)}
              {renderStat(
                "Valore",
                formatThousandsK(totalColumn)
              )}
            </>
          ) : (
            <>
              {isFattureToDoColumn ? (
                <div className="fdm-kanban-stat rounded-md border border-slate-700/70 bg-slate-900/40 px-2 py-1.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Progetti
                  </p>
                  <div className="flex items-baseline gap-1.5 text-sm font-semibold leading-tight">
                    <button
                      type="button"
                      onClick={() => setReadinessFilter("all")}
                      className={cn(
                        "rounded px-0.5 transition-colors hover:text-foreground",
                        readinessFilter === "all"
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                      title="Mostra tutti i progetti"
                      aria-pressed={readinessFilter === "all"}
                    >
                      {totalTasks}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleReadinessFilter("pronto")}
                      className={cn(
                        "rounded px-1 tabular-nums transition-colors",
                        readinessFilter === "pronto"
                          ? "bg-success text-success-foreground"
                          : "text-success hover:bg-success/15",
                      )}
                      title="Mostra solo i progetti verdi"
                      aria-pressed={readinessFilter === "pronto"}
                      aria-label={`${readyCount} progetti verdi`}
                    >
                      {readyCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleReadinessFilter("in_attesa")}
                      className={cn(
                        "rounded px-1 tabular-nums transition-colors",
                        readinessFilter === "in_attesa"
                          ? "bg-warning text-warning-foreground"
                          : "text-warning hover:bg-warning/15",
                      )}
                      title="Mostra solo i progetti arancioni"
                      aria-pressed={readinessFilter === "in_attesa"}
                      aria-label={`${waitingCount} progetti arancioni`}
                    >
                      {waitingCount}
                    </button>
                  </div>
                </div>
              ) : isFattureInviataColumn ? (
                <div className="fdm-kanban-stat rounded-md border border-slate-700/70 bg-slate-900/40 px-2 py-1.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Progetti
                  </p>
                  <div className="flex items-baseline gap-1.5 text-sm font-semibold leading-tight">
                    <button
                      type="button"
                      onClick={() => setExpiryFilter("all")}
                      className={cn(
                        "rounded px-0.5 transition-colors hover:text-foreground",
                        expiryFilter === "all"
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                      title="Mostra tutte le fatture inviate"
                      aria-pressed={expiryFilter === "all"}
                    >
                      {totalTasks}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpiryFilter("late")}
                      className={cn(
                        "rounded px-1 tabular-nums transition-colors",
                        expiryFilter === "late"
                          ? "bg-red-600 text-white"
                          : "text-red-600 hover:bg-red-600/15",
                      )}
                      title="Mostra solo le fatture scadute"
                      aria-pressed={expiryFilter === "late"}
                      aria-label={`${lateCount} fatture scadute`}
                    >
                      {lateCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpiryFilter("ok")}
                      className={cn(
                        "rounded px-1 tabular-nums transition-colors",
                        expiryFilter === "ok"
                          ? "bg-success text-success-foreground"
                          : "text-success hover:bg-success/15",
                      )}
                      title="Mostra solo le fatture non ancora scadute"
                      aria-pressed={expiryFilter === "ok"}
                      aria-label={`${notExpiredCount} fatture non scadute`}
                    >
                      {notExpiredCount}
                    </button>
                  </div>
                </div>
              ) : (
                renderStat("Progetti", totalTasks)
              )}
              {renderStat("Posizioni", totalPositions)}
              {renderStat(
                "V. attuale",
                formatThousandsK(totalValue)
              )}
              {renderStat(
                "V. totale",
                formatThousandsK(totalColumn)
              )}
            </>
          )}
        </div>
        )}
      </div>
      <div
        className={`flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 py-3 ${
          isOver && !isPreviewMode ? "bg-green-500 border border-zinc-400" : ""
        }`}
        ref={setColumnBodyRef}
      >
        {sortCards(visibleCards).map((card: any) =>
          isTrattativaColumn ? (
            <OfferMiniCard
              key={card.id}
              id={card.id}
              data={card}
              onCardClick={onMiniCardClick}
              domain={domain}
              onTaskDeleted={onTaskDeleted}
              cardFieldConfig={cardFieldConfig}
            />
          ) : (
            <Card
              key={card.id}
              id={card.id}
              title={card.title}
              data={card}
              columnIndex={column.position}
              history={history}
              isSmall={areAllTabsClosed}
              domain={domain}
              onTaskDeleted={onTaskDeleted}
              cardFieldConfig={cardFieldConfig}
            />
          )
        )}
      </div>
    </div>
  );
};

interface KanbanBoardTypes {
  name: any;
  clients: any;
  products: any;
  categories: any;
  history: Action;
  initialTasks?: any[];
  kanban: any;
  domain: string;
}

function KanbanBoardInner({
  name,
  clients,
  products,
  categories,
  history,
  initialTasks = [],
  kanban,
  domain,
}: KanbanBoardTypes) {
  const router = useRouter();
  const uiV2 = useUiV2();
  const searchParams = useSearchParams();
  const sortParam = searchParams?.get(KANBAN_SORT_QUERY_PARAM) ?? null;
  const [sortMode, setSortMode] = useState<KanbanSortMode>(() =>
    parseKanbanSortMode(sortParam),
  );

  // Il param nell'URL è la fonte della scelta: si aggiorna anche quando si
  // cambia Kanban dal menù (link senza ?sort → torna a Predefinito).
  useEffect(() => {
    setSortMode(parseKanbanSortMode(sortParam));
  }, [sortParam]);

  const handleSortModeChange = useCallback((value: string) => {
    const nextMode = parseKanbanSortMode(value);
    setSortMode(nextMode);
    if (typeof window === "undefined") return;
    // replaceState aggiorna l'URL senza ricaricare i dati dal server
    const url = new URL(window.location.href);
    if (nextMode === "default") {
      url.searchParams.delete(KANBAN_SORT_QUERY_PARAM);
    } else {
      url.searchParams.set(KANBAN_SORT_QUERY_PARAM, nextMode);
    }
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);
  const { siteId } = useSiteId(domain);
  const safeCategories = (Array.isArray(categories) ? categories : []).filter(
    (category: { name?: string | null }) =>
      !isArchivedSellCategoryName(category?.name)
  );
  const shouldPersistCardConfigLocally =
    process.env.NEXT_PUBLIC_ENABLE_CARD_PREFS === "true";

  const [tasks, setTasks] = useState(() => {
    // Ensure initialTasks is always an array
    return Array.isArray(initialTasks) ? initialTasks : [];
  });
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [allCategoriesSelected, setAllCategoriesSelected] = useState(true);
  const [cardFieldConfig, setCardFieldConfig] = useState<CardFieldConfig>(() =>
    normalizeCardFieldConfig(
      kanban?.card_field_config || kanban?.cardFieldConfig || DEFAULT_CARD_FIELD_CONFIG
    )
  );
  const [isCardConfigDialogOpen, setIsCardConfigDialogOpen] = useState(false);
  const [draftCardFieldConfig, setDraftCardFieldConfig] =
    useState<CardFieldConfig>(DEFAULT_CARD_FIELD_CONFIG);

  const sortedColumns = useMemo(
    () =>
      [...(kanban?.columns || [])].sort(
        (a: any, b: any) => (a.position || 0) - (b.position || 0)
      ),
    [kanban?.columns]
  );

  const boardColumnsWidthRem = useMemo(() => {
    const count = sortedColumns.length;
    if (count <= 0) return 72;
    return count * 18 + (count - 1) * 1;
  }, [sortedColumns.length]);

  // Sync tasks state when kanban changes (e.g., user clicks on a different kanban)
  // This is needed because useState only uses the initial value on first render
  useEffect(() => {
    if (Array.isArray(initialTasks)) {
      setTasks(initialTasks);
    } else {
      setTasks([]);
    }
  }, [kanban?.id]); // Reset when kanban changes

  // Function to refetch tasks from the API
  const refetchTasks = useCallback(async () => {
    try {
      if (!kanban?.id) {
        safeSetTasks([]);
        return;
      }

      const headers: HeadersInit = {};
      if (siteId) {
        headers["x-site-id"] = siteId;
      }

      const response = await fetch(`/api/kanban/tasks?kanbanId=${kanban.id}`, {
        headers,
        cache: "no-store",
      });

      if (response.ok) {
        const data = await response.json();
        safeSetTasks(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      logger.error("Error refetching tasks:", error);
    }
  }, [siteId, kanban?.id]);

  // Debounce realtime-driven refetches: a burst of Task changes (a multi-card
  // move, another user working the board, cascading updates) would otherwise
  // trigger one full /api/kanban/tasks round-trip per event. Collapse them into
  // a single refetch on the trailing edge.
  const refetchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedRefetchTasks = useCallback(() => {
    if (refetchDebounceRef.current) {
      clearTimeout(refetchDebounceRef.current);
    }
    refetchDebounceRef.current = setTimeout(() => {
      refetchDebounceRef.current = null;
      refetchTasks();
    }, 400);
  }, [refetchTasks]);

  useEffect(() => {
    return () => {
      if (refetchDebounceRef.current) {
        clearTimeout(refetchDebounceRef.current);
        refetchDebounceRef.current = null;
      }
    };
  }, []);

  // 🔄 Subscribe to realtime updates - when another user moves a card, we see it
  useRealtimeKanban(siteId, (payload) => {
    const currentKanbanId = Number(kanban?.id);
    const affectedKanbanIds = [payload.new?.kanbanId, payload.old?.kanbanId]
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));

    if (
      Number.isFinite(currentKanbanId) &&
      affectedKanbanIds.length > 0 &&
      !affectedKanbanIds.includes(currentKanbanId)
    ) {
      return;
    }

    logger.debug("Received realtime update:", payload.eventType);
    debouncedRefetchTasks();
  });
  const [openModal, setOpenModal] = useState<string | null>(null);
  const [setEditModalOpen] = useState<boolean>(false);
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [lastAction, setLastAction] = useState<{
    card: any;
    from: any;
    to: any;
  } | null>(null);

  // State for move confirmation (IMBALLAGGIO and special columns)
  const [showMoveConfirm, setShowMoveConfirm] = useState(false);
  const [pendingMove, setPendingMove] = useState<{
    cardId: number;
    columnId: number;
    columnIdentifier: string;
    columnType: string;
    columnTitle: string;
    confirmationType:
      | "imballaggio"
      | "won"
      | "lost"
      | "production"
      | "invoicing";
  } | null>(null);

  // State for offer follow-up dialog
  const [showFollowUpDialog, setShowFollowUpDialog] = useState(false);
  const [selectedOfferTask, setSelectedOfferTask] = useState<Task | null>(null);
  const [lostReason, setLostReason] = useState<string>("");
  const [lostCompetitorName, setLostCompetitorName] = useState<string>("");
  const [useCustomCompetitor, setUseCustomCompetitor] = useState(false);
  const [competitorSuggestions, setCompetitorSuggestions] = useState<string[]>([]);

  // State for draft completion dialog
  const [showDraftCompletion, setShowDraftCompletion] = useState(false);
  const [draftTask, setDraftTask] = useState<Task | null>(null);
  const [draftTargetColumn, setDraftTargetColumn] = useState<{
    id: number;
    identifier: string;
  } | null>(null);

  // Check if this is an offer kanban
  const isOfferKanban =
    kanban?.is_offer_kanban || kanban?.isOfferKanban || false;
  const isInvoicingKanban = isFatturazioneKanban(kanban);

  const cardFieldStorageKey = useRef<string | null>(null);

  const updateTaskInState = useCallback((updatedTask: any) => {
    if (!updatedTask?.id) return;
    safeSetTasks(
      tasks.map((task) =>
        task.id === updatedTask.id
          ? {
              ...task,
              ...updatedTask,
              column: updatedTask.kanban_columns || task.column,
            }
          : task
      )
    );
    if (selectedOfferTask?.id === updatedTask.id) {
      setSelectedOfferTask((current) =>
        current ? { ...current, ...updatedTask } : current
      );
    }
  }, [tasks, selectedOfferTask]);

  // Handler for mini card click in offer kanban
  const handleMiniCardClick = useCallback((task: Task) => {
    setSelectedOfferTask(task);
    setShowFollowUpDialog(true);
  }, []);

  useEffect(() => {
    if (!showMoveConfirm || pendingMove?.confirmationType !== "lost") {
      return;
    }

    const loadCompetitors = async () => {
      try {
        const headers: HeadersInit = {};
        if (siteId) {
          headers["x-site-id"] = siteId;
        }
        const response = await fetch("/api/competitors", { headers });
        if (!response.ok) return;
        const data = await response.json();
        const suggestions = Array.isArray(data?.competitors) ? data.competitors : [];
        setCompetitorSuggestions(suggestions);
        setUseCustomCompetitor(suggestions.length === 0);
      } catch (error) {
        logger.error("Error loading competitors:", error);
      }
    };

    loadCompetitors();
  }, [showMoveConfirm, pendingMove, siteId]);

  // Optimize moveCard function
  const moveCard = async (
    id: any,
    column: any,
    columnName: any,
    extraData?: {
      lossReason?: string;
      lossCompetitorName?: string;
    }
  ) => {
    const isPreviewMode =
      tasks?.length > 0 && tasks.some((task) => task.isPreview);
    if (isPreviewMode) {
      toast({
        variant: "destructive",
        title: "Modalità anteprima",
        description:
          "Non puoi spostare le card mentre sei in modalità anteprima. Rimuovi l'anteprima prima.",
      });
      return;
    }

    setLoading(true);
    try {
      // Optimistically update the UI
      if (!Array.isArray(tasks)) {
        logger.error("Tasks is not an array:", tasks);
        throw new Error("Tasks data is not available");
      }

      const updatedTasks = tasks.map((card) => {
        if (card.id === id) {
          const previousColumn = card.column;
          const previousColumnName = card.column?.identifier;
          setLastAction({
            card: { ...card },
            from: { id: previousColumn?.id, name: previousColumnName },
            to: { id: column, name: columnName },
          });

          return {
            ...card,
            kanbanColumnId: column,
            column: { id: column, identifier: columnName },
          };
        }
        return card;
      });

      safeSetTasks(updatedTasks);

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };

      // Add site_id header if available
      if (siteId) {
        headers["x-site-id"] = siteId;
      }

      const response = await fetch("/api/kanban/tasks/move", {
        method: "POST",
        body: JSON.stringify({
          id: id,
          column: column,
          columnName: columnName,
          ...extraData,
        }),
        headers,
      });

      if (!response.ok) {
        const errorData = await response.json();
        logger.error("Move card error:", errorData);
        throw new Error(
          `Failed to move card: ${response.status} - ${JSON.stringify(
            errorData
          )}`
        );
      }

      const responseData = await response.json();

      // Update the card with ALL server response data to ensure persistence
      // This is critical for maintaining data consistency after moves
      const finalTasks = updatedTasks.map((card) => {
        if (card.id === id && responseData.data) {
          // Merge all server response data with local card data
          // Server data takes precedence for persisted fields
          return {
            ...card,
            ...responseData.data,
            // Ensure column object is properly set
            column: responseData.data.kanban_columns || card.column,
            // Keep the kanbanColumnId in sync
            kanbanColumnId: responseData.data.kanbanColumnId || column,
          };
        }
        return card;
      });

      safeSetTasks(finalTasks);

      if (responseData.qc?.length > 0 && responseData.pc?.length > 0) {
        toast({
          description: `QC e Packing creati`,
        });
      } else {
        toast({
          description: `Progetto spostato correttamente`,
        });
      }

      // Save state after successful move.
      // Il dominio va passato: senza, saveState() legge i Task di tutti gli
      // spazi. Con la RLS attiva ne leggerebbe comunque solo quelli
      // accessibili, ma lo snapshot resterebbe sporco fra spazi diversi.
      await saveState(domain);
    } catch (error) {
      console.error("Error moving card:", error);
      // Revert optimistic update on error
      if (lastAction && Array.isArray(tasks)) {
        const revertedTasks = tasks.map((card) => {
          if (card.id === id) {
            return {
              ...card,
              kanbanColumnId: lastAction.from.id,
              column: { id: lastAction.from.id, name: lastAction.from.name },
            };
          }
          return card;
        });
        safeSetTasks(revertedTasks);
      }

      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      toast({
        variant: "destructive",
        title: "Errore",
        description: `Impossibile spostare la card: ${errorMessage}`,
      });
    } finally {
      setLoading(false);
    }
  };

  // true = "Chiudi tutte le tab" attivo (default all'apertura del Kanban)
  // false = "Apri tutte le tab" attivo
  // Le card si aprono sempre in modalità ridotta quando si entra in una Kanban.
  const [areAllTabsClosed, setAreAllTabsClosed] = useState<boolean | null>(true);

  const closeAllTabs = () => {
    // Toggle: null -> true -> false -> true -> false...
    if (areAllTabsClosed === null || areAllTabsClosed === false) {
      setAreAllTabsClosed(true);
    } else {
      setAreAllTabsClosed(false);
    }
  };

  // Determina il testo del pulsante
  const isTabsToggleActive = areAllTabsClosed !== null;
  const showOpenAllText = areAllTabsClosed === true;

  // REMOVED: Duplicate polling system - using the optimized checkForUpdates system instead

  const undoLastMove = () => {
    if (lastAction) {
      // Call your moveCard function to move the card back to its original column
      moveCard(lastAction.card.id, lastAction.from.id, lastAction.from.name);
    }
  };

  const isPreviewMode =
    initialTasks?.length > 0 && initialTasks.some((task) => task.isPreview);

  const isSomeCategoriesSelected =
    selectedCategories.length > 0 && !allCategoriesSelected;

  const handleCategoryToggle = useCallback((categoryId: number) => {
    setAllCategoriesSelected(false);
    setSelectedCategories((prev) => {
      if (prev.includes(categoryId)) {
        return prev.filter((id) => id !== categoryId);
      }

      return [...prev, categoryId];
    });
  }, []);

  const handleSelectAllCategories = useCallback(
    (checked: boolean) => {
      setAllCategoriesSelected(checked);
      setSelectedCategories(checked ? [] : safeCategories.map((cat) => cat.id));
    },
    [safeCategories]
  );

  const filteredTasks = useMemo(
    () =>
      Array.isArray(tasks)
        ? tasks.filter((task: any) => {
            if (allCategoriesSelected) {
              return true;
            }

            if (selectedCategories.length === 0) {
              return false;
            }

            const taskCategoryIds = getTaskCategoryIds(task);
            return taskCategoryIds.some((categoryId) =>
              selectedCategories.includes(categoryId)
            );
          })
        : [],
    [tasks, allCategoriesSelected, selectedCategories]
  );

  useEffect(() => {
    const key = kanban?.id ? `kanban-card-fields-${kanban.id}` : null;
    cardFieldStorageKey.current = key;

    const serverConfig = normalizeCardFieldConfig(
      kanban?.card_field_config || kanban?.cardFieldConfig || DEFAULT_CARD_FIELD_CONFIG
    );

    if (!key) {
      setCardFieldConfig(serverConfig);
      return;
    }

    if (shouldPersistCardConfigLocally) {
      try {
        const savedConfig = localStorage.getItem(key);
        if (!savedConfig) {
          setCardFieldConfig(serverConfig);
          return;
        }

        const parsed = JSON.parse(savedConfig);
        setCardFieldConfig(normalizeCardFieldConfig(parsed));
      } catch (error) {
        logger.warn("Error loading card field config:", error);
        setCardFieldConfig(serverConfig);
      }
      return;
    }

    setCardFieldConfig(serverConfig);
  }, [
    kanban?.id,
    kanban?.card_field_config,
    kanban?.cardFieldConfig,
    shouldPersistCardConfigLocally,
  ]);

  const toggleCardField = useCallback(
    (mode: CardDisplayMode, field: CardDisplayField) => {
      setDraftCardFieldConfig((current) => ({
        ...current,
        [mode]: {
          ...current[mode],
          [field]: !current[mode][field],
        },
      }));
    },
    []
  );

  const openCardConfigDialog = useCallback(() => {
    setDraftCardFieldConfig({
      normal: { ...cardFieldConfig.normal },
      small: { ...cardFieldConfig.small },
    });
    setIsCardConfigDialogOpen(true);
  }, [cardFieldConfig]);

  const saveCardConfig = useCallback(async () => {
    const normalizedConfig = normalizeCardFieldConfig(draftCardFieldConfig);
    setCardFieldConfig(normalizedConfig);
    const key = cardFieldStorageKey.current;
    if (key && shouldPersistCardConfigLocally) {
      try {
        localStorage.setItem(key, JSON.stringify(normalizedConfig));
      } catch (error) {
        logger.warn("Error saving card field config:", error);
      }
    }

    if (kanban?.id) {
      const result = await saveKanbanCardConfig(kanban.id, normalizedConfig, domain);
      if (!result.success) {
        toast({
          variant: "destructive",
          description:
            "Configurazione salvata solo in locale. Errore sync online: " +
            (result.error || "sconosciuto"),
        });
      }
    }

    setIsCardConfigDialogOpen(false);
    toast({
      description: "Preferenze card progetto salvate.",
    });
  }, [draftCardFieldConfig, toast, kanban?.id, domain, shouldPersistCardConfigLocally]);

  const resetKanbanPreferences = useCallback(() => {
    try {
      if (typeof window === "undefined") return;
      const prefixesToRemove = [
        "isSmall-",
        "card-cover-preference-",
        "kanban-card-fields-",
      ];
      const keysToRemove: string[] = [];
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const storageKey = window.localStorage.key(index);
        if (!storageKey) continue;
        if (prefixesToRemove.some((prefix) => storageKey.startsWith(prefix))) {
          keysToRemove.push(storageKey);
        }
      }
      keysToRemove.forEach((storageKey) =>
        window.localStorage.removeItem(storageKey)
      );
      toast({
        description:
          keysToRemove.length > 0
            ? `Reset preferenze kanban completato (${keysToRemove.length} chiavi rimosse). Ricarico...`
            : "Nessuna preferenza kanban in locale. Ricarico per sicurezza...",
      });
      setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete(KANBAN_SORT_QUERY_PARAM);
        window.location.replace(url.toString());
      }, 400);
    } catch (error) {
      logger.warn("Error resetting kanban preferences:", error);
      toast({
        variant: "destructive",
        description: "Errore durante il reset preferenze kanban.",
      });
    }
  }, [toast]);

  const handleSaveKanban = async (kanbanData: any) => {
    try {
      // Use the domain passed as prop instead of window.location.hostname
      await saveKanban(kanbanData, domain);
      // Refresh the page to get the updated kanban data
      window.location.reload();
    } catch (error) {
      console.error("Error saving kanban:", error);
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Si è verificato un errore durante il salvataggio del kanban";
      toast({
        variant: "destructive",
        title: "Errore",
        description: message,
      });
      // Re-throw so the modal stays open and user can fix the data
      throw error;
    }
  };

  // Safe setTasks function that ensures tasks is always an array
  const safeSetTasks = (newTasks: any) => {
    if (Array.isArray(newTasks)) {
      setTasks(newTasks);
    } else {
      logger.warn("Attempted to set non-array tasks:", newTasks);
      setTasks([]);
    }
  };

  // Configure sensors for mouse and touch
  const mouseSensor = useSensor(MouseSensor, {
    activationConstraint: {
      distance: 10,
    },
  });

  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: {
      delay: 250,
      tolerance: 5,
    },
  });

  const sensors = useSensors(mouseSensor, touchSensor);
  const { isDragLocked } = useKanbanDndLock();
  useLockKanbanDnd(
    showMoveConfirm || showFollowUpDialog || showDraftCompletion
  );

  // Handle drag end event
  const handleDragEnd = async (event: DragEndEvent) => {
    if (isDragLocked) return;

    const { active, over } = event;

    if (!over) return;

    const cardId = parseInt(active.id as string);
    const activeData = active.data.current;
    const overData = over.data.current;

    // Extract column info from droppable
    const columnId = overData?.columnId;
    const columnIdentifier = overData?.columnIdentifier;
    const columnType = overData?.columnType || "normal";
    const columnTitle = overData?.columnTitle || columnIdentifier;

    if (!columnId || !columnIdentifier) return;

    // Skip if card is already in this column
    if (activeData?.fromColumn === columnIdentifier) return;

    // Check if this is a draft being moved out of TODO (first column)
    const task = tasks.find((t) => t.id === cardId);
    const isMovingFromFirstColumn = activeData?.fromColumnPosition === 1;

    if (
      task &&
      isOfferKanban &&
      isMovingFromFirstColumn &&
      isOfferDraftIncomplete(task)
    ) {
      // Show draft completion dialog only for incomplete legacy drafts
      setDraftTask(task);
      setDraftTargetColumn({ id: columnId, identifier: columnIdentifier });
      setShowDraftCompletion(true);
      return;
    }

    // Check if moving to special columns - show confirmation
    const specialColumnTypes = ["won", "lost", "production", "invoicing"];
    const isSpecialColumn = specialColumnTypes.includes(columnType);
    const isImballaggio =
      columnIdentifier.includes("IMBALL") ||
      activeData?.fromColumn?.includes("IMBALL");

    if (isSpecialColumn) {
      setPendingMove({
        cardId,
        columnId,
        columnIdentifier,
        columnType,
        columnTitle,
        confirmationType: columnType as
          | "won"
          | "lost"
          | "production"
          | "invoicing",
      });
      setShowMoveConfirm(true);
      return;
    }

    if (isImballaggio) {
      setPendingMove({
        cardId,
        columnId,
        columnIdentifier,
        columnType,
        columnTitle,
        confirmationType: "imballaggio",
      });
      setShowMoveConfirm(true);
      return;
    }

    // Otherwise proceed with move
    await moveCard(cardId, columnId, columnIdentifier);
  };

  // Handle move confirmation
  const handleMoveConfirm = async () => {
    if (pendingMove) {
      if (pendingMove.confirmationType === "lost" && !lostReason) {
        toast({
          variant: "destructive",
          title: "Motivazione richiesta",
          description: "Seleziona la motivazione della perdita prima di continuare.",
        });
        return;
      }

      await moveCard(
        pendingMove.cardId,
        pendingMove.columnId,
        pendingMove.columnIdentifier,
        pendingMove.confirmationType === "lost"
          ? {
              lossReason: lostReason,
              lossCompetitorName: lostCompetitorName,
            }
          : undefined
      );
      setShowMoveConfirm(false);
      setPendingMove(null);
      setLostReason("");
      setLostCompetitorName("");
      setUseCustomCompetitor(false);
    }
  };

  const handleMoveCancel = () => {
    setShowMoveConfirm(false);
    setPendingMove(null);
    setLostReason("");
    setLostCompetitorName("");
    setUseCustomCompetitor(false);
  };

  // Get confirmation message based on type
  const getConfirmationMessage = () => {
    if (!pendingMove) return { title: "", description: "" };

    switch (pendingMove.confirmationType) {
      case "won":
        return {
          title: "🎉 Conferma Offerta Vinta",
          description: `Stai per spostare questo progetto in "${pendingMove.columnTitle}". L'offerta verrà marcata come vinta e verrà creata una copia nella kanban avor.`,
        };
      case "lost":
        return {
          title: "❌ Conferma Offerta Persa",
          description: `Stai per spostare questo progetto in "${pendingMove.columnTitle}". L'offerta verrà marcata come persa e sarà archiviata automaticamente.`,
        };
      case "production":
        return {
          title: "🔧 Conferma Invio a Produzione",
          description: `Stai per spostare questo progetto in "${pendingMove.columnTitle}". Il progetto verrà trasferito nella kanban di produzione corrispondente al tipo di prodotto.`,
        };
      case "invoicing":
        return {
          title: "📄 Conferma Fatturazione",
          description: `Stai per spostare questo progetto in "${pendingMove.columnTitle}". Il progetto verrà trasferito nella kanban fatture e verrà generato un nuovo codice fattura.`,
        };
      case "imballaggio":
        return {
          title: "📦 Conferma Spostamento Imballaggio",
          description: `Stai per spostare questo elemento in "${pendingMove.columnTitle}".`,
        };
      default:
        return {
          title: "Conferma Spostamento",
          description: `Stai per spostare questo progetto in "${pendingMove.columnTitle}".`,
        };
    }
  };

  // Function to determine if text should be black or white based on background color
  const getContrastColor = (hexColor: string): string => {
    // Default to white if no color provided
    if (!hexColor) return "#ffffff";

    // Remove # if present
    const hex = hexColor.replace("#", "");

    // Convert to RGB
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);

    // Calculate relative luminance using WCAG formula
    // https://www.w3.org/TR/WCAG20-TECHS/G17.html
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    // Return black for light backgrounds, white for dark backgrounds
    return luminance > 0.5 ? "#000000" : "#ffffff";
  };

  return (
    <DndContext
      sensors={isDragLocked ? [] : sensors}
      collisionDetection={pointerWithin}
      autoScroll={!isDragLocked}
      onDragEnd={handleDragEnd}
    >
      <div
        className={`flex flex-col h-full overflow-hidden${
          isDragLocked ? " pointer-events-none" : ""
        }`}
      >
        {kanban && (
          <div className="shrink-0 w-full pt-4 pb-2 px-8 overflow-x-auto">
            <div style={{ width: `${boardColumnsWidthRem}rem` }} className="min-w-max">
              <div className="dashboard-panel sticky top-0 z-20 p-3 backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {uiV2 ? (
                    <div className="flex min-w-[260px] flex-1 items-center gap-3">
                      {(() => {
                        const IconComponent = getKanbanIcon(kanban.icon);
                        return (
                          <span
                            className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-card)]"
                            style={{
                              backgroundColor: kanban.color || "#1e293b",
                              color: getContrastColor(kanban.color || "#1e293b"),
                            }}
                          >
                            <IconComponent className="h-6 w-6" aria-hidden />
                          </span>
                        );
                      })()}
                      <div className="min-w-0">
                        <h1 className="truncate text-[length:var(--v2-fs-page-title)] font-bold leading-tight">
                          {kanban.title}
                        </h1>
                        {(() => {
                          const closed = new Set(
                            (kanban.columns || [])
                              .filter((c: any) => c.column_type === "won" || c.column_type === "lost")
                              .map((c: any) => String(c.id)),
                          );
                          const all = (tasks as any[]).filter((t) => !t.archived);
                          const open = all.filter((t) => !closed.has(String(t.kanbanColumnId)));
                          const openValue = cardValueV2(
                            open.reduce((sum, t) => sum + (Number(t.sellPrice) || 0), 0),
                          );
                          const isOffer = Boolean((kanban as any).is_offer_kanban);
                          const noun = isOffer ? "offerte" : "progetti";
                          const openWord = isOffer
                            ? open.length === 1 ? "aperta" : "aperte"
                            : open.length === 1 ? "aperto" : "aperti";
                          return (
                            <p className="m-0 text-[length:var(--v2-fs-body)] text-muted-foreground">
                              {[
                                (kanban as any).category?.name,
                                `${all.length} ${noun}, ${open.length} ${openWord}${openValue ? ` per ${openValue}` : ""}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          );
                        })()}
                      </div>
                    </div>
                  ) : (
                  <div
                    className="flex min-w-[260px] flex-1 items-center gap-3 rounded-xl px-4 py-3 shadow-sm"
                    style={{
                      backgroundColor: kanban.color || "#1e293b",
                      color: getContrastColor(kanban.color || "#1e293b"),
                    }}
                  >
                    {(() => {
                      const IconComponent = getKanbanIcon(kanban.icon);
                      return (
                        <IconComponent
                          className="h-6 w-6 shrink-0"
                          style={{
                            color: getContrastColor(kanban.color || "#1e293b"),
                          }}
                        />
                      );
                    })()}
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-75">
                        Kanban operativo
                      </p>
                      <h1 className="truncate text-2xl font-bold leading-tight">
                        {kanban.title.toUpperCase()}
                      </h1>
                    </div>
                  </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <div className="flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/40 p-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 rounded-lg px-3 text-xs font-semibold"
                        onClick={closeAllTabs}
                        title={
                          showOpenAllText
                            ? "Apri tutte le tab"
                            : "Chiudi tutte le tab"
                        }
                      >
                        <X className="h-4 w-4" />
                        {showOpenAllText ? "Apri tab" : "Chiudi tab"}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 rounded-lg px-3 text-xs font-semibold disabled:cursor-not-allowed"
                        onClick={undoLastMove}
                        disabled={!lastAction}
                        title="Annulla ultima azione"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Annulla
                      </Button>
                    </div>

                    <KanbanManagementModal
                      kanban={kanban}
                      onSave={handleSaveKanban}
                      mode="edit"
                      hasTasks={tasks.length > 0}
                      domain={domain}
                      trigger={
                        <Button
                          variant="default"
                          size="sm"
                          className="h-9 rounded-lg px-4 text-xs font-semibold shadow-sm"
                        >
                          Modifica Kanban
                        </Button>
                      }
                    />
                  </div>
                </div>

                <div className="dashboard-panel-inner mt-3 px-3 py-3">
                  <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                  {safeCategories.length > 0 && uiV2 ? (
                    /* UI v2: categorie come pastiglie (pallino + nome), «Tutte» prima. */
                    <div
                      className="flex min-w-[240px] flex-1 flex-wrap items-center gap-2 pr-2"
                      role="group"
                      aria-label="Categorie"
                    >
                      <button
                        type="button"
                        aria-pressed={allCategoriesSelected}
                        onClick={() => handleSelectAllCategories(true)}
                        className={cn(
                          "inline-flex h-8 items-center whitespace-nowrap rounded-full border px-3 text-[length:var(--v2-fs-secondary)] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          allCategoriesSelected
                            ? "border-foreground/40 bg-foreground/10 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        Tutte
                      </button>
                      {safeCategories.map((category) => {
                        const pressed = !allCategoriesSelected && selectedCategories.includes(category.id);
                        return (
                          <button
                            key={category.id}
                            type="button"
                            aria-pressed={pressed}
                            onClick={() =>
                              // Togliendo l'ultima categoria si torna a «Tutte», mai a una board vuota.
                              pressed && selectedCategories.length === 1
                                ? handleSelectAllCategories(true)
                                : handleCategoryToggle(category.id)
                            }
                            className={cn(
                              "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-[length:var(--v2-fs-secondary)] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              pressed
                                ? "border-foreground/40 bg-foreground/10 text-foreground"
                                : "border-border text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <span
                              aria-hidden
                              className="h-2.5 w-2.5 shrink-0 rounded-full bg-muted-foreground"
                              style={category.color ? { backgroundColor: category.color } : undefined}
                            />
                            {category.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : safeCategories.length > 0 ? (
                    <div className="flex min-w-[240px] flex-1 items-start gap-3 pr-2">
                      <span className="shrink-0 rounded-full bg-background px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                        Categoria
                      </span>
                      <div className="flex max-h-20 flex-wrap items-center gap-x-3 gap-y-2 overflow-y-auto pr-1">
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id="all-project-types"
                            checked={
                              isSomeCategoriesSelected
                                ? "indeterminate"
                                : allCategoriesSelected
                            }
                            onCheckedChange={(checked) =>
                              handleSelectAllCategories(checked === true)
                            }
                          />
                          <Label
                            htmlFor="all-project-types"
                            className="cursor-pointer text-sm font-medium"
                          >
                            Tutte le categorie
                          </Label>
                        </div>
                        {safeCategories.map((category) => {
                          const isSelected = selectedCategories.includes(category.id);

                          return (
                            <div
                              key={category.id}
                              className="flex items-center space-x-2"
                            >
                              <Checkbox
                                id={`project-type-${category.id}`}
                                checked={isSelected}
                                onCheckedChange={() =>
                                  handleCategoryToggle(category.id)
                                }
                              />
                              <Label
                                htmlFor={`project-type-${category.id}`}
                                className="flex cursor-pointer items-center gap-2 rounded-full bg-background/70 px-2 py-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                              >
                                {category.color && (
                                  <span
                                    className="h-3 w-3 shrink-0 rounded-full"
                                    style={{ backgroundColor: category.color }}
                                  />
                                )}
                                {category.name}
                              </Label>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">Categorie non configurate</div>
                  )}

                  <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                    <Select value={sortMode} onValueChange={handleSortModeChange}>
                      <SelectTrigger
                        className={cn(
                          uiV2 ? "h-9 w-auto min-w-[190px] gap-2 whitespace-nowrap rounded-lg text-xs" : "h-9 w-[190px] rounded-lg text-xs",
                          sortMode !== "default" &&
                            "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-100",
                        )}
                        aria-label="Ordina le card"
                        title="Ordina le card in tutte le colonne"
                      >
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <ArrowDownWideNarrow className="h-3.5 w-3.5 shrink-0" />
                          <span className="text-muted-foreground">Ordina:</span>
                          <SelectValue />
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        {KANBAN_SORT_MODES.map((mode) => (
                          <SelectItem key={mode} value={mode} className="text-xs">
                            {KANBAN_SORT_LABELS[mode]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetKanbanPreferences}
                      className="h-9 rounded-lg text-xs"
                      title="Reset preferenze locali kanban (isSmall, cover, configurazione campi card, ordinamento)"
                    >
                      <Eraser className="mr-2 h-3.5 w-3.5" />
                      Reset preferenze
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={openCardConfigDialog}
                      className="h-9 rounded-lg text-xs"
                    >
                      <FileEdit className="mr-2 h-3.5 w-3.5" />
                      Configura campi card
                    </Button>
                  </div>
                </div>
              </div>
              </div>
            </div>

            <Dialog open={isCardConfigDialogOpen} onOpenChange={setIsCardConfigDialogOpen}>
              <DialogContent className="max-h-[88vh] overflow-hidden sm:max-w-[760px]">
                <DialogHeader>
                  <DialogTitle>Configurazione Card Progetto</DialogTitle>
                  <DialogDescription>
                    Modifica i campi visibili nella versione estesa/ridotta delle card.
                  </DialogDescription>
                </DialogHeader>
                <div className="max-h-[62vh] space-y-4 overflow-y-auto pr-1">
                  {(["normal", "small"] as CardDisplayMode[]).map((mode) => (
                    <div key={mode} className="space-y-3 rounded-xl border bg-muted/20 p-4">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {mode === "normal" ? "Versione estesa" : "Versione ridotta"}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {mode === "normal"
                            ? "Campi mostrati quando la card è aperta."
                            : "Campi mostrati nella card compatta."}
                        </p>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(Object.keys(CARD_FIELD_LABELS) as CardDisplayField[])
                          .filter((field) => field !== "image")
                          .filter((field) => uiV2 || !UI_V2_ONLY_CARD_FIELDS.includes(field))
                          .map((field) => {
                          const checked = draftCardFieldConfig[mode][field];
                          return (
                            <button
                              key={`${mode}-${field}`}
                              type="button"
                              onClick={() => toggleCardField(mode, field)}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                checked
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                  : "border-slate-300 bg-background text-slate-500 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                              }`}
                            >
                              <span>{CARD_FIELD_LABELS[field]}</span>
                              {checked && <Check className="h-3.5 w-3.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-end gap-2 border-t pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsCardConfigDialogOpen(false)}
                    >
                      Annulla
                    </Button>
                    <Button type="button" onClick={saveCardConfig}>
                      Salva configurazione
                    </Button>
                  </div>
              </DialogContent>
            </Dialog>
          </div>
        )}
        {kanban ? (
          <div
            className={`${
              loading ? "opacity-50" : ""
            } flex-1 overflow-x-auto overflow-y-hidden px-8 py-4 transition-all duration-500`}
          >
            <div
              className="flex h-full min-h-0 min-w-max items-stretch gap-4"
              style={{ width: `${boardColumnsWidthRem}rem` }}
            >
              {sortedColumns.map((column: KanbanColumn) => {
                  // Ensure tasks is an array before filtering
                  const columnCards = Array.isArray(filteredTasks)
                    ? filteredTasks.filter(
                        (task: Task) =>
                          // @ts-expect-error Task is enriched with joined column data at runtime.
                          task?.column?.identifier === column.identifier &&
                          task.archived !== true
                      )
                    : [];

                  return (
                    <Column
                      key={column.id}
                      column={column}
                      data={{ clients, products, categories }}
                      cards={columnCards}
                      moveCard={moveCard}
                      openModal={openModal}
                      setOpenModal={setOpenModal}
                      setEditModalOpen={setEditModalOpen}
                      history={history}
                      areAllTabsClosed={areAllTabsClosed}
                      isPreviewMode={isPreviewMode}
                      kanban={kanban}
                      domain={domain}
                      isOfferKanban={isOfferKanban}
                      isInvoicingKanban={isInvoicingKanban}
                      onMiniCardClick={handleMiniCardClick}
                      onTaskCreated={refetchTasks}
                      onTaskDeleted={refetchTasks}
                      cardFieldConfig={cardFieldConfig}
                      sortMode={sortMode}
                    />
                  );
                })}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-4">
              <h1 className="font-bold text-2xl mb-2">
                Nessuna Board {name} impostata!
              </h1>
              <p className="mb-4">
                Seleziona un kanban esistente dal menu laterale o creane uno
                nuovo
              </p>
              <KanbanManagementModal
                kanban={null}
                onSave={handleSaveKanban}
                mode="create"
                hasTasks={false}
                domain={domain}
                trigger={
                  <Button variant="default" size="lg">
                    <Plus className="h-4 w-4 mr-2" />
                    Crea Nuovo Kanban
                  </Button>
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Move Confirmation Dialog */}
      <AlertDialog open={showMoveConfirm} onOpenChange={setShowMoveConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {getConfirmationMessage().title}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {getConfirmationMessage().description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pendingMove?.confirmationType === "lost" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Motivazione</label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                >
                  <option value="">Seleziona motivazione...</option>
                  {OFFER_LOSS_REASON_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Competitor
                </label>
                {competitorSuggestions.length > 0 && (
                  <Select
                    value={useCustomCompetitor ? "__custom__" : lostCompetitorName || "__none__"}
                    onValueChange={(value) => {
                      if (value === "__custom__") {
                        setUseCustomCompetitor(true);
                        setLostCompetitorName("");
                        return;
                      }
                      if (value === "__none__") {
                        setUseCustomCompetitor(false);
                        setLostCompetitorName("");
                        return;
                      }
                      setUseCustomCompetitor(false);
                      setLostCompetitorName(value);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleziona competitor..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Nessun competitor</SelectItem>
                      {competitorSuggestions.map((competitor) => (
                        <SelectItem key={competitor} value={competitor}>
                          {competitor}
                        </SelectItem>
                      ))}
                      <SelectItem value="__custom__">Inserisci competitor</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {(useCustomCompetitor || competitorSuggestions.length === 0) && (
                  <Input
                    value={lostCompetitorName}
                    onChange={(e) => setLostCompetitorName(e.target.value)}
                    placeholder="Inserisci il competitor se non presente in elenco"
                  />
                )}
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleMoveCancel}>
              Annulla
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleMoveConfirm}>
              Conferma
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Offer Follow-up Dialog */}
      {isOfferKanban && (
        <OfferFollowUpDialog
          open={showFollowUpDialog}
          onOpenChange={setShowFollowUpDialog}
          task={selectedOfferTask}
          columns={kanban?.columns || []}
          onMoveCard={async (taskId, columnId, columnIdentifier) => {
            await moveCard(taskId, columnId, columnIdentifier);
            // Refetch tasks to update the sent_date if needed
            await refetchTasks();
          }}
          domain={domain}
          onTaskUpdated={updateTaskInState}
        />
      )}

      {/* Draft Completion Dialog */}
      {isOfferKanban && (
        <DraftCompletionWizard
          open={showDraftCompletion}
          onOpenChange={(open) => {
            setShowDraftCompletion(open);
            if (!open) {
              setDraftTask(null);
              setDraftTargetColumn(null);
            }
          }}
          task={draftTask}
          clients={clients}
          products={products}
          categories={categories}
          targetColumnId={draftTargetColumn?.id || 0}
          targetColumnIdentifier={draftTargetColumn?.identifier || ""}
          onComplete={async (taskId, columnId, columnIdentifier) => {
            await moveCard(taskId, columnId, columnIdentifier);
            await refetchTasks();
            setShowDraftCompletion(false);
            setDraftTask(null);
            setDraftTargetColumn(null);
          }}
          domain={domain}
        />
      )}
    </DndContext>
  );
}

function KanbanBoard(props: KanbanBoardTypes) {
  return (
    <KanbanDndLockProvider>
      <KanbanBoardInner {...props} />
    </KanbanDndLockProvider>
  );
}

export default KanbanBoard;
