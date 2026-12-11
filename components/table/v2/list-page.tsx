"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Pagina a tabella v2 (mockup `01-modello-tabella.html`): testata con titolo,
 * conteggio, sottotitolo e azioni (una sola primaria), indicatori facoltativi,
 * poi il contenuto (di solito `DataListV2`).
 */
export function ListPageV2({
  title,
  count,
  subtitle,
  actions,
  kpis,
  children,
  className,
}: {
  title: ReactNode;
  /** Conteggio accanto al titolo, es. "352 clienti · 281 con progetti attivi". */
  count?: ReactNode;
  subtitle?: ReactNode;
  /** Azioni a destra; la primaria va per ultima (`ListActionButton variant="primary"`). */
  actions?: ReactNode;
  kpis?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1680px] flex-col gap-4 px-4 pb-10 pt-6 md:px-8",
        className,
      )}
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1 sm:min-w-[260px]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="m-0 text-[length:var(--v2-fs-page-title)] font-bold leading-tight tracking-[-0.01em] text-foreground">
              {title}
            </h1>
            {count ? (
              <span className="text-[length:var(--v2-fs-control)] text-muted-foreground">
                {count}
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <p className="m-0 text-[length:var(--v2-fs-body)] text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </header>
      {kpis}
      {children}
    </div>
  );
}

export type KpiItemV2 = {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "late" | "waiting" | "done";
};

const KPI_TONE: Record<NonNullable<KpiItemV2["tone"]>, string> = {
  default: "text-foreground",
  late: "text-[hsl(var(--status-late-fg))]",
  waiting: "text-[hsl(var(--status-waiting-fg))]",
  done: "text-[hsl(var(--status-done-fg))]",
};

/** Riga di indicatori sopra la tabella (es. lista Progetti). */
export function KpiCardsV2({ items }: { items: KpiItemV2[] }) {
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
      {items.map((item, index) => (
        <div
          key={index}
          className="flex min-w-0 flex-col gap-0.5 rounded-[var(--radius-card)] border border-[color:var(--v2-divider)] bg-card px-4 py-3.5 shadow-[var(--shadow-card)]"
        >
          <div className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
            {item.label}
          </div>
          <div
            className={cn(
              "text-[length:var(--v2-fs-page-title)] font-semibold leading-tight tracking-[-0.01em] tabular-nums",
              KPI_TONE[item.tone ?? "default"],
            )}
          >
            {item.value}
          </div>
          {item.hint ? (
            <div className="truncate text-[length:var(--v2-fs-secondary)] text-muted-foreground">
              {item.hint}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
