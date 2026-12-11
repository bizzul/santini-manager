"use client";

import type { ReactNode } from "react";
import { Inbox, RotateCw, SearchX, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { V2Button } from "./controls";

function StateFrame({
  icon,
  title,
  description,
  action,
  tone = "default",
  role,
}: {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "error";
  role?: "alert" | "status";
}) {
  return (
    <div
      role={role}
      className="flex min-h-[250px] flex-col items-center justify-center gap-2.5 px-6 py-6 text-center"
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-[var(--radius-card)] [&_svg]:size-5",
          tone === "error"
            ? "bg-[hsl(var(--status-late-soft))] text-[hsl(var(--status-late-fg))]"
            : "bg-[color:var(--v2-control-bg)] text-[color:var(--v2-accent)]",
        )}
      >
        {icon}
      </span>
      <div className="font-semibold text-foreground">{title}</div>
      {description ? (
        <div className="max-w-[52ch] text-[length:var(--v2-fs-control)] text-muted-foreground">
          {description}
        </div>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export type EmptyStateV2Props = {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
};

/** Vuoto: nessun dato ancora. */
export function ListEmptyState({ title, description, action, icon }: EmptyStateV2Props) {
  return (
    <StateFrame
      icon={icon ?? <Inbox />}
      title={title}
      description={description}
      action={action}
    />
  );
}

/** Nessun risultato con i filtri attivi. */
export function ListNoResults({
  query,
  description,
  onReset,
}: {
  query?: string;
  description?: ReactNode;
  onReset?: () => void;
}) {
  const trimmed = query?.trim();
  return (
    <StateFrame
      icon={<SearchX />}
      title={trimmed ? `Nessun risultato per «${trimmed}»` : "Nessun risultato con questi filtri"}
      description={description}
      action={
        onReset ? (
          <V2Button variant="secondary" onClick={onReset}>
            Azzera filtri
          </V2Button>
        ) : null
      }
    />
  );
}

/** Caricamento: righe segnaposto; la testata resta visibile sopra. */
export function ListLoading({ rows = 7 }: { rows?: number }) {
  const widths = [42, 34, 46, 38, 30, 44, 36, 40, 32, 48];
  return (
    <div
      role="status"
      aria-label="Caricamento in corso"
      className="flex min-h-[250px] flex-col gap-3.5 p-5"
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3" aria-hidden="true">
          <span className="v2-skeleton-bar w-[18%]" />
          <span className="v2-skeleton-bar" style={{ width: `${widths[i % widths.length]}%` }} />
          <span className="v2-skeleton-bar" style={{ width: `${18 + ((i * 7) % 12)}%` }} />
        </div>
      ))}
      <span className="sr-only">Caricamento in corso</span>
    </div>
  );
}

/** Errore: cosa è successo e come riprovare. */
export function ListError({
  title,
  description,
  onRetry,
}: {
  title: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <StateFrame
      role="alert"
      tone="error"
      icon={<TriangleAlert />}
      title={title}
      description={description}
      action={
        onRetry ? (
          <V2Button variant="secondary" icon={<RotateCw />} onClick={onRetry}>
            Riprova
          </V2Button>
        ) : null
      }
    />
  );
}
