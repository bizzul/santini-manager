"use client";

import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchSelect } from "@/components/ui/search-select";
import { ChevronDown, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { V2Button } from "@/components/table/v2";
import type { DocumentTypeConfig } from "@/lib/documenti/document-types";
import {
  clientDisplayNameV2,
  clientSummaryLines,
  creaNuovoProgetto,
  progettoHint,
  contactOptions,
  draftWithCliente,
  draftWithFornitore,
  missingForStep1,
  salutationPreview,
  tipiDocumentoV2,
  type DestinatarioModeV2,
  type GeneratoreDraftV2,
} from "@/lib/documenti/generatore-v2";
import type { ClienteOption, FornitoreOption, OffertaOption } from "../document-create-form";
import { GenPanelV2 } from "./generatore-layout-v2";

const MODES: Array<{ id: DestinatarioModeV2; label: string }> = [
  { id: "cliente", label: "Cliente" },
  { id: "fornitore", label: "Fornitore" },
  { id: "manuale", label: "Scritto a mano" },
];

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap gap-0.5 rounded-[10px] border border-[hsl(var(--control-border))] bg-[color:var(--v2-field-bg)] p-[3px]"
    >
      {options.map((o) => {
        const pressed = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(o.id)}
            className={
              pressed
                ? "min-h-[38px] rounded-[7px] bg-primary px-3.5 text-[length:var(--v2-fs-control)] font-semibold text-primary-foreground"
                : "min-h-[38px] rounded-[7px] px-3.5 text-[length:var(--v2-fs-control)] font-medium text-muted-foreground hover:text-foreground"
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const SEG_ON =
  "min-h-[38px] shrink-0 whitespace-nowrap rounded-[7px] bg-primary px-3.5 text-[length:var(--v2-fs-control)] font-semibold text-primary-foreground";
const SEG_OFF =
  "min-h-[38px] shrink-0 whitespace-nowrap rounded-[7px] px-3.5 text-[length:var(--v2-fs-control)] font-medium text-muted-foreground hover:text-foreground";

/**
 * Tipo di documento su una riga: i cinque tipi principali, gli altri nel
 * menù «Altro ▾» (che mostra il tipo scelto quando è uno di quelli).
 */
function TipoDocumento({
  types,
  value,
  onChange,
}: {
  types: Array<{ id: string; label: string }>;
  value: string;
  onChange: (v: string) => void;
}) {
  const { primari, altri } = tipiDocumentoV2(types);
  const altroScelto = altri.find((t) => t.id === value);
  return (
    <div
      role="group"
      aria-label="Tipo di documento"
      className="flex max-w-full flex-nowrap gap-0.5 overflow-x-auto rounded-[10px] border border-[hsl(var(--control-border))] bg-[color:var(--v2-field-bg)] p-[3px]"
    >
      {primari.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={o.id === value ? SEG_ON : SEG_OFF}
        >
          {o.label}
        </button>
      ))}
      {altri.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-pressed={Boolean(altroScelto)}
              className={`inline-flex items-center gap-1 ${altroScelto ? SEG_ON : SEG_OFF}`}
            >
              {altroScelto ? altroScelto.label : "Altro"}
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {altri.map((o) => (
              <DropdownMenuItem key={o.id} onSelect={() => onChange(o.id)}>
                {o.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint ? <p className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * Passo 1 del generatore v2 (mockup 25): tipo, cliente dall'anagrafica con i
 * dati precompilati, oggetto, progetto, categorie. Componente controllato:
 * la bozza vive nel wizard, che la manda all'anteprima.
 */
export function PassoClienteV2({
  documentTypes,
  clients,
  suppliers,
  offers,
  draft,
  onChange,
  categorie,
  onNext,
  onCancel,
  nextLabel = "Avanti: posizioni",
  onNuovoCliente,
  erroreCliente,
}: {
  documentTypes: DocumentTypeConfig[];
  clients: ClienteOption[];
  suppliers: FornitoreOption[];
  offers: OffertaOption[];
  draft: GeneratoreDraftV2;
  onChange: (draft: GeneratoreDraftV2) => void;
  /** Scelta delle categorie (riusata dal wizard di oggi). */
  categorie?: ReactNode;
  onNext: () => void;
  onCancel: () => void;
  /** Le lettere non hanno posizioni: «Avanti: condizioni». */
  nextLabel?: string;
  /** Apre la finestra «Nuovo cliente» dell'anagrafica. */
  onNuovoCliente?: () => void;
  /** Messaggio sotto il campo Cliente, dopo un tentativo di salvare o andare avanti. */
  erroreCliente?: string | null;
}) {
  const set = (patch: Partial<GeneratoreDraftV2>) => onChange({ ...draft, ...patch });
  const cliente = draft.destMode === "cliente" ? clients.find((c) => c.id === draft.entityId) : undefined;
  const fornitore = draft.destMode === "fornitore" ? suppliers.find((s) => s.id === draft.entityId) : undefined;
  const persone = cliente ? contactOptions(cliente) : [];
  const riquadro = cliente
    ? clientSummaryLines(cliente)
    : fornitore
      ? [
          [fornitore.address, [fornitore.cap, fornitore.location].filter(Boolean).join(" ")].filter(Boolean).join(", "),
          fornitore.email ?? "",
        ].filter(Boolean)
      : [];
  const isOffer = draft.tipoDocumento === "OFFERTA" || draft.tipoDocumento === "PREVENTIVO";
  // Offerta con cliente dall'anagrafica: senza card scelta, ne nasce una nuova.
  const senzaProgetto =
    draft.tipoDocumento === "OFFERTA" && draft.destMode === "cliente" ? "Nuovo progetto nel Kanban Offerte" : "Nessun progetto";
  const missing = missingForStep1(draft);

  const changeMode = (mode: DestinatarioModeV2) =>
    set({ destMode: mode, entityId: null, ...(mode === "manuale" ? {} : { ragioneSociale: "", aca: "", via: "", cap: "", citta: "", email: "" }) });

  const chooseOffer = (value: string | number) => {
    const offer = offers.find((o) => o.id === Number(value));
    if (!offer) {
      set({ taskId: null, progettoCodice: null });
      return;
    }
    let next: GeneratoreDraftV2 = { ...draft, taskId: offer.id, progettoCodice: offer.unique_code };
    if (offer.clientId) next = draftWithCliente(next, clients.find((c) => c.id === offer.clientId));
    if (!next.oggetto.trim() && offer.name?.trim() && offer.name !== offer.unique_code) next.oggetto = offer.name.trim();
    onChange(next);
  };

  const erroreBox = erroreCliente ? (
    <p id="gen-cliente-errore" role="alert" className="m-0 mt-2 text-[length:var(--v2-fs-secondary)] text-destructive">
      {erroreCliente}
    </p>
  ) : null;

  return (
    <>
      <GenPanelV2>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[length:var(--v2-fs-secondary)] font-medium text-muted-foreground">Tipo di documento</span>
          <TipoDocumento
            types={documentTypes.map((t) => ({ id: t.id as string, label: t.label }))}
            value={draft.tipoDocumento}
            onChange={(tipo) => set({ tipoDocumento: tipo })}
          />
        </div>
      </GenPanelV2>

      <GenPanelV2
        title={draft.destMode === "fornitore" ? "Fornitore" : "Cliente"}
        hint={
          draft.destMode === "manuale"
            ? "Destinatario scritto a mano, senza anagrafica."
            : "Dall'anagrafica: indirizzo e contatti non si riscrivono."
        }
        actions={<Segmented label="Destinatario" options={MODES} value={draft.destMode} onChange={changeMode} />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {draft.destMode === "cliente" ? (
            <div className="sm:col-span-2">
              <Field id="gen-cliente" label="Cliente">
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <SearchSelect
                      value={draft.entityId}
                      options={clients.map((c) => ({ value: c.id, label: clientDisplayNameV2(c) }))}
                      placeholder="Scegli il cliente"
                      searchPlaceholder="Cerca il cliente…"
                      onValueChange={(v) => onChange(draftWithCliente(draft, clients.find((c) => c.id === Number(v))))}
                    />
                  </div>
                  {onNuovoCliente ? (
                    <V2Button onClick={onNuovoCliente} icon={<Plus />}>
                      Nuovo cliente
                    </V2Button>
                  ) : null}
                </div>
              </Field>
              {erroreBox}
            </div>
          ) : null}
          {draft.destMode === "fornitore" ? (
            <div className="sm:col-span-2">
              <Field id="gen-fornitore" label="Fornitore">
                <SearchSelect
                  value={draft.entityId}
                  options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
                  placeholder="Scegli il fornitore"
                  searchPlaceholder="Cerca il fornitore…"
                  onValueChange={(v) => onChange(draftWithFornitore(draft, suppliers.find((s) => s.id === Number(v))))}
                />
              </Field>
            </div>
          ) : null}

          {draft.destMode !== "manuale" && draft.entityId != null ? (
            <div className="rounded-[var(--radius-control)] border border-[color:var(--v2-divider)] bg-[color:var(--v2-field-bg)] px-4 py-3 sm:col-span-2">
              <p className="m-0 font-semibold">{draft.ragioneSociale}</p>
              {riquadro.length ? (
                riquadro.map((line) => (
                  <p key={line} className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                    {line}
                  </p>
                ))
              ) : (
                <p className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground">
                  Indirizzo non registrato in anagrafica.
                </p>
              )}
            </div>
          ) : null}

          {draft.destMode === "manuale" ? (
            <>
              <div className="sm:col-span-2">
                <Field id="gen-ragione" label="Ragione sociale o nome">
                  <Input id="gen-ragione" value={draft.ragioneSociale} onChange={(e) => set({ ragioneSociale: e.target.value })} />
                </Field>
                {erroreBox}
              </div>
              <div className="sm:col-span-2">
                <Field id="gen-via" label="Via">
                  <Input id="gen-via" value={draft.via} onChange={(e) => set({ via: e.target.value })} />
                </Field>
              </div>
              <Field id="gen-cap" label="CAP">
                <Input id="gen-cap" value={draft.cap} onChange={(e) => set({ cap: e.target.value })} />
              </Field>
              <Field id="gen-citta" label="Località">
                <Input id="gen-citta" value={draft.citta} onChange={(e) => set({ citta: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="gen-email" label="E-mail">
                  <Input id="gen-email" type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
                </Field>
              </div>
            </>
          ) : null}

          <Field
            id="gen-aca"
            label="Alla cortese attenzione di"
            hint={persone.length ? "Dalle persone di contatto del cliente, o scritta qui." : undefined}
          >
            {draft.destMode === "cliente" && persone.length ? (
              <SearchSelect
                value={persone.includes(draft.aca) ? draft.aca : null}
                customLabel={draft.aca || null}
                options={persone.map((p) => ({ value: p, label: p }))}
                placeholder="Nessuna persona"
                allowCustom
                onCustomSelect={(label) => set({ aca: label })}
                onValueChange={(v) => set({ aca: String(v) })}
              />
            ) : (
              <Input id="gen-aca" value={draft.aca} onChange={(e) => set({ aca: e.target.value })} />
            )}
          </Field>
          <Field id="gen-apertura" label="Apertura">
            <p id="gen-apertura" className="m-0 min-h-10 py-2">
              {salutationPreview(draft.aca)}
            </p>
          </Field>
        </div>
      </GenPanelV2>

      <GenPanelV2 title="Oggetto e progetto">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="gen-oggetto" label="Oggetto">
              <Input id="gen-oggetto" value={draft.oggetto} onChange={(e) => set({ oggetto: e.target.value })} />
            </Field>
          </div>
          <Field id="gen-riferimento" label="Vostro riferimento" hint="Facoltativo: si stampa nei dati del documento.">
            <Input id="gen-riferimento" value={draft.riferimento} onChange={(e) => set({ riferimento: e.target.value })} />
          </Field>
          {draft.tipoDocumento === "CONFERMA" ? (
            <Field id="gen-ordine" label="Vostro ordine" hint="Es. «e-mail del 24.09.2026».">
              <Input id="gen-ordine" value={draft.ordine} onChange={(e) => set({ ordine: e.target.value })} />
            </Field>
          ) : null}
          <div className="sm:col-span-2">
            <Field id="gen-progetto" label="Progetto" hint={progettoHint(draft) ?? undefined}>
              {draft.progettoNato ? (
                <p id="gen-progetto" className="m-0 min-h-10 py-2 font-medium">
                  {draft.progettoCodice ?? `Progetto ${draft.taskId}`} · nuovo, nel Kanban Offerte
                </p>
              ) : isOffer ? (
                <SearchSelect
                  value={draft.taskId}
                  options={[{ value: "", label: senzaProgetto }, ...offers.map((o) => ({ value: o.id, label: o.label }))]}
                  placeholder={senzaProgetto}
                  searchPlaceholder="Cerca il progetto…"
                  onValueChange={chooseOffer}
                />
              ) : (
                <p id="gen-progetto" className="m-0 min-h-10 py-2 font-medium">
                  {draft.progettoCodice ?? (draft.taskId != null ? `Progetto ${draft.taskId}` : "Nessun progetto")}
                </p>
              )}
            </Field>
          </div>
          {creaNuovoProgetto(draft) || draft.progettoNato ? (
            <div className="sm:col-span-2">
              <Field
                id="gen-indirizzo-lavori"
                label="Indirizzo dei lavori"
                hint="Va nella card del progetto e nel PDF («Indirizzo»). Facoltativo."
              >
                <Input
                  id="gen-indirizzo-lavori"
                  value={draft.indirizzoLavori}
                  placeholder="Es. Via Cantonale 14, 6648 Minusio"
                  onChange={(e) => set({ indirizzoLavori: e.target.value })}
                />
              </Field>
            </div>
          ) : null}
        </div>
      </GenPanelV2>

      {categorie ? <GenPanelV2 title="Categorie da offrire" hint="Ogni categoria porta le sue posizioni ricorrenti, già scritte: restano misure e quantità.">{categorie}</GenPanelV2> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <V2Button variant="secondary" size="lg" onClick={onCancel}>
          Annulla
        </V2Button>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">
            {missing.length ? `Manca: ${missing.join(" e ")}` : "Passo 1 di 4"}
          </span>
          <V2Button variant="primary" size="lg" disabled={missing.length > 0} onClick={onNext}>
            {nextLabel}
          </V2Button>
        </div>
      </div>
    </>
  );
}
