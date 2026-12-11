import {
  activeFilterLabel,
  countBy,
  matchesSearch,
  normalizeSearchText,
  pageRangeLabel,
  resultsLabel,
} from "@/components/table/v2/list-utils";

describe("list-utils v2", () => {
  it("pageRangeLabel", () => {
    expect(pageRangeLabel(0, 25, 38)).toBe("1–25 di 38");
    expect(pageRangeLabel(1, 25, 38)).toBe("26–38 di 38");
    expect(pageRangeLabel(0, 25, 0)).toBe("0 di 0");
    expect(pageRangeLabel(0, 25, 3)).toBe("1–3 di 3");
  });

  it("resultsLabel", () => {
    expect(resultsLabel(1)).toBe("1 risultato");
    expect(resultsLabel(38)).toBe("38 risultati");
    expect(resultsLabel(0)).toBe("0 risultati");
  });

  it("activeFilterLabel", () => {
    expect(activeFilterLabel("Categoria", [])).toBe("Categoria");
    expect(activeFilterLabel("Categoria", ["Porte"])).toBe("Categoria: Porte");
    expect(activeFilterLabel("Categoria", ["Porte", "Finestre", "Scale"])).toBe("Categoria: Porte +2");
  });

  it("normalizeSearchText toglie accenti e maiuscole", () => {
    expect(normalizeSearchText("  Città   Già ")).toBe("citta gia");
    expect(normalizeSearchText(null)).toBe("");
  });

  it("matchesSearch richiede tutte le parole, in qualsiasi ordine", () => {
    const row = "26-412 Bernasconi Luca Casa a Gudo 6515";
    expect(matchesSearch(row, "gudo bern")).toBe(true);
    expect(matchesSearch(row, "gudo lugano")).toBe(false);
    expect(matchesSearch(row, "")).toBe(true);
    expect(matchesSearch("Città di Lugano", "citta")).toBe(true);
  });

  it("countBy salta i valori mancanti", () => {
    expect(countBy([{ t: "a" }, { t: "b" }, { t: "a" }, { t: null }], (r) => r.t)).toEqual({ a: 2, b: 1 });
  });
});
