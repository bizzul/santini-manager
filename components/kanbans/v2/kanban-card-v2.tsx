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

/** Badge corto della card: testo breve, frase intera in tooltip e aria-label. */
export function KanbanCardV2Badge({ alert, filled }: { alert: NonNullable<CardAlert>; filled?: boolean }) {
  return (
    <span
      className={cn(
        "fdm-kanban-badge inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-[length:var(--v2-fs-secondary)] font-semibold leading-none tabular-nums",
        filled ? "bg-black/25" : ALERT_TONE[alert.tone],
      )}
      data-tone={alert.tone}
      title={alert.label}
      aria-label={alert.label}
    >
      <span aria-hidden={alert.label ? true : undefined}>{alert.text}</span>
    </span>
  );
}

export function KanbanCardV2Body({
  code,
  flag,
  date,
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
  ricontatto,
  filled,
}: {
  /** Codice (bottone o testo, come nella card di oggi). */
  code?: ReactNode;
  flag?: ReactNode;
  /** «18.12»; la settimana nel tooltip. */
  date?: { text: string; title?: string | null } | null;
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
  /** Colonna Trattativa: «Ricontatto 20.11» con il suo badge, nel piede. */
  ricontatto?: { text: string; alert: NonNullable<CardAlert> } | null;
  /** Card piena (Fatturazione): testo chiaro sul colore di oggi. */
  filled?: boolean;
}) {
  const hasMeta = Boolean(location || pieces || value || emptyValueLabel);
  const peopleView = people && people.length > 0 ? cardPeopleV2(people, 3) : null;
  const hasFooter = Boolean(progress || peopleView);
  const hasHeadRight = Boolean(date || alert);

  return (
    <div
      className={cn(
        "fdm-v2-card flex min-w-0 flex-col gap-1.5 px-3 py-2.5",
        filled ? "text-white [&_*]:text-white" : "text-foreground",
      )}
    >
      {/* Testata su una riga: codice a sinistra, data e badge a destra.
          Data e badge non si restringono; il codice, se proprio manca spazio,
          si tronca invece di sovrapporsi. */}
      <div className="flex min-w-0 flex-nowrap items-center justify-between gap-2" data-testid="card-head">
        <div className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[length:var(--v2-fs-body)] font-bold">
          {flag}
          <span className="min-w-0 truncate">{code}</span>
        </div>
        {hasHeadRight ? (
          <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
            {date ? (
              <span
                className="whitespace-nowrap text-[length:var(--v2-fs-secondary)] text-muted-foreground tabular-nums"
                title={date.title ?? undefined}
              >
                {date.text}
              </span>
            ) : null}
            {alert ? <KanbanCardV2Badge alert={alert} filled={filled} /> : null}
          </div>
        ) : null}
      </div>

      {clientName ? (
        onOpenClient ? (
          <button
            type="button"
            onClick={onOpenClient}
            className="w-full min-w-0 rounded-sm text-left text-[length:var(--v2-fs-body)] font-semibold leading-[1.3] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        /* Luogo · pezzi a sinistra (il luogo si tronca con «…»), valore sempre
           visibile a destra e mai a capo. */
        <div
          className="flex min-w-0 items-center justify-between gap-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
          data-testid="card-meta"
        >
          <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
            {location ? (
              <>
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 truncate" title={location}>
                  {location}
                </span>
              </>
            ) : null}
            {pieces ? (
              <span className="shrink-0 whitespace-nowrap">{location ? `· ${pieces}` : pieces}</span>
            ) : null}
          </span>
          {value ? (
            <span className="shrink-0 whitespace-nowrap text-[length:var(--v2-fs-control)] font-semibold text-foreground tabular-nums">
              {value}
            </span>
          ) : emptyValueLabel ? (
            <span className="shrink-0 whitespace-nowrap">{emptyValueLabel}</span>
          ) : null}
        </div>
      ) : null}

      {notes ? (
        <div className="line-clamp-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{notes}</div>
      ) : null}

      {suppliers}

      {hasFooter ? (
        <div className="flex min-w-0 items-center gap-2">
          {progress ? (
            <>
              <div
                className={cn(
                  "h-1.5 min-w-[40px] flex-1 overflow-hidden rounded-full",
                  filled ? "bg-black/25" : "bg-slate-200 dark:bg-[#2B303A]",
                )}
                role="progressbar"
                aria-valuenow={progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Avanzamento"
              >
                <div
                  className={cn("h-full rounded-full", filled ? "bg-white/80" : "bg-[#3AC586]")}
                  style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }}
                />
              </div>
              <span className="shrink-0 whitespace-nowrap text-[length:var(--v2-fs-secondary)] text-muted-foreground tabular-nums">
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
                    "flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold leading-none",
                    filled ? "bg-black/25" : "bg-slate-200 text-foreground dark:bg-[#2B303A]",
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
                    "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-semibold leading-none tabular-nums",
                    filled ? "bg-black/25" : "bg-slate-200 text-muted-foreground dark:bg-[#2B303A]",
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

      {ricontatto ? (
        <div
          className="flex min-w-0 items-center justify-between gap-2 border-t border-[color:var(--v2-divider)] pt-1.5 text-[length:var(--v2-fs-secondary)] text-muted-foreground"
          data-testid="card-ricontatto"
        >
          <span className="min-w-0 truncate">{ricontatto.text}</span>
          <KanbanCardV2Badge alert={ricontatto.alert} filled={filled} />
        </div>
      ) : null}
    </div>
  );
}
