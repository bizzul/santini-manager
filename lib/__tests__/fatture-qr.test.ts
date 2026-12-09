/**
 * @jest-environment node
 */
import { PDFDocument, StandardFonts } from "@pdfme/pdf-lib";
import {
  buildCreditorReference,
  buildQrReference,
  buildReferenceForDocument,
  formatIban,
  formatReference,
  isQrIban,
  isValidCreditorReference,
  isValidQrReference,
  isValidSwissIban,
  mod10RecursiveCheckDigit,
} from "@/lib/fatture-qr/reference";
import {
  buildQrBillAddress,
  buildQrBillPayload,
  formatQrBillAmount,
  splitStreetAndNumber,
  validateQrBillData,
  type QrBillData,
} from "@/lib/fatture-qr/payload";
import { buildQrBillDataFromDocument } from "@/lib/fatture-qr/build-from-document";
import { appendQrBillPage } from "@/lib/fatture-qr/draw-qr-bill";
import { parseFattureQrEnabled } from "@/lib/fatture-qr/settings";

// IBAN di esempio delle linee guida SIX (non sono conti reali di clienti).
const SIX_IBAN = "CH58 0079 1123 0008 8901 2";
const SIX_QR_IBAN = "CH44 3199 9123 0008 8901 2";

const TEMPLATE = {
  mittente: {
    ragioneSociale: "ZZTEST Falegnameria SA",
    via: "Via Esempio 12a",
    cap: "6500",
    citta: "Bellinzona",
    iva: "CHE-000.000.000",
  },
  banca: { nome: "Banca di prova", iban: SIX_IBAN },
};

describe("fatture-qr / riferimenti", () => {
  it("valida gli IBAN svizzeri e riconosce il QR-IBAN", () => {
    expect(isValidSwissIban(SIX_IBAN)).toBe(true);
    expect(isValidSwissIban(SIX_QR_IBAN)).toBe(true);
    expect(isValidSwissIban("CH58 0079 1123 0008 8901 3")).toBe(false);
    expect(isValidSwissIban("DE89 3704 0044 0532 0130 00")).toBe(false);
    expect(isValidSwissIban("")).toBe(false);
    expect(isQrIban(SIX_IBAN)).toBe(false);
    expect(isQrIban(SIX_QR_IBAN)).toBe(true);
    expect(formatIban("CH5800791123000889012")).toBe(SIX_IBAN);
  });

  it("calcola il riferimento QR (modulo 10 ricorsivo)", () => {
    // Esempio SIX: 21 00000 00003 13947 14300 09017
    expect(mod10RecursiveCheckDigit("21000000000313947143000901")).toBe(7);
    expect(isValidQrReference("210000000003139471430009017")).toBe(true);
    expect(isValidQrReference("210000000003139471430009018")).toBe(false);

    const reference = buildQrReference("26004");
    expect(reference).toHaveLength(27);
    expect(isValidQrReference(reference as string)).toBe(true);
    expect(formatReference("210000000003139471430009017", "QRR")).toBe(
      "21 00000 00003 13947 14300 09017",
    );
  });

  it("calcola il Creditor Reference ISO 11649", () => {
    // Esempio dello standard: RF18 5390 0754 7034
    expect(buildCreditorReference("539007547034")).toBe("RF18539007547034");
    expect(isValidCreditorReference("RF18 5390 0754 7034")).toBe(true);
    expect(isValidCreditorReference("RF19 5390 0754 7034")).toBe(false);
    expect(formatReference("RF18539007547034", "SCOR")).toBe(
      "RF18 5390 0754 7034",
    );
    expect(buildCreditorReference("")).toBeNull();
  });

  it("sceglie il tipo di riferimento in base all'IBAN", () => {
    const scor = buildReferenceForDocument(SIX_IBAN, "26 - 004");
    expect(scor.type).toBe("SCOR");
    expect(scor.reference.endsWith("26004")).toBe(true);
    expect(isValidCreditorReference(scor.reference)).toBe(true);

    const qrr = buildReferenceForDocument(SIX_QR_IBAN, "26 - 004");
    expect(qrr.type).toBe("QRR");
    expect(isValidQrReference(qrr.reference)).toBe(true);

    // Stesso numero = stesso riferimento (riconciliazione sul numero fattura).
    expect(buildReferenceForDocument(SIX_IBAN, "26 - 004")).toEqual(scor);
    expect(buildReferenceForDocument(SIX_IBAN, null).type).toBe("NON");
  });
});

describe("fatture-qr / indirizzi e payload", () => {
  it("separa via e numero civico", () => {
    expect(splitStreetAndNumber("Via Parco 4")).toEqual({
      street: "Via Parco",
      buildingNumber: "4",
    });
    expect(splitStreetAndNumber("Via San Gottardo 12a")).toEqual({
      street: "Via San Gottardo",
      buildingNumber: "12a",
    });
    expect(splitStreetAndNumber("Casella postale")).toEqual({
      street: "Casella postale",
      buildingNumber: "",
    });
    expect(splitStreetAndNumber(null)).toEqual({
      street: "",
      buildingNumber: "",
    });
  });

  it("richiede nome, NPA e localita' per l'indirizzo strutturato", () => {
    expect(
      buildQrBillAddress({
        name: "Cliente",
        streetLine: "Via Uno 1",
        postalCode: 6500,
        town: "Bellinzona",
      }),
    ).toEqual({
      name: "Cliente",
      street: "Via Uno",
      buildingNumber: "1",
      postalCode: "6500",
      town: "Bellinzona",
      country: "CH",
    });
    expect(
      buildQrBillAddress({
        name: "Cliente",
        streetLine: "Via Uno 1",
        postalCode: null,
        town: "Bellinzona",
      }),
    ).toBeNull();
  });

  it("formatta l'importo con lo spazio come separatore", () => {
    expect(formatQrBillAmount(1590)).toBe("1 590.00");
    expect(formatQrBillAmount(1234567.5)).toBe("1 234 567.50");
    expect(formatQrBillAmount(49.9)).toBe("49.90");
  });

  it("costruisce il payload SPC 0200 con indirizzi strutturati", () => {
    const result = buildQrBillDataFromDocument({
      template: TEMPLATE,
      numero: "26 - 004",
      totaleCHF: 1590,
      destinatario: {
        ragioneSociale: "ZZTEST Cliente Sagl",
        via: "Via Cliente 7",
        cap: "6900",
        citta: "Lugano",
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const lines = buildQrBillPayload(result.data).split("\n");
    expect(lines).toHaveLength(31);
    expect(lines.slice(0, 4)).toEqual([
      "SPC",
      "0200",
      "1",
      "CH5800791123000889012",
    ]);
    expect(lines.slice(4, 11)).toEqual([
      "S",
      "ZZTEST Falegnameria SA",
      "Via Esempio",
      "12a",
      "6500",
      "Bellinzona",
      "CH",
    ]);
    expect(lines.slice(11, 18)).toEqual(["", "", "", "", "", "", ""]);
    expect(lines[18]).toBe("1590.00");
    expect(lines[19]).toBe("CHF");
    expect(lines.slice(20, 27)).toEqual([
      "S",
      "ZZTEST Cliente Sagl",
      "Via Cliente",
      "7",
      "6900",
      "Lugano",
      "CH",
    ]);
    expect(lines[27]).toBe("SCOR");
    expect(isValidCreditorReference(lines[28])).toBe(true);
    expect(lines[29]).toBe("Fattura 26 - 004");
    expect(lines[30]).toBe("EPD");
  });

  it("lascia vuoto il debitore se l'indirizzo e' incompleto", () => {
    const result = buildQrBillDataFromDocument({
      template: TEMPLATE,
      numero: "26 - 005",
      totaleCHF: 100,
      destinatario: { ragioneSociale: "Senza indirizzo" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.debtor).toBeNull();
    const lines = buildQrBillPayload(result.data).split("\n");
    expect(lines.slice(20, 27)).toEqual(["", "", "", "", "", "", ""]);
  });

  it("rifiuta IBAN non valido, importo nullo e mittente incompleto", () => {
    const badIban = buildQrBillDataFromDocument({
      template: { ...TEMPLATE, banca: { nome: "x", iban: "CH00 0000" } },
      numero: "26 - 004",
      totaleCHF: 100,
      destinatario: {},
    });
    expect(badIban.ok).toBe(false);

    const zero = buildQrBillDataFromDocument({
      template: TEMPLATE,
      numero: "26 - 004",
      totaleCHF: 0,
      destinatario: {},
    });
    expect(zero.ok).toBe(false);

    const noCreditor = buildQrBillDataFromDocument({
      template: {
        ...TEMPLATE,
        mittente: { ...TEMPLATE.mittente, citta: "" },
      },
      numero: "26 - 004",
      totaleCHF: 100,
      destinatario: {},
    });
    expect(noCreditor.ok).toBe(false);
  });

  it("segnala il riferimento incoerente con il tipo di IBAN", () => {
    const data: QrBillData = {
      iban: "CH4431999123000889012",
      creditor: {
        name: "A",
        street: "",
        buildingNumber: "",
        postalCode: "6500",
        town: "B",
        country: "CH",
      },
      debtor: null,
      amount: 10,
      currency: "CHF",
      referenceType: "SCOR",
      reference: "RF18539007547034",
      message: "",
    };
    expect(validateQrBillData(data)).toContain(
      "con un QR-IBAN serve un riferimento QR",
    );
  });
});

describe("fatture-qr / flag e PDF", () => {
  it("considera il flag assente come disattivato", () => {
    expect(parseFattureQrEnabled(undefined)).toBe(false);
    expect(parseFattureQrEnabled(null)).toBe(false);
    expect(parseFattureQrEnabled(false)).toBe(false);
    expect(parseFattureQrEnabled(true)).toBe(true);
    expect(parseFattureQrEnabled("true")).toBe(true);
    expect(parseFattureQrEnabled({ enabled: true })).toBe(true);
  });

  it("aggiunge una pagina A4 con la sezione pagamento", async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    source
      .addPage([595.28, 841.89])
      .drawText("Fattura di prova", { x: 50, y: 780, size: 12, font });
    const sourceBytes = await source.save();

    const result = buildQrBillDataFromDocument({
      template: TEMPLATE,
      numero: "26 - 004",
      totaleCHF: 1590,
      destinatario: {
        ragioneSociale: "ZZTEST Cliente Šagl",
        via: "Via Cliente 7",
        cap: "6900",
        citta: "Lugano",
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const bytes = await appendQrBillPage(sourceBytes, result.data, {
      caption: "Fattura N° 26 - 004 — sezione pagamento",
    });
    const output = await PDFDocument.load(bytes);
    expect(output.getPageCount()).toBe(2);
    const last = output.getPage(1);
    expect(Math.round(last.getWidth())).toBe(595);
    expect(Math.round(last.getHeight())).toBe(842);
  });
});
