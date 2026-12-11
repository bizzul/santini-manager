"use client";

/**
 * Scheda cliente UI v2 (Pacchetto 5, mockup 09-scheda-cliente.html).
 * Sola lettura: "Modifica" apre la finestra di oggi sulla lista clienti,
 * "Nuova offerta" apre il generatore con il cliente già scelto (strada unica,
 * L2-6): card e offerta nascono insieme al salvataggio.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, Pencil, Phone, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { newOfferHref } from "@/lib/documenti/generatore-v2";
import { ListPageV2, KpiCardsV2 } from "@/components/table/v2/list-page";
import { MissingValue, StatusBadgeV2 } from "@/components/table/v2/controls";
import { V2_ICON_LINK_CLASS } from "@/components/table/v2/controls";
import { formatAmount, formatCHFv2, formatDateCH, pluralize } from "@/lib/ui-v2/format";
import {
  classifyClientTask,
  computeClientKpis,
  sortClientRows,
  upcomingClientDates,
  type ClientTaskGroup,
  type ClientTaskRow,
} from "@/lib/ui-v2/client-sheet";
import { buildProjectHistory } from "@/lib/ui-v2/project-history";
import type { ClientSheetData } from "./fetch-client-sheet";
import { formatPhoneCH, telHref } from "@/lib/ui-v2/phone";

type TaskFilter = "all" | "open" | "offer" | "work" | "invoice";
type HistoryFilter = "all" | "offer" | "work" | "invoice" | "notes";

const LANGUAGE_LABEL: Record<string, string> = {
  it: "italiano",
  de: "tedesco",
  fr: "francese",
  en: "inglese",
};

function clientName(client: any): string {
  return (
    client.businessName?.trim() ||
    [client.individualTitle, client.individualFirstName, client.individualLastName]
      .filter((p: unknown) => typeof p === "string" && p.trim())
      .join(" ") ||
    `Cliente ${client.id}`
  );
}

function countryName(code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    return new Intl.DisplayNames(["it"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function fullAddress(client: any): string {
  const town = [client.zipCode, client.city].filter(Boolean).join(" ");
  return [client.address, town].filter(Boolean).join(", ");
}

function Section({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-[color:var(--v2-divider)] bg-card p-4 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="m-0 text-[length:var(--v2-fs-card-title)] font-semibold">{title}</h2>
          {subtitle ? (
            <p className="m-0 text-[length:var(--v2-fs-secondary)] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function rowTone(row: ClientTaskRow) {
  if (row.next.overdue) return "late" as const;
  if (row.closedReason === "won") return "done" as const;
  if (row.closedReason) return undefined;
  if (row.group === "invoice") return "invoiced" as const;
  return "progress" as const;
}

export function ClientSheetV2({ domain, data }: { domain: string; data: ClientSheetData }) {
  const { client, tasks, kanbans, actions } = data;
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("all");
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [showAllHistory, setShowAllHistory] = useState(false);

  const name = clientName(client);
  const basePath = `/sites/${domain}`;
  const editHref = `${basePath}/clients?${new URLSearchParams({
    edit: String(client.id),
    returnTo: `${basePath}/clients/${client.id}`,
  }).toString()}`;
  const offerKanban = (kanbans as any[]).find((k) => k.is_offer_kanban);

  const rows = useMemo(
    () => sortClientRows((tasks as any[]).map((t) => classifyClientTask(t, kanbans as any[]))),
    [tasks, kanbans],
  );
  const kpis = useMemo(() => computeClientKpis(rows), [rows]);
  const upcoming = useMemo(() => upcomingClientDates(rows), [rows]);
  const groupByTask = useMemo(() => new Map(rows.map((r) => [r.task.id, r.group])), [rows]);
  const codeByTask = useMemo(
    () => new Map(rows.map((r) => [r.task.id, r.task.unique_code ?? String(r.task.id)])),
    [rows],
  );

  const counts = useMemo(
    () => ({
      all: rows.length,
      open: rows.filter((r) => r.open).length,
      offer: rows.filter((r) => r.group === "offer").length,
      work: rows.filter((r) => r.group === "work").length,
      invoice: rows.filter((r) => r.group === "invoice").length,
    }),
    [rows],
  );
  const visibleRows = rows.filter((r) =>
    taskFilter === "all" ? true : taskFilter === "open" ? r.open : r.group === taskFilter,
  );
  const openRows = rows.filter((r) => r.open);
  const openTotal = openRows.reduce((s, r) => s + r.value, 0);

  const history = useMemo(() => {
    const entries = buildProjectHistory(actions as any[], { kanbans: kanbans as any[] });
    const byKey = new Map((actions as any[]).map((a) => [String(a.id), a]));
    return entries.map((e) => {
      const action = byKey.get(e.actionKey);
      const cardId = Number(action?.cardId);
      return {
        ...e,
        cardId,
        type: action?.type as string | undefined,
        group: groupByTask.get(cardId) as ClientTaskGroup | undefined,
        code: codeByTask.get(cardId) ?? "",
      };
    });
  }, [actions, kanbans, groupByTask, codeByTask]);
  const filteredHistory = history.filter((h) =>
    historyFilter === "all"
      ? true
      : historyFilter === "notes"
        ? h.type === "add_note"
        : h.group === historyFilter,
  );
  const shownHistory = showAllHistory ? filteredHistory : filteredHistory.slice(0, 8);

  const contacts: Array<{ name?: string; role?: string; email?: string; phone?: string }> =
    Array.isArray(client.contactPeople) ? client.contactPeople : [];
  const phone = client.landlinePhone || client.mobilePhone;
  const address = fullAddress(client);
  const language = client.clientLanguage
    ? (LANGUAGE_LABEL[String(client.clientLanguage).toLowerCase()] ?? client.clientLanguage)
    : null;

  const filterButton = (key: TaskFilter, label: string) => (
    <button
      key={key}
      type="button"
      aria-pressed={taskFilter === key}
      onClick={() => setTaskFilter(key)}
      className={cn(
        "min-h-9 rounded-full border px-3 text-[length:var(--v2-fs-control)]",
        taskFilter === key
          ? "border-foreground bg-foreground text-background"
          : "border-[hsl(var(--control-border))] text-muted-foreground hover:bg-[var(--v2-row-hover)]",
      )}
    >
      {label} <span className="tabular-nums">{counts[key]}</span>
    </button>
  );

  return (
    <ListPageV2
      title={name}
      count={client.clientType === "BUSINESS" ? "Azienda" : client.clientType === "INDIVIDUAL" ? "Privato" : undefined}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {client.code ? <span>Codice {client.code}</span> : null}
          {language ? <span>Lingua {language}</span> : null}
          {phone ? (
            <a href={telHref(phone)} className="inline-flex items-center gap-1.5 hover:underline">
              <Phone className="h-4 w-4" aria-hidden />
              {formatPhoneCH(phone)}
            </a>
          ) : null}
          {client.email ? (
            <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1.5 hover:underline">
              <Mail className="h-4 w-4" aria-hidden />
              {client.email}
            </a>
          ) : null}
          {address ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden />
              {address}
            </span>
          ) : null}
        </span>
      }
      actions={
        <div className="v2-header-actions flex flex-wrap items-center gap-2">
          <Link
            href={editHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] px-4 hover:bg-[var(--v2-row-hover)]"
          >
            <Pencil className="h-4 w-4" aria-hidden />
            Modifica
          </Link>
          {offerKanban ? (
            <Link
              href={newOfferHref(domain, client.id)}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-foreground px-4 font-medium text-background hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Nuova offerta
            </Link>
          ) : null}
        </div>
      }
      kpis={
        <KpiCardsV2
          items={[
            {
              label: "Offerte aperte",
              value: kpis.openOffers.count,
              hint: kpis.openOffers.count ? formatCHFv2(kpis.openOffers.value, { decimals: 0 }) : "Nessuna",
            },
            {
              label: "Lavori in corso",
              value: kpis.openWorks.count,
              hint: kpis.openWorks.count
                ? `${formatCHFv2(kpis.openWorks.value, { decimals: 0 })}${
                    kpis.openWorks.overdue ? ` · ${kpis.openWorks.overdue} oltre la consegna` : ""
                  }`
                : "Nessuno",
              tone: kpis.openWorks.overdue ? "late" : "default",
            },
            {
              label: "In fatturazione",
              value: formatCHFv2(kpis.invoicing.value, { decimals: 0 }),
              hint: pluralize(kpis.invoicing.count, "card nella Kanban fatture", "card nella Kanban fatture"),
            },
            {
              label: "Commesse",
              value: kpis.offers.total,
              hint: `offerte: ${kpis.offers.won} vinte, ${kpis.offers.lost} perse`,
            },
          ]}
        />
      }
    >
      <div className="grid min-w-0 gap-4 min-[1280px]:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            title="Commesse"
            subtitle="Offerte, trattative, lavori e fatture del cliente. Le aperte per prime."
          >
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtra commesse">
              {filterButton("all", "Tutte")}
              {filterButton("open", "Aperte")}
              {filterButton("offer", "Offerte e trattative")}
              {filterButton("work", "Lavori")}
              {filterButton("invoice", "Fatture")}
            </div>
            {rows.length === 0 ? (
              <p className="text-muted-foreground">Nessuna commessa per questo cliente.</p>
            ) : (
              <div className="min-w-0 overflow-x-auto">
                <table className="v2-table w-full min-w-[720px]">
                  <thead>
                    <tr>
                      <th scope="col">Commessa</th>
                      <th scope="col">Fase</th>
                      <th scope="col">Prossimo passo</th>
                      <th scope="col" className="text-right">Valore CHF</th>
                      <th scope="col" className="w-12"><span className="sr-only">Apri</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => {
                      const href = `${basePath}/projects?edit=${row.task.id}`;
                      const code = row.task.unique_code ?? String(row.task.id);
                      return (
                        <tr key={row.task.id}>
                          <th scope="row" className="text-left font-normal">
                            <Link href={href} className="font-semibold hover:underline">
                              {code}
                            </Link>
                            {row.task.name ? (
                              <span className="block text-[length:var(--v2-fs-secondary)] text-muted-foreground [overflow-wrap:anywhere]">
                                {row.task.name}
                              </span>
                            ) : null}
                          </th>
                          <td>
                            {rowTone(row) ? (
                              <StatusBadgeV2 tone={rowTone(row)!}>{row.phase}</StatusBadgeV2>
                            ) : (
                              <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">{row.phase}</span>
                            )}
                          </td>
                          <td>
                            <span className="block">{row.next.label}</span>
                            {row.next.detail ? (
                              <span
                                className={cn(
                                  "block text-[length:var(--v2-fs-secondary)]",
                                  row.next.overdue ? "text-[hsl(var(--status-late-fg))]" : "text-muted-foreground",
                                )}
                              >
                                {row.next.detail}
                              </span>
                            ) : null}
                          </td>
                          <td className="text-right tabular-nums">
                            {row.value ? formatAmount(row.value) : <MissingValue>Non definito</MissingValue>}
                          </td>
                          <td>
                            <Link href={href} aria-label={`Apri ${code}`} className={V2_ICON_LINK_CLASS}>
                              <ArrowUpRight className="h-4 w-4" aria-hidden />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3} className="font-semibold">
                        Aperte: {pluralize(openRows.length, "commessa", "commesse")}
                      </td>
                      <td className="text-right font-semibold tabular-nums">{formatAmount(openTotal)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Section>

          <Section
            title="Dati anagrafici"
            actions={
              <Link href={editHref} className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] px-3 hover:bg-[var(--v2-row-hover)]">
                <Pencil className="h-4 w-4" aria-hidden />
                Modifica
              </Link>
            }
          >
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {[
                [client.clientType === "BUSINESS" ? "Ragione sociale" : "Nome", name],
                ["Indirizzo", address || null],
                ["Indirizzo secondario", client.addressSecondary || client.addressExtra || null],
                ["Paese", countryName(client.countryCode)],
                ["Telefono fisso", client.landlinePhone ? formatPhoneCH(client.landlinePhone) : null],
                ["Cellulare", client.mobilePhone ? formatPhoneCH(client.mobilePhone) : null],
                ["E-mail", client.email || null],
              ].map(([label, value]) => (
                <div key={label as string} className="flex min-w-0 flex-col gap-0.5">
                  <dt className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">{label}</dt>
                  <dd className="m-0 [overflow-wrap:anywhere]">
                    {value ? value : <MissingValue>Non definito</MissingValue>}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Prossime date" subtitle="Da consegne, termini, pose e fatturazioni delle commesse aperte.">
            {upcoming.length === 0 ? (
              <p className="text-muted-foreground">Nessuna data in programma.</p>
            ) : (
              <ul className="flex flex-col">
                {upcoming.map((d) => (
                  <li key={d.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 border-b border-[var(--v2-divider)] py-2 last:border-b-0">
                    <span className="tabular-nums font-semibold">{formatDateCH(d.date)}</span>
                    <span className="flex min-w-0 flex-col">
                      <span>
                        {d.kind}{" "}
                        <Link href={`${basePath}/projects?edit=${d.taskId}`} className="font-semibold hover:underline">
                          {d.code}
                        </Link>
                      </span>
                      {d.detail ? (
                        <span
                          className={cn(
                            "text-[length:var(--v2-fs-secondary)]",
                            d.overdue ? "text-[hsl(var(--status-late-fg))]" : "text-muted-foreground",
                          )}
                        >
                          {d.detail}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section
            title="Storico"
            subtitle={`${pluralize(history.length, "evento", "eventi")} su tutte le commesse`}
          >
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtra storico">
              {(
                [
                  ["all", "Tutto"],
                  ["offer", "Offerte"],
                  ["work", "Lavori"],
                  ["invoice", "Fatture"],
                  ["notes", "Ricontatti"],
                ] as Array<[HistoryFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={historyFilter === key}
                  onClick={() => setHistoryFilter(key)}
                  className={cn(
                    "min-h-[30px] rounded-full border px-3 text-[length:var(--v2-fs-secondary)]",
                    historyFilter === key
                      ? "border-foreground bg-foreground text-background"
                      : "border-[hsl(var(--control-border))] text-muted-foreground hover:bg-[var(--v2-row-hover)]",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {shownHistory.length === 0 ? (
              <p className="text-muted-foreground">Nessun evento.</p>
            ) : (
              <ol className="flex flex-col">
                {shownHistory.map((h) => (
                  <li key={h.key} className="flex flex-col gap-0.5 border-b border-[var(--v2-divider)] py-2 last:border-b-0">
                    <span className="[overflow-wrap:anywhere]">
                      {h.code ? (
                        <Link href={`${basePath}/projects?edit=${h.cardId}`} className="font-semibold hover:underline">
                          {h.code}
                        </Link>
                      ) : null}{" "}
                      {h.lead} <b className="font-semibold">{h.value}</b>
                    </span>
                    {h.meta ? (
                      <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">{h.meta}</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
            {filteredHistory.length > 8 ? (
              <button
                type="button"
                onClick={() => setShowAllHistory((v) => !v)}
                className="self-start text-[length:var(--v2-fs-control)] font-medium text-[var(--v2-accent)] hover:underline"
              >
                {showAllHistory ? "Mostra meno" : `Mostra tutti i ${filteredHistory.length} eventi`}
              </button>
            ) : null}
          </Section>

          <Section
            title="Persone di contatto"
            subtitle={contacts.length ? String(contacts.length) : undefined}
            actions={
              <Link href={editHref} className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-control)] border border-[hsl(var(--control-border))] px-3 hover:bg-[var(--v2-row-hover)]">
                <Plus className="h-4 w-4" aria-hidden />
                Aggiungi
              </Link>
            }
          >
            {contacts.length === 0 ? (
              <p className="text-muted-foreground">Nessuna persona di contatto.</p>
            ) : (
              <ul className="flex flex-col">
                {contacts.map((c, index) => (
                  <li key={`${c.name}-${index}`} className="flex flex-col gap-0.5 border-b border-[var(--v2-divider)] py-2 last:border-b-0">
                    <span className="font-semibold">{c.name || <MissingValue>Nome non definito</MissingValue>}</span>
                    {c.role ? (
                      <span className="text-[length:var(--v2-fs-secondary)] text-muted-foreground">{c.role}</span>
                    ) : null}
                    {c.phone ? (
                      <a href={telHref(c.phone)} className="hover:underline">
                        {formatPhoneCH(c.phone)}
                      </a>
                    ) : null}
                    {c.email ? (
                      <a href={`mailto:${c.email}`} className="[overflow-wrap:anywhere] hover:underline">
                        {c.email}
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </ListPageV2>
  );
}
