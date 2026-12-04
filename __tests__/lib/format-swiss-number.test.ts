import { formatSwissAmount } from "@/lib/format-swiss-number";

describe("formatSwissAmount", () => {
  it.each([
    [11999.1, "11'999.10"],
    [1525180.456, "1'525'180.46"],
    [0, "0.00"],
    [-2500, "-2'500.00"],
    ["999.5", "999.50"],
    [null, "0.00"],
  ])("%p -> %p", (input, expected) => {
    expect(formatSwissAmount(input as never)).toBe(expected);
  });
});
