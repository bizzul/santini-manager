"use client";

import { Fragment, useEffect, useState } from "react";
import { useFieldArray, type UseFormReturn } from "react-hook-form";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { V2Button, V2IconButton } from "@/components/table/v2";
import { formatAmount } from "@/lib/ui-v2/format";
import { codiciArtEditor } from "@/lib/documenti/generatore-v2";
import {
  groupPosizioni,
  isDaQuotare,
  misureLabel,
  righeSummary,
  rowTotal,
} from "@/lib/documenti/generatore-v2";
import { UnitaEnum, type DocumentoArricchito, type RigaArricchita } from "@/validation/documenti/extracted-document";
import { CatalogLineConfigurator } from "../catalog-line-configurator";
import { TemplateCategoriaPicker } from "../template-categoria-picker";
import { GenPanelV2 } from "./generatore-layout-v2";

const UNITA_LABEL: Record<string, string> = { "Pz.": "pz", forfait: "forf." };

const NUM_INPUT =
  "h-9 w-full rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] bg-[color:var(--v2-control-bg)] px-2 text-right tabular-nums";

function parseNumber(raw: string): number {
  const n = Number(raw.replace(/'/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Campo numerico che tiene il testo mentre si scrive («1.» resta «1.»), e
 * passa al modulo il numero; un campo vuoto vale null.
 */
export function NumberCell({
  id,
  label,
  value,
  onChange,
  placeholder,
  emptyWhenZero = false,
}: {
  id?: string;
  label?: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  placeholder?: string;
  emptyWhenZero?: boolean;
}) {
  const show = (v: number | null | undefined) => (v == null || (emptyWhenZero && v === 0) ? "" : String(v));
  const [text, setText] = useState(show(value));
  useEffect(() => {
    const current = text.trim() === "" ? null : parseNumber(text);
    if ((current ?? (emptyWhenZero ? 0 : null)) !== (value ?? (emptyWhenZero ? 0 : null))) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      id={id}
      aria-label={label}
      inputMode="decimal"
      placeholder={placeholder}
      className={NUM_INPUT}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.trim() === "" ? null : parseNumber(e.target.value));
      }}
    />
  );
}

/**
 * Passo 2 del generatore v2 (mockup 26): posizioni come righe compatte,
 * raggruppate per capitolo come nel PDF; ogni riga si apre per testo lungo e
 * misure. Lavora sullo stesso modulo del wizard di oggi.
 */
export function PassoPosizioniV2({
  form,
  domain,
  showDiscount,
  capitoli,
  riepilogoCliente,
  onEditCliente,
  onBack,
  onNext,
}: {
  form: UseFormReturn<DocumentoArricchito>;
  domain: string;
  showDiscount: boolean;
  capitoli: Record<string, string>;
  /** «Cliente · a.c.a.» e «oggetto» del passo 1, in testa. */
  riepilogoCliente: { titolo: string; sotto: string };
  onEditCliente: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "righe" });
  const righe = (form.watch("righe") ?? []) as RigaArricchita[];
  const tipo = form.watch("tipoDocumento");
  // Stessi codici che il PDF stampa (assegnati al salvataggio per posizione).
  const codiciArt = codiciArtEditor(tipo, righe);
  const [aperta, setAperta] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);

  const summary = righeSummary(righe, tipo);
  const groups = groupPosizioni(righe, capitoli, tipo);
  const setRiga = (index: number, patch: Partial<RigaArricchita>) => {
    for (const [key, value] of Object.entries(patch)) {
      form.setValue(`righe.${index}.${key}` as `righe.${number}.descrizione`, value as never, { shouldDirty: true });
    }
  };
  const setMisura = (index: number, campo: "larghezzaMm" | "altezzaMm", n: number | null) => {
    const conf = form.getValues(`righe.${index}.configurazione`) ?? {};
    form.setValue(`righe.${index}.configurazione`, { ...conf, [campo]: n || null }, { shouldDirty: true });
  };
  const addLibera = () =>
    append(
      {
        descrizione: "",
        descrizioneEstesa: null,
        misure: null,
        unita: "Pz.",
        quantita: 1,
        prezzoUnitario: 0,
        sconto: null,
        isTrasporto: false,
        articoloId: null,
        isNuovo: true,
        immagineUrl: null,
      },
      { shouldFocus: false },
    );

  const cols = showDiscount ? "grid-cols-[44px_110px_minmax(0,1fr)_64px_72px_96px_60px_104px_72px]" : "grid-cols-[44px_110px_minmax(0,1fr)_64px_72px_96px_104px_72px]";
  const header = ["Pos.", "Art.", "Descrizione breve", "Q", "U", "Prezzo", ...(showDiscount ? ["Sc.%"] : []), "Importo", ""];

  return (
    <>
      <GenPanelV2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="m-0 font-semibold">{riepilogoCliente.titolo}</p>
            <p className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{riepilogoCliente.sotto}</p>
          </div>
          <V2Button variant="link" onClick={onEditCliente}>
            Modifica
          </V2Button>
        </div>
      </GenPanelV2>

      <GenPanelV2
        title="Posizioni"
        aside={`${summary.count} ${summary.count === 1 ? "riga" : "righe"}${summary.daQuotare ? ` · ${summary.daQuotare} da quotare` : ""}`}
        hint="Lascia il prezzo vuoto per farlo calcolare dal listino al passo 3; scrivilo solo per forzarlo."
        actions={
          <>
            <V2Button size="sm" icon={<Plus />} onClick={() => setCatalogOpen(true)}>
              Da catalogo
            </V2Button>
            <V2Button size="sm" icon={<Plus />} onClick={() => setTemplateOpen(true)}>
              Da categoria
            </V2Button>
            <V2Button size="sm" icon={<Plus />} onClick={addLibera}>
              Riga libera
            </V2Button>
          </>
        }
      >
        {fields.length === 0 ? (
          <p className="m-0 py-6 text-center text-muted-foreground">
            Nessuna posizione: aggiungila dal catalogo, da una categoria o come riga libera.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div role="table" aria-label="Posizioni" className="min-w-[720px]">
              <div
                role="row"
                className={`grid ${cols} items-center gap-2 border-b border-[color:var(--v2-divider)] pb-2 text-[length:var(--v2-fs-secondary)] font-medium text-muted-foreground`}
              >
                {header.map((h, i) => (
                  <span key={i} role="columnheader" className={i >= 3 && i < header.length - 1 ? "text-right" : undefined}>
                    {h}
                  </span>
                ))}
              </div>
              {groups.map((g) => (
                <Fragment key={g.nome}>
                  <div role="row" className="flex items-baseline justify-between gap-3 pb-1 pt-4">
                    <span role="cell" className="font-semibold">
                      <span aria-hidden="true" className="mr-2 inline-block h-3 w-1 rounded-sm bg-[color:var(--v2-accent)] align-middle" />
                      {g.numero} {g.nome}
                    </span>
                    <span role="cell" className="text-[length:var(--v2-fs-secondary)] text-muted-foreground tabular-nums">
                      Totale {formatAmount(g.totale)}
                    </span>
                  </div>
                  {g.items.map(({ index, pos }) => {
                    const r = righe[index];
                    const id = fields[index]?.id ?? String(index);
                    if (!r) return null;
                    const open = aperta === id;
                    const daQuotare = isDaQuotare(r);
                    const art = codiciArt[index] ?? "";
                    const misure = misureLabel(r.configurazione);
                    return (
                      <div key={id} className="border-b border-[color:var(--v2-divider)]">
                        <div role="row" className={`grid ${cols} items-center gap-2 py-1.5`}>
                          <span role="cell" className="font-semibold tabular-nums">{pos}</span>
                          <span role="cell" className="truncate text-[length:var(--v2-fs-secondary)] text-muted-foreground" title={art}>
                            {art}
                          </span>
                          <span role="cell" className="min-w-0">
                            <Input
                              aria-label={`Descrizione breve, posizione ${pos}`}
                              value={r.descrizione}
                              onChange={(e) => setRiga(index, { descrizione: e.target.value })}
                              className="h-9"
                            />
                          </span>
                          <span role="cell">
                            <NumberCell
                              label={`Quantità, posizione ${pos}`}
                              value={Number(r.quantita)}
                              onChange={(v) => setRiga(index, { quantita: v ?? 0 })}
                            />
                          </span>
                          <span role="cell">
                            <select
                              aria-label={`Unità, posizione ${pos}`}
                              className="h-9 w-full rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] bg-[color:var(--v2-control-bg)] px-1"
                              value={r.unita}
                              onChange={(e) => setRiga(index, { unita: e.target.value as RigaArricchita["unita"] })}
                            >
                              {UnitaEnum.options.map((u) => (
                                <option key={u} value={u}>
                                  {UNITA_LABEL[u] ?? u}
                                </option>
                              ))}
                            </select>
                          </span>
                          <span role="cell">
                            <NumberCell
                              label={`Prezzo, posizione ${pos}`}
                              placeholder="da listino"
                              emptyWhenZero
                              value={Number(r.prezzoUnitario)}
                              onChange={(v) => setRiga(index, { prezzoUnitario: v ?? 0 })}
                            />
                          </span>
                          {showDiscount ? (
                            <span role="cell">
                              <NumberCell
                                label={`Sconto %, posizione ${pos}`}
                                value={r.sconto}
                                onChange={(v) => setRiga(index, { sconto: v })}
                              />
                            </span>
                          ) : null}
                          <span
                            role="cell"
                            className={daQuotare ? "text-right text-[hsl(var(--status-waiting-fg))]" : "text-right tabular-nums"}
                          >
                            {daQuotare ? "da quotare" : formatAmount(rowTotal(r, tipo))}
                          </span>
                          <span role="cell" className="flex justify-end gap-0.5">
                            <V2IconButton
                              label={open ? `Chiudi la posizione ${pos}` : `Apri la posizione ${pos}: testo lungo e misure`}
                              aria-expanded={open}
                              onClick={() => setAperta(open ? null : id)}
                            >
                              {open ? <ChevronDown /> : <ChevronRight />}
                            </V2IconButton>
                            <V2IconButton label={`Elimina la posizione ${pos}`} onClick={() => remove(index)}>
                              <Trash2 />
                            </V2IconButton>
                          </span>
                        </div>
                        {!open && (r.descrizioneEstesa || misure || r.misure) ? (
                          <p className="m-0 truncate pb-1.5 pl-[162px] text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                            {[misure ?? r.misure, r.descrizioneEstesa].filter(Boolean).join(" · ")}
                          </p>
                        ) : null}
                        {open ? (
                          <div className="grid gap-3 pb-3 pl-[162px] pr-2 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5 sm:col-span-2">
                              <Label htmlFor={`riga-${id}-estesa`} className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                                Testo lungo{r.articoloId != null ? " (dal catalogo, modificabile)" : ""}
                              </Label>
                              <Textarea
                                id={`riga-${id}-estesa`}
                                rows={4}
                                value={r.descrizioneEstesa ?? ""}
                                onChange={(e) => setRiga(index, { descrizioneEstesa: e.target.value || null })}
                              />
                            </div>
                            {r.configurazione ? (
                              <>
                                <div className="flex flex-col gap-1.5">
                                  <Label htmlFor={`riga-${id}-l`} className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                                    Larghezza mm
                                  </Label>
                                  <NumberCell
                                    id={`riga-${id}-l`}
                                    value={r.configurazione.larghezzaMm}
                                    onChange={(v) => setMisura(index, "larghezzaMm", v)}
                                  />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  <Label htmlFor={`riga-${id}-h`} className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                                    Altezza mm
                                  </Label>
                                  <NumberCell
                                    id={`riga-${id}-h`}
                                    value={r.configurazione.altezzaMm}
                                    onChange={(v) => setMisura(index, "altezzaMm", v)}
                                  />
                                </div>
                              </>
                            ) : (
                              <div className="flex flex-col gap-1.5 sm:col-span-2">
                                <Label htmlFor={`riga-${id}-misure`} className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                                  Misure
                                </Label>
                                <Input
                                  id={`riga-${id}-misure`}
                                  value={r.misure ?? ""}
                                  placeholder="Es. Luce netta L 1000 × H 2150 mm"
                                  onChange={(e) => setRiga(index, { misure: e.target.value || null })}
                                />
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </Fragment>
              ))}
              <div className="flex flex-wrap items-baseline justify-end gap-3 pt-3">
                <span className="text-muted-foreground">Totale netto</span>
                <span className="font-semibold tabular-nums">{formatAmount(summary.netto)}</span>
                {summary.daQuotare ? (
                  <span className="text-[length:var(--v2-fs-secondary)] text-[hsl(var(--status-waiting-fg))]">
                    + {summary.daQuotare} da quotare
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </GenPanelV2>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <V2Button variant="secondary" size="lg" onClick={onBack}>
          Indietro
        </V2Button>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">Passo 2 di 4</span>
          <V2Button variant="primary" size="lg" onClick={onNext}>
            Avanti: condizioni
          </V2Button>
        </div>
      </div>

      <CatalogLineConfigurator
        domain={domain}
        open={catalogOpen}
        onOpenChange={setCatalogOpen}
        onAdd={(riga) => append(riga, { shouldFocus: false })}
      />
      <TemplateCategoriaPicker
        domain={domain}
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        onAdd={(nuove) => nuove.length && append(nuove, { shouldFocus: false })}
      />
    </>
  );
}
