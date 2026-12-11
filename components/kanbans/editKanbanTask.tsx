"use client";
import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { SubmitHandler, useForm } from "react-hook-form";
import Image from "next/image";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../../components/ui/form";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Input } from "../../components/ui/input";
import { SearchSelect } from "../../components/ui/search-select";
import { validation } from "../../validation/task/create";
import { useToast } from "../../components/ui/use-toast";
import {
  Client,
  OfferProductLine,
  SellProduct,
} from "@/types/supabase";
import { DateManager } from "../../package/utils/dates/date-manager";
import {
  cn,
  disableWeekendUnlessAllowed,
  formatLocalDate,
  isWeekend,
  parseLocalDate,
} from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Button } from "../ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Plus,
  CalendarIcon,
  Trash2,
  User,
  Phone,
  Mail,
  MapPin,
  Info,
  Download,
  Loader2,
  ChevronDown,
  Clock3,
  Users,
} from "lucide-react";
import { removeItem } from "@/app/sites/[domain]/projects/actions/delete-item.action";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { logger } from "@/lib/logger";
import { useSiteId } from "@/hooks/use-site-id";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import {
  normalizeOfferProducts,
  sanitizeOfferProducts,
  sumOfferPieces,
} from "@/lib/offers";
import {
  ProjectDocuments,
  ProjectFile,
} from "@/components/project/project-documents";
import { ProjectSummaryPdfButton } from "@/components/project/ProjectSummaryPdfButton";
import { downloadOfferPdf } from "@/lib/offer-pdf";
import { DocumentUpload } from "@/components/ui/document-upload";
import { formatHours } from "@/lib/project-consuntivo";
import {
  formatSiteAddress,
  getClientSiteAddress,
  isEquivalentSiteAddress,
  splitSiteAddress,
} from "@/lib/site-address";
import { getPrimaryClientContact, isEquivalentClientContact } from "@/lib/client-contacts";
import { FatturazioneReadinessPanel } from "./FatturazioneReadinessPanel";
import { isFatturazioneKanban } from "@/lib/fatturazione-readiness";
import { ProjectTypedCommentsField } from "@/components/project/ProjectTypedCommentsField";
import Link from "next/link";
import { useUiV2 } from "@/components/site-ui-version";
import { V2Button } from "@/components/table/v2/controls";
import { DateInputV2 } from "@/components/table/v2/date-input";
import {
  GenerateDocumentMenuV2,
  MoneyInputV2,
  ProjectCommentsV2,
  ProjectHistoryListV2,
  ProjectProgressV2,
  ProjectSheetHeaderV2,
  SheetPanelV2,
} from "@/components/kanbans/v2/project-sheet-v2";
import { computeProjectProgress } from "@/lib/ui-v2/project-progress";
import { buildProjectHistory } from "@/lib/ui-v2/project-history";
import { formatDateCH, toDayKey } from "@/lib/ui-v2/format";
import { formatPhoneCH, telHref } from "@/lib/ui-v2/phone";
import { TASK_COMMENT_TYPES } from "@/lib/task-typed-comments";
import { getProjectSheetData } from "@/app/sites/[domain]/projects/actions/get-project-sheet-data.action";
import { archiveItem } from "@/app/sites/[domain]/kanban/actions/archived-item-action";
import {
  emptyTypedComments,
  parseTypedComments,
  serializeTypedCommentsToOther,
} from "@/lib/task-typed-comments";

type Props = {
  handleClose: (wasDeleted?: boolean) => void;
  setIsLocked: any;
  open: boolean;
  setOpenModal: any;
  setOpen: any;
  resource: any;
  history: any;
  domain?: string;
  onTaskUpdated?: () => void;
  /**
   * UI v2: la finestra che apre la scheda usa il layout in una schermata.
   * Lo passano solo `projects/dialogEdit.tsx` e `Card.tsx`; gli altri punti
   * (creazione offerta, calendari) restano come oggi.
   */
  layoutV2?: boolean;
};

type Supplier = {
  id: number;
  name: string;
  short_name: string | null;
  supplier_image?: string | null;
};

type TaskSupplier = {
  id: number;
  supplierId: number;
  supplier: Supplier;
  orderDate: string | null;
  supplyDays: number | null;
  deliveryDate: string | null;
  notes: string | null;
};

type CollaboratorBadge = {
  key: string;
  name: string;
  initials: string;
  picture: string | null;
  color?: string | null;
  hours: number;
  entries: number;
};

type CollaboratorOption = {
  id: string;
  name: string;
  initials: string;
  picture: string | null;
  color: string | null;
};

function parseSupplyDaysValue(
  value: string | number | null | undefined
): number | null {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const parsedValue =
    typeof value === "number" ? value : Number.parseInt(value, 10);

  if (Number.isNaN(parsedValue)) {
    return null;
  }

  return Math.max(parsedValue, 0);
}

function calculateOrderDateFromDelivery(
  deliveryDate: string,
  supplyDays: string | number | null | undefined
): string | null {
  const normalizedSupplyDays = parseSupplyDaysValue(supplyDays);

  if (!deliveryDate || normalizedSupplyDays === null) {
    return null;
  }

  const calculatedDate = parseLocalDate(deliveryDate);

  let remainingDays = normalizedSupplyDays;
  while (remainingDays > 0) {
    calculatedDate.setDate(calculatedDate.getDate() - 1);

    if (!isWeekend(calculatedDate)) {
      remainingDays -= 1;
    }
  }

  return formatLocalDate(calculatedDate);
}

function calculateDeliveryDateFromOrder(
  orderDate: string,
  supplyDays: string | number | null | undefined
): string | null {
  const normalizedSupplyDays = parseSupplyDaysValue(supplyDays);

  if (!orderDate || normalizedSupplyDays === null) {
    return null;
  }

  const calculatedDate = parseLocalDate(orderDate);

  let remainingDays = normalizedSupplyDays;
  while (remainingDays > 0) {
    calculatedDate.setDate(calculatedDate.getDate() + 1);

    if (!isWeekend(calculatedDate)) {
      remainingDays -= 1;
    }
  }

  return formatLocalDate(calculatedDate);
}

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = seed.charCodeAt(index) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 72% 46%)`;
}

function PlanningDateField({
  name,
  label,
  control,
  disabled,
  weekendDisabled,
  emptyLabel = "Seleziona data",
  className,
  uiV2 = false,
}: {
  name: string;
  label: string;
  control: any;
  disabled?: boolean;
  weekendDisabled?: (date: Date) => boolean;
  emptyLabel?: string;
  className?: string;
  /** UI v2: data sempre in gg.mm.aaaa. */
  uiV2?: boolean;
}) {
  return (
    <FormField
      name={name as any}
      control={control}
      render={({ field }) => (
        <FormItem className={cn("min-w-0 flex flex-col", className)}>
          <FormLabel>{label}</FormLabel>
          <Popover>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full min-w-0 pl-3 text-left font-normal",
                    !field.value && "text-muted-foreground",
                  )}
                  disabled={disabled}
                >
                  <span className="min-w-0 truncate">
                    {field.value
                      ? uiV2
                        ? formatDateCH(field.value)
                        : field.value.toLocaleDateString("it-IT")
                      : emptyLabel}
                  </span>
                  <CalendarIcon className="ml-auto h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto min-w-[280px] p-0" align="start">
              <Calendar
                mode="single"
                selected={field.value || undefined}
                onSelect={(date) => !disabled && field.onChange(date)}
                disabled={weekendDisabled}
                captionLayout="dropdown"
                startMonth={new Date(new Date().getFullYear(), 0)}
                endMonth={new Date(new Date().getFullYear() + 5, 11)}
              />
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// Native <input type="time"> pickers ignore the `step` attribute in their
// graphical dropdown (Chromium only honors it for keyboard stepping), so we use
// a Select limited to quarter-hour slots to guarantee 00/15/30/45 minutes.
const PLANNING_TIME_NONE = "__none__";
const PLANNING_TIME_START_HOUR = 6;
const PLANNING_TIME_END_HOUR = 20;
const PLANNING_TIME_OPTIONS: string[] = (() => {
  const options: string[] = [];
  for (let hour = PLANNING_TIME_START_HOUR; hour <= PLANNING_TIME_END_HOUR; hour += 1) {
    for (let minute = 0; minute < 60; minute += 15) {
      if (hour === PLANNING_TIME_END_HOUR && minute > 0) break;
      options.push(
        `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      );
    }
  }
  return options;
})();

function PlanningTimeField({
  name,
  label,
  control,
  disabled,
  className,
}: {
  name: string;
  label: string;
  control: any;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <FormField
      name={name as any}
      control={control}
      render={({ field }) => {
        const current = field.value ? String(field.value).slice(0, 5) : "";
        // Keep legacy/off-grid values selectable so we never hide saved data.
        const options =
          current && !PLANNING_TIME_OPTIONS.includes(current)
            ? [...PLANNING_TIME_OPTIONS, current].sort()
            : PLANNING_TIME_OPTIONS;
        return (
          <FormItem className={cn("min-w-0 flex flex-col", className)}>
            <FormLabel>{label}</FormLabel>
            <Select
              value={current || PLANNING_TIME_NONE}
              onValueChange={(value) =>
                field.onChange(value === PLANNING_TIME_NONE ? null : value)
              }
              disabled={disabled}
            >
              <FormControl>
                <SelectTrigger className="h-9 w-full px-2 text-sm">
                  <SelectValue placeholder="--:--" />
                </SelectTrigger>
              </FormControl>
              <SelectContent className="max-h-[240px]">
                <SelectItem value={PLANNING_TIME_NONE}>--:--</SelectItem>
                {options.map((time) => (
                  <SelectItem key={time} value={time}>
                    {time}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

const EditTaskKanban = ({
  handleClose,
  resource,
  history,
  domain,
  onTaskUpdated,
  layoutV2 = false,
}: Props) => {
  const router = useRouter();
  const { toast } = useToast();
  const { siteId, error: siteIdError } = useSiteId(domain);
  const weekendDisabled = disableWeekendUnlessAllowed(domain);
  const taskId = resource?.id as number | undefined;
  const isCreate = !taskId;
  const [isLoading, setIsLoading] = useState(true);
  const newOrderDateInputRef = useRef<HTMLInputElement>(null);
  const newDeliveryDateInputRef = useRef<HTMLInputElement>(null);
  const pendingSupplierUpdatesRef = useRef(new Set<Promise<void>>());

  const form = useForm<z.infer<typeof validation>>({
    resolver: zodResolver(validation),
    defaultValues: {
      clientId: undefined,
      deliveryDate: undefined,
      termine_produzione: undefined,
      produzione_data_inizio: undefined,
      produzione_data_fine: undefined,
      posa_data_inizio: undefined,
      posa_data_fine: undefined,
      data_fatturazione: undefined,
      cantiere_contatto: "",
      cantiere_telefono: "",
      service_data_inizio: undefined,
      service_data_fine: undefined,
      produzione_ora_inizio: null,
      produzione_ora_fine: null,
      posa_ora_inizio: null,
      posa_ora_fine: null,
      service_ora_inizio: null,
      service_ora_fine: null,
      produzione_collaborator_ids: [],
      posa_collaborator_ids: [],
      service_collaborator_ids: [],
      ora_inizio: null,
      ora_fine: null,
      squadra: null,
      name: "",
      luogo: "",
      other: "",
      productId: undefined,
      sellPrice: 0,
      numero_pezzi: null,
      unique_code: "",
      kanbanId: resource?.kanbanId || undefined,
      kanbanColumnId: resource?.kanbanColumnId || undefined,
      typed_comments: emptyTypedComments(),
    },
  });

  const [clients, setClients] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [taskSuppliers, setTaskSuppliers] = useState<TaskSupplier[]>([]);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [siteAddressStreet, setSiteAddressStreet] = useState("");
  const [siteAddressTown, setSiteAddressTown] = useState("");
  const siteAddressCustomRef = useRef(false);
  const [siteContactName, setSiteContactName] = useState("");
  const [siteContactPhone, setSiteContactPhone] = useState("");
  const siteContactCustomRef = useRef(false);
  const [offerProducts, setOfferProducts] = useState<OfferProductLine[]>([]);
  const [productionRequired, setProductionRequired] = useState(
    Boolean(resource?.termine_produzione)
  );
  const [newSupplier, setNewSupplier] = useState<string>("");
  const [newOrderDate, setNewOrderDate] = useState<string>("");
  const [newSupplyDays, setNewSupplyDays] = useState<string>("");
  const [newDeliveryDate, setNewDeliveryDate] = useState<string>("");
  const [kanbans, setKanbans] = useState<any[]>([]);
  const [selectedKanbanId, setSelectedKanbanId] = useState<number | null>(
    resource?.kanbanId || null
  );
  const [kanbanColumns, setKanbanColumns] = useState<any[]>([]);
  const [selectedColumnId, setSelectedColumnId] = useState<number | null>(
    resource?.kanbanColumnId || null
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [isCollaboratorsExpanded, setIsCollaboratorsExpanded] = useState(true);
  const [selectedCollaborator, setSelectedCollaborator] =
    useState<CollaboratorBadge | null>(null);
  const [taskCollaboratorSummaries, setTaskCollaboratorSummaries] = useState<any[]>(
    Array.isArray(resource?.collaboratorTimeSummaries) ? resource.collaboratorTimeSummaries : []
  );
  const [availableCollaborators, setAvailableCollaborators] = useState<CollaboratorOption[]>([]);
  const [selectedProductionCollaborators, setSelectedProductionCollaborators] = useState<string[]>(
    Array.isArray(resource?.produzione_collaborator_ids)
      ? resource.produzione_collaborator_ids.map((id: unknown) => String(id))
      : Array.isArray(resource?.assigned_collaborator_ids)
        ? resource.assigned_collaborator_ids.map((id: unknown) => String(id))
        : []
  );
  const [selectedPosaCollaborators, setSelectedPosaCollaborators] = useState<string[]>(
    Array.isArray(resource?.posa_collaborator_ids)
      ? resource.posa_collaborator_ids.map((id: unknown) => String(id))
      : []
  );
  // Category selected per product line (for two-step category → subcategory pick)
  const [offerProductCategoryIds, setOfferProductCategoryIds] = useState<(number | null)[]>(
    []
  );

  // Helper to build headers with siteId
  const getHeaders = (): HeadersInit => {
    const headers: HeadersInit = {};
    if (siteId) {
      headers["x-site-id"] = siteId;
    }
    if (domain) {
      headers["x-site-domain"] = domain;
    }
    return headers;
  };

  const isOfferTask =
    resource?.task_type === "OFFERTA" ||
    resource?.taskType === "OFFERTA" ||
    Boolean(resource?.offer_send_date || resource?.offerSendDate);

  const openNativeDatePicker = (input: HTMLInputElement | null) => {
    if (!input) {
      return;
    }

    input.focus();

    const pickerInput = input as HTMLInputElement & {
      showPicker?: () => void;
    };

    if (typeof pickerInput.showPicker === "function") {
      pickerInput.showPicker();
      return;
    }

    input.click();
  };

  const supplierDateInputClassName =
    "pr-10 [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-0 [&::-webkit-calendar-picker-indicator]:w-10";

  const loadTaskDetails = useCallback(async () => {
    if (!taskId) return;
    try {
      const response = await fetch(`/api/kanban/tasks/${taskId}`, {
        headers: getHeaders(),
      });
      if (!response.ok) throw new Error("Failed to fetch task details");
      const data = await response.json();
      const task = data?.task;
      setProjectFiles(Array.isArray(task?.files) ? task.files : []);
      if (task) {
        setOfferProducts(normalizeOfferProducts(task));
        setProductionRequired(
          Boolean(task.produzione_data_fine || task.termine_produzione)
        );
        setTaskCollaboratorSummaries(
          Array.isArray(task.collaboratorTimeSummaries)
            ? task.collaboratorTimeSummaries
            : []
        );
        setSelectedProductionCollaborators(
          Array.isArray(task.produzione_collaborator_ids)
            ? task.produzione_collaborator_ids.map((id: unknown) => String(id))
            : Array.isArray(task.assigned_collaborator_ids)
              ? task.assigned_collaborator_ids.map((id: unknown) => String(id))
              : []
        );
        setSelectedPosaCollaborators(
          Array.isArray(task.posa_collaborator_ids)
            ? task.posa_collaborator_ids.map((id: unknown) => String(id))
            : []
        );
      }
    } catch (error) {
      logger.error("Error fetching task details:", error);
      setProjectFiles([]);
    }
  }, [taskId, siteId, domain]);

  useEffect(() => {
    if (!resource) return;
    // Wait for siteId to be loaded before fetching data
    // If domain is provided, wait until siteId is loaded (not null) or there's an error
    if (domain && !siteId && !siteIdError) return;

    setIsLoading(true);

    const getClients = async () => {
      try {
        logger.debug("Fetching clients...");
        const d = await fetch(`/api/clients/`, { headers: getHeaders() });

        if (!d.ok) {
          throw new Error("Failed to fetch clients");
        }

        const data = await d.json();
        logger.debug("Clients loaded:", Array.isArray(data) ? data.length : 0);
        setClients(Array.isArray(data) ? data : []);
      } catch (error) {
        logger.error("Error fetching clients:", error);
        setClients([]);
      }
    };

    const getProducts = async () => {
      try {
        logger.debug("Fetching products...");
        const d = await fetch(`/api/sell-products/`, { headers: getHeaders() });

        if (!d.ok) {
          throw new Error("Failed to fetch products");
        }

        const data = await d.json();
        logger.debug("Products loaded:", Array.isArray(data) ? data.length : 0);
        setProducts(Array.isArray(data) ? data : []);
      } catch (error) {
        logger.error("Error fetching products:", error);
        setProducts([]);
      }
    };

    const getKanbans = async () => {
      try {
        // Build URL with domain as fallback when siteId is not available
        const url = new URL(`/api/kanban/list`, window.location.origin);
        if (domain) {
          url.searchParams.set("domain", domain);
        }
        const response = await fetch(url.toString(), {
          headers: getHeaders(),
        });
        if (!response.ok) throw new Error("Failed to fetch kanbans");
        const data = await response.json();
        setKanbans(Array.isArray(data) ? data : []);
      } catch (error) {
        logger.error("Error fetching kanbans:", error);
        setKanbans([]);
      }
    };

    const getCollaborators = async () => {
      try {
        const response = await fetch("/api/collaborators", {
          headers: getHeaders(),
        });
        if (!response.ok) throw new Error("Failed to fetch collaborators");
        const data = await response.json();
        setAvailableCollaborators(Array.isArray(data) ? data : []);
      } catch (error) {
        logger.error("Error fetching collaborators:", error);
        setAvailableCollaborators([]);
      }
    };

    const initializeForm = () => {
      form.setValue("productId", resource.sellProductId!);
      form.setValue(
        "deliveryDate",
        resource.deliveryDate ? parseLocalDate(resource.deliveryDate) : undefined
      );
      form.setValue(
        "termine_produzione",
        resource.termine_produzione
          ? parseLocalDate(resource.termine_produzione)
          : undefined
      );
      form.setValue(
        "produzione_data_inizio",
        resource.produzione_data_inizio
          ? parseLocalDate(resource.produzione_data_inizio)
          : undefined
      );
      form.setValue(
        "produzione_data_fine",
        resource.produzione_data_fine
          ? parseLocalDate(resource.produzione_data_fine)
          : resource.termine_produzione
            ? parseLocalDate(resource.termine_produzione)
            : undefined
      );
      form.setValue(
        "posa_data_inizio",
        resource.posa_data_inizio
          ? parseLocalDate(resource.posa_data_inizio)
          : undefined
      );
      form.setValue(
        "posa_data_fine",
        resource.posa_data_fine
          ? parseLocalDate(resource.posa_data_fine)
          : resource.deliveryDate
            ? parseLocalDate(resource.deliveryDate)
            : undefined
      );
      form.setValue(
        "data_fatturazione",
        resource.data_fatturazione
          ? parseLocalDate(resource.data_fatturazione)
          : undefined
      );
      form.setValue(
        "produzione_ora_inizio",
        (resource as any).produzione_ora_inizio ?? null
      );
      form.setValue(
        "produzione_ora_fine",
        (resource as any).produzione_ora_fine ?? null
      );
      form.setValue(
        "posa_ora_inizio",
        (resource as any).posa_ora_inizio ?? (resource as any).ora_inizio ?? null
      );
      form.setValue(
        "posa_ora_fine",
        (resource as any).posa_ora_fine ?? (resource as any).ora_fine ?? null
      );
      form.setValue(
        "produzione_collaborator_ids",
        Array.isArray((resource as any).produzione_collaborator_ids)
          ? (resource as any).produzione_collaborator_ids.map((id: unknown) => String(id))
          : Array.isArray((resource as any).assigned_collaborator_ids)
            ? (resource as any).assigned_collaborator_ids.map((id: unknown) => String(id))
            : []
      );
      form.setValue(
        "posa_collaborator_ids",
        Array.isArray((resource as any).posa_collaborator_ids)
          ? (resource as any).posa_collaborator_ids.map((id: unknown) => String(id))
          : []
      );
      form.setValue(
        "service_data_inizio",
        resource.service_data_inizio
          ? parseLocalDate(resource.service_data_inizio)
          : undefined
      );
      form.setValue(
        "service_data_fine",
        resource.service_data_fine
          ? parseLocalDate(resource.service_data_fine)
          : resource.deliveryDate
            ? parseLocalDate(resource.deliveryDate)
            : undefined
      );
      form.setValue(
        "service_ora_inizio",
        (resource as any).service_ora_inizio ?? (resource as any).ora_inizio ?? null
      );
      form.setValue(
        "service_ora_fine",
        (resource as any).service_ora_fine ?? (resource as any).ora_fine ?? null
      );
      form.setValue(
        "service_collaborator_ids",
        Array.isArray((resource as any).service_collaborator_ids)
          ? (resource as any).service_collaborator_ids.map((id: unknown) => String(id))
          : []
      );
      form.setValue("ora_inizio", (resource as any).ora_inizio ?? null);
      form.setValue("ora_fine", (resource as any).ora_fine ?? null);
      form.setValue("squadra", (resource as any).squadra ?? null);
      form.setValue("name", resource.name ?? "");
      form.setValue("luogo", resource.luogo ?? "");
      siteAddressCustomRef.current = false;
      const siteAddress = splitSiteAddress(resource.luogo);
      setSiteAddressStreet(siteAddress.street);
      setSiteAddressTown(siteAddress.town);
      siteContactCustomRef.current = false;
      setSiteContactName(resource.cantiere_contatto ?? "");
      setSiteContactPhone(resource.cantiere_telefono ?? "");
      form.setValue("other", resource.other ?? undefined);
      form.setValue(
        "typed_comments",
        parseTypedComments({
          typed_comments: (resource as { typed_comments?: unknown }).typed_comments,
          other: resource.other,
        }),
      );
      form.setValue("sellPrice", resource.sellPrice!);
      form.setValue("numero_pezzi", resource.numero_pezzi ?? null);
      form.setValue("clientId", resource.clientId);
      form.setValue("unique_code", resource.unique_code!);
      form.setValue("kanbanId", resource.kanbanId);
      form.setValue("kanbanColumnId", resource.kanbanColumnId);
      setOfferProducts(normalizeOfferProducts(resource));
      setProductionRequired(
        Boolean(resource.produzione_data_fine || resource.termine_produzione)
      );
      setProjectFiles(Array.isArray(resource.files) ? resource.files : []);
      setSelectedProductionCollaborators(
        Array.isArray(resource.produzione_collaborator_ids)
          ? resource.produzione_collaborator_ids.map((id: unknown) => String(id))
          : Array.isArray(resource.assigned_collaborator_ids)
            ? resource.assigned_collaborator_ids.map((id: unknown) => String(id))
            : []
      );
      setSelectedPosaCollaborators(
        Array.isArray(resource.posa_collaborator_ids)
          ? resource.posa_collaborator_ids.map((id: unknown) => String(id))
          : []
      );
    };

    initializeForm();

    const generateCode = async () => {
      if (!isCreate) return;
      const kanbanToUse = resource?.kanbanId;
      if (!kanbanToUse) return;
      try {
        const params = new URLSearchParams();
        params.set("kanbanId", String(kanbanToUse));
        const res = await fetch(`/api/tasks/generate-code?${params.toString()}`, {
          headers: getHeaders(),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.code) {
            form.setValue("unique_code", data.code, { shouldValidate: true });
          }
        }
      } catch (error) {
        logger.error("Error generating code:", error);
      }
    };

    void (async () => {
      if (isCreate) {
        await generateCode();
      }
      setIsLoading(false);
    })();

    void Promise.allSettled([
      getClients(),
      getProducts(),
      getKanbans(),
      getCollaborators(),
      isCreate ? Promise.resolve() : loadTaskDetails(),
    ]);
  }, [resource, form.setValue, siteId, siteIdError, domain, loadTaskDetails, isCreate]);

  // Load columns when kanban changes
  useEffect(() => {
    const loadColumns = async () => {
      if (selectedKanbanId) {
        try {
          const response = await fetch(
            `/api/kanban-columns/${selectedKanbanId}`,
            { headers: getHeaders() }
          );
          if (!response.ok) throw new Error("Failed to fetch columns");
          const data = await response.json();
          setKanbanColumns(Array.isArray(data) ? data : []);

          // If the selected column doesn't belong to this kanban, reset it
          if (selectedColumnId) {
            const columnExists = data.some(
              (col: any) => col.id === selectedColumnId
            );
            if (!columnExists) {
              setSelectedColumnId(null);
            }
          }
        } catch (error) {
          logger.error("Error fetching columns:", error);
          setKanbanColumns([]);
        }
      } else {
        setKanbanColumns([]);
        setSelectedColumnId(null);
      }
    };

    loadColumns();
  }, [selectedKanbanId, siteId]);

  useEffect(() => {
    const loadSuppliers = async () => {
      try {
        const response = await fetch("/api/suppliers", {
          headers: getHeaders(),
        });
        const suppliersData = await response.json();
        setSuppliers(Array.isArray(suppliersData) ? suppliersData : []);

        if (!taskId) {
          setTaskSuppliers([]);
          return;
        }

        const taskSuppResponse = await fetch(
          `/api/tasks/${taskId}/suppliers`,
          { headers: getHeaders() }
        );
        const taskSuppData = await taskSuppResponse.json();
        setTaskSuppliers(Array.isArray(taskSuppData) ? taskSuppData : []);
      } catch (error) {
        logger.error("Error loading suppliers:", error);
        setSuppliers([]);
        setTaskSuppliers([]);
      }
    };

    loadSuppliers();
  }, [taskId, siteId]);

  const { errors, isSubmitting } = form.formState;
  logger.debug("Form errors:", errors);

  const updateSiteAddress = (street: string, town: string) => {
    siteAddressCustomRef.current = Boolean(street.trim() || town.trim());
    setSiteAddressStreet(street);
    setSiteAddressTown(town);
    form.setValue("luogo", formatSiteAddress(street, town), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const updateSiteContact = (name: string, phone: string) => {
    siteContactCustomRef.current = Boolean(name.trim() || phone.trim());
    setSiteContactName(name);
    setSiteContactPhone(phone);
    form.setValue("cantiere_contatto", name, { shouldDirty: true });
    form.setValue("cantiere_telefono", phone, { shouldDirty: true });
  };

  const onSubmit: SubmitHandler<z.infer<typeof validation>> = async (d) => {
    if (productionRequired && !d.produzione_data_fine) {
      toast({
        variant: "destructive",
        description: "Inserisci la data fine produzione oppure disattiva Produzione.",
      });
      return;
    }

    const resolvedKanbanId = selectedKanbanId || resource?.kanbanId || null;
    if (!resolvedKanbanId) {
      toast({
        variant: "destructive",
        description: "Errore! Kanban non disponibile. Ricarica la pagina e riprova.",
      });
      return;
    }

    if (pendingSupplierUpdatesRef.current.size > 0) {
      await Promise.allSettled(Array.from(pendingSupplierUpdatesRef.current));
    }

    const sanitizedProducts = sanitizeOfferProducts(offerProducts);
    const knownProductIds = new Set(
      (products as { id?: number }[])
        .map((product) => Number(product.id))
        .filter((id) => Number.isFinite(id) && id > 0),
    );
    const firstProductId =
      sanitizedProducts.find(
        (item) =>
          item.productId != null && knownProductIds.has(Number(item.productId)),
      )?.productId || null;
    const offerProductsToSave = sanitizedProducts.map((item) => ({
      ...item,
      productId:
        item.productId != null && knownProductIds.has(Number(item.productId))
          ? Number(item.productId)
          : null,
    }));
    const normalizedSiteAddress = formatSiteAddress(siteAddressStreet, siteAddressTown);
    const totalPieces = sumOfferPieces(sanitizedProducts);
    const headers: HeadersInit = {
      ...getHeaders(),
      "Content-Type": "application/json",
    };

    const assignedCollaboratorIds = Array.from(
      new Set([
        ...selectedProductionCollaborators,
        ...selectedPosaCollaborators,
      ])
    );
    const typedComments = parseTypedComments({
      typed_comments: d.typed_comments,
    });
    const payload = {
      // Omit empty unique_code so the server can generate it; never send null
      // (Zod optional strings reject null and empty unique_code fails min(1)).
      ...(d.unique_code ? { unique_code: d.unique_code } : {}),
      name: d.name || "",
      luogo: normalizedSiteAddress || "",
      cantiere_contatto: siteContactName.trim() || null,
      cantiere_telefono: siteContactPhone.trim() || null,
      clientId: d.clientId || null,
      productId: firstProductId,
      sellProductId: firstProductId,
      sellPrice: d.sellPrice ? Number(d.sellPrice) : 0,
      numero_pezzi: totalPieces,
      // Legacy fields kept in sync for existing views
      deliveryDate: d.posa_data_fine || null,
      termine_produzione: productionRequired ? d.produzione_data_fine || null : null,
      ora_inizio: d.posa_ora_inizio || null,
      ora_fine: d.posa_ora_fine || null,
      // New planning fields
      produzione_data_inizio: productionRequired ? d.produzione_data_fine || null : null,
      produzione_data_fine: productionRequired ? d.produzione_data_fine || null : null,
      posa_data_inizio: d.posa_data_inizio || null,
      posa_data_fine: d.posa_data_fine || null,
      data_fatturazione: d.data_fatturazione || null,
      produzione_ora_inizio: null,
      produzione_ora_fine: null,
      posa_ora_inizio: d.posa_ora_inizio || null,
      posa_ora_fine: d.posa_ora_fine || null,
      produzione_collaborator_ids: selectedProductionCollaborators,
      posa_collaborator_ids: selectedPosaCollaborators,
      assigned_collaborator_ids: assignedCollaboratorIds,
      // Deprecated field - intentionally nulled because assignment now uses collaborators list
      squadra: null,
      typed_comments: typedComments,
      other: serializeTypedCommentsToOther(typedComments) || "",
      kanbanId: resolvedKanbanId,
      kanbanColumnId: selectedColumnId || resource?.kanbanColumnId || null,
      offer_products: offerProductsToSave,
      offerProducts: offerProductsToSave,
      is_draft: false,
      isDraft: false,
      task_type: resource?.task_type || resource?.taskType || (isCreate ? "OFFERTA" : undefined),
      ...(domain ? { domain } : {}),
      ...(siteId ? { siteId } : {}),
    };

    try {
      const response = await fetch(
        isCreate ? "/api/kanban/tasks/create" : `/api/kanban/tasks/${taskId}`,
        {
          method: isCreate ? "POST" : "PATCH",
          headers,
          body: JSON.stringify(payload),
        },
      );

      let responseData: any = null;
      try {
        responseData = await response.json();
      } catch {
        responseData = null;
      }

      const apiErrorMessage = (() => {
        if (typeof responseData?.message === "string" && responseData.message) {
          return responseData.message;
        }
        if (typeof responseData?.error === "string" && responseData.error) {
          return responseData.error;
        }
        if (Array.isArray(responseData?.issues) && responseData.issues.length > 0) {
          return responseData.issues
            .map((issue: { path?: Array<string | number>; message?: string }) => {
              const path = Array.isArray(issue.path) ? issue.path.join(".") : "";
              return `${path ? `${path}: ` : ""}${issue.message || "non valido"}`;
            })
            .join(", ");
        }
        if (!response.ok) {
          return `Salvataggio non riuscito (HTTP ${response.status})`;
        }
        return "Salvataggio non riuscito";
      })();

      if (!response.ok || responseData?.status >= 400 || responseData?.error) {
        console.error("Task save failed:", {
          status: response.status,
          responseData,
        });
        toast({
          variant: "destructive",
          description: `Errore! ${apiErrorMessage}`,
        });
        return;
      }

      router.refresh();
      onTaskUpdated?.();
      handleClose(false);
      toast({
        description: isCreate
          ? `Offerta ${responseData?.data?.unique_code || d.unique_code || ""} creata correttamente!`
          : `Elemento ${d.unique_code} aggiornato correttamente!`,
      });
      form.reset();
    } catch (error) {
      console.error("Task save request failed:", error);
      toast({
        variant: "destructive",
        description: `Errore! ${
          error instanceof Error ? error.message : "Salvataggio non riuscito"
        }`,
      });
    }
  };

  const filteredHistory = (history || []).filter(
    (action: any) => action.taskId === taskId
  );
  const shouldCollapseHistory = filteredHistory.length > 3;

  useEffect(() => {
    setIsHistoryExpanded(!shouldCollapseHistory);
  }, [resource?.id, shouldCollapseHistory]);

  const involvedCollaborators = useMemo<CollaboratorBadge[]>(() => {
    const byKey = new Map<string, CollaboratorBadge>();

    const timetrackingCollaborators =
      taskCollaboratorSummaries.length > 0
        ? taskCollaboratorSummaries
        : Array.isArray(resource?.collaboratorTimeSummaries)
          ? resource.collaboratorTimeSummaries
          : [];

    timetrackingCollaborators.forEach((item: any) => {
      const key = String(item?.id || item?.employeeId || "");
      if (!key) return;
      byKey.set(key, {
        key,
        name: String(item?.name || "Collaboratore"),
        initials: String(item?.initials || "CL"),
        picture: typeof item?.picture === "string" ? item.picture : null,
        color: typeof item?.color === "string" ? item.color : null,
        hours: Number(item?.hours || 0),
        entries: Number(item?.entries || 0),
      });
    });

    (filteredHistory as any[]).forEach((item) => {
      const user = item?.User;
      if (!user) return;

      const key = String(
        user.id ||
          user.authId ||
          user.picture ||
          `${user.given_name || ""}-${user.family_name || ""}`
      );
      if (!key) return;

      const fullName =
        `${user.given_name || ""} ${user.family_name || ""}`.trim() ||
        "Collaboratore";
      const initials =
        `${user.given_name?.charAt(0) || ""}${user.family_name?.charAt(0) || ""}`.toUpperCase() ||
        "CL";

      const existing = byKey.get(key);
      byKey.set(key, {
        key,
        name: existing?.name || fullName,
        initials: existing?.initials || initials,
        picture: existing?.picture || user.picture || null,
        color: existing?.color || null,
        hours: existing?.hours || 0,
        entries: existing?.entries || 0,
      });
    });

    const ordered = Array.from(byKey.values()).sort((a, b) => {
      if (b.hours !== a.hours) return b.hours - a.hours;
      return a.name.localeCompare(b.name, "it");
    });

    return ordered.filter((collaborator) => collaborator.hours > 0);
  }, [filteredHistory, resource?.collaboratorTimeSummaries, taskCollaboratorSummaries]);

  // Get the selected client for contact info display
  const selectedClient = useMemo(() => {
    const clientId = form.watch("clientId") || resource?.clientId;
    return clients.find((c: Client) => c.id === clientId) || null;
  }, [clients, form.watch("clientId"), resource?.clientId]);

  // Get contact phone - prefer mobile, fallback to landline
  const contactPhone = useMemo(() => {
    if (!selectedClient) return null;
    return selectedClient.mobilePhone || selectedClient.phone || selectedClient.landlinePhone || null;
  }, [selectedClient]);

  const contactEmail = useMemo(() => {
    if (!selectedClient) return null;
    return selectedClient.email?.trim() || null;
  }, [selectedClient]);

  const clientAddress = useMemo(() => {
    if (!selectedClient) return "";
    return [
      selectedClient.address,
      selectedClient.city,
      selectedClient.zipCode,
      selectedClient.countryCode,
    ]
      .filter(Boolean)
      .join(", ");
  }, [selectedClient]);

  useEffect(() => {
    if (isLoading) return;
    const fromClient = getClientSiteAddress(selectedClient);
    if (!fromClient.street && !fromClient.town) return;

    const current = {
      street: siteAddressStreet,
      town: siteAddressTown,
    };
    const empty = !current.street.trim() && !current.town.trim();
    if (empty) {
      siteAddressCustomRef.current = false;
    }
    if (siteAddressCustomRef.current) return;

    if (!empty && !isEquivalentSiteAddress(current, fromClient)) {
      siteAddressCustomRef.current = true;
      return;
    }

    if (current.street === fromClient.street && current.town === fromClient.town) {
      return;
    }

    setSiteAddressStreet(fromClient.street);
    setSiteAddressTown(fromClient.town);
    form.setValue("luogo", formatSiteAddress(fromClient.street, fromClient.town), {
      shouldDirty: false,
      shouldValidate: false,
    });
  }, [
    form,
    isLoading,
    selectedClient,
    siteAddressStreet,
    siteAddressTown,
  ]);

  useEffect(() => {
    if (isLoading) return;
    const fromClient = getPrimaryClientContact(selectedClient);
    if (!fromClient.name && !fromClient.phone) return;

    const current = {
      name: siteContactName,
      phone: siteContactPhone,
    };
    const empty = !current.name.trim() && !current.phone.trim();
    if (empty) {
      siteContactCustomRef.current = false;
    }
    if (siteContactCustomRef.current) return;

    if (!empty && !isEquivalentClientContact(current, fromClient)) {
      siteContactCustomRef.current = true;
      return;
    }

    if (current.name === fromClient.name && current.phone === fromClient.phone) {
      return;
    }

    setSiteContactName(fromClient.name);
    setSiteContactPhone(fromClient.phone);
    form.setValue("cantiere_contatto", fromClient.name, { shouldDirty: false });
    form.setValue("cantiere_telefono", fromClient.phone, { shouldDirty: false });
  }, [
    form,
    isLoading,
    selectedClient,
    siteContactName,
    siteContactPhone,
  ]);

  const categoryOptions = useMemo(() => {
    if (!Array.isArray(products)) return [];
    const byId = new Map<
      number | string,
      { label: string; icon?: string | null; iconColor?: string | null }
    >();
    let hasUncategorized = false;
    for (const product of products as SellProduct[]) {
      const categoryId = product.category_id ?? product.category?.id;
      const categoryName = product.category?.name;
      if (categoryId == null) {
        hasUncategorized = true;
        continue;
      }
      if (categoryName?.trim().toLowerCase() === "service") {
        continue;
      }
      if (!byId.has(categoryId)) {
        byId.set(categoryId, {
          label: categoryName || `Categoria ${categoryId}`,
          icon: product.category?.icon ?? null,
          iconColor:
            product.category?.icon_color || product.category?.color || "#3B82F6",
        });
      }
    }
    const options = Array.from(byId.entries())
      .map(([value, meta]) => ({
        value,
        label: meta.label,
        icon: meta.icon,
        iconColor: meta.iconColor,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "it"));
    if (hasUncategorized) {
      options.push({
        value: 0,
        label: "Senza categoria",
        icon: "Package",
        iconColor: "#64748b",
      });
    }
    return options;
  }, [products]);

  const getProductSubcategoryName = useCallback((product: SellProduct) => {
    return String(product.subcategory || product.type || product.name || "").trim();
  }, []);

  const getProductsForCategory = useCallback(
    (categoryId: number | null | undefined) => {
      if (categoryId == null || !Array.isArray(products)) return [];
      return (products as SellProduct[]).filter((product) => {
        const categoryName = product.category?.name?.trim().toLowerCase();
        if (categoryName === "service") return false;
        const productCategoryId = product.category_id ?? product.category?.id ?? 0;
        return productCategoryId === categoryId;
      });
    },
    [products]
  );

  const getSubcategoryOptionsForCategory = useCallback(
    (categoryId: number | null | undefined) => {
      const categoryProducts = getProductsForCategory(categoryId);
      const byKey = new Map<string, string>();

      for (const product of categoryProducts) {
        const label = getProductSubcategoryName(product);
        if (!label) continue;
        const key = label.toLowerCase();
        if (!byKey.has(key)) {
          byKey.set(key, label);
        }
      }

      return Array.from(byKey.entries())
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, "it"));
    },
    [getProductSubcategoryName, getProductsForCategory]
  );

  const resolveProductIdForSubcategory = useCallback(
    (categoryId: number | null | undefined, subcategoryKey: string) => {
      const key = subcategoryKey.toLowerCase();
      const match = getProductsForCategory(categoryId).find(
        (product) => getProductSubcategoryName(product).toLowerCase() === key
      );
      return match?.id ?? null;
    },
    [getProductSubcategoryName, getProductsForCategory]
  );

  // Keep category selections aligned with loaded offer product lines
  useEffect(() => {
    if (!Array.isArray(products) || products.length === 0) return;
    setOfferProductCategoryIds((current) => {
      const next = offerProducts.map((line, index) => {
        if (line.productId) {
          const product = (products as SellProduct[]).find((p) => p.id === line.productId);
          if (!product) return current[index] ?? null;
          return product.category_id ?? product.category?.id ?? 0;
        }
        return current[index] ?? null;
      });
      if (
        next.length === current.length &&
        next.every((value, index) => value === current[index])
      ) {
        return current;
      }
      return next;
    });
  }, [offerProducts, products]);


  const handleOfferProductChange = (
    index: number,
    patch: Partial<OfferProductLine>
  ) => {
    setOfferProducts((current) =>
      current.map((line, lineIndex) => {
        if (lineIndex !== index) return line;

        const updatedLine = { ...line, ...patch };

        if (patch.productId !== undefined) {
          const selectedProduct = products.find(
            (product: SellProduct) => product.id === patch.productId
          );
          updatedLine.productName =
            selectedProduct?.name || selectedProduct?.type || null;
          if (!updatedLine.description) {
            updatedLine.description = selectedProduct?.description || null;
          }
        }

        return updatedLine;
      })
    );
  };

  const handleOfferProductCategoryChange = (
    index: number,
    categoryId: number | null
  ) => {
    setOfferProductCategoryIds((current) => {
      const next = [...current];
      while (next.length <= index) next.push(null);
      next[index] = categoryId;
      return next;
    });
    // Changing category clears the previously selected product
    handleOfferProductChange(index, { productId: null, productName: null });
  };

  const handleAddOfferProduct = () => {
    if (offerProducts.length >= 5) return;
    setOfferProducts((current) => [
      ...current,
      {
        productId: null,
        productName: null,
        description: null,
        quantity: 1,
        unitPrice: null,
        totalPrice: null,
      },
    ]);
    setOfferProductCategoryIds((current) => [...current, null]);
  };

  const handleRemoveOfferProduct = (index: number) => {
    setOfferProducts((current) => current.filter((_, lineIndex) => lineIndex !== index));
    setOfferProductCategoryIds((current) =>
      current.filter((_, lineIndex) => lineIndex !== index)
    );
  };

  const handleAddSupplier = async (e: React.MouseEvent) => {
    // Aggiungi questo per prevenire il comportamento di default del form
    e.preventDefault();

    if (!newSupplier) return;

    const normalizedSupplyDays = parseSupplyDaysValue(newSupplyDays);
    const calculatedOrderDate =
      !newOrderDate && newDeliveryDate && normalizedSupplyDays !== null
        ? calculateOrderDateFromDelivery(newDeliveryDate, normalizedSupplyDays)
        : null;
    const calculatedDeliveryDate =
      !newDeliveryDate && newOrderDate && normalizedSupplyDays !== null
        ? calculateDeliveryDateFromOrder(newOrderDate, normalizedSupplyDays)
        : null;

    if (!taskId) {
      toast({
        variant: "destructive",
        description: "Salva l'offerta prima di aggiungere un fornitore",
      });
      return;
    }

    const response = await fetch(`/api/tasks/${taskId}/suppliers`, {
      method: "POST",
      headers: {
        ...getHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        supplierId: parseInt(newSupplier),
        orderDate: (calculatedOrderDate ?? newOrderDate) || null,
        supplyDays: normalizedSupplyDays,
        deliveryDate: (calculatedDeliveryDate ?? newDeliveryDate) || null,
      }),
    });

    if (response.ok) {
      const newTaskSupplier = await response.json();
      setTaskSuppliers([...taskSuppliers, newTaskSupplier]);
      setNewSupplier("");
      setNewOrderDate("");
      setNewSupplyDays("");
      setNewDeliveryDate("");
      toast({
        description: "Fornitore aggiunto con successo",
      });
    }
  };

  const updateTaskSupplierLocally = (
    supplierId: number,
    updates: Partial<TaskSupplier>
  ) => {
    setTaskSuppliers((currentSuppliers) =>
      currentSuppliers.map((supplier) =>
        supplier.supplierId === supplierId ? { ...supplier, ...updates } : supplier
      )
    );
  };

  const persistTaskSupplierUpdate = async (
    supplierId: number,
    updates: Record<string, unknown>,
    successMessage: string
  ) => {
    const request = (async () => {
      const response = await fetch(`/api/tasks/${taskId}/suppliers`, {
        method: "POST",
        headers: {
          ...getHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          supplierId,
          ...updates,
        }),
      });

      if (!response.ok) {
        toast({
          variant: "destructive",
          description: "Errore durante il salvataggio del fornitore",
        });
        return;
      }

      await response.json();
      toast({
        description: successMessage,
      });
    })();

    pendingSupplierUpdatesRef.current.add(request);
    await request.finally(() => {
      pendingSupplierUpdatesRef.current.delete(request);
    });
  };

  const handleDeleteSupplier = async (supplierId: number) => {
    try {
      const response = await fetch(
        `/api/tasks/${taskId}/suppliers/${supplierId}`,
        {
          method: "DELETE",
          headers: getHeaders(),
        }
      );

      if (response.ok) {
        setTaskSuppliers(
          taskSuppliers.filter((ts) => ts.supplierId !== supplierId)
        );
        toast({
          description: "Fornitore rimosso con successo",
        });
      }
    } catch (error) {
      logger.error("Error deleting supplier:", error);
      toast({
        variant: "destructive",
        description: "Errore durante la rimozione del fornitore",
      });
    }
  };

  const handleDeleteTask = async () => {
    if (!taskId) return;

    setIsDeleting(true);
    try {
      const result = await removeItem(taskId, domain);
      if (result && typeof result === "object" && "error" in result) {
        toast({
          variant: "destructive",
          description: result.message || "Errore durante l'eliminazione",
        });
      } else {
        toast({
          description: `Task ${resource.unique_code} eliminato con successo`,
        });
        handleClose(true);
      }
    } catch (error) {
      logger.error("Error deleting task:", error);
      toast({
        variant: "destructive",
        description: "Errore durante l'eliminazione del task",
      });
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!siteId || !taskId) {
      toast({
        variant: "destructive",
        description: "Salva l'offerta prima di generare il PDF",
      });
      return;
    }

    setIsDownloadingPdf(true);
    try {
      await downloadOfferPdf({
        taskId,
        siteId,
        saveToProjectDocuments: true,
      });
      await loadTaskDetails();
      toast({
        description: "PDF scaricato e salvato nei documenti di progetto",
      });
    } catch (error) {
      logger.error("Error downloading offer PDF:", error);
      toast({
        variant: "destructive",
        description:
          error instanceof Error
            ? error.message
            : "Errore durante il download del PDF",
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const uiV2 = useUiV2() && layoutV2;
  const [sheetData, setSheetData] = useState<{ actions: any[]; documents: any[] }>({
    actions: [],
    documents: [],
  });
  const [sheetDataLoading, setSheetDataLoading] = useState(false);
  useEffect(() => {
    if (!uiV2 || !domain || !taskId) return;
    let cancelled = false;
    setSheetDataLoading(true);
    getProjectSheetData(domain, taskId)
      .then((result) => {
        if (!cancelled) setSheetData({ actions: result.actions, documents: result.documents });
      })
      .catch((error) => logger.error("Error fetching project sheet data:", error))
      .finally(() => {
        if (!cancelled) setSheetDataLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uiV2, domain, taskId]);
  const handleArchiveV2 = useCallback(async () => {
    if (!taskId) return;
    const wasArchived = Boolean(resource?.archived);
    try {
      await archiveItem(!wasArchived, taskId, domain);
      toast({
        description: wasArchived
          ? `${resource?.unique_code ?? "Progetto"} è stato ripristinato.`
          : `${resource?.unique_code ?? "Progetto"} è stato archiviato.`,
      });
      onTaskUpdated?.();
      handleClose(false);
      router.refresh();
    } catch (error) {
      toast({
        variant: "destructive",
        description: error instanceof Error ? error.message : "Archiviazione non riuscita",
      });
    }
  }, [taskId, resource?.archived, resource?.unique_code, domain, toast, onTaskUpdated, handleClose, router]);

  // ---------------------------------------------------------------------------
  // UI v2 (Pacchetto 4): stessa scheda, resa in una schermata. Stato,
  // validazione, chiamate e salvataggi sono quelli sopra; qui cambia solo
  // ciò che viene reso quando il flag è acceso.
  // ---------------------------------------------------------------------------
  const watchedTypedComments = form.watch("typed_comments");
  const watchedProgressDates = form.watch([
    "termine_produzione",
    "produzione_data_fine",
    "posa_data_inizio",
    "posa_data_fine",
    "data_fatturazione",
  ]);
  const progressSteps = useMemo(() => {
    if (!uiV2) return [];
    const asDay = (value: unknown) =>
      value instanceof Date ? toDayKey(value) : typeof value === "string" ? value : null;
    const [termine, prodFine, posaInizio, posaFine, fatturazione] = watchedProgressDates;
    return computeProjectProgress({
      task: {
        kanbanId: selectedKanbanId,
        kanbanColumnId: selectedColumnId,
        offer_send_date: resource?.offer_send_date ?? null,
        termine_produzione: asDay(termine),
        produzione_data_fine: asDay(prodFine),
        posa_data_inizio: asDay(posaInizio),
        posa_data_fine: asDay(posaFine),
        data_fatturazione: asDay(fatturazione),
      },
      kanbans,
      actions: sheetData.actions,
      documents: sheetData.documents,
    });
  }, [uiV2, watchedProgressDates, selectedKanbanId, selectedColumnId, resource?.offer_send_date, kanbans, sheetData]);
  const historyEntries = useMemo(
    () => (uiV2 ? buildProjectHistory(sheetData.actions, { kanbans, collaborators: availableCollaborators }) : []),
    [uiV2, sheetData.actions, kanbans, availableCollaborators],
  );

  // Add null check for resource after all hooks and functions
  if (!resource) {
    return <div>Loading...</div>;
  }

  if (isLoading) {
    return <div>Caricamento dati...</div>;
  }

  if (uiV2) {
    const v2Label = "text-[length:var(--v2-fs-secondary)] font-medium text-muted-foreground";
    const selectedKanban = kanbans.find((k) => k.id === selectedKanbanId);
    const selectedColumn = kanbanColumns.find((c) => c.id === selectedColumnId);
    const statusLabel = [selectedKanban?.title, selectedColumn?.title].filter(Boolean).join(" · ");
    const clientName = selectedClient
      ? selectedClient.businessName ||
        `${selectedClient.individualLastName || ""} ${selectedClient.individualFirstName || ""}`.trim() ||
        "Cliente"
      : "";
    const objectName = form.watch("name");
    const totalPieces = offerProducts.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
    const totalHours = involvedCollaborators.reduce((total, c) => total + c.hours, 0);

    const renderCollaboratorPicker = (
      keyPrefix: string,
      selected: string[],
      setSelected: React.Dispatch<React.SetStateAction<string[]>>,
      disabled?: boolean,
    ) => (
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="w-full justify-between" disabled={disabled}>
            <span>Assegna collaboratori</span>
            <span className="min-w-[22px] rounded-md bg-muted px-1.5 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
              {selected.length}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[360px] max-w-[90vw] p-2" align="start">
          {availableCollaborators.length > 0 ? (
            <div className="max-h-[260px] overflow-y-auto space-y-1">
              {availableCollaborators.map((collaborator) => {
                const isChecked = selected.includes(collaborator.id);
                return (
                  <label
                    key={`${keyPrefix}-${collaborator.id}`}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-[hsl(var(--control-border))] px-2 py-2"
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={(checked) => {
                        setSelected((current) => {
                          if (checked) {
                            return current.includes(collaborator.id) ? current : [...current, collaborator.id];
                          }
                          return current.filter((id) => id !== collaborator.id);
                        });
                      }}
                    />
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={collaborator.picture || undefined} alt={collaborator.name} />
                      <AvatarFallback
                        className="text-[length:var(--v2-fs-secondary)] font-semibold"
                        style={{
                          backgroundColor: collaborator.color || getAvatarColor(collaborator.id),
                          color: "#fff",
                        }}
                      >
                        {collaborator.initials}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate">{collaborator.name}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="p-3 text-muted-foreground">Nessun collaboratore disponibile.</p>
          )}
        </PopoverContent>
      </Popover>
    );

    return (
      <>
        <Form {...form}>
          <form
            className="v2-project-sheet flex h-full min-h-0 w-full min-w-0 flex-col gap-3"
            onSubmit={form.handleSubmit(onSubmit)}
          >
            <ProjectSheetHeaderV2
              title={`Modifica ${form.watch("unique_code") || resource?.unique_code || "progetto"}`}
              status={statusLabel || undefined}
              subtitle={[clientName, objectName].filter(Boolean).join(" · ") || undefined}
              pdfActions={
                !isCreate && domain && taskId ? (
                  <ProjectSummaryPdfButton domain={domain} taskId={taskId} variant="outline" />
                ) : null
              }
              isCreate={isCreate}
              isSubmitting={isSubmitting}
              isDeleting={isDeleting}
              submitLabel={isCreate ? "Crea offerta" : "Salva"}
              onArchive={!isCreate && taskId ? handleArchiveV2 : undefined}
              archiveLabel={resource?.archived ? "Disarchivia" : "Archivia"}
              onDelete={!isCreate ? () => setShowDeleteConfirm(true) : undefined}
              onCancel={() => handleClose(false)}
            />

            <ProjectProgressV2 steps={progressSteps} />

            <div className="v2-project-sheet-body grid min-h-0 flex-1 grid-cols-1 gap-3 min-[1280px]:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)_minmax(0,1fr)]">
              {/* Colonna 1: dati, prodotti, Kanban e Colonna, commenti */}
              <div className="flex min-h-0 min-w-0 flex-col gap-3">
                <SheetPanelV2>
                  <div className="grid min-w-0 grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="unique_code"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className={v2Label}>Codice Identificativo</FormLabel>
                          <FormControl>
                            <Input {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      name="clientId"
                      control={form.control}
                      render={({ field }) => {
                        const clientOptions = Array.isArray(clients)
                          ? clients.map((client: Client) => ({
                              value: client.id,
                              label: client.businessName
                                ? client.businessName
                                : (client.individualLastName ?? "N/A") +
                                  " " +
                                  (client.individualFirstName ?? "N/A"),
                            }))
                          : [];
                        return (
                          <FormItem className="min-w-0">
                            <FormLabel className={v2Label}>Nome cliente</FormLabel>
                            <FormControl>
                              <SearchSelect
                                value={field.value || undefined}
                                onValueChange={(value) => field.onChange(value)}
                                disabled={isSubmitting}
                                options={clientOptions}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className={v2Label}>Nome oggetto</FormLabel>
                          <FormControl>
                            <Input {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      name="sellPrice"
                      control={form.control}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className={v2Label}>Valore</FormLabel>
                          <FormControl>
                            <MoneyInputV2
                              value={field.value}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              name={field.name}
                              disabled={isSubmitting}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </SheetPanelV2>

                <SheetPanelV2
                  title="Prodotti"
                  aside={
                    offerProducts.length > 0
                      ? `${offerProducts.length} ${offerProducts.length === 1 ? "riga" : "righe"} · ${totalPieces} ${totalPieces === 1 ? "pezzo" : "pezzi"}`
                      : undefined
                  }
                  actions={
                    <V2Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleAddOfferProduct}
                      disabled={isSubmitting || offerProducts.length >= 5}
                      icon={<Plus className="h-4 w-4" aria-hidden />}
                    >
                      Aggiungi prodotto
                    </V2Button>
                  }
                >
                  {offerProducts.length === 0 ? (
                    <p className="text-muted-foreground">Nessun prodotto selezionato.</p>
                  ) : (
                    <div className="v2-sheet-products flex flex-col gap-2">
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_4rem_2.25rem] gap-2">
                        <span className={v2Label}>Categoria</span>
                        <span className={v2Label}>Sottocategoria</span>
                        <span className={v2Label}>Pz.</span>
                        <span />
                      </div>
                      {offerProducts.map((line, index) => {
                        const selectedCategoryId = offerProductCategoryIds[index] ?? null;
                        const subcategoryOptions = getSubcategoryOptionsForCategory(selectedCategoryId);
                        const selectedProduct = (products as SellProduct[]).find(
                          (product) => product.id === line.productId
                        );
                        const selectedSubcategory = selectedProduct
                          ? getProductSubcategoryName(selectedProduct).toLowerCase()
                          : undefined;
                        return (
                          <div
                            key={`${line.productId || "new"}-${index}`}
                            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_4rem_2.25rem] items-start gap-2"
                          >
                            <SearchSelect
                              value={selectedCategoryId ?? undefined}
                              onValueChange={(value) =>
                                handleOfferProductCategoryChange(
                                  index,
                                  value === "" || value == null ? null : Number(value)
                                )
                              }
                              disabled={isSubmitting}
                              options={categoryOptions}
                              placeholder="Seleziona categoria"
                            />
                            <SearchSelect
                              value={selectedSubcategory}
                              onValueChange={(value) => {
                                const productId = resolveProductIdForSubcategory(
                                  selectedCategoryId,
                                  String(value)
                                );
                                handleOfferProductChange(index, { productId });
                              }}
                              disabled={isSubmitting || selectedCategoryId == null}
                              options={subcategoryOptions}
                              placeholder={
                                selectedCategoryId == null ? "Prima la categoria" : "Seleziona sottocategoria"
                              }
                              emptyMessage="Nessuna sottocategoria in questa categoria."
                            />
                            <Input
                              type="number"
                              min={1}
                              aria-label={`Pezzi riga ${index + 1}`}
                              className="w-full min-w-0 px-1.5"
                              value={line.quantity ?? ""}
                              onChange={(e) =>
                                handleOfferProductChange(index, {
                                  quantity: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              disabled={isSubmitting}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Rimuovi riga ${index + 1}`}
                              className="h-9 w-9 shrink-0"
                              onClick={() => handleRemoveOfferProduct(index)}
                              disabled={isSubmitting}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </SheetPanelV2>

                {taskId && isFatturazioneKanban(resource?.kanban, resource?.column) && (
                  <FatturazioneReadinessPanel
                    taskId={taskId}
                    siteId={siteId}
                    domain={domain}
                    onChanged={onTaskUpdated}
                  />
                )}

                <SheetPanelV2>
                  <div className="grid min-w-0 grid-cols-2 gap-3">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <label className={v2Label}>Kanban</label>
                      <Select
                        value={selectedKanbanId?.toString() || "__none__"}
                        onValueChange={(value) =>
                          setSelectedKanbanId(value && value !== "__none__" ? parseInt(value) : null)
                        }
                        disabled={isSubmitting}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleziona una kanban" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Nessuna kanban</SelectItem>
                          {kanbans.map((kanban) => (
                            <SelectItem key={kanban.id} value={kanban.id.toString()}>
                              {kanban.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <label className={v2Label}>Colonna</label>
                      <Select
                        value={selectedColumnId?.toString() || "__none__"}
                        onValueChange={(value) =>
                          setSelectedColumnId(value && value !== "__none__" ? parseInt(value) : null)
                        }
                        disabled={isSubmitting || !selectedKanbanId || kanbanColumns.length === 0}
                      >
                        <SelectTrigger>
                          <SelectValue
                            placeholder={selectedKanbanId ? "Seleziona una colonna" : "Seleziona prima una kanban"}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Nessuna colonna</SelectItem>
                          {kanbanColumns.map((column) => (
                            <SelectItem key={column.id} value={column.id.toString()}>
                              {column.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </SheetPanelV2>

                <SheetPanelV2
                  title="Commenti"
                  aside={
                    TASK_COMMENT_TYPES.filter((type) => (watchedTypedComments?.[type] ?? "").trim()).length ||
                    undefined
                  }
                >
                  <ProjectCommentsV2
                    control={form.control}
                    values={watchedTypedComments}
                    disabled={isSubmitting}
                  />
                </SheetPanelV2>
              </div>

              {/* Colonna 2: pianificazione, ordini fornitori, storico */}
              <div className="flex min-h-0 min-w-0 flex-col gap-3">
                <SheetPanelV2>
                  <div className="grid min-w-0 grid-cols-2 gap-4">
                    <div className="flex min-w-0 flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="font-semibold">Produzione</h3>
                        <label className="flex items-center gap-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={productionRequired}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setProductionRequired(checked);
                              if (!checked) {
                                form.setValue("produzione_data_inizio", undefined);
                                form.setValue("produzione_data_fine", undefined);
                                form.setValue("produzione_ora_inizio", null);
                                form.setValue("produzione_ora_fine", null);
                              }
                            }}
                          />
                          Richiede pianificazione
                        </label>
                      </div>
                      <PlanningDateField
                        uiV2
                        name="produzione_data_fine"
                        label="Data fine produzione"
                        control={form.control}
                        disabled={isSubmitting || !productionRequired}
                        weekendDisabled={weekendDisabled}
                        emptyLabel={productionRequired ? "Seleziona data" : "Non richiesto"}
                      />
                      {renderCollaboratorPicker(
                        "prod",
                        selectedProductionCollaborators,
                        setSelectedProductionCollaborators,
                      )}
                      <div className="flex flex-col gap-2 border-t border-[var(--v2-divider)] pt-3">
                        <h3 className="font-semibold">Fatturazione</h3>
                        <PlanningDateField
                          uiV2
                          name="data_fatturazione"
                          label="Data di fatturazione"
                          control={form.control}
                          disabled={isSubmitting}
                        />
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-col gap-3">
                      <h3 className="font-semibold">Posa</h3>
                      <div className="flex min-w-0 items-start gap-2">
                        <PlanningDateField
                          uiV2
                          name="posa_data_inizio"
                          label="Data inizio"
                          control={form.control}
                          disabled={isSubmitting}
                          weekendDisabled={weekendDisabled}
                          className="flex-1"
                        />
                        <PlanningTimeField
                          name="posa_ora_inizio"
                          label="Ora"
                          control={form.control}
                          disabled={isSubmitting}
                          className="w-[80px] shrink-0"
                        />
                      </div>
                      <div className="flex min-w-0 items-start gap-2">
                        <PlanningDateField
                          uiV2
                          name="posa_data_fine"
                          label="Data fine"
                          control={form.control}
                          disabled={isSubmitting}
                          weekendDisabled={weekendDisabled}
                          className="flex-1"
                        />
                        <PlanningTimeField
                          name="posa_ora_fine"
                          label="Ora"
                          control={form.control}
                          disabled={isSubmitting}
                          className="w-[80px] shrink-0"
                        />
                      </div>
                      {renderCollaboratorPicker("posa", selectedPosaCollaborators, setSelectedPosaCollaborators)}
                    </div>
                  </div>
                </SheetPanelV2>

                <SheetPanelV2 title="Ordini fornitori" aside={taskSuppliers.length || undefined}>
                  <div className="flex flex-col gap-2">
                    {Array.isArray(taskSuppliers) &&
                      taskSuppliers.map((ts) => (
                        <div key={ts.id} className="flex flex-col gap-2 border-b border-[var(--v2-divider)] pb-2 last:border-b-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                              {ts.supplier?.short_name || ts.supplier?.name || "Unknown Supplier"}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              type="button"
                              aria-label={`Rimuovi ${ts.supplier?.short_name || ts.supplier?.name || "fornitore"}`}
                              onClick={() => handleDeleteSupplier(ts.supplierId)}
                              className="h-9 w-9 shrink-0"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="grid grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)] items-end gap-2">
                            <label className="flex min-w-0 flex-col gap-1">
                              <span className={v2Label}>Data ordinazione</span>
                              <DateInputV2
                                value={ts.orderDate ? ts.orderDate.split("T")[0] : ""}
                                onValueChange={async (valore) => {
                                  const nextOrderDate = valore;
                                  const nextDeliveryDate =
                                    ts.supplyDays !== null
                                      ? nextOrderDate
                                        ? calculateDeliveryDateFromOrder(nextOrderDate, ts.supplyDays)
                                        : null
                                      : undefined;
                                  updateTaskSupplierLocally(ts.supplierId, {
                                    orderDate: nextOrderDate || null,
                                    ...(nextDeliveryDate !== undefined ? { deliveryDate: nextDeliveryDate } : {}),
                                  });
                                  await persistTaskSupplierUpdate(
                                    ts.supplierId,
                                    {
                                      orderDate: nextOrderDate || null,
                                      ...(nextDeliveryDate !== undefined ? { deliveryDate: nextDeliveryDate } : {}),
                                    },
                                    "Data di ordinazione aggiornata"
                                  );
                                }}
                              />
                            </label>
                            <label className="flex min-w-0 flex-col gap-1">
                              <span className={v2Label}>Giorni fornitura</span>
                              <Input
                                type="number"
                                min="0"
                                value={ts.supplyDays ?? ""}
                                onChange={(e) => {
                                  updateTaskSupplierLocally(ts.supplierId, {
                                    supplyDays: parseSupplyDaysValue(e.target.value),
                                  });
                                }}
                                onBlur={async (e) => {
                                  const nextSupplyDays = parseSupplyDaysValue(e.target.value);
                                  const currentSupplier =
                                    taskSuppliers.find((supplier) => supplier.id === ts.id) ?? ts;
                                  const existingOrderDate = currentSupplier.orderDate?.split("T")[0] || "";
                                  const existingDeliveryDate = currentSupplier.deliveryDate?.split("T")[0] || "";
                                  const nextDeliveryDate =
                                    nextSupplyDays !== null && existingOrderDate
                                      ? calculateDeliveryDateFromOrder(existingOrderDate, nextSupplyDays)
                                      : undefined;
                                  const nextOrderDate =
                                    nextSupplyDays !== null && !existingOrderDate && existingDeliveryDate
                                      ? calculateOrderDateFromDelivery(existingDeliveryDate, nextSupplyDays)
                                      : undefined;
                                  updateTaskSupplierLocally(ts.supplierId, {
                                    supplyDays: nextSupplyDays,
                                    ...(nextDeliveryDate !== undefined ? { deliveryDate: nextDeliveryDate } : {}),
                                    ...(nextOrderDate !== undefined ? { orderDate: nextOrderDate } : {}),
                                  });
                                  await persistTaskSupplierUpdate(
                                    ts.supplierId,
                                    {
                                      supplyDays: nextSupplyDays,
                                      ...(nextDeliveryDate !== undefined ? { deliveryDate: nextDeliveryDate } : {}),
                                      ...(nextOrderDate !== undefined ? { orderDate: nextOrderDate } : {}),
                                    },
                                    "Giorni di fornitura aggiornati"
                                  );
                                }}
                              />
                            </label>
                            <label className="flex min-w-0 flex-col gap-1">
                              <span className={v2Label}>Data consegna</span>
                              <DateInputV2
                                value={ts.deliveryDate ? ts.deliveryDate.split("T")[0] : ""}
                                onValueChange={async (valore) => {
                                  const nextDeliveryDate = valore;
                                  const nextOrderDate =
                                    ts.supplyDays !== null
                                      ? nextDeliveryDate
                                        ? calculateOrderDateFromDelivery(nextDeliveryDate, ts.supplyDays)
                                        : null
                                      : undefined;
                                  updateTaskSupplierLocally(ts.supplierId, {
                                    deliveryDate: nextDeliveryDate || null,
                                    ...(nextOrderDate !== undefined ? { orderDate: nextOrderDate } : {}),
                                  });
                                  await persistTaskSupplierUpdate(
                                    ts.supplierId,
                                    {
                                      deliveryDate: nextDeliveryDate || null,
                                      ...(nextOrderDate !== undefined ? { orderDate: nextOrderDate } : {}),
                                    },
                                    "Data di consegna aggiornata"
                                  );
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                    <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_4.5rem_minmax(0,1fr)_auto] items-end gap-2 border-t border-dashed border-[hsl(var(--control-border))] pt-2">
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className={v2Label}>Fornitore</span>
                        <Select value={newSupplier} onValueChange={setNewSupplier}>
                          <SelectTrigger>
                            <SelectValue placeholder="Seleziona fornitore" />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.isArray(suppliers) &&
                              suppliers
                                .filter((supplier) => !taskSuppliers.some((ts) => ts.supplierId === supplier.id))
                                .map((supplier) => (
                                  <SelectItem key={supplier.id} value={supplier.id.toString()}>
                                    {supplier.short_name || supplier.name}
                                  </SelectItem>
                                ))}
                          </SelectContent>
                        </Select>
                      </label>
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className={v2Label}>Ordinazione</span>
                        <DateInputV2
                          ref={newOrderDateInputRef}
                          value={newOrderDate}
                          onValueChange={(valore) => {
                            const nextOrderDate = valore;
                            setNewOrderDate(nextOrderDate);
                            if (!nextOrderDate && newSupplyDays) {
                              setNewDeliveryDate("");
                              return;
                            }
                            const calculatedDeliveryDate = calculateDeliveryDateFromOrder(nextOrderDate, newSupplyDays);
                            if (calculatedDeliveryDate) setNewDeliveryDate(calculatedDeliveryDate);
                          }}
                        />
                      </label>
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className={v2Label}>Giorni</span>
                        <Input
                          type="number"
                          min="0"
                          value={newSupplyDays}
                          onChange={(e) => {
                            const nextSupplyDays = e.target.value;
                            setNewSupplyDays(nextSupplyDays);
                            if (!nextSupplyDays) return;
                            const calculatedDeliveryDate = newOrderDate
                              ? calculateDeliveryDateFromOrder(newOrderDate, nextSupplyDays)
                              : null;
                            const calculatedOrderDate =
                              !newOrderDate && newDeliveryDate
                                ? calculateOrderDateFromDelivery(newDeliveryDate, nextSupplyDays)
                                : null;
                            if (calculatedDeliveryDate) setNewDeliveryDate(calculatedDeliveryDate);
                            if (calculatedOrderDate) setNewOrderDate(calculatedOrderDate);
                          }}
                        />
                      </label>
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className={v2Label}>Fornitura</span>
                        <DateInputV2
                          ref={newDeliveryDateInputRef}
                          value={newDeliveryDate}
                          onValueChange={(valore) => {
                            const nextDeliveryDate = valore;
                            setNewDeliveryDate(nextDeliveryDate);
                            if (!nextDeliveryDate && newSupplyDays) {
                              setNewOrderDate("");
                              return;
                            }
                            const calculatedOrderDate = calculateOrderDateFromDelivery(nextDeliveryDate, newSupplyDays);
                            if (calculatedOrderDate) setNewOrderDate(calculatedOrderDate);
                          }}
                        />
                      </label>
                      <V2Button
                        type="button"
                        variant="secondary"
                        onClick={handleAddSupplier}
                        disabled={!newSupplier}
                        icon={<Plus className="h-4 w-4" aria-hidden />}
                      >
                        Aggiungi
                      </V2Button>
                    </div>
                  </div>
                </SheetPanelV2>

                <SheetPanelV2
                  title="Storico progetto"
                  aside={`${historyEntries.length} ${historyEntries.length === 1 ? "evento" : "eventi"}`}
                  fill
                >
                  <ProjectHistoryListV2 entries={historyEntries} loading={sheetDataLoading} />
                </SheetPanelV2>
              </div>

              {/* Colonna 3: info cliente e cantiere, collaboratori, documenti */}
              <div className="flex min-h-0 min-w-0 flex-col gap-3">
                <SheetPanelV2>
                  <div className="grid min-w-0 grid-cols-2 gap-4">
                    <div className="flex min-w-0 flex-col gap-2">
                      <span className={cn(v2Label, "flex items-center gap-2")}>
                        <User className="h-4 w-4" aria-hidden />
                        Info cliente
                      </span>
                      {selectedClient ? (
                        <>
                          <span className="font-semibold [overflow-wrap:anywhere]">{clientName}</span>
                          <span className="flex items-start gap-2 [overflow-wrap:anywhere]">
                            <MapPin className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Indirizzo" />
                            {clientAddress || <span className="text-muted-foreground">Non disponibile</span>}
                          </span>
                          <span className="flex items-start gap-2 [overflow-wrap:anywhere]">
                            <Phone className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Telefono" />
                            {contactPhone ? (
                              <a href={telHref(contactPhone)} className="hover:underline">
                                {formatPhoneCH(contactPhone)}
                              </a>
                            ) : (
                              <span className="text-muted-foreground">Non disponibile</span>
                            )}
                          </span>
                          <span className="flex items-start gap-2 [overflow-wrap:anywhere]">
                            <Mail className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Email" />
                            {contactEmail ? (
                              <a href={`mailto:${contactEmail}`} className="hover:underline">
                                {contactEmail}
                              </a>
                            ) : (
                              <span className="text-muted-foreground">Non disponibile</span>
                            )}
                          </span>
                          {domain && selectedClient.id ? (
                            <Link
                              href={`/sites/${domain}/clients/${selectedClient.id}`}
                              className="text-[length:var(--v2-fs-control)] font-medium text-[var(--v2-accent)] hover:underline"
                            >
                              Apri scheda cliente
                            </Link>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Nessun cliente selezionato</span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <span className={cn(v2Label, "flex items-center gap-2")}>
                        <Info className="h-4 w-4" aria-hidden />
                        Info Cantiere
                      </span>
                      <label className="flex min-w-0 items-center gap-2">
                        <Phone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="sr-only">Telefono</span>
                        <Input
                          id="kanban-site-contact-phone"
                          type="tel"
                          value={siteContactPhone}
                          onChange={(event) => updateSiteContact(siteContactName, event.target.value)}
                          placeholder="Telefono cantiere"
                          disabled={isSubmitting}
                          className="h-9"
                        />
                      </label>
                      <label className="flex min-w-0 items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="sr-only">Via</span>
                        <Input
                          id="kanban-site-address-street"
                          value={siteAddressStreet}
                          onChange={(event) => updateSiteAddress(event.target.value, siteAddressTown)}
                          placeholder="Via / strada"
                          disabled={isSubmitting}
                          className="h-9"
                        />
                      </label>
                      <label className="flex min-w-0 items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="sr-only">Paese</span>
                        <Input
                          id="kanban-site-address-town"
                          value={siteAddressTown}
                          onChange={(event) => updateSiteAddress(siteAddressStreet, event.target.value)}
                          placeholder="Paese"
                          disabled={isSubmitting}
                          className="h-9"
                        />
                      </label>
                    </div>
                  </div>
                </SheetPanelV2>

                <SheetPanelV2 title="Collaboratori" aside={`${formatHours(totalHours)} registrate`}>
                  {involvedCollaborators.length > 0 ? (
                    <ul className="flex max-h-[9.5rem] flex-col overflow-y-auto">
                      {involvedCollaborators.map((collaborator) => (
                        <li key={collaborator.key}>
                          <button
                            type="button"
                            title={`Apri ${collaborator.name}`}
                            onClick={() => setSelectedCollaborator(collaborator)}
                            className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-1 py-1.5 text-left hover:bg-[var(--v2-row-hover)]"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Avatar className="h-7 w-7" title={collaborator.name}>
                                <AvatarImage src={collaborator.picture || undefined} alt={collaborator.name} />
                                <AvatarFallback
                                  className="text-[length:var(--v2-fs-secondary)] font-semibold"
                                  style={{
                                    backgroundColor: collaborator.color || getAvatarColor(collaborator.key),
                                    color: "#fff",
                                  }}
                                >
                                  {collaborator.initials}
                                </AvatarFallback>
                              </Avatar>
                              <span className="truncate text-[length:var(--v2-fs-control)]">{collaborator.name}</span>
                            </span>
                            <b className="shrink-0 font-semibold">{formatHours(collaborator.hours)}</b>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">Nessuna ora registrata sul progetto.</p>
                  )}
                </SheetPanelV2>

                <SheetPanelV2
                  title="Documenti progetto"
                  fill
                  actions={
                    <>
                      {domain && taskId ? (
                        <GenerateDocumentMenuV2
                          domain={domain}
                          taskId={taskId}
                          clientId={selectedClient?.id ?? null}
                        />
                      ) : null}
                      {isOfferTask ? (
                        <V2Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleDownloadPdf}
                          disabled={!siteId || !taskId || isDownloadingPdf}
                          icon={
                            isDownloadingPdf ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                            ) : (
                              <Download className="h-4 w-4" aria-hidden />
                            )
                          }
                        >
                          PDF offerta
                        </V2Button>
                      ) : null}
                    </>
                  }
                >
                  {siteId && taskId ? (
                    <ProjectDocuments projectId={taskId} siteId={siteId} initialFiles={projectFiles} />
                  ) : (
                    <p className="text-muted-foreground">
                      {isCreate
                        ? "I documenti saranno disponibili dopo il primo salvataggio."
                        : "Caricamento documenti disponibile appena il contesto sito e pronto."}
                    </p>
                  )}
                </SheetPanelV2>
              </div>
            </div>
          </form>
        </Form>

        <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Conferma Eliminazione</AlertDialogTitle>
              <AlertDialogDescription>
                Sei sicuro di voler eliminare il task <strong>{resource.unique_code}</strong>?
                <br />
                Questa azione non può essere annullata.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Annulla</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteTask}
                disabled={isDeleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isDeleting ? "Eliminando..." : "Elimina"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Dialog
          open={Boolean(selectedCollaborator)}
          onOpenChange={(open) => {
            if (!open) setSelectedCollaborator(null);
          }}
        >
          <DialogContent className="sm:max-w-xs">
            <DialogHeader>
              <DialogTitle>Collaboratore</DialogTitle>
              <DialogDescription>Dettaglio rapido dalla scheda progetto</DialogDescription>
            </DialogHeader>
            {selectedCollaborator && (
              <div className="flex flex-col items-center gap-3 py-2">
                <Avatar className="h-24 w-24">
                  <AvatarImage src={selectedCollaborator.picture || undefined} alt={selectedCollaborator.name} />
                  <AvatarFallback
                    className="text-xl font-semibold"
                    style={{
                      backgroundColor:
                        selectedCollaborator.color || getAvatarColor(selectedCollaborator.key),
                      color: "#fff",
                    }}
                  >
                    {selectedCollaborator.initials}
                  </AvatarFallback>
                </Avatar>
                <p className="text-center font-medium">{selectedCollaborator.name}</p>
                <p className="text-muted-foreground">
                  Ore registrate: {formatHours(selectedCollaborator.hours)}
                  {selectedCollaborator.entries > 0 ? ` (${selectedCollaborator.entries} registrazioni)` : ""}
                </p>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
    <Form {...form}>
      <form className="w-full min-w-0 max-w-full space-y-6" onSubmit={form.handleSubmit(onSubmit)}>
        {!isCreate && domain && taskId ? (
          <div className="flex items-center justify-end">
            <ProjectSummaryPdfButton domain={domain} taskId={taskId} />
          </div>
        ) : null}
        <div className="flex w-full min-w-0 flex-row-reverse flex-nowrap items-start gap-6">
          <div className="flex min-w-0 flex-1 basis-0 flex-col gap-4">
        <div className="grid grid-cols-2 items-stretch gap-3">
          <div className="flex h-full min-h-[248px] min-w-0 flex-col gap-3 rounded-lg border border-slate-500 bg-muted p-3 dark:bg-background">
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <User className="h-4 w-4" />
              Info cliente
            </h4>
            {selectedClient ? (
              <div className="flex flex-1 flex-col justify-between gap-3">
                <p className="break-words text-sm font-semibold leading-5">
                  {selectedClient.businessName ||
                    `${selectedClient.individualLastName || ""} ${selectedClient.individualFirstName || ""}`.trim() ||
                    "Cliente"}
                </p>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>Indirizzo</span>
                  </div>
                  {clientAddress ? (
                    <span className="ml-6 block text-sm leading-5">{clientAddress}</span>
                  ) : (
                    <span className="ml-6 block text-sm italic leading-5 text-muted-foreground">
                      Non disponibile
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <span>Telefono</span>
                  </div>
                  {contactPhone ? (
                    <a
                      href={`tel:${contactPhone}`}
                      className="ml-6 block text-sm leading-5 text-primary hover:underline"
                    >
                      {contactPhone}
                    </a>
                  ) : (
                    <span className="ml-6 block text-sm italic leading-5 text-muted-foreground">
                      Non disponibile
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <span>Email</span>
                  </div>
                  {contactEmail ? (
                    <a
                      href={`mailto:${contactEmail}`}
                      className="ml-6 block break-all text-sm leading-5 text-primary hover:underline"
                    >
                      {contactEmail}
                    </a>
                  ) : (
                    <span className="ml-6 block text-sm italic leading-5 text-muted-foreground">
                      Non disponibile
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <span className="text-sm italic leading-5 text-muted-foreground">
                Nessun cliente selezionato
              </span>
            )}
          </div>

          <div className="flex h-full min-h-[248px] min-w-0 flex-col gap-3 rounded-lg border border-slate-500 bg-muted p-3 dark:bg-background">
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Info className="h-4 w-4" />
              Info Cantiere
            </h4>
            <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span>Telefono</span>
              </div>
              <div className="ml-6">
                <Input
                  id="kanban-site-contact-phone"
                  type="tel"
                  value={siteContactPhone}
                  onChange={(event) =>
                    updateSiteContact(siteContactName, event.target.value)
                  }
                  placeholder="Telefono cantiere"
                  disabled={isSubmitting}
                  className="h-8 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span>Via</span>
              </div>
              <div className="ml-6">
                  <Input
                    id="kanban-site-address-street"
                    value={siteAddressStreet}
                    onChange={(event) =>
                      updateSiteAddress(event.target.value, siteAddressTown)
                    }
                    placeholder="Via / strada"
                    disabled={isSubmitting}
                    className="h-8 text-sm"
                  />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span>Paese</span>
              </div>
              <div className="ml-6">
                  <Input
                    id="kanban-site-address-town"
                    value={siteAddressTown}
                    onChange={(event) =>
                      updateSiteAddress(siteAddressStreet, event.target.value)
                    }
                    placeholder="Paese"
                    disabled={isSubmitting}
                    className="h-8 text-sm"
                  />
              </div>
            </div>
            {selectedClient && (
              <div className="border-t border-slate-500 pt-2">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <User className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {selectedClient.businessName ||
                      `${selectedClient.individualLastName || ""} ${selectedClient.individualFirstName || ""}`.trim() ||
                      "Cliente"}
                  </span>
                </div>
              </div>
            )}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-500 bg-muted dark:bg-background p-3">
          <Collapsible open={isHistoryExpanded} onOpenChange={setIsHistoryExpanded}>
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                  Storico progetto
                </h4>
                <p className="text-xs text-muted-foreground">
                  {filteredHistory.length} eventi
                </p>
              </div>
              <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="h-8 px-2">
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 transition-transform",
                        isHistoryExpanded && "rotate-180"
                      )}
                    />
                  </Button>
                </CollapsibleTrigger>
            </div>
            <CollapsibleContent forceMount className={!isHistoryExpanded ? "hidden" : ""}>
              <div className="mt-3 max-h-[260px] overflow-y-auto pr-1">
                {filteredHistory.length > 0 ? (
                  <ol className="relative border-l border-slate-500">
                    {filteredHistory.map((item: any) => (
                      <li className="mb-4 ml-4" key={item.id}>
                        <span className="absolute -left-3 mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 ring-4 ring-white dark:ring-gray-900 dark:bg-blue-900">
                          {item.User?.picture ? (
                            <Image
                              className="rounded-full shadow-lg"
                              src={item.User.picture}
                              width={24}
                              height={24}
                              alt={item.User?.given_name || "User"}
                            />
                          ) : (
                            <User className="w-3 h-3 text-blue-600 dark:text-blue-300" />
                          )}
                        </span>
                        <div className="items-center justify-between p-2 bg-white border border-slate-500 rounded-lg shadow-xs dark:bg-gray-700">
                          <time className="mb-1 block text-xs font-normal text-gray-400">
                            {item.createdAt !== null &&
                              DateManager.formatEUDateTime(item.createdAt)}
                          </time>
                          <div className="text-xs font-normal text-gray-500 dark:text-gray-300">
                            {item.User?.given_name}{" "}
                            {item.type === "move_task" && (
                              <>
                                <span>ha mosso </span>
                                <span className="text-blue-500">{item.data?.fromColumn}</span>{" "}
                                -{">"}{" "}
                                <span className="text-gray-800 px-1.5 py-0.5 dark:bg-gray-600 dark:text-gray-300">
                                  {item.data?.toColumn}
                                </span>
                              </>
                            )}
                            {item.type === "task_create" && <span>ha creato la task</span>}
                            {item.type === "updated_task" && (
                              <>
                                {item.data?.metalli !== undefined && (
                                  <span>
                                    ha {item.data.metalli ? "aggiunto" : "rimosso"} Metalli
                                  </span>
                                )}
                                {item.data?.ferramenta !== undefined && (
                                  <span>
                                    {" "}
                                    ha {item.data.ferramenta ? "aggiunto" : "rimosso"} Ferramenta
                                  </span>
                                )}
                                {item.data?.stoccato !== undefined && (
                                  <span>
                                    {" "}
                                    ha{" "}
                                    {item.data.stoccato
                                      ? "stoccato l'ordine"
                                      : "tolto stoccato"}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="rounded-md border border-dashed border-slate-500 p-3 text-sm text-muted-foreground">
                    Nessun dato storico trovato
                  </div>
                )}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>

        <div className="rounded-lg border border-slate-500 bg-muted dark:bg-background p-3">
          <Collapsible
            open={isCollaboratorsExpanded}
            onOpenChange={setIsCollaboratorsExpanded}
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Collaboratori
                </h4>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5" />
                  {formatHours(
                    involvedCollaborators.reduce(
                      (total, collaborator) => total + collaborator.hours,
                      0
                    )
                  )}
                </p>
              </div>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="h-8 px-2">
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform",
                      isCollaboratorsExpanded && "rotate-180"
                    )}
                  />
                </Button>
              </CollapsibleTrigger>
            </div>
            <CollapsibleContent
              forceMount
              className={!isCollaboratorsExpanded ? "hidden" : ""}
            >
              <div className="mt-3">
                {involvedCollaborators.length > 0 ? (
                  <div className="max-h-[220px] overflow-y-auto pr-1 space-y-2">
                    {involvedCollaborators.map((collaborator) => (
                      <button
                        key={collaborator.key}
                        type="button"
                        title={`Apri ${collaborator.name}`}
                        onClick={() => setSelectedCollaborator(collaborator)}
                        className="w-full flex items-center justify-between gap-2 rounded-md border border-slate-500 bg-background/50 dark:bg-muted/10 px-2 py-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar
                            className="h-8 w-8 border border-slate-500 shadow-sm cursor-pointer"
                            title={collaborator.name}
                          >
                            <AvatarImage
                              src={collaborator.picture || undefined}
                              alt={collaborator.name}
                            />
                            <AvatarFallback
                              className="text-[10px] font-semibold text-white"
                              style={{
                                backgroundColor:
                                  collaborator.color ||
                                  getAvatarColor(collaborator.key),
                              }}
                            >
                              {collaborator.initials}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate text-xs font-medium">
                            {collaborator.name}
                          </span>
                        </div>
                        <span className="shrink-0 rounded bg-muted dark:bg-muted/30 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          {formatHours(collaborator.hours)}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-md border border-dashed border-slate-500 p-3 text-sm text-muted-foreground">
                    Nessuna ora registrata sul progetto.
                  </div>
                )}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>

        <div className="rounded-lg border border-slate-500 bg-muted dark:bg-background p-3 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium">Documenti progetto</h3>
            {isOfferTask ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadPdf}
                disabled={!siteId || !taskId || isDownloadingPdf}
                className="h-8"
              >
                {isDownloadingPdf ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    PDF...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-2" />
                    PDF offerta
                  </>
                )}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">
                Elenco e caricamento file
              </span>
            )}
          </div>
          {isOfferTask && (
            <p className="text-xs text-muted-foreground">
              Il PDF viene scaricato e salvato automaticamente nei documenti del
              progetto.
            </p>
          )}
          {siteId && taskId ? (
            <ProjectDocuments
              projectId={taskId}
              siteId={siteId}
              initialFiles={projectFiles}
            />
          ) : (
            <div className="rounded-lg border border-dashed border-slate-500 p-4 text-sm text-muted-foreground">
              {isCreate
                ? "I documenti saranno disponibili dopo il primo salvataggio."
                : "Caricamento documenti disponibile appena il contesto sito e pronto."}
            </div>
          )}
        </div>
          </div>
          <div className="min-w-0 flex-1 basis-0 space-y-4">
            {/* Row 1+2: Codice + Cliente + Nome + Valore */}
          <div className="min-w-0 rounded-lg border border-slate-500 bg-muted dark:bg-background p-3 space-y-3">
            <div className="grid min-w-0 grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="unique_code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Codice Identificativo</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="clientId"
                control={form.control}
                render={({ field }) => {
                  const clientOptions = Array.isArray(clients)
                    ? clients.map((client: Client) => ({
                        value: client.id,
                        label: client.businessName
                          ? client.businessName
                          : (client.individualLastName ?? "N/A") +
                            " " +
                            (client.individualFirstName ?? "N/A"),
                      }))
                    : [];
                  return (
                    <FormItem>
                      <FormLabel>Nome cliente</FormLabel>
                      <FormControl>
                        <SearchSelect
                          value={field.value || undefined}
                          onValueChange={(value) => {
                            field.onChange(value);
                          }}
                          disabled={isSubmitting}
                          options={clientOptions}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome oggetto</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="sellPrice"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valore</FormLabel>
                    <FormControl>
                      <Input {...field} type="number" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </div>

          {/* Row 3: Prodotti multipli */}
          <div className="space-y-3 rounded-lg border border-slate-500 bg-muted dark:bg-background p-3 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium">Prodotti</h3>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddOfferProduct}
                disabled={isSubmitting || offerProducts.length >= 5}
              >
                <Plus className="h-4 w-4 mr-2" />
                Aggiungi prodotto
              </Button>
            </div>

            {offerProducts.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-500 p-4 text-sm text-muted-foreground">
                Nessun prodotto selezionato.
              </div>
            ) : (
              <div className="space-y-3">
                {offerProducts.map((line, index) => {
                  const selectedCategoryId = offerProductCategoryIds[index] ?? null;
                  const subcategoryOptions =
                    getSubcategoryOptionsForCategory(selectedCategoryId);
                  const selectedProduct = (products as SellProduct[]).find(
                    (product) => product.id === line.productId
                  );
                  const selectedSubcategory = selectedProduct
                    ? getProductSubcategoryName(selectedProduct).toLowerCase()
                    : undefined;

                  return (
                  <div
                    key={`${line.productId || "new"}-${index}`}
                    className="flex min-w-0 items-end gap-2"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <label className="text-sm font-medium">
                        Categoria {index + 1}
                      </label>
                      <SearchSelect
                        value={selectedCategoryId ?? undefined}
                        onValueChange={(value) =>
                          handleOfferProductCategoryChange(
                            index,
                            value === "" || value == null ? null : Number(value)
                          )
                        }
                        disabled={isSubmitting}
                        options={categoryOptions}
                        placeholder="Seleziona categoria"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <label className="text-sm font-medium">
                        Sottocategoria
                      </label>
                      <SearchSelect
                        value={selectedSubcategory}
                        onValueChange={(value) => {
                          const productId = resolveProductIdForSubcategory(
                            selectedCategoryId,
                            String(value)
                          );
                          handleOfferProductChange(index, { productId });
                        }}
                        disabled={isSubmitting || selectedCategoryId == null}
                        options={subcategoryOptions}
                        placeholder={
                          selectedCategoryId == null
                            ? "Prima la categoria"
                            : "Seleziona sottocategoria"
                        }
                        emptyMessage="Nessuna sottocategoria in questa categoria."
                      />
                    </div>
                    <div className="w-16 shrink-0 space-y-1">
                      <label className="text-sm font-medium">Pz.</label>
                      <Input
                        type="number"
                        min={1}
                        className="w-full min-w-0 px-1.5"
                        value={line.quantity ?? ""}
                        onChange={(e) =>
                          handleOfferProductChange(index, {
                            quantity: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        disabled={isSubmitting}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mb-0.5 h-9 w-9 shrink-0"
                      onClick={() => handleRemoveOfferProduct(index)}
                      disabled={isSubmitting}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          {taskId && isFatturazioneKanban(resource?.kanban, resource?.column) && (
            <FatturazioneReadinessPanel
              taskId={taskId}
              siteId={siteId}
              domain={domain}
              onChanged={onTaskUpdated}
            />
          )}

          {/* Pianificazione: Produzione + Fatturazione a sinistra, Posa a destra */}
          <div className="grid min-w-0 grid-cols-2 items-stretch gap-4">
              <div className="grid min-h-0 min-w-0 grid-rows-2 gap-4">
              <div className="min-w-0 rounded-lg border border-slate-500 bg-muted dark:bg-background p-3 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-sm font-medium">Produzione</h3>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={productionRequired}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setProductionRequired(checked);
                        if (!checked) {
                          form.setValue("produzione_data_inizio", undefined);
                          form.setValue("produzione_data_fine", undefined);
                          form.setValue("produzione_ora_inizio", null);
                          form.setValue("produzione_ora_fine", null);
                        }
                      }}
                    />
                    Richiede pianificazione
                  </label>
                </div>
                <PlanningDateField
                  name="produzione_data_fine"
                  label="Data fine produzione"
                  control={form.control}
                  disabled={isSubmitting || !productionRequired}
                  weekendDisabled={weekendDisabled}
                  emptyLabel={productionRequired ? "Seleziona data" : "Non richiesto"}
                />
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                    >
                      <span>Assegna collaboratori</span>
                      <span className="text-xs text-muted-foreground">
                        {selectedProductionCollaborators.length}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[360px] max-w-[90vw] p-2" align="start">
                    {availableCollaborators.length > 0 ? (
                      <div className="max-h-[260px] overflow-y-auto space-y-1">
                        {availableCollaborators.map((collaborator) => {
                          const isChecked = selectedProductionCollaborators.includes(
                            collaborator.id
                          );
                          return (
                            <label
                              key={`prod-${collaborator.id}`}
                              className="flex items-center gap-2 rounded-md border border-slate-500 bg-muted/20 px-2 py-2 cursor-pointer"
                            >
                              <Checkbox
                                checked={isChecked}
                                onCheckedChange={(checked) => {
                                  setSelectedProductionCollaborators((current) => {
                                    if (checked) {
                                      return current.includes(collaborator.id)
                                        ? current
                                        : [...current, collaborator.id];
                                    }
                                    return current.filter((id) => id !== collaborator.id);
                                  });
                                }}
                              />
                              <Avatar className="h-7 w-7 border border-slate-500">
                                <AvatarImage
                                  src={collaborator.picture || undefined}
                                  alt={collaborator.name}
                                />
                                <AvatarFallback
                                  className="text-[10px] font-semibold text-white"
                                  style={{
                                    backgroundColor:
                                      collaborator.color || getAvatarColor(collaborator.id),
                                  }}
                                >
                                  {collaborator.initials}
                                </AvatarFallback>
                              </Avatar>
                              <span className="truncate text-sm">{collaborator.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-md border border-dashed border-slate-500 p-3 text-sm text-muted-foreground">
                        Nessun collaboratore disponibile.
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </div>

              <div className="min-w-0 rounded-lg border border-slate-500 bg-muted dark:bg-background p-3 space-y-2">
                <h3 className="text-sm font-medium">Fatturazione</h3>
                <PlanningDateField
                  name="data_fatturazione"
                  label="Data di fatturazione"
                  control={form.control}
                  disabled={isSubmitting}
                />
              </div>
              </div>

              <div className="min-w-0 rounded-lg border border-slate-500 bg-muted dark:bg-background p-3 space-y-3">
                <h3 className="text-sm font-medium">Posa</h3>
                <div className="space-y-3">
                  <div className="flex min-w-0 items-start gap-2">
                    <PlanningDateField
                      name="posa_data_inizio"
                      label="Data inizio"
                      control={form.control}
                      disabled={isSubmitting}
                      weekendDisabled={weekendDisabled}
                      className="flex-1"
                    />
                    <PlanningTimeField
                      name="posa_ora_inizio"
                      label="Ora"
                      control={form.control}
                      disabled={isSubmitting}
                      className="w-[72px] shrink-0"
                    />
                  </div>
                  <div className="flex min-w-0 items-start gap-2">
                    <PlanningDateField
                      name="posa_data_fine"
                      label="Data fine"
                      control={form.control}
                      disabled={isSubmitting}
                      weekendDisabled={weekendDisabled}
                      className="flex-1"
                    />
                    <PlanningTimeField
                      name="posa_ora_fine"
                      label="Ora"
                      control={form.control}
                      disabled={isSubmitting}
                      className="w-[72px] shrink-0"
                    />
                  </div>
                </div>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                    >
                      <span>Assegna collaboratori</span>
                      <span className="text-xs text-muted-foreground">
                        {selectedPosaCollaborators.length}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[360px] max-w-[90vw] p-2" align="start">
                    {availableCollaborators.length > 0 ? (
                      <div className="max-h-[260px] overflow-y-auto space-y-1">
                        {availableCollaborators.map((collaborator) => {
                          const isChecked = selectedPosaCollaborators.includes(
                            collaborator.id
                          );
                          return (
                            <label
                              key={`posa-${collaborator.id}`}
                              className="flex items-center gap-2 rounded-md border border-slate-500 bg-muted/20 px-2 py-2 cursor-pointer"
                            >
                              <Checkbox
                                checked={isChecked}
                                onCheckedChange={(checked) => {
                                  setSelectedPosaCollaborators((current) => {
                                    if (checked) {
                                      return current.includes(collaborator.id)
                                        ? current
                                        : [...current, collaborator.id];
                                    }
                                    return current.filter((id) => id !== collaborator.id);
                                  });
                                }}
                              />
                              <Avatar className="h-7 w-7 border border-slate-500">
                                <AvatarImage
                                  src={collaborator.picture || undefined}
                                  alt={collaborator.name}
                                />
                                <AvatarFallback
                                  className="text-[10px] font-semibold text-white"
                                  style={{
                                    backgroundColor:
                                      collaborator.color || getAvatarColor(collaborator.id),
                                  }}
                                >
                                  {collaborator.initials}
                                </AvatarFallback>
                              </Avatar>
                              <span className="truncate text-sm">{collaborator.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-md border border-dashed border-slate-500 p-3 text-sm text-muted-foreground">
                        Nessun collaboratore disponibile.
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </div>
          </div>

          {/* Row 5: Kanban + Colonna */}
          <div className="min-w-0 rounded-lg border border-slate-500 bg-muted dark:bg-background p-3">
            <div className="grid min-w-0 grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Kanban</label>
                <Select
                  value={selectedKanbanId?.toString() || "__none__"}
                  onValueChange={(value) =>
                    setSelectedKanbanId(
                      value && value !== "__none__" ? parseInt(value) : null
                    )
                  }
                  disabled={isSubmitting}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleziona una kanban" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Nessuna kanban</SelectItem>
                    {kanbans.map((kanban) => (
                      <SelectItem key={kanban.id} value={kanban.id.toString()}>
                        {kanban.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Colonna</label>
                <Select
                  value={selectedColumnId?.toString() || "__none__"}
                  onValueChange={(value) =>
                    setSelectedColumnId(
                      value && value !== "__none__" ? parseInt(value) : null
                    )
                  }
                  disabled={
                    isSubmitting ||
                    !selectedKanbanId ||
                    kanbanColumns.length === 0
                  }
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        selectedKanbanId
                          ? "Seleziona una colonna"
                          : "Seleziona prima una kanban"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Nessuna colonna</SelectItem>
                    {kanbanColumns.map((column) => (
                      <SelectItem key={column.id} value={column.id.toString()}>
                        {column.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-500 bg-muted dark:bg-background p-3">
            <ProjectTypedCommentsField
              control={form.control}
              disabled={isSubmitting}
            />
          </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Ordini fornitori</h3>
              </div>

              <div className="space-y-3">
                {Array.isArray(taskSuppliers) &&
                  taskSuppliers.map((ts) => (
                    <div
                      key={ts.id}
                      className="rounded-lg border border-slate-500 bg-muted dark:bg-background p-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {ts.supplier?.short_name ||
                                ts.supplier?.name ||
                                "Unknown Supplier"}
                            </div>
                          </div>
                          <Button
                            variant="destructive"
                            size="icon"
                            type="button"
                            onClick={() => handleDeleteSupplier(ts.supplierId)}
                            className="shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>

                        <div className="grid gap-3 grid-cols-3 items-end">
                          <div className="space-y-2">
                            <label className="text-xs text-muted-foreground">
                              Data ordinazione
                            </label>
                            <Input
                              type="date"
                              value={ts.orderDate ? ts.orderDate.split("T")[0] : ""}
                              onChange={async (e) => {
                                const nextOrderDate = e.target.value;
                                const nextDeliveryDate =
                                  ts.supplyDays !== null
                                    ? nextOrderDate
                                      ? calculateDeliveryDateFromOrder(
                                          nextOrderDate,
                                          ts.supplyDays
                                        )
                                      : null
                                    : undefined;

                                updateTaskSupplierLocally(ts.supplierId, {
                                  orderDate: nextOrderDate || null,
                                  ...(nextDeliveryDate !== undefined
                                    ? { deliveryDate: nextDeliveryDate }
                                    : {}),
                                });

                                await persistTaskSupplierUpdate(
                                  ts.supplierId,
                                  {
                                    orderDate: nextOrderDate || null,
                                    ...(nextDeliveryDate !== undefined
                                      ? { deliveryDate: nextDeliveryDate }
                                      : {}),
                                  },
                                  "Data di ordinazione aggiornata"
                                );
                              }}
                            />
                          </div>

                          <div className="space-y-2">
                            <label className="text-xs text-muted-foreground">
                              Giorni fornitura
                            </label>
                            <Input
                              type="number"
                              min="0"
                              value={ts.supplyDays ?? ""}
                              onChange={(e) => {
                                updateTaskSupplierLocally(ts.supplierId, {
                                  supplyDays: parseSupplyDaysValue(e.target.value),
                                });
                              }}
                              onBlur={async (e) => {
                                const nextSupplyDays = parseSupplyDaysValue(
                                  e.target.value
                                );
                                const currentSupplier =
                                  taskSuppliers.find(
                                    (supplier) => supplier.id === ts.id
                                  ) ?? ts;
                                const existingOrderDate =
                                  currentSupplier.orderDate?.split("T")[0] || "";
                                const existingDeliveryDate =
                                  currentSupplier.deliveryDate?.split("T")[0] || "";
                                const nextDeliveryDate =
                                  nextSupplyDays !== null && existingOrderDate
                                    ? calculateDeliveryDateFromOrder(
                                        existingOrderDate,
                                        nextSupplyDays
                                      )
                                    : undefined;
                                const nextOrderDate =
                                  nextSupplyDays !== null &&
                                  !existingOrderDate &&
                                  existingDeliveryDate
                                    ? calculateOrderDateFromDelivery(
                                        existingDeliveryDate,
                                        nextSupplyDays
                                      )
                                    : undefined;

                                updateTaskSupplierLocally(ts.supplierId, {
                                  supplyDays: nextSupplyDays,
                                  ...(nextDeliveryDate !== undefined
                                    ? { deliveryDate: nextDeliveryDate }
                                    : {}),
                                  ...(nextOrderDate !== undefined
                                    ? { orderDate: nextOrderDate }
                                    : {}),
                                });

                                await persistTaskSupplierUpdate(
                                  ts.supplierId,
                                  {
                                    supplyDays: nextSupplyDays,
                                    ...(nextDeliveryDate !== undefined
                                      ? { deliveryDate: nextDeliveryDate }
                                      : {}),
                                    ...(nextOrderDate !== undefined
                                      ? { orderDate: nextOrderDate }
                                      : {}),
                                  },
                                  "Giorni di fornitura aggiornati"
                                );
                              }}
                            />
                          </div>

                          <div className="space-y-2">
                            <label className="text-xs text-muted-foreground">
                              Data consegna
                            </label>
                            <Input
                              type="date"
                              value={
                                ts.deliveryDate
                                  ? ts.deliveryDate.split("T")[0]
                                  : ""
                              }
                              onChange={async (e) => {
                                const nextDeliveryDate = e.target.value;
                                const nextOrderDate =
                                  ts.supplyDays !== null
                                    ? nextDeliveryDate
                                      ? calculateOrderDateFromDelivery(
                                          nextDeliveryDate,
                                          ts.supplyDays
                                        )
                                      : null
                                    : undefined;

                                updateTaskSupplierLocally(ts.supplierId, {
                                  deliveryDate: nextDeliveryDate || null,
                                  ...(nextOrderDate !== undefined
                                    ? { orderDate: nextOrderDate }
                                    : {}),
                                });

                                await persistTaskSupplierUpdate(
                                  ts.supplierId,
                                  {
                                    deliveryDate: nextDeliveryDate || null,
                                    ...(nextOrderDate !== undefined
                                      ? { orderDate: nextOrderDate }
                                      : {}),
                                  },
                                  "Data di consegna aggiornata"
                                );
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>

              <div className="rounded-lg border border-dashed border-slate-500 bg-muted dark:bg-background p-3 space-y-3">
                <div className="flex flex-wrap gap-3">
                  <div className="min-w-[220px] flex-[1.6_1_220px] rounded-md border border-slate-500 bg-background/50 dark:bg-muted/10 p-3 space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      Fornitore
                    </label>
                    <Select value={newSupplier} onValueChange={setNewSupplier}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleziona fornitore" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.isArray(suppliers) &&
                          suppliers
                            .filter(
                              (supplier) =>
                                !taskSuppliers.some(
                                  (ts) => ts.supplierId === supplier.id
                                )
                            )
                            .map((supplier) => (
                              <SelectItem
                                key={supplier.id}
                                value={supplier.id.toString()}
                              >
                                {supplier.short_name || supplier.name}
                              </SelectItem>
                            ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="min-w-[180px] flex-[1_1_180px] rounded-md border border-slate-500 bg-background/50 dark:bg-muted/10 p-3 space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      Ordinazione
                    </label>
                    <div className="relative">
                      <Input
                        ref={newOrderDateInputRef}
                        type="date"
                        value={newOrderDate}
                        onChange={(e) => {
                          const nextOrderDate = e.target.value;
                          setNewOrderDate(nextOrderDate);

                          if (!nextOrderDate && newSupplyDays) {
                            setNewDeliveryDate("");
                            return;
                          }

                          const calculatedDeliveryDate =
                            calculateDeliveryDateFromOrder(
                              nextOrderDate,
                              newSupplyDays
                            );

                          if (calculatedDeliveryDate) {
                            setNewDeliveryDate(calculatedDeliveryDate);
                          }
                        }}
                        className={supplierDateInputClassName}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground"
                        onClick={() =>
                          openNativeDatePicker(newOrderDateInputRef.current)
                        }
                      >
                        <CalendarIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="w-[88px] shrink-0 rounded-md border border-slate-500 bg-background/50 dark:bg-muted/10 p-3 space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      Giorni
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={newSupplyDays}
                      onChange={(e) => {
                        const nextSupplyDays = e.target.value;
                        setNewSupplyDays(nextSupplyDays);

                        if (!nextSupplyDays) {
                          return;
                        }

                        const calculatedDeliveryDate = newOrderDate
                          ? calculateDeliveryDateFromOrder(
                              newOrderDate,
                              nextSupplyDays
                            )
                          : null;
                        const calculatedOrderDate =
                          !newOrderDate && newDeliveryDate
                            ? calculateOrderDateFromDelivery(
                                newDeliveryDate,
                                nextSupplyDays
                              )
                            : null;

                        if (calculatedDeliveryDate) {
                          setNewDeliveryDate(calculatedDeliveryDate);
                        }

                        if (calculatedOrderDate) {
                          setNewOrderDate(calculatedOrderDate);
                        }
                      }}
                      placeholder="Giorni"
                    />
                  </div>

                  <div className="min-w-[180px] flex-[1_1_180px] rounded-md border border-slate-500 bg-background/50 dark:bg-muted/10 p-3 space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">
                      Fornitura
                    </label>
                    <div className="relative">
                      <Input
                        ref={newDeliveryDateInputRef}
                        type="date"
                        value={newDeliveryDate}
                        onChange={(e) => {
                          const nextDeliveryDate = e.target.value;
                          setNewDeliveryDate(nextDeliveryDate);

                          if (!nextDeliveryDate && newSupplyDays) {
                            setNewOrderDate("");
                            return;
                          }

                          const calculatedOrderDate =
                            calculateOrderDateFromDelivery(
                              nextDeliveryDate,
                              newSupplyDays
                            );

                          if (calculatedOrderDate) {
                            setNewOrderDate(calculatedOrderDate);
                          }
                        }}
                        className={supplierDateInputClassName}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground"
                        onClick={() =>
                          openNativeDatePicker(newDeliveryDateInputRef.current)
                        }
                      >
                        <CalendarIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={handleAddSupplier}
                    disabled={!newSupplier}
                    className="w-full sm:w-auto"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Aggiungi
                  </Button>
                </div>
              </div>
            </div>

          </div>

          <div className="flex gap-2 justify-between pt-3 border-t border-slate-500">
            {isCreate ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={isSubmitting}
              >
                Annulla
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={isSubmitting || isDeleting}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Elimina
              </Button>
            )}
            <div className="flex items-center gap-2">
              {!isCreate && domain && taskId ? (
                <ProjectSummaryPdfButton
                  domain={domain}
                  taskId={taskId}
                  variant="outline"
                />
              ) : null}
              <Button type="submit" formNoValidate disabled={isSubmitting || isDeleting}>
                {isSubmitting && (
                  <span className="spinner-border spinner-border-sm mr-1"></span>
                )}
                {isCreate ? "Crea offerta" : "Salva"}
              </Button>
            </div>
          </div>
        </form>
      </Form>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Conferma Eliminazione</AlertDialogTitle>
            <AlertDialogDescription>
              Sei sicuro di voler eliminare il task{" "}
              <strong>{resource.unique_code}</strong>?
              <br />
              Questa azione non può essere annullata.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Annulla</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteTask}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Eliminando..." : "Elimina"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={Boolean(selectedCollaborator)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedCollaborator(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Collaboratore</DialogTitle>
            <DialogDescription>Dettaglio rapido dalla scheda progetto</DialogDescription>
          </DialogHeader>
          {selectedCollaborator && (
            <div className="flex flex-col items-center gap-3 py-2">
              <Avatar className="h-24 w-24 border border-slate-500 shadow-sm">
                <AvatarImage
                  src={selectedCollaborator.picture || undefined}
                  alt={selectedCollaborator.name}
                />
                <AvatarFallback
                  className="text-xl font-semibold text-white"
                  style={{
                    backgroundColor:
                      selectedCollaborator.color || getAvatarColor(selectedCollaborator.key),
                  }}
                >
                  {selectedCollaborator.initials}
                </AvatarFallback>
              </Avatar>
              <p className="text-sm font-medium text-center">{selectedCollaborator.name}</p>
              <p className="text-xs text-muted-foreground">
                Ore registrate: {formatHours(selectedCollaborator.hours)}
                {selectedCollaborator.entries > 0
                  ? ` (${selectedCollaborator.entries} registrazioni)`
                  : ""}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EditTaskKanban;
