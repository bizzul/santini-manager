/**
 * Dati e payload del codice QR svizzero (Swiss Payments Code, versione 0200),
 * con indirizzi strutturati (tipo "S").
 */
import {
  isQrIban,
  isValidCreditorReference,
  isValidQrReference,
  isValidSwissIban,
  normalizeIban,
  type QrReferenceType,
} from "@/lib/fatture-qr/reference";

export interface QrBillAddress {
  name: string;
  street: string;
  buildingNumber: string;
  postalCode: string;
  town: string;
  country: string;
}

export interface QrBillData {
  iban: string;
  creditor: QrBillAddress;
  debtor: QrBillAddress | null;
  amount: number;
  currency: "CHF" | "EUR";
  referenceType: QrReferenceType;
  reference: string;
  message: string;
}

export const QR_BILL_MAX_AMOUNT = 999_999_999.99;

function clean(value: string | number | null | undefined, max: number): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, max);
}

/**
 * Separa "Via Parco 4" in via e numero civico. Se il numero non e'
 * riconoscibile resta tutto nella via e il numero e' vuoto (ammesso dallo
 * standard: il numero puo' essere consegnato insieme alla via).
 */
export function splitStreetAndNumber(value: string | null | undefined): {
  street: string;
  buildingNumber: string;
} {
  const text = clean(value, 120);
  if (!text) return { street: "", buildingNumber: "" };

  const match = text.match(
    /^(.*?\D)[\s,]+(\d+\s?[a-zA-Z]?(?:\s?[/-]\s?\d+\s?[a-zA-Z]?)?)$/,
  );
  if (match) {
    return {
      street: clean(match[1].replace(/[,\s]+$/, ""), 70),
      buildingNumber: clean(match[2], 16),
    };
  }
  return { street: clean(text, 70), buildingNumber: "" };
}

export function buildQrBillAddress(input: {
  name: string | null | undefined;
  streetLine: string | null | undefined;
  postalCode: string | number | null | undefined;
  town: string | null | undefined;
  country?: string | null;
}): QrBillAddress | null {
  const name = clean(input.name, 70);
  const postalCode = clean(input.postalCode, 16);
  const town = clean(input.town, 35);
  const countryRaw = clean(input.country, 2).toUpperCase();
  const country = /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : "CH";

  // Indirizzo strutturato: nome, NPA, localita' e paese sono obbligatori.
  if (!name || !postalCode || !town) return null;

  const { street, buildingNumber } = splitStreetAndNumber(input.streetLine);
  return { name, street, buildingNumber, postalCode, town, country };
}

/** Controlli bloccanti: se ne fallisce uno la sezione pagamento non si stampa. */
export function validateQrBillData(data: QrBillData): string[] {
  const problems: string[] = [];

  if (!isValidSwissIban(data.iban)) {
    problems.push("IBAN del mittente mancante o non valido (serve CH o LI)");
  }
  if (!data.creditor.name || !data.creditor.postalCode || !data.creditor.town) {
    problems.push("indirizzo del mittente incompleto (nome, NPA, localita')");
  }
  if (
    !Number.isFinite(data.amount) ||
    data.amount <= 0 ||
    data.amount > QR_BILL_MAX_AMOUNT
  ) {
    problems.push("importo assente o fuori dai limiti");
  }

  const qrIban = isQrIban(data.iban);
  if (qrIban && data.referenceType !== "QRR") {
    problems.push("con un QR-IBAN serve un riferimento QR");
  }
  if (!qrIban && data.referenceType === "QRR") {
    problems.push("il riferimento QR richiede un QR-IBAN");
  }
  if (data.referenceType === "QRR" && !isValidQrReference(data.reference)) {
    problems.push("riferimento QR non valido");
  }
  if (
    data.referenceType === "SCOR" &&
    !isValidCreditorReference(data.reference)
  ) {
    problems.push("riferimento SCOR non valido");
  }

  return problems;
}

function addressLines(address: QrBillAddress | null): string[] {
  if (!address) return ["", "", "", "", "", "", ""];
  return [
    "S",
    address.name,
    address.street,
    address.buildingNumber,
    address.postalCode,
    address.town,
    address.country,
  ];
}

/** Testo codificato nel QR: elementi separati da LF, ultimo elemento "EPD". */
export function buildQrBillPayload(data: QrBillData): string {
  const lines = [
    "SPC",
    "0200",
    "1",
    normalizeIban(data.iban),
    ...addressLines(data.creditor),
    // Creditore finale: riservato, sempre vuoto.
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    data.amount.toFixed(2),
    data.currency,
    ...addressLines(data.debtor),
    data.referenceType,
    data.referenceType === "NON" ? "" : data.reference.replace(/\s+/g, ""),
    clean(data.message, 140),
    "EPD",
  ];
  return lines.join("\n");
}

/** Importo per la stampa: "1 590.00" (spazio come separatore delle migliaia). */
export function formatQrBillAmount(amount: number): string {
  const [integer, decimals] = amount.toFixed(2).split(".");
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}.${decimals}`;
}
