/**
 * Tessere in testa alle dashboard v2 (mockup 12–15): numero, etichetta, riga
 * di dettaglio, link. Solo numeri già calcolati dalle funzioni di oggi
 * (fetchDashboardData, fetchVenditaDashboardData, fetchProduzioneDashboardData,
 * fetchFatturazioneDashboardData): nessuna formula nuova o cambiata.
 */
import { formatAmount } from "@/lib/ui-v2/format";
import type {
  DashboardStats,
  FatturazioneDashboardStats,
  ProduzioneDashboardStats,
  VenditaDashboardStats,
} from "@/lib/server-data";

/** Colore solo sul numero (mai sullo sfondo della tessera). */
export type TileTone = "neutral" | "late" | "waiting" | "ok";

export type DashboardTile = {
  key: string;
  value: string;
  label: string;
  detail?: string;
  href?: string | null;
  linkLabel?: string;
  tone?: TileTone;
};

/** `1'600'000` -> `CHF 1,6 mio`; `497'000` -> `CHF 497'000`. */
export function formatCHFTile(raw: number | null | undefined): string {
  const n = Number.isFinite(Number(raw)) ? Number(raw) : 0;
  if (Math.abs(n) >= 1_000_000) {
    return `CHF ${(n / 1_000_000).toFixed(1).replace(".", ",")} mio`;
  }
  return `CHF ${formatAmount(n, { decimals: 0 }) ?? "0"}`;
}

const kanbanHref = (domain: string, identifier: string | null | undefined) =>
  identifier ? `/sites/${domain}/kanban?name=${encodeURIComponent(identifier)}` : null;

const plural = (n: number, uno: string, piu: string) => `${n} ${n === 1 ? uno : piu}`;

/** Overview, «Da sistemare». */
export function overviewTilesV2(
  data: DashboardStats,
  domain: string,
  produzione?: Pick<ProduzioneDashboardStats, "kanbanStatus"> | null,
  vendita?: Pick<VenditaDashboardStats, "offerStatus"> | null,
): DashboardTile[] {
  const links = data.overviewKpis.links;
  const tiles: DashboardTile[] = [];

  // «Offerte da ricontattare» chiede un calcolo nuovo (ricontatti scaduti):
  // finché non c'è, la tessera mostra le offerte da elaborare in ritardo,
  // già calcolate per la dashboard Vendita.
  if (vendita) {
    const todo = vendita.offerStatus.todo;
    tiles.push({
      key: "offerte",
      value: String(todo.ritardo),
      label: "Offerte da elaborare in ritardo",
      detail: `Su ${todo.count} da elaborare`,
      href: `/sites/${domain}/dashboard/vendita`,
      linkLabel: "Apri in Vendita",
      tone: todo.ritardo > 0 ? "late" : "neutral",
    });
  }

  const prod = data.productionOrders;
  tiles.push({
    key: "produzione",
    value: String(prod.delayed),
    label: "Commesse oltre il termine di produzione",
    detail: `Su ${prod.total} in produzione`,
    href: `/sites/${domain}/dashboard/produzione`,
    linkLabel: "Apri in Produzione",
    tone: prod.delayed > 0 ? "late" : "neutral",
  });

  const posa = produzione?.kanbanStatus.find((k) => links.posa && k.kanbanIdentifier === links.posa);
  if (posa) {
    tiles.push({
      key: "posa",
      value: String(posa.ritardo),
      label: "Pose oltre la data di consegna",
      detail: `Su ${posa.projects} nel Kanban ${posa.kanbanName}`,
      href: `/sites/${domain}/dashboard/produzione`,
      linkLabel: "Apri in Produzione",
      tone: posa.ritardo > 0 ? "late" : "neutral",
    });
  }

  const inv = data.openInvoices;
  tiles.push({
    key: "fatture",
    value: String(inv.expiredCount),
    label: "Fatture scadute",
    detail: `${formatCHFTile(inv.totalValue)} aperte da incassare`,
    href: `/sites/${domain}/dashboard/fatturazione`,
    linkLabel: "Apri in Fatturazione",
    tone: inv.expiredCount > 0 ? "late" : "neutral",
  });
  return tiles;
}

/** Vendita: da elaborare, inviate, in trattativa, vinte, perse. */
export function venditaTilesV2(data: VenditaDashboardStats, domain: string): DashboardTile[] {
  const s = data.offerStatus;
  const href = kanbanHref(domain, data.offerKanbanIdentifier);
  const chiuse = s.vinte.count + s.perse.count;
  const quota = chiuse > 0 ? Math.round((s.vinte.count / chiuse) * 100) : null;
  return [
    {
      key: "todo",
      value: String(s.todo.count),
      label: "Da elaborare",
      detail: `${s.todo.ritardo} in ritardo · ${s.todo.oggi} per oggi · ${s.todo.nonScadute} in tempo`,
      href,
      linkLabel: "Apri il Kanban Offerte",
      tone: s.todo.ritardo > 0 ? "late" : "neutral",
    },
    { key: "inviate", value: String(s.inviate.count), label: "Inviate", detail: formatCHFTile(s.inviate.value), href, linkLabel: "Apri il Kanban Offerte" },
    {
      key: "trattativa",
      value: String(s.inTrattativa.count),
      label: "In trattativa",
      detail: formatCHFTile(s.inTrattativa.value),
      href,
      linkLabel: "Apri il Kanban Offerte",
    },
    {
      key: "vinte",
      value: String(s.vinte.count),
      label: "Vinte",
      detail: [formatCHFTile(s.vinte.value), quota != null ? `${quota}% delle offerte chiuse` : null].filter(Boolean).join(" · "),
      href,
      linkLabel: "Apri il Kanban Offerte",
      tone: "ok",
    },
    { key: "perse", value: String(s.perse.count), label: "Perse", detail: formatCHFTile(s.perse.value), href, linkLabel: "Apri il Kanban Offerte" },
  ];
}

/** Produzione: una tessera per Kanban di produzione e posa. */
export function produzioneTilesV2(data: ProduzioneDashboardStats, domain: string): DashboardTile[] {
  return data.kanbanStatus.map((k) => {
    const posa = /posa/i.test(k.kanbanName) || /posa/i.test(k.kanbanIdentifier);
    return {
      key: String(k.kanbanId),
      value: plural(k.projects, "commessa", "commesse"),
      label: k.kanbanName,
      detail: `${k.elementi} pezzi · ${formatCHFTile(k.value)} · ${k.ritardo} oltre ${posa ? "la consegna" : "il termine"}`,
      href: kanbanHref(domain, k.kanbanIdentifier),
      linkLabel: `Apri ${k.kanbanName}`,
      tone: k.ritardo > 0 ? "late" : "neutral",
    };
  });
}

/** Fatturazione: da emettere, emesse da incassare, scadute, pagate. */
export function fatturazioneTilesV2(data: FatturazioneDashboardStats, domain: string): DashboardTile[] {
  const s = data.invoiceStatus;
  const href = kanbanHref(domain, data.invoiceKanbanIdentifier);
  return [
    { key: "emettere", value: String(s.daEmettere.count), label: "Da emettere", detail: formatCHFTile(s.daEmettere.value), href, linkLabel: "Apri il Kanban Fatture" },
    {
      key: "emesse",
      value: String(s.emesse.count),
      label: "Emesse, da incassare",
      detail: formatCHFTile(s.emesse.value),
      href,
      linkLabel: "Apri il Kanban Fatture",
      tone: "waiting",
    },
    {
      key: "scadute",
      value: String(s.scadute.count),
      label: "Scadute",
      detail: formatCHFTile(s.scadute.value),
      href,
      linkLabel: "Apri il Kanban Fatture",
      tone: s.scadute.count > 0 ? "late" : "neutral",
    },
    { key: "pagate", value: String(s.pagate.count), label: "Pagate", detail: formatCHFTile(s.pagate.value), href, linkLabel: "Apri il Kanban Fatture", tone: "ok" },
  ];
}

/** Overview, «Flusso»: gli stessi numeri delle quattro card di oggi (KPICards). */
export type FlussoColonna = {
  key: string;
  titolo: string;
  voci: Array<{ label: string; count: number; value: string; href: string | null }>;
  nota?: string;
};

export function flussoOverviewV2(data: DashboardStats, domain: string, avorLabel = "AVOR"): FlussoColonna[] {
  const { offers, production, invoices, avor, links } = data.overviewKpis;
  const h = (id: string | null) => kanbanHref(domain, id);
  const ritardo = data.productionOrders.delayed;
  return [
    {
      key: "offerte",
      titolo: "Offerte",
      voci: [
        { label: "Inviate", count: offers.inviate.count, value: formatCHFTile(offers.inviate.value), href: h(links.offers) },
        { label: "In trattativa", count: offers.inTrattativa.count, value: formatCHFTile(offers.inTrattativa.value), href: h(links.offers) },
      ],
    },
    {
      key: "avor",
      titolo: avorLabel,
      voci: [
        { label: "Offerte vinte", count: offers.vinte.count, value: formatCHFTile(offers.vinte.value), href: h(links.offers) },
        { label: "In progettazione", count: avor.projectCount, value: formatCHFTile(avor.totalValue), href: h(links.avor) },
      ],
    },
    {
      key: "produzione",
      titolo: "Produzione",
      voci: [
        { label: "In produzione", count: production.inProduzione.count, value: formatCHFTile(production.inProduzione.value), href: h(links.production) },
        { label: "In posa", count: production.posa.count, value: formatCHFTile(production.posa.value), href: h(links.posa) },
      ],
      nota: ritardo > 0 ? `${ritardo} oltre il termine di produzione` : undefined,
    },
    {
      key: "fatture",
      titolo: "Fatture",
      voci: [
        { label: "Da inviare", count: invoices.daInviare.count, value: formatCHFTile(invoices.daInviare.value), href: h(links.invoices) },
        { label: "Inviate", count: invoices.inviate.count, value: formatCHFTile(invoices.inviate.value), href: h(links.invoices) },
      ],
      nota: data.openInvoices.expiredCount > 0 ? `${data.openInvoices.expiredCount} scadute` : undefined,
    },
  ];
}
