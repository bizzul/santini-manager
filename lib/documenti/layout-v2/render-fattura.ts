/**
 * Renderer PDF v2 della fattura d'acconto e della fattura finale
 * (mockup 20–23). Pagina 1 (e seguenti): testi brevi della conferma
 * d'ordine, supplementi (finale), totali. Ultima pagina: «Come pagare»,
 * «Situazione della commessa» e, se attiva, la polizza QR disegnata da
 * `lib/fatture-qr/draw-qr-bill.ts`.
 */
import { PDFDocument, type PDFPage } from "@pdfme/pdf-lib";
import { drawQrBill } from "@/lib/fatture-qr/draw-qr-bill";
import {
  QR_HINT,
  comePagareRows,
  fatturaClosing,
  fatturaHasDiscount,
  fatturaInfoRows,
  fatturaOpening,
  fatturaPayableNote,
  fatturaRunningHeader,
  fatturaTitle,
  fatturaTotals,
  situazioneRows,
  situazioneTitle,
  type FatturaV2Input,
  type FatturaV2Riga,
} from "./fattura-model";
import { footerParts, layoutV2Filename, money, recipientLines } from "./model";
import { paginateFlow, type FlowBlock } from "./paginate";
import {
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
  fitOneLine,
  tint,
  yFromTop,
} from "./canvas";

const COL_GAP = 2.2 * MM;
const QR_SLIP_H = 105 * MM;

type Col = { x: number; w: number };
type Cols = { pos: Col; art: Col; desc: Col; q: Col; u: Col; prezzo: Col; sc: Col | null; importo: Col };

function fatturaColumns(withDiscount: boolean): Cols {
  const fixed = withDiscount
    ? [7, 21, 8, 9, 16, 8, 18]
    : [7, 21, 8, 9, 16, 20];
  const gaps = (fixed.length) * COL_GAP;
  const descW = CONTENT_W - fixed.reduce((a, b) => a + b, 0) * MM - gaps;
  let x = LEFT;
  const take = (w: number): Col => {
    const col = { x, w };
    x += w + COL_GAP;
    return col;
  };
  const pos = take(7 * MM);
  const art = take(21 * MM);
  const desc = take(descW);
  const q = take(8 * MM);
  const u = take(9 * MM);
  const prezzo = take(16 * MM);
  const sc = withDiscount ? take(8 * MM) : null;
  const importo = take((withDiscount ? 18 : 20) * MM);
  return { pos, art, desc, q, u, prezzo, sc, importo };
}

const ROW = { padTop: 1.6 * MM, padBottom: 1.8 * MM, gap: 0.6 * MM, size: 9, lh: 9 * 1.38, small: 7.8, smallLh: 7.8 * 1.4 };

export async function renderFatturaV2Pdf(
  input: FatturaV2Input,
): Promise<{ bytes: Uint8Array; filename: string; pages: number }> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(fatturaTitle(input));
  pdf.setProducer("FDM");
  pdf.setCreator("FDM");
  const canvas = await createCanvas(pdf, { logoPng: input.logoPng, accentColor: input.accentColor });
  const { fonts, s, accent, text, hline, lines } = canvas;
  const cols = fatturaColumns(fatturaHasDiscount(input));

  // ---------- Misure ----------
  const title = fatturaTitle(input);
  const opening = fatturaOpening(input);
  const openingLines = lines(opening.body, false, 9, Math.min(CONTENT_W, 165 * MM));
  const introHeight = canvas.TITLE_H + 3 * MM + 9 * 1.38 + 2 * MM + openingLines.length * 9 * 1.38 + 5 * MM;

  const layoutRow = (r: FatturaV2Riga) => {
    const short = lines(r.descrizione || "", true, ROW.size, cols.desc.w);
    const nota = r.nota ? lines(r.nota, false, ROW.small, cols.desc.w) : [];
    const height =
      ROW.padTop + short.length * ROW.lh + (nota.length ? ROW.gap + nota.length * ROW.smallLh : 0) + ROW.padBottom;
    return { r, short, nota, height };
  };
  type RowLayout = ReturnType<typeof layoutRow>;

  const TABLE_HEADER_H = 1.6 * MM * 2 + 7.5 * 1.38;
  const SUBTOTAL_H = 1.2 * MM + 8.3 * 1.38 + 0.6 * MM;
  const SUPPL_HEADING_H = 3.2 * MM + 1.2 * MM + 9 * 1.38 + 1 * MM;

  const totals = fatturaTotals(input);
  const payable = fatturaPayableNote(input);
  const payableLines = payable ? lines(payable, false, 8.3, CONTENT_W) : [];
  const noteLines = totals.note ? lines(totals.note, false, 7.8, 82 * MM) : [];
  const TOTALS_H =
    4 * MM +
    totals.rows.length * (9 * 1.38 + 2 * MM) +
    1.5 * MM +
    4.4 * MM +
    10 * 1.38 +
    (noteLines.length ? 1.5 * MM + noteLines.length * 7.8 * 1.38 : 0) +
    (payableLines.length ? 4 * MM + payableLines.length * 8.3 * 1.38 : 0);

  type Drawable =
    | { kind: "intro" }
    | { kind: "row"; row: RowLayout }
    | { kind: "ordineSubtotal" }
    | { kind: "supplHeading" }
    | { kind: "totals" };
  const drawables: Drawable[] = [{ kind: "intro" }];
  const blocks: FlowBlock[] = [{ kind: "intro", height: introHeight }];
  for (const r of input.righeConferma) {
    const row = layoutRow(r);
    drawables.push({ kind: "row", row });
    blocks.push({ kind: "row", height: row.height, chapter: 1 });
  }
  drawables.push({ kind: "ordineSubtotal" });
  blocks.push({ kind: "subtotal", height: SUBTOTAL_H, chapter: 1 });
  if (input.supplementi.length) {
    drawables.push({ kind: "supplHeading" });
    blocks.push({ kind: "chapter", height: SUPPL_HEADING_H, chapter: 2 });
    for (const r of input.supplementi) {
      const row = layoutRow(r);
      drawables.push({ kind: "row", row });
      blocks.push({ kind: "row", height: row.height, chapter: 2 });
    }
  }
  drawables.push({ kind: "totals" });
  blocks.push({ kind: "closing", height: TOTALS_H });

  const firstHeader = canvas.layoutFirstHeader(fatturaInfoRows(input), recipientLines(input));
  const plan = paginateFlow(blocks, {
    firstPageHeight: FLOW_BOTTOM - firstHeader.flowTop,
    nextPageHeight: FLOW_BOTTOM - FLOW_TOP_NEXT,
    tableHeaderHeight: TABLE_HEADER_H,
    // Le posizioni della fattura non hanno capitoli: nessun «(continua)».
    continuedHeadingHeight: 0,
  });
  const totalPages = plan.length + 1;
  const footer = (n: number) => footerParts(input, n, totalPages);

  // ---------- Disegno ----------
  const drawTableHeader = (page: PDFPage, top: number) => {
    hline(page, top, 1, INK);
    const base = baselineFromTop(top + 1.6 * MM, 7.5, 7.5 * 1.38);
    const h = (label: string, col: Col, align: "left" | "right" = "left") =>
      text(page, label, col.x, base, 7.5, { bold: true, align, width: col.w });
    h("POS.", cols.pos);
    h("ART.", cols.art);
    h("DESCRIZIONE (DALLA CONFERMA D'ORDINE)", cols.desc);
    h("Q", cols.q, "right");
    h("U", cols.u);
    h("PREZZO", cols.prezzo, "right");
    if (cols.sc) h("SC.%", cols.sc, "right");
    h("IMPORTO CHF", cols.importo, "right");
    hline(page, top + TABLE_HEADER_H, 0.5, INK);
  };

  const qty = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return "";
    return Number.isInteger(v) ? String(v) : money(v).replace(/0+$/, "").replace(/\.$/, "");
  };

  const drawRow = (page: PDFPage, top: number, row: RowLayout) => {
    const { r } = row;
    const cursor = top + ROW.padTop;
    const base = baselineFromTop(cursor, ROW.size, ROW.lh);
    text(page, r.pos, cols.pos.x, base, ROW.size, { bold: true });
    if (r.art) {
      // Codice articolo: una riga sola, corpo ridotto e poi «…» se non ci sta.
      const fit = fitOneLine(s(r.art), fonts.regular, 7, 6, cols.art.w);
      text(page, fit.text, cols.art.x, baselineFromTop(cursor + 0.4 * MM, fit.size, ROW.lh), fit.size, { color: MUTED });
    }
    row.short.forEach((line, i) => {
      text(page, line, cols.desc.x, baselineFromTop(cursor + i * ROW.lh, ROW.size, ROW.lh), ROW.size, { bold: true });
    });
    text(page, qty(r.quantita), cols.q.x, base, ROW.size, { align: "right", width: cols.q.w });
    text(page, r.unita ?? "", cols.u.x, base, ROW.size);
    if (r.prezzoUnitario != null) {
      text(page, money(r.prezzoUnitario), cols.prezzo.x, base, ROW.size, { align: "right", width: cols.prezzo.w });
    }
    if (cols.sc) {
      text(page, r.sconto != null ? qty(r.sconto) : "–", cols.sc.x, base, ROW.size, {
        align: "right",
        width: cols.sc.w,
        color: MUTED,
      });
    }
    text(page, money(r.totaleRiga), cols.importo.x, base, ROW.size, { align: "right", width: cols.importo.w });
    if (row.nota.length) {
      let y = cursor + row.short.length * ROW.lh + ROW.gap;
      for (const line of row.nota) {
        text(page, line, cols.desc.x, baselineFromTop(y, ROW.small, ROW.smallLh), ROW.small, { color: MUTED });
        y += ROW.smallLh;
      }
    }
    hline(page, top + row.height, 0.5, HAIRLINE);
  };

  const drawOrdineSubtotal = (page: PDFPage, top: number) => {
    const base = baselineFromTop(top + 1.2 * MM, 8.3, 8.3 * 1.38);
    const amountW = 21 * MM;
    text(page, money(input.conferma.netto), RIGHT - amountW, base, 8.3, { bold: true, align: "right", width: amountW });
    text(page, "Totale ordine netto", LEFT, base, 8.3, { color: MUTED, align: "right", width: CONTENT_W - amountW - 6 * MM });
  };

  const drawSupplHeading = (page: PDFPage, top: number) => {
    const rowTop = top + 3.2 * MM + 1.2 * MM;
    const lh = 9 * 1.38;
    page.drawRectangle({ x: LEFT, y: yFromTop(rowTop + (lh + 3.6 * MM) / 2), width: 1.2 * MM, height: 3.6 * MM, color: accent });
    text(page, "+ Supplementi", LEFT + 1.2 * MM + 2.5 * MM, baselineFromTop(rowTop, 9, lh), 9, { bold: true });
  };

  const drawTotals = (page: PDFPage, top: number) => {
    const boxW = 82 * MM;
    const x = RIGHT - boxW;
    let cursor = top + 4 * MM;
    const lh = 9 * 1.38;
    for (const row of totals.rows) {
      const b = baselineFromTop(cursor + 1 * MM, 9, lh);
      text(page, row.label, x + 3 * MM, b, 9, { color: MUTED });
      text(page, row.value, x, b, 9, { align: "right", width: boxW - 3 * MM });
      cursor += lh + 2 * MM;
    }
    cursor += 1.5 * MM;
    const boxH = 4.4 * MM + 10 * 1.38;
    page.drawRectangle({ x, y: yFromTop(cursor + boxH), width: boxW, height: boxH, color: tint(accent, 0.88) });
    hline(page, cursor, 1.2, INK, x, RIGHT);
    const b = baselineFromTop(cursor + 2.2 * MM, 10, 10 * 1.38);
    text(page, totals.final.label, x + 3 * MM, b, 10, { bold: true });
    text(page, totals.final.value, x, b, 10, { bold: true, align: "right", width: boxW - 3 * MM });
    cursor += boxH;
    if (noteLines.length) {
      cursor += 1.5 * MM;
      for (const line of noteLines) {
        text(page, line, x, baselineFromTop(cursor, 7.8, 7.8 * 1.38), 7.8, { color: MUTED, align: "right", width: boxW - 3 * MM });
        cursor += 7.8 * 1.38;
      }
    }
    if (payableLines.length) {
      cursor += 4 * MM;
      for (const line of payableLines) {
        text(page, line, LEFT, baselineFromTop(cursor, 8.3, 8.3 * 1.38), 8.3);
        cursor += 8.3 * 1.38;
      }
    }
  };

  const drawIntro = (page: PDFPage, top: number) => {
    canvas.drawTitle(page, top, title);
    let cursor = top + canvas.TITLE_H + 3 * MM;
    text(page, opening.salutation, LEFT, baselineFromTop(cursor, 9, 9 * 1.38), 9);
    cursor += 9 * 1.38 + 2 * MM;
    for (const line of openingLines) {
      text(page, line, LEFT, baselineFromTop(cursor, 9, 9 * 1.38), 9);
      cursor += 9 * 1.38;
    }
  };

  plan.forEach((items, pageIndex) => {
    const page = pdf.addPage([PAGE_W, PAGE_H]);
    if (pageIndex === 0) canvas.drawFirstHeader(page, input.mittente, firstHeader);
    else canvas.drawNextHeader(page, fatturaRunningHeader(input));
    canvas.drawFooter(page, footer(pageIndex + 1));
    let cursor = pageIndex === 0 ? firstHeader.flowTop : FLOW_TOP_NEXT;
    for (const item of items) {
      if (item.kind === "tableHeader") {
        drawTableHeader(page, cursor);
        cursor += TABLE_HEADER_H;
        continue;
      }
      if (item.kind === "chapterContinued") continue;
      const d = drawables[item.index];
      if (d.kind === "intro") drawIntro(page, cursor);
      else if (d.kind === "row") drawRow(page, cursor, d.row);
      else if (d.kind === "ordineSubtotal") drawOrdineSubtotal(page, cursor);
      else if (d.kind === "supplHeading") drawSupplHeading(page, cursor);
      else drawTotals(page, cursor);
      cursor += blocks[item.index].height;
    }
  });

  // ---------- Pagina dei pagamenti ----------
  const page = pdf.addPage([PAGE_W, PAGE_H]);
  canvas.drawNextHeader(page, fatturaRunningHeader(input));
  let cursor = FLOW_TOP_NEXT;

  const sectionTitle = (label: string) => {
    text(page, label, LEFT, baselineFromTop(cursor, 11, 11 * 1.3), 11, { bold: true });
    cursor += 11 * 1.3 + 1.2 * MM;
    hline(page, cursor, 0.5, INK);
    cursor += 2.5 * MM;
  };

  sectionTitle("Come pagare");
  const labelW = 32 * MM;
  const lh = 9 * 1.38;
  for (const row of comePagareRows(input)) {
    const valueLines = lines(row.value, Boolean(row.strong), row.strong ? 10 : 9, CONTENT_W - labelW);
    text(page, row.label, LEFT, baselineFromTop(cursor, 9, lh), 9, { color: MUTED });
    valueLines.forEach((line, i) => {
      text(page, line, LEFT + labelW, baselineFromTop(cursor + i * lh, row.strong ? 10 : 9, lh), row.strong ? 10 : 9, {
        bold: row.strong,
      });
    });
    cursor += valueLines.length * lh + 1.2 * MM;
  }
  if (input.qr) {
    cursor += 1.5 * MM;
    for (const line of lines(QR_HINT, false, 8.3, CONTENT_W)) {
      text(page, line, LEFT, baselineFromTop(cursor, 8.3, 8.3 * 1.38), 8.3, { color: MUTED });
      cursor += 8.3 * 1.38;
    }
  }

  cursor += 7 * MM;
  sectionTitle(situazioneTitle(input));
  const amountW = 26 * MM;
  const detailX = LEFT + 78 * MM;
  for (const row of situazioneRows(input)) {
    if (row.strong) {
      hline(page, cursor - 0.8 * MM, 0.8, INK);
      cursor += 0.8 * MM;
    }
    const b = baselineFromTop(cursor, 9, lh);
    text(page, row.label, LEFT, b, 9, { bold: row.strong });
    text(page, row.detail, detailX, b, 8.3, { color: MUTED });
    text(page, row.amount, RIGHT - amountW, b, 9, { bold: row.strong, align: "right", width: amountW });
    cursor += lh + 1.4 * MM;
    if (!row.strong) hline(page, cursor - 0.7 * MM, 0.4, HAIRLINE);
  }

  cursor += 5 * MM;
  for (const line of lines(fatturaClosing(input), false, 8.5, CONTENT_W)) {
    text(page, line, LEFT, baselineFromTop(cursor, 8.5, 8.5 * 1.38), 8.5);
    cursor += 8.5 * 1.38;
  }

  const f = footer(totalPages);
  if (input.qr) {
    // La polizza occupa i 105 mm in basso: il riferimento di pagina va sopra.
    text(page, f.right, LEFT, PAGE_H - QR_SLIP_H - 7 * MM, 6.8, { color: MUTED, align: "right", width: CONTENT_W });
    drawQrBill(page, fonts, { ...input.qr }, { language: "it" });
  } else {
    canvas.drawFooter(page, f);
  }

  const bytes = await pdf.save();
  return { bytes, filename: layoutV2Filename(input), pages: totalPages };
}
