import {
  daysBetween,
  describeDueDate,
  formatAmount,
  formatCHFv2,
  formatDateCH,
  formatDateOr,
  pluralize,
} from "@/lib/ui-v2/format";

describe("formatAmount / formatCHFv2", () => {
  it("usa l'apostrofo e due decimali", () => {
    expect(formatCHFv2(18450)).toBe("CHF 18'450.00");
    expect(formatCHFv2("1525180.456")).toBe("CHF 1'525'180.46");
    expect(formatAmount(8450)).toBe("8'450.00");
  });

  it("senza decimali arrotonda al franco", () => {
    expect(formatCHFv2(257327.4, { decimals: 0 })).toBe("CHF 257'327");
    expect(formatAmount(999.5, { decimals: 0 })).toBe("1'000");
  });

  it("valore mancante: testo in chiaro, non un trattino", () => {
    expect(formatAmount(null)).toBeNull();
    expect(formatAmount("")).toBeNull();
    expect(formatCHFv2(undefined)).toBe("Non definito");
    expect(formatCHFv2(null, { fallback: "Non definita" })).toBe("Non definita");
  });

  it("lo zero è un valore, non un dato mancante", () => {
    expect(formatCHFv2(0)).toBe("CHF 0.00");
  });
});

describe("formatDateCH", () => {
  it("formatta gg.mm.aaaa", () => {
    expect(formatDateCH("2026-12-18")).toBe("18.12.2026");
    expect(formatDateCH("2026-03-05T00:00:00")).toBe("05.03.2026");
  });

  it("restituisce null o il testo in chiaro se manca", () => {
    expect(formatDateCH(null)).toBeNull();
    expect(formatDateCH("non-una-data")).toBeNull();
    expect(formatDateOr(undefined)).toBe("Non definita");
    expect(formatDateOr(null, "Mai")).toBe("Mai");
  });
});

describe("daysBetween / describeDueDate", () => {
  it("conta i giorni di calendario", () => {
    expect(daysBetween("2026-12-11", "2026-12-18")).toBe(7);
    expect(daysBetween("2026-12-11", "2026-12-09")).toBe(-2);
    expect(daysBetween(null, "2026-12-09")).toBeNull();
  });

  it("descrive la scadenza", () => {
    const today = "2026-12-11";
    expect(describeDueDate("2026-12-18", today)).toEqual({ text: "tra 7 giorni", overdue: false });
    expect(describeDueDate("2026-12-12", today)).toEqual({ text: "domani", overdue: false });
    expect(describeDueDate("2026-12-11", today)).toEqual({ text: "oggi", overdue: false });
    expect(describeDueDate("2026-12-10", today)).toEqual({ text: "in ritardo di 1 giorno", overdue: true });
    expect(describeDueDate("2026-12-09", today)).toEqual({ text: "in ritardo di 2 giorni", overdue: true });
    expect(describeDueDate(null, today)).toBeNull();
  });
});

describe("pluralize", () => {
  it("sceglie singolare o plurale", () => {
    expect(pluralize(1, "attivo", "attivi")).toBe("1 attivo");
    expect(pluralize(0, "attivo", "attivi")).toBe("0 attivi");
    expect(pluralize(4, "attivo", "attivi")).toBe("4 attivi");
  });
});
