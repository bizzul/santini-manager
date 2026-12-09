/**
 * Disegno della sezione pagamento con ricevuta (QR-fattura svizzera) con
 * pdf-lib. Formato: 210 x 105 mm in fondo a una pagina A4.
 *
 * Indipendente dal percorso che ha prodotto la fattura (pdf-lib o pdfme):
 * riceve i byte del PDF finito e aggiunge una pagina con la sezione pagamento.
 */
import QRCode from "qrcode";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "@pdfme/pdf-lib";
import {
  buildQrBillPayload,
  formatQrBillAmount,
  type QrBillAddress,
  type QrBillData,
} from "@/lib/fatture-qr/payload";
import { formatIban, formatReference } from "@/lib/fatture-qr/reference";

export type QrBillLanguage = "it" | "de" | "fr" | "en";

const LABELS: Record<
  QrBillLanguage,
  {
    receipt: string;
    paymentPart: string;
    account: string;
    reference: string;
    additionalInfo: string;
    payableBy: string;
    payableByBlank: string;
    currency: string;
    amount: string;
    acceptancePoint: string;
    separate: string;
  }
> = {
  it: {
    receipt: "Ricevuta",
    paymentPart: "Sezione pagamento",
    account: "Conto / Pagabile a",
    reference: "Riferimento",
    additionalInfo: "Informazioni supplementari",
    payableBy: "Pagabile da",
    payableByBlank: "Pagabile da (nome/indirizzo)",
    currency: "Valuta",
    amount: "Importo",
    acceptancePoint: "Punto di accettazione",
    separate: "Da staccare prima del versamento",
  },
  de: {
    receipt: "Empfangsschein",
    paymentPart: "Zahlteil",
    account: "Konto / Zahlbar an",
    reference: "Referenz",
    additionalInfo: "Zusätzliche Informationen",
    payableBy: "Zahlbar durch",
    payableByBlank: "Zahlbar durch (Name/Adresse)",
    currency: "Währung",
    amount: "Betrag",
    acceptancePoint: "Annahmestelle",
    separate: "Vor der Einzahlung abzutrennen",
  },
  fr: {
    receipt: "Récépissé",
    paymentPart: "Section paiement",
    account: "Compte / Payable à",
    reference: "Référence",
    additionalInfo: "Informations supplémentaires",
    payableBy: "Payable par",
    payableByBlank: "Payable par (nom/adresse)",
    currency: "Monnaie",
    amount: "Montant",
    acceptancePoint: "Point de dépôt",
    separate: "A détacher avant le versement",
  },
  en: {
    receipt: "Receipt",
    paymentPart: "Payment part",
    account: "Account / Payable to",
    reference: "Reference",
    additionalInfo: "Additional information",
    payableBy: "Payable by",
    payableByBlank: "Payable by (name/address)",
    currency: "Currency",
    amount: "Amount",
    acceptancePoint: "Acceptance point",
    separate: "Separate before paying in",
  },
};

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MM = 72 / 25.4;
const mm = (value: number) => value * MM;

const SLIP_HEIGHT_MM = 105;
const RECEIPT_WIDTH_MM = 62;
const QR_SIZE_MM = 46;
const BLACK = rgb(0, 0, 0);
const WHITE = rgb(1, 1, 1);

/** Coordinata y (pt) di un punto a `t` mm dal bordo superiore della sezione. */
const fromTop = (t: number) => mm(SLIP_HEIGHT_MM - t);

/** Helvetica standard = WinAnsi: sostituisce i caratteri non codificabili. */
function safeText(font: PDFFont, text: string): string {
  let out = "";
  for (const char of text.normalize("NFC")) {
    try {
      font.encodeText(char);
      out += char;
    } catch {
      const stripped = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
      try {
        font.encodeText(stripped);
        out += stripped;
      } catch {
        out += "?";
      }
    }
  }
  return out;
}

function wrap(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = safeText(font, text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function addressToLines(address: QrBillAddress): string[] {
  return [
    address.name,
    [address.street, address.buildingNumber].filter(Boolean).join(" "),
    [address.postalCode, address.town].filter(Boolean).join(" "),
  ].filter(Boolean);
}

interface ColumnStyle {
  x: number;
  width: number;
  headingSize: number;
  valueSize: number;
  leading: number;
}

/** Colonna di testo: titoletti in grassetto e valori, dall'alto verso il basso. */
function createColumn(
  page: PDFPage,
  fonts: { regular: PDFFont; bold: PDFFont },
  style: ColumnStyle,
  startY: number,
) {
  let cursor = startY;

  return {
    heading(text: string) {
      cursor -= style.leading;
      page.drawText(safeText(fonts.bold, text), {
        x: style.x,
        y: cursor,
        size: style.headingSize,
        font: fonts.bold,
        color: BLACK,
      });
    },
    values(texts: string[]) {
      for (const text of texts) {
        for (const line of wrap(
          text,
          fonts.regular,
          style.valueSize,
          style.width,
        )) {
          cursor -= style.leading;
          page.drawText(line, {
            x: style.x,
            y: cursor,
            size: style.valueSize,
            font: fonts.regular,
            color: BLACK,
          });
        }
      }
    },
    gap() {
      cursor -= style.leading;
    },
    /** Riquadro con angoli per i dati da compilare a mano. */
    blankBox(widthMm: number, heightMm: number) {
      cursor -= 4;
      const top = cursor;
      const bottom = top - mm(heightMm);
      const left = style.x;
      const right = left + mm(widthMm);
      const arm = mm(3);
      const corners: Array<[number, number, number, number]> = [
        [left, top, 1, -1],
        [right, top, -1, -1],
        [left, bottom, 1, 1],
        [right, bottom, -1, 1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        page.drawLine({
          start: { x: cx, y: cy },
          end: { x: cx + dx * arm, y: cy },
          thickness: 0.75,
          color: BLACK,
        });
        page.drawLine({
          start: { x: cx, y: cy },
          end: { x: cx, y: cy + dy * arm },
          thickness: 0.75,
          color: BLACK,
        });
      }
      cursor = bottom;
    },
  };
}

function drawSwissQrCode(
  page: PDFPage,
  payload: string,
  x: number,
  y: number,
  size: number,
) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const cell = size / count;

  for (let row = 0; row < count; row += 1) {
    let col = 0;
    while (col < count) {
      if (!qr.modules.get(row, col)) {
        col += 1;
        continue;
      }
      let end = col;
      while (end + 1 < count && qr.modules.get(row, end + 1)) end += 1;
      page.drawRectangle({
        x: x + col * cell,
        y: y + size - (row + 1) * cell - 0.03,
        width: (end - col + 1) * cell,
        height: cell + 0.06,
        color: BLACK,
      });
      col = end + 1;
    }
  }

  // Croce svizzera 7 x 7 mm al centro (proporzioni del logo ufficiale, base 19.8).
  const logo = mm(7);
  const unit = logo / 19.8;
  const lx = x + (size - logo) / 2;
  const ly = y + (size - logo) / 2;
  const rect = (
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    color: typeof BLACK,
  ) =>
    page.drawRectangle({
      x: lx + rx * unit,
      y: ly + (19.8 - ry - rh) * unit,
      width: rw * unit,
      height: rh * unit,
      color,
    });
  rect(0, 0, 19.8, 19.8, WHITE);
  rect(0.7, 0.7, 18.4, 18.4, BLACK);
  rect(8.3, 4, 3.3, 11.9, WHITE);
  rect(4.4, 7.9, 11, 3.9, WHITE);
}

export interface DrawQrBillOptions {
  language?: QrBillLanguage;
}

/**
 * Disegna ricevuta + sezione pagamento nei 105 mm inferiori della pagina.
 * La pagina deve essere A4 verticale e l'area deve essere libera.
 */
export function drawQrBill(
  page: PDFPage,
  fonts: { regular: PDFFont; bold: PDFFont },
  data: QrBillData,
  options: DrawQrBillOptions = {},
): void {
  const labels = LABELS[options.language ?? "it"];
  const ibanText = formatIban(data.iban);
  const referenceText =
    data.referenceType === "NON"
      ? ""
      : formatReference(data.reference, data.referenceType);
  const amountText = formatQrBillAmount(data.amount);
  const creditorLines = [ibanText, ...addressToLines(data.creditor)];
  const debtorLines = data.debtor ? addressToLines(data.debtor) : null;

  // Linee di separazione (obbligatorie senza perforazione).
  page.drawLine({
    start: { x: 0, y: mm(SLIP_HEIGHT_MM) },
    end: { x: A4_WIDTH, y: mm(SLIP_HEIGHT_MM) },
    thickness: 0.5,
    color: BLACK,
    dashArray: [3, 3],
  });
  page.drawLine({
    start: { x: mm(RECEIPT_WIDTH_MM), y: 0 },
    end: { x: mm(RECEIPT_WIDTH_MM), y: mm(SLIP_HEIGHT_MM) },
    thickness: 0.5,
    color: BLACK,
    dashArray: [3, 3],
  });
  const separateText = safeText(fonts.regular, labels.separate);
  page.drawText(separateText, {
    x: (A4_WIDTH - fonts.regular.widthOfTextAtSize(separateText, 6)) / 2,
    y: mm(SLIP_HEIGHT_MM) + 3,
    size: 6,
    font: fonts.regular,
    color: BLACK,
  });

  // ---- Ricevuta (62 mm a sinistra) ----
  const receiptX = mm(5);
  page.drawText(safeText(fonts.bold, labels.receipt), {
    x: receiptX,
    y: fromTop(5) - 8.5,
    size: 11,
    font: fonts.bold,
    color: BLACK,
  });

  const receipt = createColumn(
    page,
    fonts,
    {
      x: receiptX,
      width: mm(RECEIPT_WIDTH_MM - 10),
      headingSize: 6,
      valueSize: 8,
      leading: 9,
    },
    fromTop(12),
  );
  receipt.heading(labels.account);
  receipt.values(creditorLines);
  if (referenceText) {
    receipt.gap();
    receipt.heading(labels.reference);
    receipt.values([referenceText]);
  }
  receipt.gap();
  if (debtorLines) {
    receipt.heading(labels.payableBy);
    receipt.values(debtorLines);
  } else {
    receipt.heading(labels.payableByBlank);
    receipt.blankBox(52, 20);
  }

  page.drawText(safeText(fonts.bold, labels.currency), {
    x: receiptX,
    y: fromTop(68) - 6,
    size: 6,
    font: fonts.bold,
    color: BLACK,
  });
  page.drawText(safeText(fonts.bold, labels.amount), {
    x: receiptX + mm(12),
    y: fromTop(68) - 6,
    size: 6,
    font: fonts.bold,
    color: BLACK,
  });
  page.drawText(data.currency, {
    x: receiptX,
    y: fromTop(68) - 17,
    size: 8,
    font: fonts.regular,
    color: BLACK,
  });
  page.drawText(amountText, {
    x: receiptX + mm(12),
    y: fromTop(68) - 17,
    size: 8,
    font: fonts.regular,
    color: BLACK,
  });

  const acceptance = safeText(fonts.bold, labels.acceptancePoint);
  page.drawText(acceptance, {
    x: mm(RECEIPT_WIDTH_MM - 5) - fonts.bold.widthOfTextAtSize(acceptance, 6),
    y: fromTop(82) - 6,
    size: 6,
    font: fonts.bold,
    color: BLACK,
  });

  // ---- Sezione pagamento (148 mm a destra) ----
  const partX = mm(RECEIPT_WIDTH_MM + 5);
  page.drawText(safeText(fonts.bold, labels.paymentPart), {
    x: partX,
    y: fromTop(5) - 8.5,
    size: 11,
    font: fonts.bold,
    color: BLACK,
  });

  drawSwissQrCode(
    page,
    buildQrBillPayload(data),
    partX,
    mm(SLIP_HEIGHT_MM - 17 - QR_SIZE_MM),
    mm(QR_SIZE_MM),
  );

  page.drawText(safeText(fonts.bold, labels.currency), {
    x: partX,
    y: fromTop(68) - 8,
    size: 8,
    font: fonts.bold,
    color: BLACK,
  });
  page.drawText(safeText(fonts.bold, labels.amount), {
    x: partX + mm(14),
    y: fromTop(68) - 8,
    size: 8,
    font: fonts.bold,
    color: BLACK,
  });
  page.drawText(data.currency, {
    x: partX,
    y: fromTop(68) - 21,
    size: 10,
    font: fonts.regular,
    color: BLACK,
  });
  page.drawText(amountText, {
    x: partX + mm(14),
    y: fromTop(68) - 21,
    size: 10,
    font: fonts.regular,
    color: BLACK,
  });

  const infoX = mm(RECEIPT_WIDTH_MM + 5 + QR_SIZE_MM + 5);
  const info = createColumn(
    page,
    fonts,
    {
      x: infoX,
      width: A4_WIDTH - infoX - mm(5),
      headingSize: 8,
      valueSize: 10,
      leading: 11,
    },
    fromTop(5) + 2,
  );
  info.heading(labels.account);
  info.values(creditorLines);
  if (referenceText) {
    info.gap();
    info.heading(labels.reference);
    info.values([referenceText]);
  }
  if (data.message.trim()) {
    info.gap();
    info.heading(labels.additionalInfo);
    info.values([data.message]);
  }
  info.gap();
  if (debtorLines) {
    info.heading(labels.payableBy);
    info.values(debtorLines);
  } else {
    info.heading(labels.payableByBlank);
    info.blankBox(65, 25);
  }
}

/**
 * Aggiunge al PDF una pagina A4 con la sezione pagamento in fondo.
 * `caption` e' una riga di contesto in alto (es. "Fattura N° 26 - 004").
 */
export async function appendQrBillPage(
  pdfBytes: Uint8Array,
  data: QrBillData,
  options: DrawQrBillOptions & { caption?: string } = {},
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);

  if (options.caption) {
    page.drawText(safeText(regular, options.caption), {
      x: mm(20),
      y: A4_HEIGHT - mm(20),
      size: 10,
      font: regular,
      color: BLACK,
    });
  }

  drawQrBill(page, { regular, bold }, data, options);
  return pdfDoc.save();
}
