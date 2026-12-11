/**
 * Renderer PDF v2 (offerta e conferma d'ordine), su `@pdfme/pdf-lib`.
 * Misure dai mockup 16–19 (A4, margini 20 mm a sinistra e 15 mm a destra).
 * Cosa si stampa lo decidono le funzioni pure di `model.ts`; la divisione in
 * pagine `paginate.ts`. Qui solo misure e disegno.
 *
 * Non usa la carta intestata pdfme dello spazio: dal template prende solo
 * logo, mittente e banca (decisione dell'11.12.2026).
 */
import { PDFDocument, type PDFPage, type RGB } from "@pdfme/pdf-lib";
import {
  conditionsBlock,
  documentInfoRows,
  footerParts,
  groupRigheByCapitolo,
  layoutV2Filename,
  money,
  openingText,
  recipientLines,
  runningHeader,
  signatureTexts,
  titleParts,
  type Capitolo,
} from "./model";
import { paginateFlow, type FlowBlock } from "./paginate";
import type { LayoutV2Input, LayoutV2Riga } from "./types";
import {
  BODY,
  CONTENT_W,
  FLOW_BOTTOM,
  FLOW_TOP_NEXT,
  HAIRLINE,
  INK,
  LEFT,
  MM,
  MUTED,
  PAGE_H,
  PAGE_W,
  RIGHT,
  baselineFromTop,
  createCanvas,
  tint,
  wrap,
  yFromTop,
} from "./canvas";

/** Colonne: Pos. · Art. · Descrizione · Q · U · Prezzo · Sc. % · Importo. */
const COL_GAP = 2.2 * MM;
const FIXED = { pos: 7, art: 21, q: 8, u: 9, prezzo: 16, sc: 8, importo: 18 };
const DESC_W =
  CONTENT_W -
  (FIXED.pos + FIXED.art + FIXED.q + FIXED.u + FIXED.prezzo + FIXED.sc + FIXED.importo) * MM -
  7 * COL_GAP;

function columns() {
  let x = LEFT;
  const take = (w: number) => {
    const col = { x, w };
    x += w + COL_GAP;
    return col;
  };
  return {
    pos: take(FIXED.pos * MM),
    art: take(FIXED.art * MM),
    desc: take(DESC_W),
    q: take(FIXED.q * MM),
    u: take(FIXED.u * MM),
    prezzo: take(FIXED.prezzo * MM),
    sc: take(FIXED.sc * MM),
    importo: take(FIXED.importo * MM),
  };
}
const COLS = columns();

type RowLayout = {
  riga: LayoutV2Riga & { pos: number };
  artLines: string[];
  shortLines: string[];
  longLines: string[];
  misureLines: string[];
  datiLines: string[];
  height: number;
};

const ROW = {
  padTop: 1.8 * MM,
  padBottom: 2 * MM,
  gap: 0.8 * MM,
  mainSize: 9,
  mainLh: 9 * 1.38,
  smallSize: 7.8,
  smallLh: 7.8 * 1.4,
};

export async function renderLayoutV2Pdf(
  input: LayoutV2Input,
): Promise<{ bytes: Uint8Array; filename: string; pages: number }> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${titleParts(input).title} ${input.numero ?? ""}`.trim());
  pdf.setProducer("FDM");
  pdf.setCreator("FDM");
  const canvas = await createCanvas(pdf, { logoPng: input.logoPng, accentColor: input.accentColor });
  const { fonts, s, accent, text, hline } = canvas;

  // ---------- Misure dei blocchi del flusso ----------
  const capitoli = groupRigheByCapitolo(input.righe);
  const { title, subtitle } = titleParts(input);
  const opening = openingText(input);
  const openingLines = wrap(s(opening.body), fonts.regular, 9, Math.min(CONTENT_W, 165 * MM));
  const subtitleLines = wrap(s(subtitle), fonts.bold, 11, CONTENT_W - fonts.bold.widthOfTextAtSize(s(title), 17) - 4 * MM);
  const introHeight =
    17 * 1.2 + Math.max(0, subtitleLines.length - 1) * 11 * 1.3 + 3 * MM + 9 * 1.38 + 2 * MM + openingLines.length * 9 * 1.38 + 5 * MM;

  const layoutRow = (riga: LayoutV2Riga & { pos: number }): RowLayout => {
    const descW = COLS.desc.w;
    const shortLines = wrap(s(riga.descrizione || ""), fonts.bold, ROW.mainSize, descW);
    // Codice articolo: resta nella sua colonna, a capo se è più lungo.
    const artLines = riga.art?.trim()
      ? wrap(s(riga.art.trim()).replace(/-/g, "- ").replace(/- $/, "-"), fonts.regular, 7, COLS.art.w).map((l) =>
          l.replace(/- /g, "-"),
        )
      : [];
    const longLines = riga.descrizioneEstesa?.trim()
      ? wrap(s(riga.descrizioneEstesa.trim()), fonts.regular, ROW.smallSize, descW)
      : [];
    const misureLines = riga.misure?.trim()
      ? wrap(s(`Misure: ${riga.misure.trim()}`), fonts.regular, ROW.smallSize, descW)
      : [];
    const datiLines = riga.dati?.trim()
      ? wrap(s(`Dati: ${riga.dati.trim()}`), fonts.regular, ROW.smallSize, descW)
      : [];
    let descHeight = shortLines.length * ROW.mainLh;
    for (const lines of [longLines, misureLines, datiLines]) {
      if (lines.length) descHeight += ROW.gap + lines.length * ROW.smallLh;
    }
    const artHeight = 0.4 * MM + artLines.length * 7 * 1.38;
    const height = ROW.padTop + Math.max(descHeight, artHeight) + ROW.padBottom;
    return { riga, artLines, shortLines, longLines, misureLines, datiLines, height };
  };

  const TABLE_HEADER_H = 1.6 * MM * 2 + 7.5 * 1.38;
  const CHAPTER_H = 3.2 * MM + 1.2 * MM + 9 * 1.38 + 1 * MM;
  const SUBTOTAL_H = 1.2 * MM + 8.3 * 1.38 + 0.6 * MM;
  const TOTALS_H = 4 * MM + 2 * (2 * MM + 9 * 1.38) + 1.5 * MM + 4.4 * MM + 10 * 1.38;

  const conditions = conditionsBlock(input);
  const condLabelW = 38 * MM;
  const condValueW = CONTENT_W - condLabelW - 4 * MM;
  const condRows = (conditions?.rows ?? []).map((r) => ({
    label: r.label,
    lines: wrap(s(r.value), fonts.regular, 8.3, condValueW),
  }));
  const CONDITIONS_H = conditions
    ? 4.5 * MM + 9 * 1.38 + 1.2 * MM + 2 * MM +
      condRows.reduce((h, r) => h + r.lines.length * 8.3 * 1.38 + 1.3 * MM, 0)
    : 0;
  const sig = signatureTexts(input);
  // Testi delle firme: personalizzabili per spazio, quindi vanno a capo.
  const SIG_COL_W = (CONTENT_W - 12 * MM) / 2;
  const SIG_LH = 8.5 * 1.38;
  const NOTE_LH = 7.8 * 1.38;
  const sigLines = {
    greeting: wrap(s(sig.greeting), fonts.regular, 8.5, SIG_COL_W),
    company: wrap(s(sig.company), fonts.bold, 8.5, SIG_COL_W),
    signer: sig.signer ? wrap(s(sig.signer), fonts.regular, 8.5, SIG_COL_W) : [],
    title: wrap(s(sig.acceptanceTitle), fonts.bold, 8.5, SIG_COL_W),
    note: sig.acceptanceNote ? wrap(s(sig.acceptanceNote), fonts.regular, 7.8, SIG_COL_W) : [],
  };
  const sigLeftH = (sigLines.greeting.length + sigLines.company.length + sigLines.signer.length) * SIG_LH;
  const sigRightH =
    sigLines.title.length * SIG_LH + (sigLines.note.length ? 1.5 * MM + sigLines.note.length * NOTE_LH : 0);
  const SIGNATURES_H = 5 * MM + Math.max(sigLeftH, sigRightH) + 8 * MM + 7.5 * 1.38 + 4 * MM;

  type Drawable =
    | { kind: "intro" }
    | { kind: "chapter"; cap: Capitolo }
    | { kind: "row"; row: RowLayout; cap: Capitolo }
    | { kind: "subtotal"; cap: Capitolo }
    | { kind: "totals" }
    | { kind: "conditions" }
    | { kind: "signatures" };

  const drawables: Drawable[] = [{ kind: "intro" }];
  const blocks: FlowBlock[] = [{ kind: "intro", height: introHeight }];
  for (const cap of capitoli) {
    drawables.push({ kind: "chapter", cap });
    blocks.push({ kind: "chapter", height: CHAPTER_H, chapter: cap.numero });
    for (const riga of cap.righe) {
      const row = layoutRow(riga);
      drawables.push({ kind: "row", row, cap });
      blocks.push({ kind: "row", height: row.height, chapter: cap.numero });
    }
    drawables.push({ kind: "subtotal", cap });
    blocks.push({ kind: "subtotal", height: SUBTOTAL_H, chapter: cap.numero });
  }
  drawables.push({ kind: "totals" });
  blocks.push({ kind: "closing", height: TOTALS_H });
  if (conditions) {
    drawables.push({ kind: "conditions" });
    blocks.push({ kind: "closing", height: CONDITIONS_H });
  }
  drawables.push({ kind: "signatures" });
  blocks.push({ kind: "closing", height: SIGNATURES_H });

  // ---------- Pagina 1: quanto spazio resta al flusso ----------
  const firstHeader = canvas.layoutFirstHeader(documentInfoRows(input), recipientLines(input));
  const flowTopFirst = firstHeader.flowTop;

  const pagesPlan = paginateFlow(blocks, {
    firstPageHeight: FLOW_BOTTOM - flowTopFirst,
    nextPageHeight: FLOW_BOTTOM - FLOW_TOP_NEXT,
    tableHeaderHeight: TABLE_HEADER_H,
    continuedHeadingHeight: CHAPTER_H,
  });
  const totalPages = pagesPlan.length;

  // ---------- Disegno ----------
  const drawFirstHeader = (page: PDFPage) => canvas.drawFirstHeader(page, input.mittente, firstHeader);
  const drawNextHeader = (page: PDFPage) => canvas.drawNextHeader(page, runningHeader(input));
  const drawFooter = (page: PDFPage, n: number) => canvas.drawFooter(page, footerParts(input, n, totalPages));

  const drawTableHeader = (page: PDFPage, top: number) => {
    hline(page, top, 1, INK);
    const base = baselineFromTop(top + 1.6 * MM, 7.5, 7.5 * 1.38);
    const h = (label: string, col: { x: number; w: number }, align: "left" | "right" = "left") =>
      text(page, label, col.x, base, 7.5, { bold: true, align, width: col.w });
    h("POS.", COLS.pos);
    h("ART.", COLS.art);
    h("DESCRIZIONE", COLS.desc);
    h("Q", COLS.q, "right");
    h("U", COLS.u);
    h("PREZZO", COLS.prezzo, "right");
    h("SC.%", COLS.sc, "right");
    h("IMPORTO", COLS.importo, "right");
    hline(page, top + TABLE_HEADER_H, 0.5, INK);
  };

  const drawChapter = (page: PDFPage, top: number, cap: Capitolo, continued: boolean) => {
    const rowTop = top + 3.2 * MM + 1.2 * MM;
    const lh = 9 * 1.38;
    page.drawRectangle({
      x: LEFT,
      y: yFromTop(rowTop + (lh + 3.6 * MM) / 2),
      width: 1.2 * MM,
      height: 3.6 * MM,
      color: accent,
    });
    const label = `${cap.numero}   ${cap.nome}${continued ? " (continua)" : ""}`;
    text(page, label, LEFT + 1.2 * MM + 2.5 * MM, baselineFromTop(rowTop, 9, lh), 9, { bold: true });
  };

  const qty = (v: number | null | undefined) => {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return "";
    const n = Number(v);
    return Number.isInteger(n) ? String(n) : money(n).replace(/0+$/, "").replace(/\.$/, "");
  };

  const drawRow = (page: PDFPage, top: number, row: RowLayout) => {
    const r = row.riga;
    const lhMain = ROW.mainLh;
    let cursor = top + ROW.padTop;
    const base = baselineFromTop(cursor, ROW.mainSize, lhMain);
    text(page, String(r.pos), COLS.pos.x, base, ROW.mainSize, { bold: true });
    row.artLines.forEach((line, i) => {
      text(page, line, COLS.art.x, baselineFromTop(cursor + 0.4 * MM + i * 7 * 1.38, 7, lhMain), 7, { color: MUTED });
    });
    row.shortLines.forEach((line, i) => {
      text(page, line, COLS.desc.x, baselineFromTop(cursor + i * lhMain, ROW.mainSize, lhMain), ROW.mainSize, { bold: true });
    });
    text(page, qty(r.quantita), COLS.q.x, base, ROW.mainSize, { align: "right", width: COLS.q.w });
    text(page, r.unita ?? "", COLS.u.x, base, ROW.mainSize);
    if (r.prezzoUnitario !== null && r.prezzoUnitario !== undefined) {
      text(page, money(r.prezzoUnitario), COLS.prezzo.x, base, ROW.mainSize, { align: "right", width: COLS.prezzo.w });
    }
    const sc = r.sconto && Number(r.sconto) !== 0 ? qty(Number(r.sconto)) : "–";
    text(page, sc, COLS.sc.x, base, ROW.mainSize, { align: "right", width: COLS.sc.w, color: MUTED });
    text(page, money(r.totaleRiga), COLS.importo.x, base, ROW.mainSize, { bold: true, align: "right", width: COLS.importo.w });
    cursor += row.shortLines.length * lhMain;

    const small = (lines: string[], labelled: string | null, color: RGB) => {
      if (!lines.length) return;
      cursor += ROW.gap;
      lines.forEach((line, i) => {
        const b = baselineFromTop(cursor + i * ROW.smallLh, ROW.smallSize, ROW.smallLh);
        if (i === 0 && labelled && line.startsWith(labelled)) {
          text(page, labelled, COLS.desc.x, b, ROW.smallSize, { color: MUTED });
          const lw = fonts.regular.widthOfTextAtSize(labelled, ROW.smallSize);
          text(page, line.slice(labelled.length), COLS.desc.x + lw, b, ROW.smallSize, { color });
        } else {
          text(page, line, COLS.desc.x, b, ROW.smallSize, { color });
        }
      });
      cursor += lines.length * ROW.smallLh;
    };
    small(row.longLines, null, BODY);
    small(row.misureLines, "Misure:", INK);
    small(row.datiLines, "Dati:", INK);

    hline(page, top + row.height, 0.5, HAIRLINE);
  };

  const drawSubtotal = (page: PDFPage, top: number, cap: Capitolo) => {
    const base = baselineFromTop(top + 1.2 * MM, 8.3, 8.3 * 1.38);
    const amountW = 21 * MM;
    text(page, money(cap.subtotale), RIGHT - amountW, base, 8.3, { bold: true, align: "right", width: amountW });
    text(page, `Totale ${cap.numero} · ${cap.nome}`, LEFT, base, 8.3, {
      color: MUTED,
      align: "right",
      width: CONTENT_W - amountW - 6 * MM,
    });
  };

  const drawTotals = (page: PDFPage, top: number) => {
    const boxW = 82 * MM;
    const x = RIGHT - boxW;
    let cursor = top + 4 * MM;
    const lh = 9 * 1.38;
    const line = (label: string, value: string) => {
      const b = baselineFromTop(cursor + 1 * MM, 9, lh);
      text(page, label, x + 3 * MM, b, 9, { color: MUTED });
      text(page, value, x, b, 9, { align: "right", width: boxW - 3 * MM });
      cursor += lh + 2 * MM;
    };
    line("Totale netto", money(input.totali.totNetto));
    line("IVA 8.1 %", money(input.totali.iva));
    cursor += 1.5 * MM;
    const boxH = 4.4 * MM + 10 * 1.38;
    page.drawRectangle({
      x,
      y: yFromTop(cursor + boxH),
      width: boxW,
      height: boxH,
      color: tint(accent, 0.88),
    });
    hline(page, cursor, 1.2, INK, x, RIGHT);
    const b = baselineFromTop(cursor + 2.2 * MM, 10, 10 * 1.38);
    text(page, input.tipo === "CONFERMA" ? "Totale ordine CHF" : "Totale CHF", x + 3 * MM, b, 10, { bold: true });
    text(page, money(input.totali.totaleCHF), x, b, 10, { bold: true, align: "right", width: boxW - 3 * MM });
  };

  const drawConditions = (page: PDFPage, top: number) => {
    if (!conditions) return;
    let cursor = top + 4.5 * MM;
    text(page, conditions.title, LEFT, baselineFromTop(cursor, 9, 9 * 1.38), 9, { bold: true });
    cursor += 9 * 1.38 + 1.2 * MM;
    hline(page, cursor, 0.5, INK);
    cursor += 2 * MM;
    const lh = 8.3 * 1.38;
    for (const r of condRows) {
      text(page, r.label, LEFT, baselineFromTop(cursor, 8.3, lh), 8.3, { color: MUTED });
      r.lines.forEach((l, i) => {
        text(page, l, LEFT + condLabelW + 4 * MM, baselineFromTop(cursor + i * lh, 8.3, lh), 8.3);
      });
      cursor += r.lines.length * lh + 1.3 * MM;
    }
  };

  const drawSignatures = (page: PDFPage, top: number) => {
    const colW = SIG_COL_W;
    const leftX = LEFT;
    const rightX = LEFT + colW + 12 * MM;
    const lh = SIG_LH;
    const cursor = top + 5 * MM;
    let leftCursor = cursor;
    for (const line of sigLines.greeting) {
      text(page, line, leftX, baselineFromTop(leftCursor, 8.5, lh), 8.5);
      leftCursor += lh;
    }
    for (const line of sigLines.company) {
      text(page, line, leftX, baselineFromTop(leftCursor, 8.5, lh), 8.5, { bold: true });
      leftCursor += lh;
    }
    for (const line of sigLines.signer) {
      text(page, line, leftX, baselineFromTop(leftCursor, 8.5, lh), 8.5);
      leftCursor += lh;
    }
    let rightCursor = cursor;
    for (const line of sigLines.title) {
      text(page, line, rightX, baselineFromTop(rightCursor, 8.5, lh), 8.5, { bold: true });
      rightCursor += lh;
    }
    if (sigLines.note.length) {
      rightCursor += 1.5 * MM;
      for (const line of sigLines.note) {
        text(page, line, rightX, baselineFromTop(rightCursor, 7.8, NOTE_LH), 7.8, { color: MUTED });
        rightCursor += NOTE_LH;
      }
    }
    const lineTop = Math.max(leftCursor, rightCursor) + 8 * MM;
    hline(page, lineTop, 0.5, INK, leftX, leftX + colW);
    const half = (colW - 6 * MM) / 2;
    hline(page, lineTop, 0.5, INK, rightX, rightX + half);
    hline(page, lineTop, 0.5, INK, rightX + half + 6 * MM, rightX + colW);
    const lb = baselineFromTop(lineTop + 1 * MM, 7.5, 7.5 * 1.38);
    text(page, "Firma", leftX, lb, 7.5, { color: MUTED });
    text(page, "Luogo e data", rightX, lb, 7.5, { color: MUTED });
    text(page, "Firma e timbro", rightX + half + 6 * MM, lb, 7.5, { color: MUTED });
  };

  const drawIntro = (page: PDFPage, top: number) => {
    let cursor = top;
    text(page, title, LEFT, baselineFromTop(cursor, 17, 17 * 1.2), 17, { bold: true });
    const titleW = fonts.bold.widthOfTextAtSize(s(title), 17) + 4 * MM;
    subtitleLines.forEach((line, i) => {
      text(page, line, LEFT + titleW, baselineFromTop(cursor + 17 * 1.2 - 11 * 1.2 + i * 11 * 1.3, 11, 11 * 1.2), 11, { bold: true });
    });
    cursor += 17 * 1.2 + Math.max(0, subtitleLines.length - 1) * 11 * 1.3 + 3 * MM;
    text(page, opening.salutation, LEFT, baselineFromTop(cursor, 9, 9 * 1.38), 9);
    cursor += 9 * 1.38 + 2 * MM;
    openingLines.forEach((line) => {
      text(page, line, LEFT, baselineFromTop(cursor, 9, 9 * 1.38), 9);
      cursor += 9 * 1.38;
    });
  };

  pagesPlan.forEach((items, pageIndex) => {
    const page = pdf.addPage([PAGE_W, PAGE_H]);
    if (pageIndex === 0) drawFirstHeader(page);
    else drawNextHeader(page);
    drawFooter(page, pageIndex + 1);

    let cursor = pageIndex === 0 ? flowTopFirst : FLOW_TOP_NEXT;
    for (const item of items) {
      if (item.kind === "tableHeader") {
        drawTableHeader(page, cursor);
        cursor += TABLE_HEADER_H;
        continue;
      }
      if (item.kind === "chapterContinued") {
        const cap = capitoli.find((c) => c.numero === item.chapter);
        if (cap) drawChapter(page, cursor, cap, true);
        cursor += CHAPTER_H;
        continue;
      }
      const d = drawables[item.index];
      const height = blocks[item.index].height;
      switch (d.kind) {
        case "intro":
          drawIntro(page, cursor);
          break;
        case "chapter":
          drawChapter(page, cursor, d.cap, false);
          break;
        case "row":
          drawRow(page, cursor, d.row);
          break;
        case "subtotal":
          drawSubtotal(page, cursor, d.cap);
          break;
        case "totals":
          drawTotals(page, cursor);
          break;
        case "conditions":
          drawConditions(page, cursor);
          break;
        case "signatures":
          drawSignatures(page, cursor);
          break;
      }
      cursor += height;
    }
  });

  const bytes = await pdf.save();
  return { bytes, filename: layoutV2Filename(input), pages: totalPages };
}
