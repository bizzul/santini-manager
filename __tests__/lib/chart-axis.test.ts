import { zeroSafeAxisMax } from "@/lib/chart-axis";

describe("zeroSafeAxisMax", () => {
  it("fissa il massimo a 1 se tutti i valori sono zero o vuoti", () => {
    expect(zeroSafeAxisMax([0, 0, 0])).toBe(1);
    expect(zeroSafeAxisMax([])).toBe(1);
    expect(zeroSafeAxisMax([null, undefined, 0])).toBe(1);
  });
  it("lascia la scala automatica se c'è almeno un valore positivo", () => {
    expect(zeroSafeAxisMax([0, 3, 0])).toBeUndefined();
  });
});
