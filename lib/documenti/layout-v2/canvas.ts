/**
 * Strumenti di disegno comuni dell'impaginazione v2 (offerta, conferma,
 * fatture): misure A4, colori, testo con a capo, testata e piede.
 * Coordinate in punti, misurate dall'alto della pagina.
 */
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "@pdfme/pdf-lib";
import { companyHeaderLines } from "./model";
import type { LayoutV2Mittente } from "./types";

export const MM = 72 / 25.4;
export const PAGE_W = 210 * MM;
export const PAGE_H = 297 * MM;
export const LEFT = 20 * MM;
export const RIGHT = PAGE_W - 15 * MM;
export const CONTENT_W = RIGHT - LEFT;
export const FLOW_BOTTOM = PAGE_H - 22 * MM;
export const FLOW_TOP_NEXT = 31 * MM;

export const INK = rgb(0x1d / 255, 0x1d / 255, 0x1c / 255);
export const MUTED = rgb(0x5b / 255, 0x61 / 255, 0x68 / 255);
export const BODY = rgb(0x3c / 255, 0x42 / 255, 0x48 / 255);
export const HAIRLINE = rgb(0xd9 / 255, 0xdc / 255, 0xe0 / 255);

export function hexToRgb(hex: string | null | undefined, fallback: RGB): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? "").trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export function tint(color: RGB, amount: number): RGB {
  const mix = (c: number) => c + (1 - c) * amount;
  return rgb(mix(color.red), mix(color.green), mix(color.blue));
}

/** Testo da coordinate "dall'alto": y = PAGE_H - top. */
export const yFromTop = (top: number) => PAGE_H - top;

/** Linea di base di un testo `size` dentro una riga alta `lineHeight`, dall'alto. */
export const baselineFromTop = (top: number, size: number, lineHeight: number) =>
  top + (lineHeight - size) / 2 + size * 0.8;

export type Fonts = { regular: PDFFont; bold: PDFFont };

/**
 * Helvetica standard copre solo WinAnsi: i caratteri che non sa scrivere
 * diventano "?" invece di far fallire il PDF.
 */
function makeSanitizer(fonts: Fonts) {
  const cache = new Map<string, boolean>();
  const ok = (ch: string) => {
    let v = cache.get(ch);
    if (v === undefined) {
      try {
        fonts.regular.encodeText(ch);
        fonts.bold.encodeText(ch);
        v = true;
      } catch {
        v = false;
      }
      cache.set(ch, v);
    }
    return v;
  };
  return (text: string) =>
    Array.from(text.replace(/\t/g, " ").replace(/\r/g, ""))
      .map((ch) => (ch === "\n" || ok(ch) ? ch : "?"))
      .join("");
}

export function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) {
        line = candidate;
      } else {
        out.push(line);
        line = word;
      }
      // Parola più larga della colonna: si spezza a caratteri.
      while (font.widthOfTextAtSize(line, size) > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > maxWidth) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    out.push(line);
  }
  return out;
}

/**
 * Testo su una riga sola dentro `maxWidth`: corpo ridotto fino a `minSize`,
 * poi troncato con «…». Mai a capo.
 */
export function fitOneLine(
  text: string,
  font: PDFFont,
  size: number,
  minSize: number,
  maxWidth: number,
): { text: string; size: number } {
  for (let s = size; s >= minSize - 1e-9; s = Math.round((s - 0.25) * 100) / 100) {
    if (font.widthOfTextAtSize(text, s) <= maxWidth) return { text, size: s };
  }
  let cut = text.length;
  while (cut > 1 && font.widthOfTextAtSize(`${text.slice(0, cut)}…`, minSize) > maxWidth) cut--;
  return { text: `${text.slice(0, cut)}…`, size: minSize };
}

export type InfoRow = { label: string; value: string; strong?: boolean };

export type Canvas = Awaited<ReturnType<typeof createCanvas>>;

export async function createCanvas(
  pdf: PDFDocument,
  options: { logoPng?: Uint8Array | null; accentColor?: string | null },
) {
  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
  const s = makeSanitizer(fonts);
  let logo: PDFImage | null = null;
  if (options.logoPng && options.logoPng.length) {
    try {
      logo = await pdf.embedPng(options.logoPng);
    } catch {
      logo = null;
    }
  }
  const accent = hexToRgb(options.accentColor, INK);

  const text = (
    page: PDFPage,
    value: string,
    x: number,
    baselineTop: number,
    size: number,
    opts: { bold?: boolean; color?: RGB; align?: "left" | "right" | "center"; width?: number } = {},
  ) => {
    const str = s(value);
    if (!str) return;
    const font = opts.bold ? fonts.bold : fonts.regular;
    const w = font.widthOfTextAtSize(str, size);
    let drawX = x;
    if (opts.align === "right") drawX = x + (opts.width ?? 0) - w;
    if (opts.align === "center") drawX = x + ((opts.width ?? 0) - w) / 2;
    page.drawText(str, { x: drawX, y: yFromTop(baselineTop), size, font, color: opts.color ?? INK });
  };

  const hline = (page: PDFPage, top: number, thickness: number, color: RGB, x1 = LEFT, x2 = RIGHT) => {
    page.drawLine({
      start: { x: x1, y: yFromTop(top) },
      end: { x: x2, y: yFromTop(top) },
      thickness,
      color,
    });
  };

  /** Testo già ripulito e diviso in righe. */
  const lines = (value: string, bold: boolean, size: number, maxWidth: number) =>
    wrap(s(value), bold ? fonts.bold : fonts.regular, size, maxWidth);

  /** Misure della testata di pagina 1: dove comincia il flusso. */
  const layoutFirstHeader = (infoRows: InfoRow[], recipientLines: string[]) => {
    const infoLabelW = 33 * MM;
    const infoValueW = 88 * MM - infoLabelW - 3 * MM;
    const info = infoRows.map((r) => ({ ...r, lines: lines(r.value, Boolean(r.strong), 8.3, infoValueW) }));
    const infoBottom = info.reduce((top, r) => top + r.lines.length * 8.3 * 1.38 + 1.1 * MM, 44 * MM);
    const recipient = recipientLines.flatMap((l) => lines(l, false, 10, 77 * MM));
    const recipientBottom = 44 * MM + recipient.length * 10 * 1.4;
    return {
      info,
      infoLabelW,
      recipient,
      flowTop: Math.max(86 * MM, infoBottom + 6 * MM, recipientBottom + 6 * MM),
    };
  };

  const drawFirstHeader = (
    page: PDFPage,
    mittente: LayoutV2Mittente,
    layout: ReturnType<typeof layoutFirstHeader>,
  ) => {
    if (logo) {
      const h = 17 * MM;
      const w = Math.min((logo.width / logo.height) * h, 80 * MM);
      page.drawImage(logo, { x: LEFT, y: yFromTop(11 * MM + h), width: w, height: (w / logo.width) * logo.height });
    }
    let top = 12 * MM;
    for (const line of companyHeaderLines(mittente)) {
      text(page, line.text, LEFT, baselineFromTop(top, 7.5, 7.5 * 1.45), 7.5, {
        bold: line.bold,
        color: line.bold ? INK : MUTED,
        align: "right",
        width: CONTENT_W,
      });
      top += 7.5 * 1.45;
    }
    hline(page, 33 * MM, 0.4, HAIRLINE);

    let infoTop = 44 * MM;
    const lh = 8.3 * 1.38;
    for (const r of layout.info) {
      text(page, r.label, LEFT, baselineFromTop(infoTop, 8.3, lh), 8.3, { color: MUTED });
      r.lines.forEach((line, i) => {
        text(page, line, LEFT + layout.infoLabelW + 3 * MM, baselineFromTop(infoTop + i * lh, 8.3, lh), 8.3, {
          bold: r.strong,
        });
      });
      infoTop += r.lines.length * lh + 1.1 * MM;
    }

    let recTop = 44 * MM;
    for (const line of layout.recipient) {
      text(page, line, 118 * MM, baselineFromTop(recTop, 10, 10 * 1.4), 10);
      recTop += 10 * 1.4;
    }
  };

  const drawNextHeader = (page: PDFPage, running: string) => {
    if (logo) {
      const h = 10 * MM;
      const w = Math.min((logo.width / logo.height) * h, 60 * MM);
      page.drawImage(logo, { x: LEFT, y: yFromTop(10 * MM + h), width: w, height: (w / logo.width) * logo.height });
    }
    text(page, running, LEFT, baselineFromTop(12.5 * MM, 8, 8 * 1.38), 8, {
      color: MUTED,
      align: "right",
      width: CONTENT_W,
    });
    hline(page, 23 * MM, 0.5, HAIRLINE);
  };

  /** Piede: `bottom` = distanza dal fondo pagina della linea di base del testo. */
  const drawFooter = (
    page: PDFPage,
    f: { left: string; middle: string; right: string; sito: string },
  ) => {
    const lineTop = PAGE_H - 9 * MM - 2 * MM - 6.8 * 1.38;
    hline(page, lineTop, 0.4, HAIRLINE);
    const base = baselineFromTop(lineTop + 2 * MM, 6.8, 6.8 * 1.38);
    text(page, f.left, LEFT, base, 6.8, { color: MUTED });
    text(page, f.middle, LEFT, base, 6.8, { color: MUTED, align: "center", width: CONTENT_W });
    text(page, f.right, LEFT, base, 6.8, { color: MUTED, align: "right", width: CONTENT_W });
    if (f.sito) {
      text(page, f.sito, LEFT, PAGE_H - 4.5 * MM - 7.5 * 0.25, 7.5, { bold: true, align: "center", width: CONTENT_W });
    }
  };

  /** Titolo del documento (solo tipo e numero), su una riga. */
  const TITLE_H = 17 * 1.2;
  const drawTitle = (page: PDFPage, top: number, title: string) => {
    text(page, title, LEFT, baselineFromTop(top, 17, TITLE_H), 17, { bold: true });
  };

  return {
    pdf,
    fonts,
    s,
    logo,
    accent,
    text,
    hline,
    lines,
    layoutFirstHeader,
    drawFirstHeader,
    drawNextHeader,
    drawFooter,
    TITLE_H,
    drawTitle,
  };
}
