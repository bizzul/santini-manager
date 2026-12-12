"use client";

import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { V2Button, V2IconButton } from "@/components/table/v2";
import { formatAmount } from "@/lib/ui-v2/format";
import {
  MOMENTO_OPZIONI,
  erroriPiano,
  etichettaRata,
  importoRata,
  rinumera,
  testoPagamento,
  totalePiano,
  type MomentoRata,
  type PianoPagamento,
  type RataPiano,
} from "@/lib/documenti/piano-pagamento";
import { GenPanelV2 } from "./generatore-layout-v2";
import { NumberCell } from "./passo-posizioni-v2";
import { DateInputV2 } from "@/components/table/v2/date-input";

const SELECT =
  "h-9 w-full rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] bg-[color:var(--v2-control-bg)] px-1";

function MomentoSelect({
  label,
  value,
  data,
  onChange,
}: {
  label: string;
  value: MomentoRata;
  data: string | null | undefined;
  onChange: (momento: MomentoRata, data: string | null) => void;
}) {
  return (
    <div className="flex gap-2">
      <select
        aria-label={label}
        className={SELECT}
        value={value}
        onChange={(e) => onChange(e.target.value as MomentoRata, e.target.value === "data" ? (data ?? null) : null)}
      >
        {MOMENTO_OPZIONI.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {value === "data" ? (
        <div className="w-40">
          <DateInputV2
            aria-label={`${label}: data`}
            className="h-9"
            value={data ?? ""}
            onValueChange={(v) => onChange("data", v || null)}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Piano di pagamento della conferma d'ordine (passo «Condizioni» del
 * generatore v2): rate in % del netto o in CHF, con il momento; il saldo è
 * il resto. Il testo «Pagamento» del documento si compone dal piano.
 */
export function PianoPagamentoV2({
  piano,
  nettoConferma,
  onChange,
}: {
  piano: PianoPagamento;
  nettoConferma: number | null;
  onChange: (piano: PianoPagamento) => void;
}) {
  const set = (next: PianoPagamento) => onChange(rinumera(next));
  const setRata = (index: number, patch: Partial<RataPiano>) =>
    set({ ...piano, rate: piano.rate.map((r, i) => (i === index ? { ...r, ...patch } : r)) });
  const totale = totalePiano(piano, nettoConferma);
  const errori = erroriPiano(piano, nettoConferma);
  const chf = (n: number | null) => (n == null ? "–" : `CHF ${formatAmount(n)}`);
  const perc = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} %`;

  return (
    <GenPanelV2
      title="Piano di pagamento"
      hint="Rate in percentuale del netto della conferma o in CHF; il saldo è il resto. Il testo «Pagamento» del documento si compone dal piano."
      actions={
        <V2Button
          icon={<Plus />}
          onClick={() =>
            set({
              ...piano,
              rate: [
                ...piano.rate,
                { n: piano.rate.length + 1, etichetta: "", percentuale: null, importo: null, momento: "produzione", data: null },
              ],
            })
          }
        >
          Aggiungi rata
        </V2Button>
      }
    >
      <div className="space-y-3 px-5 py-4" data-testid="piano-pagamento-v2">
        {piano.rate.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessuna rata d&apos;acconto: tutto a saldo.</p>
        ) : null}
        {piano.rate.map((r, index) => {
          const nome = etichettaRata(r);
          const tipo = r.importo != null && r.percentuale == null ? "chf" : "pct";
          return (
            <div
              key={r.n}
              className="grid grid-cols-1 gap-2 rounded-[var(--radius-control)] border border-[color:var(--v2-divider)] p-3 md:grid-cols-[minmax(0,1.2fr)_88px_110px_minmax(0,1.6fr)_auto] md:items-center"
            >
              <Input
                aria-label={`Etichetta, rata ${r.n}`}
                placeholder={`Acconto ${r.n}`}
                className="h-9"
                value={r.etichetta}
                onChange={(e) => setRata(index, { etichetta: e.target.value })}
              />
              <select
                aria-label={`Tipo, ${nome}`}
                className={SELECT}
                value={tipo}
                onChange={(e) =>
                  setRata(
                    index,
                    e.target.value === "chf"
                      ? { importo: r.percentuale != null && nettoConferma ? importoRata(r, nettoConferma) : r.importo ?? 0, percentuale: null }
                      : { percentuale: r.percentuale ?? 0, importo: null },
                  )
                }
              >
                <option value="pct">%</option>
                <option value="chf">CHF</option>
              </select>
              <NumberCell
                label={tipo === "pct" ? `Percentuale, ${nome}` : `Importo CHF, ${nome}`}
                value={tipo === "pct" ? r.percentuale : r.importo}
                onChange={(v) => setRata(index, tipo === "pct" ? { percentuale: v, importo: null } : { importo: v, percentuale: null })}
              />
              <MomentoSelect
                label={`Momento, ${nome}`}
                value={r.momento}
                data={r.data}
                onChange={(momento, data) => setRata(index, { momento, data })}
              />
              <V2IconButton
                label={`Togli ${nome}`}
                onClick={() => set({ ...piano, rate: piano.rate.filter((_, i) => i !== index) })}
              >
                <Trash2 className="h-4 w-4" />
              </V2IconButton>
            </div>
          );
        })}

        <div className="grid grid-cols-1 gap-2 rounded-[var(--radius-control)] bg-[color:var(--v2-field-bg)] p-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_120px] md:items-center">
          <span className="text-sm font-medium">Saldo (resto)</span>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <MomentoSelect
                label="Momento del saldo"
                value={piano.saldo.momento}
                data={piano.saldo.data}
                onChange={(momento, data) => set({ ...piano, saldo: { ...piano.saldo, momento, data } })}
              />
            </div>
            <div className="w-24">
              <NumberCell
                label="Giorni netto del saldo"
                placeholder="giorni"
                value={piano.saldo.giorni ?? null}
                onChange={(v) => set({ ...piano, saldo: { ...piano.saldo, giorni: v } })}
              />
            </div>
          </div>
          <span className="text-right text-sm tabular-nums">
            {totale.saldoPercentuale != null ? perc(totale.saldoPercentuale) : ""}
          </span>
        </div>

        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-[color:var(--v2-divider)] pt-3 text-sm">
          <dt className="text-muted-foreground">Totale delle rate</dt>
          <dd className="text-right tabular-nums" data-testid="piano-totale">
            {totale.percentuale != null ? perc(totale.percentuale) : "–"} · {chf(totale.importo)}
          </dd>
          <dt className="text-muted-foreground">Saldo</dt>
          <dd className="text-right tabular-nums">{chf(totale.saldoImporto)}</dd>
          {nettoConferma != null ? (
            <>
              <dt className="text-muted-foreground">Netto della conferma</dt>
              <dd className="text-right tabular-nums">{chf(nettoConferma)}</dd>
            </>
          ) : null}
        </dl>

        {errori.length ? (
          <ul role="alert" className="space-y-1 text-sm text-destructive">
            {errori.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          <div className="text-xs text-muted-foreground">
            <span className="font-medium">Pagamento:</span> {testoPagamento(piano).join(" · ")}
          </div>
        )}
      </div>
    </GenPanelV2>
  );
}
