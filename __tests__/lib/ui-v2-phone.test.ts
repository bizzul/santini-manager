/** Punto C20: numeri svizzeri formattati in lettura, valore salvato intatto. */
import { formatPhoneCH, telHref } from "@/lib/ui-v2/phone";

describe("formatPhoneCH", () => {
  it.each([
    ["0788883920", "+41 78 888 39 20"],
    ["078 888 39 20", "+41 78 888 39 20"],
    ["+41788883920", "+41 78 888 39 20"],
    ["+41 (0)78 888 39 20", "+41 78 888 39 20"],
    ["0041 78 888 39 20", "+41 78 888 39 20"],
    ["091 751 22 33", "+41 91 751 22 33"],
    ["+39 333 123 4567", "+39 333 123 4567"],
    ["interno 12", "interno 12"],
    ["", ""],
  ])("%s -> %s", (raw, atteso) => {
    expect(formatPhoneCH(raw)).toBe(atteso);
  });

  it("link tel: senza spazi", () => {
    expect(telHref("078 888 39 20")).toBe("tel:+41788883920");
    expect(telHref("+39 333 123 4567")).toBe("tel:+393331234567");
  });
});
