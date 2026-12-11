"use client";

/**
 * Contenuto della card Kanban UI v2 (Pacchetto 6, mockup 04 e 05).
 * L'involucro resta quello di `Card.tsx`: bordo sinistro, card piena in
 * Fatturazione, bordo tratteggiato delle bozze, trascinamento e menù.
 * Qui cambia solo ciò che sta dentro.
 */
import type { MouseEvent, ReactNode } from "react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { cardInitialsV2, cardPeopleV2, type CardAlert } from "@/lib/ui-v2/kanban-card";

const ALERT_TONE: Record<NonNullable<CardAlert>["tone"], string> = {
  late: "bg-[hsl(var(--status-late-fg)/0.16)] text-[hsl(var(--status-late-fg))]",
  waiting: "bg-[hsl(var(--status-waiting-fg)/0.16)] text-[hsl(var(--status-waiting-fg))]",
  done: "bg-[hsl(var(--status-done-fg)/0.16)] text-[hsl(var(--status-done-fg))]",
  neutral: "bg-muted text-muted-foreground",
};

export type KanbanCardV2Person = {
  id: string | number;
  name: string;
  initials?: string | null;
  picture?: string | null;
};

export function KanbanCardV2Body({
  code,
  flag,
  dateLabel,
  alert,
  clientName,
  onOpenClient,
  objectName,
  location,
  pieces,
  value,
  emptyValueLabel,
  notes,
  suppliers,
  progress,
  people,
  filled,
}: {
  /** Codice (bottone o testo, come nella card di oggi). */
  code?: ReactNode;
  flag?: ReactNode;
  dateLabel?: string | null;
  alert: CardAlert;
  clientName?: string | null;
  onOpenClient?: (event: MouseEvent<HTMLButtonElement>) => void;
  objectName?: string | null;
  location?: string | null;
  pieces?: string | null;
  value?: string | null;
  /** Testo quando il valore manca (es. "Da quotare" nelle offerte). */
  emptyValueLabel?: string | null;
  notes?: string | null;
  suppliers?: ReactNode;
  progress?: { percent: number } | null;
  people?: KanbanCardV2Person[];
  /** Card piena (Fatturazione): testo chiaro sul colore di oggi. */
  filled?: boolean;
}) {
  const hasMeta = Boolean(location || pieces || value || emptyValueLabel);
  const peopleView = people && people.length > 0 ? cardPeopleV2(people, 3) : null;
  const hasFooter = Boolean(progress || peopleView);

  return (
    <div
      className={cn(
        "fdm-v2-card flex flex-col gap-1 px-3 py-2.5",
        filled ? "text-white [&_*]:text-white" : "text-foreground",
      )}
    >
      {/* Prima riga: il codice non si restringe mai; data · settimana e avviso
          stanno a destra e, se lo spazio non basta, vanno a capo sotto
          (allineati a destra) invece di sovrapporsi al codice. */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[length:var(--v2-fs-body)] font-bold">
          {flag}
          {code}
        </div>
        {dateLabel || alert ? (
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
            {dateLabel ? (
              <span className="whitespace-nowrap text-[length:var(--v2-fs-secondary)] text-muted-foreground tabular-nums">
                {dateLabel}
              </span>
            ) : null}
            {alert ? (
              <span
                className={cn(
                  "fdm-kanban-badge whitespace-nowrap rounded-md px-1.5 py-0.5 text-[length:var(--v2-fs-secondary)] font-semibold",
                  filled ? "bg-black/25" : ALERT_TONE[alert.tone],
                )}
                data-tone={alert.tone}
              >
                {alert.text}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {clientName ? (
        onOpenClient ? (
          <button
            type="button"
            onClick={onOpenClient}
            className="w-full rounded-sm text-left text-[length:var(--v2-fs-body)] font-semibold leading-[1.3] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="line-clamp-2 [overflow-wrap:anywhere]">{clientName}</span>
          </button>
        ) : (
          <div className="line-clamp-2 text-[length:var(--v2-fs-body)] font-semibold leading-[1.3] [overflow-wrap:anywhere]">
            {clientName}
          </div>
        )
      ) : null}

      {objectName ? (
        <div className="line-clamp-2 text-[length:var(--v2-fs-control)] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
          {objectName}
        </div>
      ) : null}

      {hasMeta ? (
        <div className="flex min-w-0 items-center justify-between gap-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1">
            {location ? (
              <>
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{location}</span>
              </>
            ) : null}
            {pieces ? <span className="shrink-0">{location ? `· ${pieces}` : pieces}</span> : null}
          </span>
          {value ? (
            <span className="shrink-0 text-[length:var(--v2-fs-control)] font-semibold text-foreground tabular-nums">
              {value}
            </span>
          ) : emptyValueLabel ? (
            <span className="shrink-0">{emptyValueLabel}</span>
          ) : null}
        </div>
      ) : null}

      {notes ? (
        <div className="line-clamp-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{notes}</div>
      ) : null}

      {suppliers}

      {hasFooter ? (
        <div className="mt-1 flex items-center gap-2">
          {progress ? (
            <>
              <div
                className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Avanzamento"
              >
                <div
                  className={cn("h-full", filled ? "bg-white/80" : "bg-[hsl(var(--status-done-fg))]")}
                  style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }}
                />
              </div>
              <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground tabular-nums">
                {progress.percent}%
              </span>
            </>
          ) : (
            <span className="flex-1" />
          )}
          {peopleView ? (
            <ul className="flex shrink-0 items-center gap-1" aria-label="Collaboratori">
              {peopleView.shown.map((person) => (
                <li
                  key={person.id}
                  title={person.name}
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[length:var(--v2-fs-secondary)] font-semibold leading-none",
                    filled
                      ? "bg-black/25"
                      : "bg-muted text-foreground ring-1 ring-[color:var(--v2-divider)]",
                  )}
                >
                  {person.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={person.picture} alt={person.name} className="h-full w-full object-cover" />
                  ) : (
                    <>
                      <span aria-hidden="true">{cardInitialsV2(person.initials, person.name)}</span>
                      <span className="sr-only">{person.name}</span>
                    </>
                  )}
                </li>
              ))}
              {peopleView.moreLabel ? (
                <li
                  title={peopleView.hidden.map((p) => p.name).join(", ")}
                  className={cn(
                    "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[length:var(--v2-fs-secondary)] font-semibold leading-none tabular-nums",
                    filled ? "bg-black/25" : "bg-muted text-muted-foreground",
                  )}
                >
                  <span aria-hidden="true">{peopleView.moreLabel}</span>
                  <span className="sr-only">
                    {`e altri ${peopleView.hidden.length}: ${peopleView.hidden.map((p) => p.name).join(", ")}`}
                  </span>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
