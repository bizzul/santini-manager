import {
  compareByValue,
  getCardValue,
  parseKanbanSortMode,
  type KanbanValueSortMode,
} from "@/lib/kanban-sort";

type TestCard = { id: number; sellPrice?: unknown };

const sortIds = (cards: TestCard[], mode: KanbanValueSortMode) =>
  [...cards]
    .sort((a, b) => compareByValue(a, b, mode) || a.id - b.id)
    .map((card) => card.id);

describe("lib/kanban-sort", () => {
  describe("parseKanbanSortMode", () => {
    it("accetta le modalità valide", () => {
      expect(parseKanbanSortMode("default")).toBe("default");
      expect(parseKanbanSortMode("value_desc")).toBe("value_desc");
      expect(parseKanbanSortMode("value_asc")).toBe("value_asc");
    });

    it("torna a default per valori mancanti o non validi", () => {
      expect(parseKanbanSortMode(null)).toBe("default");
      expect(parseKanbanSortMode(undefined)).toBe("default");
      expect(parseKanbanSortMode("")).toBe("default");
      expect(parseKanbanSortMode("VALUE_DESC")).toBe("default");
      expect(parseKanbanSortMode("prezzo")).toBe("default");
    });
  });

  describe("getCardValue", () => {
    it("ritorna il valore positivo", () => {
      expect(getCardValue({ sellPrice: 12500 })).toBe(12500);
      expect(getCardValue({ sellPrice: 0.5 })).toBe(0.5);
      expect(getCardValue({ sellPrice: "8300.40" })).toBe(8300.4);
    });

    it("tratta null, 0, negativi e non numerici come senza valore", () => {
      expect(getCardValue({ sellPrice: null })).toBeNull();
      expect(getCardValue({})).toBeNull();
      expect(getCardValue(null)).toBeNull();
      expect(getCardValue({ sellPrice: 0 })).toBeNull();
      expect(getCardValue({ sellPrice: -100 })).toBeNull();
      expect(getCardValue({ sellPrice: Number.NaN })).toBeNull();
      expect(getCardValue({ sellPrice: Number.POSITIVE_INFINITY })).toBeNull();
      expect(getCardValue({ sellPrice: "abc" })).toBeNull();
      expect(getCardValue({ sellPrice: "" })).toBeNull();
    });
  });

  describe("compareByValue", () => {
    const cards: TestCard[] = [
      { id: 1, sellPrice: 5000 },
      { id: 2, sellPrice: null },
      { id: 3, sellPrice: 20000 },
      { id: 4, sellPrice: 0 },
      { id: 5, sellPrice: 750 },
      { id: 6, sellPrice: 20000 },
    ];

    it("decrescente: più alto in cima, senza valore in fondo", () => {
      expect(sortIds(cards, "value_desc")).toEqual([3, 6, 1, 5, 2, 4]);
    });

    it("crescente: più basso in cima, senza valore sempre in fondo", () => {
      expect(sortIds(cards, "value_asc")).toEqual([5, 1, 3, 6, 2, 4]);
    });

    it("ritorna 0 a parità di valore e tra card senza valore", () => {
      expect(compareByValue({ sellPrice: 100 }, { sellPrice: 100 }, "value_desc")).toBe(0);
      expect(compareByValue({ sellPrice: null }, { sellPrice: 0 }, "value_asc")).toBe(0);
    });

    it("il tie-breaker del chiamante rende l'ordine deterministico", () => {
      const reversed = [...cards].reverse();
      expect(sortIds(reversed, "value_desc")).toEqual(sortIds(cards, "value_desc"));
      expect(sortIds(reversed, "value_asc")).toEqual(sortIds(cards, "value_asc"));
    });
  });
});
