/**
 * Punti D21–D22: tessere delle dashboard v2 con i numeri già calcolati
 * (nessuna formula nuova). Dati ZZTEST in memoria.
 */
import {
  fatturazioneTilesV2,
  flussoOverviewV2,
  formatCHFTile,
  overviewTilesV2,
  produzioneTilesV2,
  venditaTilesV2,
} from "@/lib/ui-v2/dashboard-tiles";

const overview = {
  productionOrders: { total: 23, delayed: 7, delayedChange: 0 },
  openInvoices: { totalValue: 28000, expiredCount: 7, changePercent: 0 },
  overviewKpis: {
    offers: { inviate: { count: 67, value: 1_600_000 }, inTrattativa: { count: 14, value: 1_200_000 }, vinte: { count: 21, value: 497000 } },
    production: { inProduzione: { count: 23, value: 284000 }, posa: { count: 39, value: 692000 } },
    invoices: { daInviare: { count: 24, value: 141000 }, inviate: { count: 11, value: 28000 } },
    avor: { totalValue: 399000, projectCount: 18 },
    links: { offers: "offerte", avor: "avor", production: "produzione", posa: "posa", invoices: "fatture" },
  },
} as never;

describe("formatCHFTile", () => {
  it("compatto come nel mockup", () => {
    expect(formatCHFTile(1_600_000)).toBe("CHF 1,6 mio");
    expect(formatCHFTile(497000)).toBe("CHF 497'000");
    expect(formatCHFTile(null)).toBe("CHF 0");
  });
});

describe("overviewTilesV2", () => {
  it("quattro tessere, colore solo se c'è qualcosa da sistemare", () => {
    const tiles = overviewTilesV2(
      overview,
      "zztest",
      { kanbanStatus: [{ kanbanIdentifier: "posa", kanbanName: "5. Posa", projects: 39, ritardo: 26 }] } as never,
      { offerStatus: { todo: { count: 10, ritardo: 9, oggi: 0, nonScadute: 1, value: 0 } } } as never,
    );
    expect(tiles.map((t) => [t.value, t.label, t.detail, t.tone])).toEqual([
      ["9", "Offerte da elaborare in ritardo", "Su 10 da elaborare", "late"],
      ["7", "Commesse oltre il termine di produzione", "Su 23 in produzione", "late"],
      ["26", "Pose oltre la data di consegna", "Su 39 nel Kanban 5. Posa", "late"],
      ["7", "Fatture scadute", "CHF 28'000 aperte da incassare", "late"],
    ]);
  });

  it("senza i dati di Vendita e Produzione le due tessere non compaiono", () => {
    expect(overviewTilesV2(overview, "zztest").map((t) => t.key)).toEqual(["produzione", "fatture"]);
  });
});

describe("flussoOverviewV2", () => {
  it("gli stessi numeri delle card di oggi", () => {
    const c = flussoOverviewV2(overview, "zztest");
    expect(c.map((x) => x.voci.map((v) => `${v.label} ${v.count} ${v.value}`))).toEqual([
      ["Inviate 67 CHF 1,6 mio", "In trattativa 14 CHF 1,2 mio"],
      ["Offerte vinte 21 CHF 497'000", "In progettazione 18 CHF 399'000"],
      ["In produzione 23 CHF 284'000", "In posa 39 CHF 692'000"],
      ["Da inviare 24 CHF 141'000", "Inviate 11 CHF 28'000"],
    ]);
    expect(c[2].nota).toBe("7 oltre il termine di produzione");
  });
});

describe("venditaTilesV2", () => {
  it("cinque tessere; la quota delle vinte sulle chiuse", () => {
    const tiles = venditaTilesV2(
      {
        offerKanbanIdentifier: "offerte",
        offerStatus: {
          todo: { count: 10, value: 0, ritardo: 9, oggi: 0, nonScadute: 1 },
          inviate: { count: 67, value: 1_600_000 },
          inTrattativa: { count: 14, value: 1_200_000 },
          vinte: { count: 21, value: 497000 },
          perse: { count: 55, value: 1_100_000 },
        },
      } as never,
      "zztest",
    );
    expect(tiles.map((t) => `${t.value} ${t.label}: ${t.detail}`)).toEqual([
      "10 Da elaborare: 9 in ritardo · 0 per oggi · 1 in tempo",
      "67 Inviate: CHF 1,6 mio",
      "14 In trattativa: CHF 1,2 mio",
      "21 Vinte: CHF 497'000 · 28% delle offerte chiuse",
      "55 Perse: CHF 1,1 mio",
    ]);
    expect(tiles[0].href).toBe("/sites/zztest/kanban?name=offerte");
  });
});

describe("produzioneTilesV2 e fatturazioneTilesV2", () => {
  it("una tessera per Kanban; la posa dice «oltre la consegna»", () => {
    const tiles = produzioneTilesV2(
      {
        kanbanStatus: [
          { kanbanId: 1, kanbanName: "1. Arredamento", kanbanIdentifier: "arredamento", projects: 5, elementi: 5, value: 48925, ritardo: 2 },
          { kanbanId: 5, kanbanName: "5. Posa", kanbanIdentifier: "posa", projects: 39, elementi: 400, value: 691975, ritardo: 26 },
        ],
      } as never,
      "zztest",
    );
    expect(tiles.map((t) => `${t.label}: ${t.value} · ${t.detail}`)).toEqual([
      "1. Arredamento: 5 commesse · 5 pezzi · CHF 48'925 · 2 oltre il termine",
      "5. Posa: 39 commesse · 400 pezzi · CHF 691'975 · 26 oltre la consegna",
    ]);
  });

  it("fatture: quattro stati come oggi", () => {
    const tiles = fatturazioneTilesV2(
      {
        invoiceKanbanIdentifier: "fatture",
        invoiceStatus: {
          daEmettere: { count: 25, value: 143000 },
          emesse: { count: 11, value: 28000 },
          scadute: { count: 7, value: 22000 },
          pagate: { count: 138, value: 1_200_000 },
        },
      } as never,
      "zztest",
    );
    expect(tiles.map((t) => `${t.value} ${t.label}: ${t.detail}`)).toEqual([
      "25 Da emettere: CHF 143'000",
      "11 Emesse, da incassare: CHF 28'000",
      "7 Scadute: CHF 22'000",
      "138 Pagate: CHF 1,2 mio",
    ]);
  });
});
