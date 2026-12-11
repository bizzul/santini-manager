"use client";
import React, { useCallback, useEffect, useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { useDraggable } from "@dnd-kit/core";
import { useKanbanDndLock, useLockKanbanDnd } from "./kanban-dnd-lock";
import { CSS } from "@dnd-kit/utilities";
import {
  Action,
  Client,
  Task,
} from "@/types/supabase";
import { DateManager } from "../../package/utils/dates/date-manager";
import { logger } from "@/lib/logger";
import { cn, formatLocalDate, parseLocalDate, startOfLocalDay } from "@/lib/utils";
import {
  MapPin,
  Copy,
  Trash2,
  Archive,
  Users,
  Truck,
  Cog,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { useToast } from "../ui/use-toast";
import { Badge } from "../ui/badge";
import { ManagerGuideButton } from "@/components/manager-guide";
import { useUserContext } from "@/hooks/use-user-context";
import { useRouter } from "next/navigation";
import { useT } from "@/components/i18n/i18n-provider";
import {
  getFatturazioneInviataAge,
  getFatturazioneReadinessBorderColor,
  getFatturazioneReadinessFillClass,
  getFatturazioneReadinessFillStyle,
  isFatturazioneInviataColumn,
  resolveFatturazioneReadinessStato,
  shouldShowFatturazioneReadinessBadge,
} from "@/lib/fatturazione-readiness";


// Funzione per generare colori derivati da un colore base
const getDerivedColors = (baseColor: string | null | undefined) => {
  if (!baseColor) {
    return {
      color: "#6B7280",        // Grigio default
      bgColor: "#F3F4F6",
      textColor: "#374151",
    };
  }
  return {
    color: baseColor,
    bgColor: `${baseColor}20`,  // 20% opacity
    textColor: baseColor,
  };
};
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
// Lazily loaded: this ~3k-line editor only renders inside the card modal, so
// keep it out of the initial kanban bundle and fetch it on first open.
const EditTaskKanban = dynamic(() => import("./editKanbanTask"), {
  ssr: false,
  loading: () => (
    <div className="p-6 text-sm text-muted-foreground">Caricamento…</div>
  ),
});

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "../../components/ui/context-menu";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";

import { archiveItem } from "@/app/sites/[domain]/kanban/actions/archived-item-action";
import { removeItem } from "@/app/sites/[domain]/projects/actions/delete-item.action";
import { duplicateItem } from "@/app/sites/[domain]/kanban/actions/duplicate-item.action";
import {
  DEFAULT_CARD_FIELD_CONFIG,
  type CardFieldConfig,
} from "./card-display-config";
import { formatHours } from "@/lib/project-consuntivo";
import { getKanbanCardDate } from "@/lib/kanban-card-date";
import { useUiV2 } from "@/components/site-ui-version";
import { KanbanCardV2Body } from "./v2/kanban-card-v2";
import {
  cardAlertV2,
  cardBorderV2,
  cardDateV2,
  cardValueV2,
  showProgressBarV2,
} from "@/lib/ui-v2/kanban-card";

type Supplier = {
  id: number;
  name: string;
  short_name: string | null;
  isDefault: boolean;
};

type TaskSupplier = {
  id: number;
  supplierId: number;
  supplier: Supplier;
  deliveryDate: string | null;
};

type CollaboratorTimeSummary = {
  id: string;
  name: string;
  initials: string;
  picture: string | null;
  hours: number;
  entries: number;
};

function Card({
  id,
  title: _title,
  data,
  columnIndex,
  history,
  isSmall: isSmallInitial,
  domain,
  onTaskDeleted,
  cardFieldConfig,
}: {
  id: number;
  title: string;
  data: Task | Client | any;
  columnIndex: number;
  history: Action;
  isSmall: boolean;
  domain?: string;
  onTaskDeleted?: () => void;
  cardFieldConfig?: CardFieldConfig;
}) {
  const router = useRouter();
  const uiV2 = useUiV2();
  const t = useT();
  const { userContext } = useUserContext();
  const shouldPersistVisualPreferences =
    process.env.NEXT_PUBLIC_ENABLE_CARD_PREFS === "true";
  const [showModal, setShowModal] = useState(false);
  const [isLocked, setIsLocked] = useState(data.locked);
  const { isDragLocked } = useKanbanDndLock();
  useLockKanbanDnd(showModal);
  const [clickTimeout, setClickTimeout] = useState<any | null>(null);
  const { toast } = useToast();
  const [taskSuppliers, setTaskSuppliers] = useState<TaskSupplier[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const canAccessConsuntivo =
    userContext?.role === "admin" || userContext?.role === "superadmin";
  const resolvedDomain = domain || data?.domain || "";

  // Determina se la card deve essere small in base a display_mode
  const displayMode = data.display_mode || data.displayMode || "normal";
  // Cards con display_mode small (offerte vinte/perse) suggeriscono small ma non forzano
  const suggestsSmallFromDisplayMode =
    displayMode === "small_green" || displayMode === "small_red";
  
  // SPEDITO column suggerisce small di default
  const isInSpeditoColumn = data.column?.identifier === "SPEDITO";

  // Funzione per determinare lo stato di default (da localStorage o suggerimenti)
  const getDefaultSmallState = () => {
    if (!shouldPersistVisualPreferences) {
      return suggestsSmallFromDisplayMode || isInSpeditoColumn;
    }
    // Prova a caricare da localStorage
    try {
      const saved = localStorage.getItem(`isSmall-${id}`);
      if (saved !== null) {
        return JSON.parse(saved);
      }
    } catch (error) {
      logger.warn("Error parsing localStorage value for isSmall:", error);
    }
    // Default: small se display_mode lo suggerisce o se in SPEDITO
    return suggestsSmallFromDisplayMode || isInSpeditoColumn;
  };

  // Determina lo stato iniziale di isSmall
  // isSmallInitial: null = usa localStorage/default, true = chiudi tutte, false = apri tutte
  const [isSmall, setIsSmall] = useState(() => {
    // Se isSmallInitial è null o undefined, usa localStorage/defaults
    if (isSmallInitial === null || isSmallInitial === undefined) {
      return getDefaultSmallState();
    }
    // Altrimenti usa il valore passato dal toggle globale
    return isSmallInitial;
  });

  // Sync con il comando globale "Chiudi tutte le tab" / "Apri tutte le tab"
  useEffect(() => {
    // isSmallInitial: null = non attivato (ignora), true = chiudi tutte, false = apri tutte
    if (isSmallInitial === true) {
      setIsSmall(true);
    } else if (isSmallInitial === false) {
      // "Apri tutte" - apre anche le card in SPEDITO e quelle con display_mode small
      setIsSmall(false);
    }
    // Se isSmallInitial è null, non fare nulla (mantieni stato corrente)
  }, [isSmallInitial]);

  // Salva lo stato locale solo quando l'utente fa doppio click (toggle manuale)
  // NON salvare quando cambia a causa del toggle globale
  const saveToLocalStorage = (value: boolean) => {
    if (!shouldPersistVisualPreferences) {
      return;
    }
    try {
      localStorage.setItem(`isSmall-${id}`, JSON.stringify(value));
    } catch (error) {
      logger.warn("Error saving to localStorage:", error);
    }
  };

  // Kanban di produzione: fine produzione; altrimenti data di posa.
  const cardDate = getKanbanCardDate(data, data.kanban);

  // Stato temporale a 4 livelli:
  // - "normal": nessuna urgenza (no data, colonna SPEDITO, o consegna > 3 giorni futuri)
  // - "atRisk": consegna tra oggi e +3 giorni
  // - "late": consegna passata fino a 7 giorni fa
  // - "critical": consegna passata da piu' di 7 giorni
  // Soglie centralizzate qui: cambiarle se serve una policy diversa.
  const deliveryTimeInfo = useMemo<{
    state: "normal" | "atRisk" | "late" | "critical";
    days: number;
  }>(() => {
    if (!cardDate || data.column?.identifier === "SPEDITO") {
      return { state: "normal", days: 0 };
    }
    try {
      const today = startOfLocalDay(new Date());
      const delivery = startOfLocalDay(parseLocalDate(cardDate));
      const diffDays = Math.round(
        (delivery.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffDays < -7) return { state: "critical", days: -diffDays };
      if (diffDays < 0) return { state: "late", days: -diffDays };
      if (diffDays <= 3) return { state: "atRisk", days: diffDays };
      return { state: "normal", days: diffDays };
    } catch {
      return { state: "normal", days: 0 };
    }
  }, [cardDate, data.column?.identifier]);

  const timeState = deliveryTimeInfo.state;
  const daysDelta = deliveryTimeInfo.days;

  // Badge dedicato alla kanban "Fatture OUT".
  // Qui il badge temporale NON usa la data di consegna ma i giorni trascorsi
  // dagli spostamenti tra le colonne (ricavati dallo storico "Action"):
  // - To Do: giorni da quando la card e' entrata nella kanban Fatture OUT
  //   (evento "move_task_kanban" verso questa kanban, fallback su created_at).
  // - Inviata: giorni dallo spostamento To Do -> Inviata
  //   (evento "move_task" con toColumn "Inviata"); verde 1-30, rosso oltre 30.
  // - Pagata: nessun badge.
  const fattureBadgeInfo = useMemo<
    | {
        hide: boolean;
        state: "neutral" | "ok" | "late";
        days: number;
      }
    | null
  >(() => {
    const columnIdentifier: string = data.column?.identifier || "";
    const columnTitle: string = (data.column?.title || "").toLowerCase();
    const kanbanIdentifier: string = data.kanban?.identifier || "";
    const kanbanCategory: string =
      data.kanban?.category?.identifier ||
      data.kanban?.categoryIdentifier ||
      "";
    const isFattureKanban =
      Boolean(data.kanban?.is_invoicing_kanban) ||
      kanbanIdentifier === "fatture" ||
      /_fatture$/.test(columnIdentifier) ||
      kanbanCategory === "fatturazione";
    if (!isFattureKanban) return null;

    const position = Number(data.column?.position || 0);
    const isInviata = isFatturazioneInviataColumn(data.column);
    const isPagata =
      columnIdentifier.includes("pagat") ||
      columnTitle.includes("pagat") ||
      position === 3;

    if (isPagata) {
      return { hide: true, state: "neutral", days: 0 };
    }

    const actions = Array.isArray(history) ? (history as any[]) : [];
    const taskActions = actions.filter(
      (a: any) => (a?.taskId ?? a?.task_id) === id
    );

    const daysSince = (value?: string | null): number | null => {
      if (!value) return null;
      try {
        const start = startOfLocalDay(parseLocalDate(value));
        const today = startOfLocalDay(new Date());
        const diff = Math.round(
          (today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
        );
        return diff < 0 ? 0 : diff;
      } catch {
        return null;
      }
    };

    const latestTimestamp = (predicate: (a: any) => boolean): string | null => {
      const timestamps = taskActions
        .filter(predicate)
        .map((a: any) => a?.createdAt || a?.created_at)
        .filter(Boolean) as string[];
      if (timestamps.length === 0) return null;
      timestamps.sort();
      return timestamps[timestamps.length - 1];
    };

    if (isInviata) {
      const { days, state } = getFatturazioneInviataAge(
        { ...data, id: data?.id ?? id },
        actions,
      );
      return { hide: false, state, days };
    }

    // Colonna To Do (default)
    const kanbanId = Number(data.kanbanId ?? data.kanban?.id);
    const enteredAt =
      latestTimestamp(
        (a) =>
          a?.type === "move_task_kanban" &&
          Number(a?.data?.toKanban) === kanbanId
      ) || data.created_at;
    const days = daysSince(enteredAt) ?? 0;
    return { hide: false, state: "neutral", days };
  }, [
    data.column?.identifier,
    data.column?.title,
    data.column?.position,
    data.kanban,
    data.kanbanId,
    data.created_at,
    data.updated_at,
    data.sent_date,
    history,
    id,
  ]);

  const invoicingTone = shouldShowFatturazioneReadinessBadge(
    data.kanban,
    data.column,
  )
    ? resolveFatturazioneReadinessStato(data.fatturazioneReadiness)
    : null;
  const invoicingFillClass = invoicingTone
    ? getFatturazioneReadinessFillClass(invoicingTone)
    : null;
  const invoicingFillStyle = invoicingTone
    ? getFatturazioneReadinessFillStyle(invoicingTone)
    : null;

  useEffect(() => {
    if (Array.isArray(data.taskSuppliers)) {
      setTaskSuppliers(data.taskSuppliers);
      return;
    }

    if (isSmall && !showModal) {
      setTaskSuppliers([]);
      return;
    }

    let isCancelled = false;

    const loadSuppliers = async () => {
      try {
        const taskSuppResponse = await fetch(`/api/tasks/${id}/suppliers`);
        if (!taskSuppResponse.ok) {
          throw new Error("Failed to fetch suppliers");
        }
        const taskSuppData = await taskSuppResponse.json();
        if (!isCancelled) {
          setTaskSuppliers(Array.isArray(taskSuppData) ? taskSuppData : []);
        }
      } catch (error) {
        logger.error("Error loading suppliers:", error);
        if (!isCancelled) {
          setTaskSuppliers([]);
        }
      }
    };

    loadSuppliers();

    return () => {
      isCancelled = true;
    };
  }, [data.taskSuppliers, id, isSmall, showModal]);

  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: id.toString(),
      data: {
        id,
        columnIndex,
        fromColumn: data.column?.identifier,
        fromColumnPosition: data.column?.position || columnIndex,
      },
      disabled: isLocked || data.isPreview || isDragLocked || showModal,
    });

  const dragStyle = transform
    ? {
        transform: CSS.Translate.toString(transform),
      }
    : undefined;

  const onClick = useCallback(
    (e: any) => {
      if (e.target.closest("button") || e.target.closest(".button-container")) {
        return;
      }

      if (clickTimeout) {
        // Double click - toggle small/expanded state
        clearTimeout(clickTimeout);
        setClickTimeout(null);
        const newValue = !isSmall;
        setIsSmall(newValue);
        // Save to localStorage only on manual toggle (double click)
        saveToLocalStorage(newValue);
      } else {
        // Single click - open modal after delay (for every role)
        setClickTimeout(
          setTimeout(() => {
            if (!showModal) {
              setShowModal(true);
            }
            setClickTimeout(null);
          }, 250)
        );
      }
    },
    [showModal, isSmall, clickTimeout]
  );

  // Admin/superadmin: clicking the project code navigates to the consuntivo page.
  // Non-admin users see unique_code as plain text (no handler).
  const handleOpenProjectConsuntivo = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!canAccessConsuntivo || !resolvedDomain) return;
      router.push(`/sites/${resolvedDomain}/progetti/${id}`);
    },
    [canAccessConsuntivo, resolvedDomain, router, id]
  );

  const handleOpenClientSheet = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const clientId = data?.client?.id || data?.clientId;
      if (!resolvedDomain || !clientId) return;
      const returnTo =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "";
      const qs = new URLSearchParams({ edit: String(clientId) });
      if (returnTo) qs.set("returnTo", returnTo);
      router.push(`/sites/${resolvedDomain}/clients?${qs.toString()}`);
    },
    [resolvedDomain, router, data?.client?.id, data?.clientId]
  );

  async function handleArchive(data: Task) {
    if (data.archived) {
      await archiveItem(false, data.id);
    } else {
      await archiveItem(true, data.id);
      toast({
        description: `${data.unique_code} è stato archiviato.`,
      });
    }
  }

  async function handleDelete() {
    setIsDeleting(true);
    try {
      const result = await removeItem(id, domain);
      if (result && typeof result === 'object' && 'error' in result) {
        toast({
          variant: "destructive",
          description: result.message || "Errore nella cancellazione",
        });
      } else {
        toast({
          description: `${data.unique_code} è stato cancellato.`,
        });
        if (onTaskDeleted) {
          onTaskDeleted();
        }
      }
    } catch (error) {
      toast({
        variant: "destructive",
        description: "Errore nella cancellazione del progetto",
      });
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  }

  async function handleDuplicate() {
    setIsDuplicating(true);
    try {
      const result = await duplicateItem(id, domain);
      if (result.error) {
        toast({
          variant: "destructive",
          description: result.message || "Errore nella duplicazione",
        });
      } else {
        toast({
          description: result.message || `Progetto duplicato con successo`,
        });
        if (onTaskDeleted) {
          // Reuse the same callback to refresh the kanban
          onTaskDeleted();
        }
      }
    } catch (error) {
      toast({
        variant: "destructive",
        description: "Errore nella duplicazione del progetto",
      });
    } finally {
      setIsDuplicating(false);
    }
  }

  // Check if category colors are enabled for this kanban
  const showCategoryColors = data.kanban?.show_category_colors || data.kanban?.showCategoryColors || false;

  // Get product category info
  const productCategory = useMemo(() => {
    const sellProduct = data.sellProduct || data.sell_product;
    if (!sellProduct) return null;
    
    // Category can be nested or direct
    const category = sellProduct.category;
    if (!category) return null;
    
    // Handle array (Supabase join can return array)
    const categoryData = Array.isArray(category) ? category[0] : category;
    return categoryData || null;
  }, [data.sellProduct, data.sell_product]);

  // Get derived colors from database color
  const categoryColors = useMemo(() => {
    return getDerivedColors(productCategory?.color);
  }, [productCategory?.color]);

  // Get product display name
  const productDisplayName = useMemo(() => {
    const sellProduct = data.sellProduct || data.sell_product;
    if (!sellProduct) return null;
    return sellProduct.name || sellProduct.type || null;
  }, [data.sellProduct, data.sell_product]);

  // Determina il colore del bordo sinistro in base allo stato.
  //
  // Regola (da AVOR in avanti / tutti i kanban con show_category_colors = true):
  //   il bordo riflette UNICAMENTE il colore categoria del prodotto.
  //   Gli altri segnali (bozza / esito offerta / ritardo) sono comunicati
  //   tramite badge e stili alternativi (bordo tratteggiato per bozza,
  //   sfondo rosso tenue per critical, badge -Xg per late/atRisk/critical).
  //
  // Regola legacy (usata nel kanban offerte dove show_category_colors = false):
  //   priorita' bozza -> esito offerta -> ritardo -> neutro.
  const getBorderColor = () => {
    if (invoicingTone) {
      return getFatturazioneReadinessBorderColor(invoicingTone);
    }
    if (showCategoryColors) {
      // Modalita' "colore prodotto": il bordo segue solo la categoria prodotto.
      // Se manca, neutro (slate) - gli altri stati restano visibili nei badge.
      return productCategory?.color || "#64748b"; // slate-500 come fallback
    }

    // --- Logica legacy (kanban offerte) ---
    // Bozza ha priorità - bordo arancione
    if (isDraft) {
      return "#f59e0b"; // amber-500
    }
    // display_mode ha priorità
    if (displayMode === "small_green") {
      return "#22c55e"; // green-500
    }
    if (displayMode === "small_red") {
      return "#ef4444"; // red-500
    }
    // Fallback sullo stato temporale
    if (timeState === "critical" || timeState === "late") {
      return "#ef4444"; // red-500
    }
    if (timeState === "atRisk") {
      return "#eab308"; // yellow-500
    }
    // Normale
    return "#64748b"; // slate-500
  };

  // Check if task is a draft
  const isDraft = data.is_draft || data.isDraft;

  // Get client display name
  const getClientName = () => {
    if (!data.client) return "-";
    if (data.client.clientType === "BUSINESS") {
      return data.client.businessName || "-";
    }
    const firstName = data.client.individualFirstName || "";
    const lastName = data.client.individualLastName || "";
    return `${lastName} ${firstName}`.trim() || "-";
  };

  // Bandiera paese del cliente (quadratino prima del codice progetto).
  // flagcdn richiede codici ISO 3166-1 alpha-2 minuscoli.
  const clientCountryCode =
    typeof data.client?.countryCode === "string" &&
    data.client.countryCode.trim().length === 2
      ? data.client.countryCode.trim().toLowerCase()
      : null;

  const renderCountryFlag = () =>
    clientCountryCode ? (
      <img
        src={`https://flagcdn.com/w40/${clientCountryCode}.png`}
        alt={clientCountryCode.toUpperCase()}
        title={clientCountryCode.toUpperCase()}
        className="h-4 w-4 shrink-0 rounded-[3px] border border-slate-300 object-cover dark:border-slate-600"
        loading="lazy"
        draggable={false}
      />
    ) : null;

  // Get pieces count
  const getPiecesDisplay = () => {
    if (data.numero_pezzi && data.numero_pezzi > 0) {
      return `${data.numero_pezzi} pz`;
    }
    if (data.positions && data.positions.length > 0) {
      const filledPositions = data.positions.filter(
        (p: string) => p && p.trim() !== ""
      ).length;
      if (filledPositions > 0) {
        return `${filledPositions} pos.`;
      }
    }
    return "-";
  };

  const resolvedFieldConfig = useMemo(() => {
    const normalConfig = {
      ...DEFAULT_CARD_FIELD_CONFIG.normal,
      ...(cardFieldConfig?.normal || {}),
    };
    const smallConfig = {
      ...DEFAULT_CARD_FIELD_CONFIG.small,
      ...(cardFieldConfig?.small || {}),
    };
    return { normal: normalConfig, small: smallConfig };
  }, [cardFieldConfig]);

  const isFieldVisible = (field: keyof typeof DEFAULT_CARD_FIELD_CONFIG.normal) => {
    if (field === "image") return false;
    return isSmall
      ? resolvedFieldConfig.small[field]
      : resolvedFieldConfig.normal[field];
  };

  const activeCollaborators = useMemo(() => {
    if (!Array.isArray(data.activeCollaborators)) {
      return [];
    }
    return data.activeCollaborators;
  }, [data.activeCollaborators]);

  const collaboratorTimeSummaries = useMemo<CollaboratorTimeSummary[]>(() => {
    if (!Array.isArray(data.collaboratorTimeSummaries)) {
      return [];
    }
    return data.collaboratorTimeSummaries
      .map((item: any) => ({
        id: String(item?.id || ""),
        name: String(item?.name || "Collaboratore"),
        initials: String(item?.initials || ""),
        picture: typeof item?.picture === "string" ? item.picture : null,
        hours: Number(item?.hours || 0),
        entries: Number(item?.entries || 0),
      }))
      .filter((item: CollaboratorTimeSummary) => item.id && item.hours > 0)
      .sort(
        (a: CollaboratorTimeSummary, b: CollaboratorTimeSummary) =>
          b.hours - a.hours
      );
  }, [data.collaboratorTimeSummaries]);
  const workedCollaboratorsCount =
    collaboratorTimeSummaries.length > 0
      ? collaboratorTimeSummaries.length
      : activeCollaborators.length;

  const activeSuppliersCount = useMemo(() => {
    const todayStr = formatLocalDate(new Date());
    return taskSuppliers.filter((ts) => {
      if (!ts.deliveryDate) return true;
      const deliveryDateStr = formatLocalDate(parseLocalDate(ts.deliveryDate));
      return deliveryDateStr >= todayStr;
    }).length;
  }, [taskSuppliers]);

  const activeMachinesCount = useMemo(() => {
    const value = Number(data.activeMachinesCount || 0);
    return Number.isFinite(value) ? value : 0;
  }, [data.activeMachinesCount]);

  // La riga attivita' (collaboratori, fornitori, macchine) si mostra solo se
  // c'e' almeno un dato: niente righe "0 0 0" sulle card ancora vuote.
  const showActivity =
    isFieldVisible("activity") &&
    (workedCollaboratorsCount > 0 ||
      activeSuppliersCount > 0 ||
      activeMachinesCount > 0 ||
      collaboratorTimeSummaries.length > 0);

  // Badge di stato temporale da mostrare inline nell'header
  // (visibile sia in modalita' normal che small)
  const renderTimeStatusBadge = (compact: boolean = false) => {
    // Kanban Fatture OUT: logica badge dedicata (sostituisce quella consegna)
    if (fattureBadgeInfo) {
      if (fattureBadgeInfo.hide) return null; // colonna Pagata: nessun badge
      const days = fattureBadgeInfo.days;
      const baseClasses = compact
        ? "h-4 px-1 text-[9px] gap-0.5"
        : "h-5 px-1.5 text-[10px] gap-1";
      const colorClasses = invoicingTone
        ? fattureBadgeInfo.state === "late"
          ? "bg-red-700 text-white hover:bg-red-800"
          : "bg-black/25 text-white hover:bg-black/35"
        : fattureBadgeInfo.state === "late"
          ? "bg-red-600 text-white hover:bg-red-700"
          : fattureBadgeInfo.state === "ok"
          ? "bg-green-600 text-white hover:bg-green-700"
          : "bg-slate-600 text-white hover:bg-slate-700"; // neutral (To Do)
      const label = `${days}g`;
      const tooltip =
        fattureBadgeInfo.state === "neutral"
          ? days === 0
            ? t("kanbanCard.queuedToday")
            : days === 1
            ? t("kanbanCard.queuedForOneDay")
            : t("kanbanCard.queuedForDays", { days })
          : days === 0
          ? t("kanbanCard.sentToday")
          : days === 1
          ? t("kanbanCard.sentForOneDay")
          : t("kanbanCard.sentForDays", { days });
      const Icon = fattureBadgeInfo.state === "late" ? AlertTriangle : Clock;
      return (
        <Badge
          title={tooltip}
          className={`fdm-kanban-badge inline-flex shrink-0 items-center font-bold rounded ${baseClasses} ${colorClasses}`}
          data-tone={fattureBadgeInfo.state === "late" ? "late" : fattureBadgeInfo.state === "ok" ? "done" : "neutral"}
        >
          <Icon className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
          {label}
        </Badge>
      );
    }
    if (timeState === "normal") return null;
    const baseClasses = compact
      ? "h-4 px-1 text-[9px] gap-0.5"
      : "h-5 px-1.5 text-[10px] gap-1";
    const colorClasses =
      timeState === "critical"
        ? "bg-red-600 text-white hover:bg-red-700 animate-pulse"
        : timeState === "late"
        ? "bg-red-500 text-white hover:bg-red-600"
        : "bg-amber-500 text-white hover:bg-amber-600"; // atRisk
    const label =
      timeState === "atRisk"
        ? daysDelta === 0
          ? t("kanbanCard.today")
          : `+${daysDelta}g`
        : `-${daysDelta}g`;
    const tooltip =
      timeState === "atRisk"
        ? daysDelta === 0
          ? t("kanbanCard.deliveryDueToday")
          : daysDelta === 1
            ? t("kanbanCard.deliveryInOneDay")
            : t("kanbanCard.deliveryInDays", { days: daysDelta })
        : daysDelta === 1
          ? t("kanbanCard.lateByOneDay")
          : t("kanbanCard.lateByDays", { days: daysDelta });
    return (
      <Badge
        title={tooltip}
        className={`fdm-kanban-badge inline-flex shrink-0 items-center font-bold rounded ${baseClasses} ${colorClasses}`}
        data-tone={timeState === "atRisk" ? "waiting" : "late"}
      >
        <AlertTriangle className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
        {label}
      </Badge>
    );
  };

  // Sfondo tenue per lo stato critical, per rafforzare la segnalazione
  // quando il bordo sinistro e' occupato dal colore categoria
  const criticalBgClass =
    timeState === "critical"
      ? "bg-red-50/70 dark:bg-red-950/30"
      : "bg-slate-50 dark:bg-slate-900/70";

  // Altezze minime (non fisse) per garantire allineamento iniziale ma consentire
  // alla card di crescere quando i testi cliente/oggetto vanno a capo, cosi
  // nessun campo viene troncato.
  const cardSizeClass = uiV2
    ? "" // UI v2: la card è alta quanto il suo contenuto
    : isSmall
    ? "min-h-[180px]"
    : "min-h-[300px]";

  return (
    <ContextMenu>
      <div
        className={`
          fdm-kanban-card relative w-full mb-2 rounded-r-xl rounded-l-sm select-none overflow-clip
          ${invoicingFillClass || criticalBgClass}
          ${cardSizeClass}
          ${invoicingTone ? "border border-y border-r" : "border-y border-r border-slate-700/70"}
          border-l-4
          shadow-sm ring-1 ring-transparent hover:shadow-md ${invoicingTone ? "hover:brightness-110" : "hover:ring-slate-600/70"} transition-all duration-200
          ${data.isPreview ? "opacity-75 cursor-not-allowed" : ""}
          ${isDraft ? "border border-dashed border-amber-400" : ""}
        `}
        title={
          invoicingTone === "pronto"
            ? t("kanbanCard.readyForInvoicing")
            : invoicingTone === "in_attesa"
              ? t("kanbanCard.waitingDirectorReview")
              : undefined
        }
        data-time-state={timeState}
        data-invoicing={invoicingTone ? invoicingTone : undefined}
        data-draft={isDraft ? "true" : undefined}
        ref={data.isPreview ? undefined : setNodeRef}
        style={{
          ...dragStyle,
          opacity: isDragging ? 0.5 : 1,
          cursor: data.isPreview ? "not-allowed" : "move",
          ...(invoicingFillStyle || {}),
          borderLeftColor:
            (uiV2
              ? cardBorderV2({
                  invoicing: Boolean(invoicingTone),
                  showCategoryColors: Boolean(showCategoryColors),
                  isOfferKanban: Boolean(data.kanban?.is_offer_kanban),
                  categoryColor: productCategory?.color ?? null,
                })
              : null) ?? getBorderColor(),
          borderLeftWidth: "4px",
          borderLeftStyle: "solid",
        }}
        {...(data.isPreview ? {} : { ...listeners, ...attributes })}
        onContextMenu={(e) => e.preventDefault()}
        onClick={onClick}
      >
        <ContextMenuTrigger>
          {uiV2 ? (
            /* ==================== CARD UI v2 ==================== */
            (() => {
              const columnType: string | null = data.column?.column_type ?? null;
              const people = isFieldVisible("activity")
                ? collaboratorTimeSummaries.length > 0
                  ? collaboratorTimeSummaries.map((c) => ({
                      id: c.id,
                      name: `${c.name} - ${formatHours(c.hours)}`,
                      initials: c.initials,
                      picture: c.picture,
                    }))
                  : activeCollaborators.map((c: any) => ({
                      id: c.id,
                      name: c.fullName || c.email || "Collaboratore",
                      initials: c.initials,
                      picture: c.picture,
                    }))
                : [];
              const pieces = getPiecesDisplay();
              const todayStr = formatLocalDate(new Date());
              return (
                <KanbanCardV2Body
                  filled={Boolean(invoicingTone)}
                  flag={isFieldVisible("projectCode") && isFieldVisible("countryFlag") ? renderCountryFlag() : null}
                  code={
                    isFieldVisible("projectCode") ? (
                      canAccessConsuntivo ? (
                        <button
                          type="button"
                          onClick={handleOpenProjectConsuntivo}
                          className="whitespace-nowrap rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          title={t("kanbanCard.openProjectReports")}
                          aria-label={`${t("kanbanCard.openProjectReports")} ${data.unique_code}`}
                        >
                          {data.unique_code}
                        </button>
                      ) : (
                        <span className="whitespace-nowrap">{data.unique_code}</span>
                      )
                    ) : null
                  }
                  date={isFieldVisible("date") && cardDate ? cardDateV2(parseLocalDate(cardDate)) : null}
                  alert={cardAlertV2({
                    isDraft: Boolean(isDraft),
                    columnType,
                    timeState,
                    daysDelta,
                    invoiceBadge: fattureBadgeInfo,
                  })}
                  clientName={isFieldVisible("client") && data.client && getClientName() !== "-" ? getClientName() : null}
                  onOpenClient={isFieldVisible("client") && data.client ? handleOpenClientSheet : undefined}
                  objectName={isFieldVisible("objectName") ? data.name?.trim() || null : null}
                  location={isFieldVisible("location") ? data.luogo || null : null}
                  pieces={isFieldVisible("pieces") && pieces !== "-" ? pieces : null}
                  value={isFieldVisible("value") ? cardValueV2(data.sellPrice) : null}
                  emptyValueLabel={
                    isFieldVisible("value") && data.kanban?.is_offer_kanban && !cardValueV2(data.sellPrice)
                      ? "Da quotare"
                      : null
                  }
                  notes={isFieldVisible("notes") ? data.other || null : null}
                  suppliers={
                    isFieldVisible("suppliers") && taskSuppliers && taskSuppliers.length > 0 ? (
                      <div className="flex flex-wrap gap-1 text-[length:var(--v2-fs-secondary)]">
                        {taskSuppliers.map((ts) => {
                          const deliveryDateStr = ts.deliveryDate
                            ? formatLocalDate(parseLocalDate(ts.deliveryDate))
                            : null;
                          const tone =
                            deliveryDateStr === todayStr
                              ? "text-[hsl(var(--status-done-fg))]"
                              : deliveryDateStr && deliveryDateStr < todayStr
                                ? "text-[hsl(var(--status-late-fg))]"
                                : "text-muted-foreground";
                          return (
                            <span key={ts.id} className={tone}>
                              {ts.supplier?.short_name || ts.supplier?.name || "?"}
                              {ts.deliveryDate ? ` ${DateManager.format(ts.deliveryDate, "dd.MM")}` : ""}
                            </span>
                          );
                        })}
                      </div>
                    ) : null
                  }
                  progress={
                    showProgressBarV2(isFieldVisible("progressBar"), columnType)
                      ? { percent: Number(data.percentStatus) || 0 }
                      : null
                  }
                  people={people}
                />
              );
            })()
          ) : !isSmall ? (
            /* ==================== CARD NORMAL (ESPANSA) ==================== */
            <div
              className={cn(
                "relative flex h-full flex-col",
                invoicingTone
                  ? "text-white [&_*]:text-white [&_.bg-slate-100]:bg-white/20 dark:[&_.bg-slate-800]:bg-white/15"
                  : "text-slate-800 dark:text-slate-100",
              )}
            >
              <div className="flex min-h-0 flex-1 flex-col gap-[3px] px-3 pt-3 pb-5">
                {/* Header: N°, Data, Settimana */}
                <div className="fdm-kanban-card-head flex items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-700/60">
                  {isFieldVisible("projectCode") ? (
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isFieldVisible("countryFlag") && renderCountryFlag()}
                      {canAccessConsuntivo ? (
                        <button
                          type="button"
                          onClick={handleOpenProjectConsuntivo}
                          className="inline-flex min-h-8 items-center whitespace-nowrap rounded-md px-1.5 text-sm font-bold text-slate-900 transition hover:bg-slate-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-50 dark:hover:bg-slate-800"
                          title={t("kanbanCard.openProjectReports")}
                          aria-label={`${t("kanbanCard.openProjectReports")} ${data.unique_code}`}
                        >
                          {data.unique_code}
                        </button>
                      ) : (
                        <span className="whitespace-nowrap text-sm font-bold">
                          {data.unique_code}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                  <div className="flex shrink-0 items-center gap-1">
                    {renderTimeStatusBadge(false)}
                    {isFieldVisible("date") && cardDate && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                        <span className="whitespace-nowrap">{DateManager.formatEUDate(cardDate)}</span>
                        <span className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-semibold dark:bg-slate-800">
                          S.{DateManager.getWeekNumber(cardDate)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Badge Categoria Prodotto - Solo se abilitato nelle impostazioni Kanban */}
                {isFieldVisible("productCategory") &&
                  showCategoryColors &&
                  (productCategory || productDisplayName) && (
                    <div
                      className="-mx-0.5 flex items-center gap-1.5 rounded-md px-2 py-1"
                      style={{
                        backgroundColor: categoryColors.bgColor,
                        borderLeft: `3px solid ${categoryColors.color}`,
                      }}
                    >
                      <span
                        className="truncate text-sm font-semibold"
                        style={{ color: categoryColors.textColor }}
                      >
                        {productCategory?.name || productDisplayName || "Prodotto"}
                      </span>
                      {productCategory &&
                        productDisplayName &&
                        productCategory.name !== productDisplayName && (
                          <span
                            className="truncate text-xs opacity-75"
                            style={{ color: categoryColors.textColor }}
                          >
                            · {productDisplayName}
                          </span>
                        )}
                    </div>
                )}

                {/* Riga 2: Nome cliente (riga dedicata, wrap fino a 2 righe) */}
                {isFieldVisible("client") && (
                  <button
                    type="button"
                    onClick={handleOpenClientSheet}
                    className="mb-0.5 inline-flex w-full min-h-8 max-w-full items-start rounded-md px-1 text-left text-base font-semibold text-slate-900 transition hover:bg-slate-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-50 dark:hover:bg-slate-800"
                    title={t("kanbanCard.openClientSheet")}
                    aria-label={`${t("kanbanCard.openClientSheet")} ${getClientName()}`}
                  >
                    <span className="line-clamp-2 break-words leading-snug">
                      {getClientName()}
                    </span>
                  </button>
                )}

                {/* Riga 3: Nome oggetto (riga dedicata, wrap fino a 2 righe) */}
                {isFieldVisible("objectName") && data.name && (
                  <div className="mb-0.5 line-clamp-2 break-words px-1 text-sm leading-snug text-slate-600 dark:text-slate-400">
                    {data.name}
                  </div>
                )}

                {/* Riga 4: Luogo · Pezzi · Valore */}
                {(isFieldVisible("location") || isFieldVisible("pieces") || isFieldVisible("value")) && (
                  <div className="mb-1 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/50">
                    {isFieldVisible("location") && data.luogo && (
                      <div className="flex min-w-0 items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{data.luogo}</span>
                      </div>
                    )}
                    {isFieldVisible("location") &&
                      data.luogo &&
                      (isFieldVisible("pieces") || isFieldVisible("value")) && (
                        <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
                      )}
                    {isFieldVisible("pieces") && (
                      <div className="text-center">
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Pezzi
                        </span>
                        <span className="text-sm font-bold">
                          {getPiecesDisplay()}
                        </span>
                      </div>
                    )}
                    {isFieldVisible("pieces") && isFieldVisible("value") && (
                      <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
                    )}
                    {isFieldVisible("value") && (
                      <div className="text-center">
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Valore
                        </span>
                        <span className="text-sm font-bold">
                          {((data.sellPrice || 0) / 1000).toFixed(1)}K
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {isFieldVisible("notes") && data.other && (
                  <div className="mb-1 line-clamp-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                    {data.other}
                  </div>
                )}

                {isFieldVisible("suppliers") &&
                  taskSuppliers &&
                  taskSuppliers.length > 0 && (
                    <div className="mb-1">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5 block">
                        Fornitori
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {taskSuppliers.map((ts) => {
                          const todayStr = formatLocalDate(new Date());
                          const deliveryDateStr = ts.deliveryDate
                            ? formatLocalDate(parseLocalDate(ts.deliveryDate))
                            : null;
                          const isDeliveryToday = deliveryDateStr === todayStr;
                          const isDeliveryLate =
                            deliveryDateStr && deliveryDateStr < todayStr;

                          return (
                            <div
                              key={ts.id}
                              className={`
                              text-xs px-1.5 py-0.5 rounded-md
                              ${
                                isDeliveryToday
                                  ? "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border border-green-200 dark:border-green-800"
                                  : isDeliveryLate
                                  ? "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border border-red-200 dark:border-red-800"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              }
                            `}
                            >
                              <span className="font-medium">
                                {ts.supplier?.short_name ||
                                  ts.supplier?.name ||
                                  "?"}
                              </span>
                              {ts.deliveryDate && (
                                <span className="ml-1 opacity-75">
                                  {DateManager.format(ts.deliveryDate, "dd.MM")}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {showActivity && (
                  <div className="mb-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800/50">
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                        <Users className="h-3 w-3" />
                        {workedCollaboratorsCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        <Truck className="h-3 w-3" />
                        {activeSuppliersCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                        <Cog className="h-3 w-3" />
                        {activeMachinesCount}
                      </span>
                    </div>
                    {collaboratorTimeSummaries.length > 0 ? (
                      <div className="mt-2 space-y-1.5">
                        {collaboratorTimeSummaries.slice(0, 4).map((collab) => (
                          <div
                            key={collab.id}
                            title={`${collab.name} - ${formatHours(collab.hours)}`}
                            className="flex items-center justify-between gap-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <div className="h-6 w-6 overflow-hidden rounded-full border border-white/60 bg-slate-200 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-100">
                                {collab.picture ? (
                                  <img
                                    src={collab.picture}
                                    alt={collab.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    {collab.initials || "?"}
                                  </div>
                                )}
                              </div>
                              <span className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                                {collab.name}
                              </span>
                            </div>
                            <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                              {formatHours(collab.hours)}
                            </span>
                          </div>
                        ))}
                        {collaboratorTimeSummaries.length > 4 && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            +{collaboratorTimeSummaries.length - 4} collaboratori con ore registrate
                          </p>
                        )}
                      </div>
                    ) : activeCollaborators.length > 0 ? (
                      <div className="mt-1.5 flex items-center gap-1">
                        {activeCollaborators.slice(0, 5).map((collab: any) => (
                          <div
                            key={collab.id}
                            title={collab.fullName || collab.email || "Collaboratore"}
                            className="h-6 w-6 overflow-hidden rounded-full border border-white/60 bg-slate-200 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-100"
                          >
                            {collab.picture ? (
                              <img
                                src={collab.picture}
                                alt={collab.fullName || "Collaboratore"}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                {collab.initials || "?"}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Progress bar integrata nella base */}
              <div className={cn(
                "fdm-kanban-progress absolute bottom-0 left-0 right-0 h-1.5 rounded-br-xl overflow-hidden",
                invoicingTone ? "bg-black/20" : "bg-slate-200 dark:bg-slate-700",
              )}>
                <div
                  style={{ width: `${data.percentStatus || 0}%` }}
                  className={cn(
                    "h-full transition-all duration-300",
                    invoicingTone ? "bg-white/80" : "bg-green-500",
                  )}
                />
              </div>
              <div className={cn(
                "absolute bottom-0 right-2 text-[10px] font-medium leading-normal",
                invoicingTone ? "text-white/90" : "text-slate-600 dark:text-slate-400",
              )}>
                {data.percentStatus || 0}%
              </div>
            </div>
          ) : (
            /* ==================== CARD SMALL (COMPRESSA) ==================== */
            <div
              className={cn(
                "relative flex h-full flex-col",
                invoicingTone
                  ? "text-white [&_*]:text-white [&_.bg-slate-100]:bg-white/20 dark:[&_.bg-slate-800]:bg-white/15"
                  : "text-slate-800 dark:text-slate-100",
              )}
            >
              <div className="flex min-h-0 flex-1 flex-col gap-[3px] px-3 pt-3 pb-4">
                {/* Riga 1: N°, Data, Settimana */}
                <div className="fdm-kanban-card-head flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {isFieldVisible("projectCode") &&
                      isFieldVisible("countryFlag") &&
                      renderCountryFlag()}
                    {isFieldVisible("projectCode") && (
                      canAccessConsuntivo ? (
                        <button
                          type="button"
                          onClick={handleOpenProjectConsuntivo}
                          className="inline-flex min-h-8 items-center whitespace-nowrap rounded-md px-1.5 text-sm font-bold transition hover:bg-slate-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-slate-800"
                          title={t("kanbanCard.openProjectReports")}
                          aria-label={`${t("kanbanCard.openProjectReports")} ${data.unique_code}`}
                        >
                          {data.unique_code}
                        </button>
                      ) : (
                        <span className="whitespace-nowrap text-sm font-bold">{data.unique_code}</span>
                      )
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {renderTimeStatusBadge(true)}
                    {isFieldVisible("date") && cardDate && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="whitespace-nowrap">{DateManager.formatEUDate(cardDate)}</span>
                        <span className="whitespace-nowrap font-semibold">
                          S.{DateManager.getWeekNumber(cardDate)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Riga 2: Categoria Prodotto - solo se abilitato nelle impostazioni Kanban */}
                {isFieldVisible("productCategory") &&
                  showCategoryColors &&
                  (productCategory || productDisplayName) && (
                    <div
                      className="mb-[3px] inline-flex max-w-full items-center gap-1 truncate rounded-md px-2 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: `${categoryColors.color}15`,
                        color: categoryColors.textColor,
                      }}
                    >
                      {productCategory?.name || productDisplayName}
                    </div>
                )}

                {/* Riga 2: Nome cliente (riga dedicata, wrap fino a 2 righe) */}
                {isFieldVisible("client") && (
                  <button
                    type="button"
                    onClick={handleOpenClientSheet}
                    className="inline-flex w-full min-h-8 items-start rounded-md px-1 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-200 dark:hover:bg-slate-800"
                    title={t("kanbanCard.openClientSheet")}
                    aria-label={`${t("kanbanCard.openClientSheet")} ${getClientName()}`}
                  >
                    <span className="line-clamp-2 break-words leading-snug">
                      {getClientName()}
                    </span>
                  </button>
                )}

                {/* Riga 3: Nome oggetto (riga dedicata, wrap fino a 2 righe) */}
                {isFieldVisible("objectName") && data.name && (
                  <div className="mb-0.5 line-clamp-2 break-words px-1 text-sm leading-snug text-slate-500 dark:text-slate-400">
                    {data.name}
                  </div>
                )}

                {(isFieldVisible("location") || isFieldVisible("pieces") || isFieldVisible("value")) && (
                  <div className="mb-[3px] flex items-center gap-1.5 text-xs">
                    {isFieldVisible("location") && data.luogo && (
                      <>
                        <MapPin className="h-3 w-3 text-slate-500" />
                        <span className="text-slate-600 dark:text-slate-400 truncate max-w-[110px]">
                          {data.luogo}
                        </span>
                        {(isFieldVisible("pieces") || isFieldVisible("value")) && (
                          <span className="text-slate-400">|</span>
                        )}
                      </>
                    )}
                    {isFieldVisible("pieces") && (
                      <span className="text-slate-600 dark:text-slate-400">
                        {getPiecesDisplay()}
                      </span>
                    )}
                    {isFieldVisible("pieces") && isFieldVisible("value") && (
                      <span className="text-slate-400">|</span>
                    )}
                    {isFieldVisible("value") && (
                      <span className="font-semibold">
                        {((data.sellPrice || 0) / 1000).toFixed(1)}K
                      </span>
                    )}
                  </div>
                )}

                {showActivity && (
                  <div className="mb-0.5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1" title="Collaboratori con ore">
                      <span className="h-2 w-2 rounded-full bg-sky-500" />
                      {workedCollaboratorsCount}
                    </span>
                    <span className="inline-flex items-center gap-1" title="Fornitori attivi">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      {activeSuppliersCount}
                    </span>
                    <span className="inline-flex items-center gap-1" title="Macchine usate">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      {activeMachinesCount}
                    </span>
                    {collaboratorTimeSummaries.length > 0 ? (
                      <div className="ml-1 flex items-center gap-1.5">
                        {collaboratorTimeSummaries.slice(0, 2).map((collab) => (
                          <div key={`small-${collab.id}`} className="flex items-center gap-1">
                            <div className="h-5 w-5 overflow-hidden rounded-full border border-white bg-slate-200 dark:border-slate-700 dark:bg-slate-700">
                              {collab.picture ? (
                                <img
                                  src={collab.picture}
                                  alt={collab.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[9px] font-semibold text-slate-700 dark:text-slate-100">
                                  {collab.initials || "?"}
                                </div>
                              )}
                            </div>
                            <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                              {formatHours(collab.hours)}
                            </span>
                          </div>
                        ))}
                        {collaboratorTimeSummaries.length > 2 && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            +{collaboratorTimeSummaries.length - 2}
                          </span>
                        )}
                      </div>
                    ) : activeCollaborators.length > 0 ? (
                      <div className="ml-1 flex -space-x-1">
                        {activeCollaborators.slice(0, 3).map((collab: any) => (
                          <div
                            key={`small-${collab.id}`}
                            className="h-5 w-5 overflow-hidden rounded-full border border-white bg-slate-200 dark:border-slate-700 dark:bg-slate-700"
                          >
                            {collab.picture ? (
                              <img
                                src={collab.picture}
                                alt={collab.fullName || "Collaboratore"}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[9px] font-semibold text-slate-700 dark:text-slate-100">
                                {collab.initials || "?"}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}

                {isFieldVisible("notes") && data.other && (
                  <div className="mb-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {data.other}
                  </div>
                )}

                {isFieldVisible("suppliers") && taskSuppliers.length > 0 && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {taskSuppliers
                      .slice(0, 2)
                      .map(
                        (ts) => ts.supplier?.short_name || ts.supplier?.name || "?"
                      )
                      .join(", ")}
                    {taskSuppliers.length > 2 && " ..."}
                  </div>
                )}
              </div>

              {/* Progress bar integrata nella base */}
              <div className={cn(
                "absolute bottom-0 left-0 right-0 h-1 rounded-br-xl overflow-hidden",
                invoicingTone ? "bg-black/20" : "bg-slate-200 dark:bg-slate-700",
              )}>
                <div
                  style={{ width: `${data.percentStatus || 0}%` }}
                  className={cn(
                    "h-full transition-all duration-300",
                    invoicingTone ? "bg-white/80" : "bg-green-500",
                  )}
                />
              </div>
              <div className={cn(
                "absolute bottom-0 right-1.5 text-[9px] font-medium leading-none",
                invoicingTone ? "text-white/90" : "text-slate-600 dark:text-slate-400",
              )}>
                {data.percentStatus || 0}%
              </div>
            </div>
          )}
        </ContextMenuTrigger>

        <ContextMenuContent>
          <ContextMenuItem
            onClick={(e) => {
              e.stopPropagation();
              handleDuplicate();
            }}
            disabled={isDuplicating}
            className="flex items-center gap-2"
          >
            <Copy className="h-4 w-4" />
            {isDuplicating ? t("kanbanCard.duplicating") : t("kanbanCard.duplicateProject")}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            onClick={(e) => {
              e.stopPropagation();
              handleArchive(data);
            }}
            className="flex items-center gap-2"
          >
            <Archive className="h-4 w-4" />
            {data.archived ? t("kanbanCard.restoreProject") : t("kanbanCard.archiveProject")}
          </ContextMenuItem>
          <ContextMenuItem
            onClick={(e) => {
              e.stopPropagation();
              setShowDeleteConfirm(true);
            }}
            className="flex items-center gap-2 text-red-600 focus:text-red-600 focus:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Cancella progetto
          </ContextMenuItem>
        </ContextMenuContent>
      </div>

      <Dialog open={showModal} onOpenChange={(open) => setShowModal(open)}>
        <DialogContent
          className={
            uiV2
              ? "v2-project-sheet-dialog !bg-background"
              : "w-[95vw] max-w-[1040px] sm:max-w-[1040px] max-h-[90%] min-w-0 overflow-x-hidden overflow-y-auto !bg-background dark:!bg-muted"
          }
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <DialogHeader className={uiV2 ? "sr-only" : "pr-10"}>
            <div className="flex items-center justify-between gap-3">
              <DialogTitle>Modifica {data.unique_code}</DialogTitle>
              <ManagerGuideButton
                label="Apri guida dettaglio progetto"
                stepId="offer-details"
                variant="outline"
                size="icon"
                className="h-8 w-8 shrink-0"
              />
            </div>
          </DialogHeader>
          <EditTaskKanban
            handleClose={(wasDeleted?: boolean) => {
              setShowModal(false);
              if (wasDeleted && onTaskDeleted) {
                onTaskDeleted();
              }
            }}
            setIsLocked={setIsLocked}
            open={showModal}
            setOpenModal={setShowModal}
            setOpen={setShowModal}
            resource={data}
            history={history}
            domain={domain}
            onTaskUpdated={onTaskDeleted}
            layoutV2={uiV2}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Conferma cancellazione</AlertDialogTitle>
            <AlertDialogDescription>
              Sei sicuro di voler cancellare il progetto <strong>{data.unique_code}</strong>?
              <br />
              Questa azione non può essere annullata.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Annulla</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              {isDeleting ? "Cancellando..." : "Cancella"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ContextMenu>
  );
}

// Memoized so unchanged cards do not re-render when the board updates (e.g. a
// realtime refetch or a state change on a single card). Task references stay
// stable thanks to the memoized filteredTasks in KanbanBoard.
export default React.memo(Card);
