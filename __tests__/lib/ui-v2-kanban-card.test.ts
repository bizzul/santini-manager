import {
  cardAlertV2,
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
  it("ritardo e scadenza vicina", () => {
    expect(cardAlertV2({ timeState: "late", daysDelta: 2 })).toEqual({ text: "in ritardo di 2 giorni", tone: "late" });
    expect(cardAlertV2({ timeState: "critical", daysDelta: 1 })).toEqual({ text: "in ritardo di 1 giorno", tone: "late" });
    expect(cardAlertV2({ timeState: "atRisk", daysDelta: 0 })?.text).toBe("oggi");
    expect(cardAlertV2({ timeState: "atRisk", daysDelta: 3 })).toEqual({ text: "tra 3 giorni", tone: "waiting" });
    expect(cardAlertV2({ timeState: "normal", daysDelta: 9 })).toBeNull();
  });
  it("Kanban fatture: giorni dall'ingresso o dall'invio", () => {
    expect(cardAlertV2({ timeState: "late", daysDelta: 5, invoiceBadge: { hide: false, state: "late", days: 45 } }))
      .toEqual({ text: "da 45 giorni", tone: "late" });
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
});
