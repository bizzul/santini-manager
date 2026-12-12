/**
 * Overview v2, «Flusso» (mockup 12): offerte, AVOR, produzione, fatture con
 * gli stessi numeri delle card di oggi. Nessuno sfondo colorato.
 */
import Link from "next/link";
import type { FlussoColonna } from "@/lib/ui-v2/dashboard-tiles";

export function FlussoV2({ colonne }: { colonne: FlussoColonna[] }) {
  return (
    <section
      aria-label="Flusso"
      className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-[color:var(--v2-divider)] bg-card px-5 py-4 shadow-[var(--shadow-card)]"
    >
      <h2 className="m-0 text-[length:var(--v2-fs-card-title)] font-semibold">Flusso</h2>
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 min-[1280px]:grid-cols-4">
        {colonne.map((c) => (
          <div key={c.key} className="flex min-w-0 flex-col gap-2">
            <h3 className="m-0 text-[length:var(--v2-fs-secondary)] font-semibold text-muted-foreground">{c.titolo}</h3>
            {c.voci.map((v) => {
              const corpo = (
                <>
                  <span className="min-w-0 truncate">{v.label}</span>
                  <span className="shrink-0 text-right tabular-nums">
                    <b className="font-semibold">{v.count}</b>
                    <span className="ml-2 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{v.value}</span>
                  </span>
                </>
              );
              const cls =
                "flex min-w-0 items-baseline justify-between gap-3 rounded-[var(--radius-control)] border border-[color:var(--v2-divider)] px-3 py-2";
              return v.href ? (
                <Link key={v.label} href={v.href} className={`${cls} hover:bg-[var(--v2-row-hover)]`}>
                  {corpo}
                </Link>
              ) : (
                <div key={v.label} className={cls}>
                  {corpo}
                </div>
              );
            })}
            <p className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{c.nota ?? "Nessun avviso"}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
