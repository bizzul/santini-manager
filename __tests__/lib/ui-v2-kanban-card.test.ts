import {
  cardAlertV2,
  cardBorderV2,
  cardDateV2,
  cardRicontattoV2,
  cardInitialsV2,
  cardPeopleV2,
  cardValueV2,
  columnSummaryV2,
  showProgressBarV2,
} from "@/lib/ui-v2/kanban-card";

describe("kanban card v2", () => {
  it("un solo avviso: bozza prima di tutto", () => {
    expect(cardAlertV2({ isDraft: true, timeState: "late", daysDelta: 3 })).toEqual({ text: "Bozza", tone: "neutral" });
  });
  it("niente ritardo nelle colonne won e lost", () => {
    expect(cardAlertV2({ columnType: "lost", timeState: "critical", daysDelta: 40 })).toBeNull();
    expect(cardAlertV2({ columnType: "won", timeState: "late", daysDelta: 2 })).toBeNull();
  });
  it("badge corto: ritardo «14 g», oggi ambra, in tempo nessun badge", () => {
    expect(cardAlertV2({ timeState: "late", daysDelta: 14 })).toEqual({
      text: "14 g",
      tone: "late",
      label: "In ritardo di 14 giorni",
    });
    expect(cardAlertV2({ timeState: "critical", daysDelta: 1 })).toEqual({
      text: "1 g",
      tone: "late",
      label: "In ritardo di 1 giorno",
    });
    expect(cardAlertV2({ timeState: "atRisk", daysDelta: 0 })).toMatchObject({ text: "oggi", tone: "waiting" });
    expect(cardAlertV2({ timeState: "atRisk", daysDelta: 3 })).toBeNull();
    expect(cardAlertV2({ timeState: "normal", daysDelta: 9 })).toBeNull();
  });
  it("Kanban fatture: giorni dall'ingresso o dall'invio, corti", () => {
    expect(cardAlertV2({ timeState: "late", daysDelta: 5, invoiceBadge: { hide: false, state: "late", days: 45 } }))
      .toEqual({ text: "45 g", tone: "late", label: "Da 45 giorni" });
    expect(cardAlertV2({ timeState: "normal", daysDelta: 0, invoiceBadge: { hide: true, state: "neutral", days: 0 } })).toBeNull();
  });
  it("valore intero in franchi e riga di colonna", () => {
    expect(cardValueV2(14110.4)).toBe("CHF 14'110");
    expect(cardValueV2(0)).toBeNull();
    expect(cardValueV2(null)).toBeNull();
    expect(columnSummaryV2(67, true, 1578029)).toBe("67 offerte · CHF 1'578'029");
    expect(columnSummaryV2(1, false, 0)).toBe("1 progetto");
  });
  it("barra solo se attiva e non in colonna chiusa", () => {
    expect(showProgressBarV2(true, "normal")).toBe(true);
    expect(showProgressBarV2(true, "won")).toBe(false);
    expect(showProgressBarV2(false, "production")).toBe(false);
  });

  it("collaboratori: al massimo 3 pastiglie più +N", () => {
    expect(cardPeopleV2(["a", "b"])).toEqual({ shown: ["a", "b"], hidden: [], moreLabel: null });
    expect(cardPeopleV2(["a", "b", "c"]).moreLabel).toBeNull();
    expect(cardPeopleV2(["a", "b", "c", "d"])).toEqual({ shown: ["a", "b", "c"], hidden: ["d"], moreLabel: "+1" });
    expect(cardPeopleV2(["a", "b", "c", "d", "e", "f"]).moreLabel).toBe("+3");
  });

  it("iniziali: due lettere, dal nome se mancano", () => {
    expect(cardInitialsV2("mf")).toBe("MF");
    expect(cardInitialsV2("MDR")).toBe("MD");
    expect(cardInitialsV2(null, "Mario Rossi - 3h")).toBe("MR");
    expect(cardInitialsV2("", "Élodie")).toBe("É");
    expect(cardInitialsV2(undefined, "")).toBe("?");
  });

  it("data della testata gg.mm, settimana nel tooltip", () => {
    expect(cardDateV2(new Date(2026, 11, 18))).toEqual({ text: "18.12", title: "Settimana 51 · 18.12.2026" });
    expect(cardDateV2(new Date(2026, 0, 1))?.title).toBe("Settimana 1 · 01.01.2026");
    expect(cardDateV2(null)).toBeNull();
    expect(cardDateV2("non una data")).toBeNull();
  });

  it("bordo: categoria del prodotto; Fatturazione e produzione senza categorie restano come oggi", () => {
    expect(cardBorderV2({ invoicing: false, showCategoryColors: true, isOfferKanban: false, categoryColor: "#deec18" })).toBe("#deec18");
    expect(cardBorderV2({ invoicing: false, showCategoryColors: false, isOfferKanban: true, categoryColor: "#22c55e" })).toBe("#22c55e");
    expect(cardBorderV2({ invoicing: false, showCategoryColors: false, isOfferKanban: true })).toBe("#64748b");
    expect(cardBorderV2({ invoicing: true, showCategoryColors: true, isOfferKanban: false, categoryColor: "#deec18" })).toBeNull();
    expect(cardBorderV2({ invoicing: false, showCategoryColors: false, isOfferKanban: false, categoryColor: "#deec18" })).toBeNull();
  });

  it("Trattativa: ricontatto con badge scaduto, oggi o futuro", () => {
    const now = new Date(2026, 11, 11, 15, 30);
    const base = { giorniDopoContatto: 14, giorniDopoInvio: 7 };
    expect(cardRicontattoV2({ ...base, ultimoContatto: { followUpUntil: "2026-11-20" } }, now)).toEqual({
      text: "Ricontatto 20.11",
      alert: { text: "21 g", tone: "late", label: "Ricontatto scaduto da 21 giorni" },
    });
    expect(cardRicontattoV2({ ...base, ultimoContatto: { contactDate: "2026-12-04" } }, now)).toEqual({
      text: "Ricontatto 18.12",
      alert: { text: "tra 7 g", tone: "neutral", label: "Ricontatto tra 7 giorni" },
    });
    expect(cardRicontattoV2({ ...base, sentDate: "2026-12-04" }, now)?.alert).toMatchObject({ text: "oggi", tone: "waiting" });
    expect(cardRicontattoV2({ ...base }, now)).toBeNull();
  });
});
