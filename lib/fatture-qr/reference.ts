/**
 * Funzioni pure per IBAN e riferimenti di pagamento della QR-fattura svizzera.
 *
 * - IBAN normale  -> riferimento SCOR (Creditor Reference ISO 11649, "RF..")
 * - QR-IBAN       -> riferimento QR (27 cifre, cifra di controllo modulo 10 ricorsivo)
 */

export type QrReferenceType = "QRR" | "SCOR" | "NON";

export function normalizeIban(iban: string | null | undefined): string {
  return (iban ?? "").replace(/\s+/g, "").toUpperCase();
}

function mod97(numeric: string): number {
  let remainder = 0;
  for (const char of numeric) {
    remainder = (remainder * 10 + (char.charCodeAt(0) - 48)) % 97;
  }
  return remainder;
}

function lettersToDigits(value: string): string {
  let out = "";
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code >= 48 && code <= 57) {
      out += char;
    } else if (code >= 65 && code <= 90) {
      out += String(code - 55);
    } else {
      return "";
    }
  }
  return out;
}

/** La QR-fattura ammette solo IBAN svizzeri o del Liechtenstein (21 caratteri). */
export function isValidSwissIban(iban: string | null | undefined): boolean {
  const value = normalizeIban(iban);
  if (!/^(CH|LI)[0-9]{2}[0-9A-Z]{17}$/.test(value)) return false;
  const rearranged = lettersToDigits(value.slice(4) + value.slice(0, 4));
  if (!rearranged) return false;
  return mod97(rearranged) === 1;
}

/** QR-IBAN: identificazione istituto (IID) tra 30000 e 31999. */
export function isQrIban(iban: string | null | undefined): boolean {
  const value = normalizeIban(iban);
  if (value.length !== 21) return false;
  const iid = Number(value.slice(4, 9));
  return Number.isInteger(iid) && iid >= 30000 && iid <= 31999;
}

export function formatIban(iban: string): string {
  return normalizeIban(iban).replace(/(.{4})/g, "$1 ").trim();
}

const MOD10_TABLE = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];

export function mod10RecursiveCheckDigit(digits: string): number {
  let carry = 0;
  for (const char of digits) {
    carry = MOD10_TABLE[(carry + (char.charCodeAt(0) - 48)) % 10];
  }
  return (10 - carry) % 10;
}

/** Riferimento QR a 27 cifre a partire da una base numerica (max 26 cifre). */
export function buildQrReference(base: string): string | null {
  const digits = base.replace(/\D/g, "");
  if (!digits || digits.length > 26) return null;
  const padded = digits.padStart(26, "0");
  return `${padded}${mod10RecursiveCheckDigit(padded)}`;
}

export function isValidQrReference(reference: string): boolean {
  const value = reference.replace(/\s+/g, "");
  if (!/^[0-9]{27}$/.test(value)) return false;
  return mod10RecursiveCheckDigit(value.slice(0, 26)) === Number(value[26]);
}

/** Creditor Reference ISO 11649 a partire da una base alfanumerica (max 21). */
export function buildCreditorReference(base: string): string | null {
  const body = base.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  if (!body || body.length > 21) return null;
  const numeric = lettersToDigits(`${body}RF00`);
  if (!numeric) return null;
  const check = 98 - mod97(numeric);
  return `RF${String(check).padStart(2, "0")}${body}`;
}

export function isValidCreditorReference(reference: string): boolean {
  const value = reference.replace(/\s+/g, "").toUpperCase();
  if (!/^RF[0-9]{2}[0-9A-Z]{1,21}$/.test(value)) return false;
  const numeric = lettersToDigits(value.slice(4) + value.slice(0, 4));
  if (!numeric) return false;
  return mod97(numeric) === 1;
}

/** Formattazione per la stampa: QRR "2+5x5", SCOR a gruppi di 4. */
export function formatReference(
  reference: string,
  type: QrReferenceType,
): string {
  const value = reference.replace(/\s+/g, "");
  if (type === "QRR") {
    return `${value.slice(0, 2)} ${value
      .slice(2)
      .replace(/(.{5})/g, "$1 ")
      .trim()}`;
  }
  if (type === "SCOR") {
    return value.replace(/(.{4})/g, "$1 ").trim();
  }
  return value;
}

/**
 * Riferimento deterministico ricavato dal numero documento ("26 - 004").
 * Deterministico = nessuna colonna nuova: lo stesso numero produce sempre
 * lo stesso riferimento, quindi l'incasso si riconcilia sul numero fattura.
 */
export function buildReferenceForDocument(
  iban: string,
  numeroDocumento: string | null | undefined,
): { type: QrReferenceType; reference: string } {
  const base = (numeroDocumento ?? "").replace(/[^0-9A-Za-z]/g, "");

  if (isQrIban(iban)) {
    const reference = buildQrReference(base);
    // Con QR-IBAN il riferimento QR e' obbligatorio: senza base valida
    // il chiamante deve rinunciare alla sezione pagamento.
    return reference
      ? { type: "QRR", reference }
      : { type: "QRR", reference: "" };
  }

  const reference = buildCreditorReference(base);
  return reference
    ? { type: "SCOR", reference }
    : { type: "NON", reference: "" };
}
