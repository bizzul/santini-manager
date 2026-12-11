/**
 * Impianto v2 delle dashboard (Pacchetto 7, mockup 12–15): testata, schede,
 * griglia e spaziature. I contenuti sono i componenti di oggi, con i numeri
 * calcolati come oggi.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function DashboardPageV2({
  tabs,
  title,
  subtitle,
  actions,
  children,
}: {
  tabs?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="v2-dashboard mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 pb-10 pt-4 md:px-8">
      {tabs}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-[length:var(--v2-fs-page-title)] font-bold leading-tight tracking-[-0.01em]">
            {title}
          </h1>
          {subtitle ? (
            <p className="m-0 text-[length:var(--v2-fs-body)] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

/** Riga di riquadri: una colonna su schermi stretti, due o più da 1280 px. */
export function DashboardGridV2({
  children,
  columns = 2,
  className,
}: {
  children: ReactNode;
  columns?: 2 | 3;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-1 gap-4",
        columns === 2 ? "min-[1280px]:grid-cols-2" : "min-[1280px]:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}
