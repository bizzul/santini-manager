"use client";

/**
 * Scheda progetto UI v2 (Pacchetto 4, mockup 07-scheda-progetto.html).
 * Solo presentazione: stato, validazione e salvataggi restano in
 * `editKanbanTask.tsx`, che sceglie questi pezzi quando il flag è acceso.
 */
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Control, FieldValues, Path } from "react-hook-form";
import {
  Archive,
  Check,
  ChevronDown,
  CircleDashed,
  CircleDot,
  FilePlus2,
  Loader2,
  MoreHorizontal,
  Save,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { V2Button } from "@/components/table/v2/controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import {
  TASK_COMMENT_TYPES,
  TASK_COMMENT_TYPE_META,
  type TaskCommentType,
} from "@/lib/task-typed-comments";
import type { ProgressStep } from "@/lib/ui-v2/project-progress";
import { PROGRESS_STATUS_LABEL } from "@/lib/ui-v2/project-progress";
import type { HistoryEntry } from "@/lib/ui-v2/project-history";
import { getVisibleDocumentTypes } from "@/lib/documenti/document-types";
import { formatAmount } from "@/lib/ui-v2/format";

/* -------------------------------------------------------------------------- */
/* Testata                                                                    */
/* -------------------------------------------------------------------------- */

export function ProjectSheetHeaderV2({
  title,
  status,
  subtitle,
  pdfActions,
  isCreate,
  isSubmitting,
  isDeleting,
  submitLabel,
  onArchive,
  archiveLabel,
  onDelete,
  onCancel,
}: {
  title: string;
  status?: string;
  subtitle?: string;
  pdfActions?: ReactNode;
  isCreate: boolean;
  isSubmitting: boolean;
  isDeleting: boolean;
  submitLabel: string;
  onArchive?: () => void;
  archiveLabel?: string;
  onDelete?: () => void;
  onCancel?: () => void;
}) {
  return (
    <header className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2 pr-12">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[length:var(--v2-fs-page-title)] font-semibold leading-tight">
          {title}
        </h2>
        {status ? (
          <span className="rounded-md border border-[hsl(var(--control-border))] px-2 py-0.5 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
            {status}
          </span>
        ) : null}
        {subtitle ? (
          <span className="min-w-0 truncate text-[length:var(--v2-fs-body)] text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </div>
      <div className="v2-header-actions flex flex-wrap items-center gap-2">
        {pdfActions}
        {isCreate ? (
          <V2Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Annulla
          </V2Button>
        ) : null}
        <V2Button
          type="submit"
          variant="primary"
          formNoValidate
          disabled={isSubmitting || isDeleting}
          icon={
            isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Save className="h-4 w-4" aria-hidden />
            )
          }
        >
          {submitLabel}
        </V2Button>
        {!isCreate && (onArchive || onDelete) ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Altre azioni: archivia, elimina"
                className="flex size-10 items-center justify-center rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] hover:bg-[var(--v2-row-hover)]"
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onArchive ? (
                <DropdownMenuItem onSelect={onArchive}>
                  <Archive className="mr-2 h-4 w-4" aria-hidden />
                  {archiveLabel ?? "Archivia"}
                </DropdownMenuItem>
              ) : null}
              {onDelete ? (
                <DropdownMenuItem
                  onSelect={onDelete}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                  Elimina
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* Linea di avanzamento                                                       */
/* -------------------------------------------------------------------------- */

const STEP_TRACK = "1fr 1.1fr 1fr 0.85fr 1.45fr 0.95fr 0.9fr 0.85fr";

function StepMark({ status }: { status: ProgressStep["status"] }) {
  if (status === "done") {
    return (
      <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[hsl(var(--status-done-fg))] text-background">
        <Check className="size-3.5" aria-hidden />
      </span>
    );
  }
  if (status === "current") {
    return (
      <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full border-2 border-[var(--v2-accent)] text-[var(--v2-accent)]">
        <CircleDot className="size-3" aria-hidden />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-full border border-[hsl(var(--control-border))] text-muted-foreground",
        status === "unrecorded" && "border-dashed",
      )}
    >
      {status === "unrecorded" ? <CircleDashed className="size-3" aria-hidden /> : null}
    </span>
  );
}

export function ProjectProgressV2({ steps }: { steps: ProgressStep[] }) {
  return (
    <section
      aria-label="Avanzamento del progetto"
      className="rounded-[var(--radius-card)] border border-[hsl(var(--control-border))] bg-[var(--v2-head-bg)] px-4 py-3"
    >
      <ol
        className="grid gap-3 max-[1279px]:grid-cols-4"
        style={{ gridTemplateColumns: `var(--v2-progress-track, ${STEP_TRACK})` }}
      >
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex min-w-0 items-start gap-2"
            aria-label={`${step.label}: ${PROGRESS_STATUS_LABEL[step.status]}${
              step.detail && step.detail !== PROGRESS_STATUS_LABEL[step.status]
                ? `, ${step.detail}`
                : ""
            }`}
          >
            <StepMark status={step.status} />
            <span className="flex min-w-0 flex-col">
              <span
                className={cn(
                  "text-[length:var(--v2-fs-secondary)] font-semibold",
                  step.status === "todo" || step.status === "unrecorded"
                    ? "text-muted-foreground"
                    : "text-foreground",
                )}
              >
                {step.label}
              </span>
              <span
                className={cn(
                  "text-[length:var(--v2-fs-secondary)] text-muted-foreground",
                  step.status === "unrecorded" && "italic",
                )}
              >
                {step.detail}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Riquadri                                                                   */
/* -------------------------------------------------------------------------- */

export function SheetPanelV2({
  title,
  aside,
  actions,
  fill = false,
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  actions?: ReactNode;
  /** Ultimo riquadro della colonna: prende l'altezza che resta e scorre dentro. */
  fill?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "v2-sheet-panel flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-[hsl(var(--control-border))] bg-[var(--v2-head-bg)] p-3",
        fill && "min-h-[12rem] flex-1 min-[1280px]:min-h-0",
        className,
      )}
    >
      {title || actions ? (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-2">
            {title ? (
              <h3 className="text-[length:var(--v2-fs-body)] font-semibold">{title}</h3>
            ) : null}
            {aside ? (
              <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                {aside}
              </span>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn("min-w-0", fill && "min-h-0 flex-1 overflow-y-auto pr-1", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Storico                                                                    */
/* -------------------------------------------------------------------------- */

export function ProjectHistoryListV2({
  entries,
  loading,
}: {
  entries: HistoryEntry[];
  loading: boolean;
}) {
  if (loading && entries.length === 0) {
    return (
      <p role="status" className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
        Caricamento storico…
      </p>
    );
  }
  if (entries.length === 0) {
    return (
      <p className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
        Nessun evento registrato.
      </p>
    );
  }
  return (
    <ol className="flex flex-col">
      {entries.map((entry) => (
        <li
          key={entry.key}
          className="flex flex-col gap-0.5 border-b border-[var(--v2-divider)] py-2 last:border-b-0"
        >
          <span className="text-[length:var(--v2-fs-control)] [overflow-wrap:anywhere]">
            {entry.lead} <b className="font-semibold">{entry.value}</b>
          </span>
          {entry.meta ? (
            <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
              {entry.meta}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/* -------------------------------------------------------------------------- */
/* Commenti: un riquadro sopra `typed_comments`                               */
/* -------------------------------------------------------------------------- */

type CommentFilter = "all" | TaskCommentType;

/** Commenti visibili prima di «Mostra tutti». */
export const COMMENTI_VISIBILI = 5;

export function ProjectCommentsV2<T extends FieldValues>({
  control,
  values,
  disabled,
}: {
  control: Control<T>;
  /** Valori correnti di `typed_comments` (da `form.watch`). */
  values: Partial<Record<TaskCommentType, string>> | undefined;
  disabled?: boolean;
}) {
  const [filter, setFilter] = useState<CommentFilter>("all");
  const [writeType, setWriteType] = useState<TaskCommentType>("produzione");
  const [tutti, setTutti] = useState(false);
  const filled = TASK_COMMENT_TYPES.filter((type) => (values?.[type] ?? "").trim());
  const filtered = filled.filter((type) => filter === "all" || filter === type);
  const visible = tutti ? filtered : filtered.slice(0, COMMENTI_VISIBILI);
  const nascosti = filtered.length - visible.length;

  // Il riquadro segue il contenuto: niente altezza fissa, il campo per
  // scrivere sta subito sotto l'ultimo commento.
  return (
    <div className="flex flex-col gap-2" data-testid="project-comments">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtra commenti per tipo">
        {(["all", ...TASK_COMMENT_TYPES] as CommentFilter[]).map((key) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(key)}
              className={cn(
                "min-h-[30px] rounded-full border px-3 text-[length:var(--v2-fs-secondary)]",
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-[hsl(var(--control-border))] text-muted-foreground hover:bg-[var(--v2-row-hover)]",
              )}
            >
              {key === "all" ? "Tutti" : TASK_COMMENT_TYPE_META[key].label}
            </button>
          );
        })}
      </div>
      <ul>
        {visible.length === 0 ? (
          <li className="py-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
            Nessun commento.
          </li>
        ) : (
          visible.map((type) => (
            <li key={type} className="border-b border-[var(--v2-divider)] py-2 last:border-b-0">
              <button
                type="button"
                className="flex w-full flex-col gap-0.5 text-left"
                onClick={() => setWriteType(type)}
                title="Modifica questo commento"
              >
                <span
                  className="text-[length:var(--v2-fs-secondary)] font-semibold"
                  style={{ color: TASK_COMMENT_TYPE_META[type].color }}
                >
                  {TASK_COMMENT_TYPE_META[type].label}
                </span>
                <span className="whitespace-pre-wrap text-[length:var(--v2-fs-control)] [overflow-wrap:anywhere]">
                  {values?.[type]}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
      {nascosti > 0 ? (
        <button
          type="button"
          onClick={() => setTutti(true)}
          className="self-start text-[length:var(--v2-fs-secondary)] font-medium text-foreground underline-offset-2 hover:underline"
        >
          Mostra tutti ({filtered.length})
        </button>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
          Tipo
          <select
            value={writeType}
            onChange={(e) => setWriteType(e.target.value as TaskCommentType)}
            disabled={disabled}
            className="h-9 rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] bg-[var(--v2-control-bg)] px-2 text-[length:var(--v2-fs-control)] text-foreground"
          >
            {TASK_COMMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {TASK_COMMENT_TYPE_META[type].label}
              </option>
            ))}
          </select>
        </label>
        {TASK_COMMENT_TYPES.map((type) => (
          <FormField
            key={type}
            control={control}
            name={`typed_comments.${type}` as Path<T>}
            render={({ field }) => (
              <FormItem className={type === writeType ? "space-y-0" : "hidden"}>
                <FormControl>
                  <Textarea
                    {...field}
                    value={field.value ?? ""}
                    rows={2}
                    aria-label={`Commento ${TASK_COMMENT_TYPE_META[type].label.toLowerCase()}`}
                    placeholder={`Commento ${TASK_COMMENT_TYPE_META[type].label.toLowerCase()}`}
                    disabled={disabled}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Documenti                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Categorie dei documenti: richiedono `File.category`, che oggi non esiste.
 * Finché è spenta si mostra l'elenco unico con le azioni di oggi.
 */
export const PROJECT_DOCUMENT_CATEGORIES_ENABLED = false;

export const PROJECT_DOCUMENT_CATEGORIES = [
  "Offerta",
  "Conferma d'ordine",
  "Disegni e rilievi",
  "Fatture",
  "Collaudo e foto",
  "Altro",
] as const;

/** Link al generatore di `/documenti` con tipo, progetto e cliente già scelti. */
export function documentGeneratorHref(
  domain: string,
  tipo: string,
  taskId: number,
  clientId?: number | null,
): string {
  const params = new URLSearchParams({ genera: tipo, progetto: String(taskId) });
  if (clientId) params.set("cliente", String(clientId));
  return `/sites/${domain}/documenti?${params.toString()}`;
}

export function GenerateDocumentMenuV2({
  domain,
  taskId,
  clientId,
}: {
  domain: string;
  taskId: number;
  clientId?: number | null;
}) {
  const groups = useMemo(
    () => [
      // La scheda v2 esiste solo con UI v2: qui i tipi comprendono le fatture nuove.
      { label: "Commerciali", items: getVisibleDocumentTypes({ uiV2: true }).filter((t) => t.category === "commercial") },
      { label: "Lettere", items: getVisibleDocumentTypes({ uiV2: true }).filter((t) => t.category === "letter") },
    ],
    [],
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <V2Button type="button" variant="secondary" size="sm" icon={<FilePlus2 className="h-4 w-4" aria-hidden />}>
          Genera
          <ChevronDown className="ml-1 h-4 w-4" aria-hidden />
        </V2Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[14rem]">
        {groups.map((group, index) => (
          <div key={group.label}>
            {index > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {group.items.map((type) => (
              <DropdownMenuItem key={type.id} asChild>
                <Link href={documentGeneratorHref(domain, type.id, taskId, clientId)}>
                  {type.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* -------------------------------------------------------------------------- */
/* Valore con valuta e separatore                                             */
/* -------------------------------------------------------------------------- */

/** Testo digitato → numero come stringa ("18'450.50" → "18450.50"). */
export function parseMoneyInput(raw: string): string {
  const cleaned = raw.replace(/['’\s]/g, "").replace(",", ".");
  return cleaned.replace(/[^0-9.-]/g, "");
}

/**
 * Campo "Valore": CHF davanti e separatore delle migliaia quando non si sta
 * scrivendo. Il valore passato al modulo resta quello di oggi (numero o stringa
 * numerica), così validazione e salvataggio non cambiano.
 */
export function MoneyInputV2({
  value,
  onChange,
  onBlur,
  name,
  disabled,
}: {
  value: unknown;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const numeric = value === "" || value == null ? null : Number(value);
  const display = focused
    ? value == null
      ? ""
      : String(value)
    : numeric != null && Number.isFinite(numeric)
      ? (formatAmount(numeric) ?? String(value))
      : "";
  return (
    <div className="flex h-10 min-w-0 items-center rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] bg-[var(--v2-field-bg)] focus-within:ring-2 focus-within:ring-[var(--v2-accent)]">
      <span className="pl-3 pr-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">CHF</span>
      <input
        name={name}
        inputMode="decimal"
        disabled={disabled}
        value={display}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        onChange={(e) => onChange(parseMoneyInput(e.target.value))}
        className="h-full min-w-0 flex-1 bg-transparent pr-3 text-right tabular-nums outline-none"
      />
    </div>
  );
}
