"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type V2ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "dashed"
  | "danger"
  | "link";

const VARIANT: Record<V2ButtonVariant, string> = {
  primary:
    "border-0 bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
  secondary:
    "border border-[hsl(var(--control-border))] bg-[color:var(--v2-control-bg)] font-medium text-foreground hover:bg-[color:var(--v2-row-hover)]",
  ghost:
    "border-0 bg-transparent font-medium text-muted-foreground hover:bg-[color:var(--v2-row-hover)] hover:text-foreground",
  dashed:
    "border border-dashed border-[hsl(var(--control-border))] bg-transparent font-medium text-muted-foreground hover:text-foreground",
  danger:
    "border border-[hsl(var(--status-late-fg)/0.35)] bg-[hsl(var(--status-late-soft))] font-semibold text-[hsl(var(--status-late-fg))] hover:brightness-110",
  link: "border-0 bg-transparent px-2 font-medium text-[color:var(--v2-accent)] hover:underline",
};

const SIZE = {
  /** Azioni di testata: 44 px. */
  lg: "min-h-11 px-3.5 text-[length:var(--v2-fs-body)]",
  /** Barra filtri e barra di selezione: 40 px. */
  md: "min-h-10 px-3 text-[length:var(--v2-fs-control)]",
  /** Piede e righe: 36 px. */
  sm: "min-h-9 px-2.5 text-[length:var(--v2-fs-control)]",
} as const;

export type V2ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: V2ButtonVariant;
  size?: keyof typeof SIZE;
  icon?: ReactNode;
};

/** Pulsante del modello v2. Inoltra il ref: funziona come `asChild` di Radix. */
export const V2Button = forwardRef<HTMLButtonElement, V2ButtonProps>(
  function V2Button(
    { variant = "secondary", size = "md", icon, className, children, type, ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type ?? "button"}
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] transition-colors",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--focus-ring))]",
          "disabled:pointer-events-none disabled:opacity-50",
          SIZE[size],
          VARIANT[variant],
          className,
        )}
        {...props}
      >
        {icon ? (
          <span aria-hidden="true" className="inline-flex shrink-0 [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
        {children}
      </button>
    );
  },
);

/** Classi di un link a sola icona (es. "Modifica" che apre `?edit=`), come `V2IconButton`. */
export const V2_ICON_LINK_CLASS =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-[color:var(--v2-row-hover)] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--focus-ring))] [&_svg]:size-4";

export type V2IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Obbligatoria: il pulsante ha solo l'icona. */
  label: string;
  size?: "sm" | "lg";
  bordered?: boolean;
};

/** Pulsante a sola icona con etichetta per i lettori di schermo. */
export const V2IconButton = forwardRef<HTMLButtonElement, V2IconButtonProps>(
  function V2IconButton(
    { label, size = "sm", bordered = false, className, children, type, ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type ?? "button"}
        aria-label={label}
        title={label}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-[color:var(--v2-row-hover)] hover:text-foreground",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--focus-ring))]",
          "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
          size === "lg" ? "size-11" : "size-9",
          bordered &&
            "border border-[hsl(var(--control-border))] bg-[color:var(--v2-control-bg)] text-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);

export type StatusToneV2 =
  | "neutral"
  | "progress"
  | "waiting"
  | "done"
  | "late"
  | "invoiced";

/** Badge di stato tenue, dai token `--status-*-soft/fg`. */
export function StatusBadgeV2({
  tone = "neutral",
  children,
  className,
  title,
}: {
  tone?: StatusToneV2;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      className={cn("v2-badge", className)}
      data-tone={tone === "neutral" ? undefined : tone}
      title={title}
    >
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Cella su due righe: testo principale e testo secondario a 14 px. */
export function TwoLineCell({
  primary,
  secondary,
  secondaryTone = "muted",
  className,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  secondaryTone?: "muted" | "late" | "missing";
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="min-w-0 break-words">{primary}</span>
      {secondary ? (
        <span
          className={cn(
            "min-w-0 break-words text-[length:var(--v2-fs-secondary)]",
            secondaryTone === "late"
              ? "font-semibold text-[hsl(var(--status-late-fg))]"
              : "text-muted-foreground",
            secondaryTone === "missing" && "italic",
          )}
        >
          {secondary}
        </span>
      ) : null}
    </div>
  );
}

/** Valore mancante scritto in chiaro ("Non definita", "E-mail mancante"). */
export function MissingValue({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}
