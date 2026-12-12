/**
 * Tessere delle dashboard v2: sfondo della card v2, colore solo sul numero.
 * Mai tessere piene colorate.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { DashboardTile, TileTone } from "@/lib/ui-v2/dashboard-tiles";

const TONE: Record<TileTone, string> = {
  neutral: "text-foreground",
  late: "text-[hsl(var(--status-late-fg))]",
  waiting: "text-[hsl(var(--status-waiting-fg))]",
  ok: "text-[hsl(var(--status-done-fg))]",
};

export function StatTilesV2({ tiles, title }: { tiles: DashboardTile[]; title?: string }) {
  if (!tiles.length) return null;
  return (
    <section aria-label={title ?? "Riepilogo"} className="flex min-w-0 flex-col gap-2">
      {title ? <h2 className="m-0 text-[length:var(--v2-fs-card-title)] font-semibold">{title}</h2> : null}
      <div
        className={cn(
          "grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2",
          tiles.length >= 5 ? "min-[1280px]:grid-cols-5" : tiles.length === 3 ? "min-[1280px]:grid-cols-3" : "min-[1280px]:grid-cols-4",
        )}
      >
        {tiles.map((t) => (
          <article
            key={t.key}
            data-testid="stat-tile"
            className="flex min-w-0 flex-col gap-1 rounded-[var(--radius-card)] border border-[color:var(--v2-divider)] bg-card px-5 py-4 shadow-[var(--shadow-card)]"
          >
            <p className={cn("m-0 text-[28px] font-bold leading-tight tabular-nums", TONE[t.tone ?? "neutral"])}>{t.value}</p>
            <p className="m-0 font-semibold [overflow-wrap:anywhere]">{t.label}</p>
            {t.detail ? (
              <p className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground [overflow-wrap:anywhere]">{t.detail}</p>
            ) : null}
            {t.href ? (
              <Link
                href={t.href}
                className="mt-auto pt-1 text-[length:var(--v2-fs-secondary)] font-medium text-foreground underline-offset-2 hover:underline"
              >
                {t.linkLabel ?? "Apri"}
              </Link>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
