"use client";

/**
 * Campo data di UI v2: si legge e si scrive in `gg.mm.aaaa`, sempre, a
 * prescindere dalla lingua del browser (il campo nativo mostra 04/12/2026).
 * Il calendario resta quello del browser, dal bottone a destra. Il valore
 * passato e restituito resta `aaaa-mm-gg` (come il campo nativo).
 */
import { forwardRef, useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { CalendarIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatDateCH, parseDateCH } from "@/lib/ui-v2/format";

type DateInputV2Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** `aaaa-mm-gg` o vuoto. */
  value: string | null | undefined;
  onValueChange: (value: string) => void;
};

export const DateInputV2 = forwardRef<HTMLInputElement, DateInputV2Props>(function DateInputV2(
  { value, onValueChange, className, disabled, ...rest },
  ref,
) {
  const iso = value ? value.slice(0, 10) : "";
  const [text, setText] = useState(formatDateCH(iso) ?? "");
  const pickerRef = useRef<HTMLInputElement>(null);
  useEffect(() => setText(formatDateCH(iso) ?? ""), [iso]);

  const commit = () => {
    const t = text.trim();
    if (!t) {
      if (iso) onValueChange("");
      return;
    }
    const parsed = parseDateCH(t);
    if (!parsed) {
      setText(formatDateCH(iso) ?? "");
      return;
    }
    setText(formatDateCH(parsed) ?? "");
    if (parsed !== iso) onValueChange(parsed);
  };

  const apriCalendario = () => {
    const el = pickerRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    try {
      if (el.showPicker) el.showPicker();
      else el.click();
    } catch {
      el.click();
    }
  };

  return (
    <div className="relative min-w-0">
      <Input
        {...rest}
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="gg.mm.aaaa"
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
        className={cn("pr-9 tabular-nums", className)}
      />
      <button
        type="button"
        aria-label="Scegli dal calendario"
        disabled={disabled}
        onClick={apriCalendario}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-50"
      >
        <CalendarIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
        value={iso}
        disabled={disabled}
        onChange={(e) => onValueChange(e.target.value)}
      />
    </div>
  );
});
