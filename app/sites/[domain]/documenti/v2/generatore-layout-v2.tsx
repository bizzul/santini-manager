"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";

/** Riquadro del generatore v2 (titolo, nota, azioni, contenuto). */
export function GenPanelV2({
  title,
  hint,
  aside,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  aside?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-[var(--radius-card)] border border-[color:var(--v2-divider)] bg-card shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--v2-divider)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3">
              {title ? <h2 className="m-0 text-[length:var(--v2-fs-card-title)] font-semibold">{title}</h2> : null}
              {aside ? (
                <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">{aside}</span>
              ) : null}
            </div>
            {hint ? (
              <p className="m-0 mt-0.5 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{hint}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children !== undefined ? <div className="px-5 py-4">{children}</div> : null}
    </section>
  );
}

/** Due colonne: dati a sinistra, anteprima del documento a destra (sotto, su schermi stretti). */
export function GeneratoreLayoutV2({ children, preview }: { children: ReactNode; preview: ReactNode }) {
  return (
    <div className="grid items-start gap-4 min-[1280px]:grid-cols-[minmax(0,1fr)_510px]">
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      <aside className="min-w-0 min-[1280px]:sticky min-[1280px]:top-4">{preview}</aside>
    </div>
  );
}

export type AnteprimaStatoV2 = {
  url: string | null;
  loading: boolean;
  error: string | null;
  /** Nome del capitolo per id del prodotto di vendita (come nel PDF). */
  capitoli: Record<string, string>;
};

/** Numeri validi per il server: un campo vuoto vale 0. */
function sanitize(documento: DocumentoArricchito): DocumentoArricchito {
  return {
    ...documento,
    righe: (documento.righe ?? []).map((r) => ({
      ...r,
      quantita: Number.isFinite(Number(r.quantita)) ? Number(r.quantita) : 0,
      prezzoUnitario: Number.isFinite(Number(r.prezzoUnitario)) ? Number(r.prezzoUnitario) : 0,
      sconto: r.sconto == null || !Number.isFinite(Number(r.sconto)) ? null : Number(r.sconto),
    })),
  };
}

/**
 * Anteprima del documento in preparazione: chiede il PDF al server
 * (`/api/documenti/anteprima`, nessun salvataggio) poco dopo l'ultima modifica.
 */
export function useAnteprimaV2({
  domain,
  documento,
  taskId,
  delayMs = 700,
}: {
  domain: string;
  documento: DocumentoArricchito | null;
  taskId: number | null;
  delayMs?: number;
}): AnteprimaStatoV2 {
  const [state, setState] = useState<AnteprimaStatoV2>({ url: null, loading: false, error: null, capitoli: {} });
  const urlRef = useRef<string | null>(null);
  const payload = documento ? JSON.stringify({ documento: sanitize(documento), taskId }) : null;

  useEffect(() => {
    if (!payload) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, loading: true }));
      try {
        const res = await fetch("/api/documenti/anteprima", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-site-domain": domain },
          body: payload,
          signal: controller.signal,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || typeof body.pdf !== "string") {
          setState((s) => ({ ...s, loading: false, error: body.message ?? "Anteprima non disponibile." }));
          return;
        }
        const bin = atob(body.pdf);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setState({ url, loading: false, error: null, capitoli: body.capitoli ?? {} });
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        setState((s) => ({ ...s, loading: false, error: "Anteprima non disponibile in questo momento." }));
      }
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [payload, domain, delayMs]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  return state;
}

/** Pagina A4 scalata con il PDF dell'anteprima. */
export function AnteprimaDocumentoV2({ state }: { state: AnteprimaStatoV2 }) {
  return (
    <GenPanelV2
      title="Anteprima"
      aside={state.loading ? (
        <span className="inline-flex items-center gap-1.5">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Aggiornamento…
        </span>
      ) : undefined}
      hint="Si aggiorna a ogni modifica. È il PDF che riceve il cliente; il numero si assegna al salvataggio."
    >
      <div className="relative aspect-[210/297] w-full overflow-hidden rounded-[var(--radius-control)] border border-[color:var(--v2-divider)] bg-[color:var(--v2-field-bg)]">
        {state.url ? (
          <iframe
            key={state.url}
            title="Anteprima del documento"
            src={`${state.url}#toolbar=0&navpanes=0&view=FitH`}
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[length:var(--v2-fs-secondary)] text-muted-foreground">
            {state.error ?? (state.loading ? "Preparo l'anteprima…" : "L'anteprima compare appena ci sono i primi dati.")}
          </div>
        )}
      </div>
      {state.url && state.error ? (
        <p role="status" className="m-0 mt-2 text-[length:var(--v2-fs-secondary)] text-[hsl(var(--status-late-fg))]">
          {state.error} Resta visibile l&apos;ultima anteprima riuscita.
        </p>
      ) : null}
    </GenPanelV2>
  );
}
