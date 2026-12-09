/**
 * Ricava i dati della QR-fattura da un documento FATTURA e dal template
 * dello spazio (mittente + banca). Nessun dato nuovo a DB.
 */
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import {
  buildQrBillAddress,
  validateQrBillData,
  type QrBillData,
} from "@/lib/fatture-qr/payload";
import {
  buildReferenceForDocument,
  normalizeIban,
} from "@/lib/fatture-qr/reference";

export interface QrBillDocumentInput {
  template: Pick<DocumentTemplate, "mittente" | "banca">;
  numero: string | null | undefined;
  totaleCHF: number | null | undefined;
  destinatario: {
    ragioneSociale?: string | null;
    via?: string | null;
    cap?: string | number | null;
    citta?: string | null;
  };
  /** Paese del debitore (ISO 3166-1 alpha-2). Assente = CH. */
  debtorCountry?: string | null;
  /** Paese del mittente. Assente = CH. */
  creditorCountry?: string | null;
}

export type QrBillBuildResult =
  | { ok: true; data: QrBillData }
  | { ok: false; reasons: string[] };

export function buildQrBillDataFromDocument(
  input: QrBillDocumentInput,
): QrBillBuildResult {
  const iban = normalizeIban(input.template.banca.iban);

  const creditor = buildQrBillAddress({
    name: input.template.mittente.ragioneSociale,
    streetLine: input.template.mittente.via,
    postalCode: input.template.mittente.cap,
    town: input.template.mittente.citta,
    country: input.creditorCountry,
  });
  if (!creditor) {
    return {
      ok: false,
      reasons: ["indirizzo del mittente incompleto (nome, NPA, localita')"],
    };
  }

  // Debitore facoltativo: se l'indirizzo e' incompleto il campo resta da
  // compilare a mano (riquadro con angoli), la fattura esce comunque.
  const debtor = buildQrBillAddress({
    name: input.destinatario.ragioneSociale,
    streetLine: input.destinatario.via,
    postalCode: input.destinatario.cap,
    town: input.destinatario.citta,
    country: input.debtorCountry,
  });

  const { type, reference } = buildReferenceForDocument(iban, input.numero);
  const numero = (input.numero ?? "").trim();

  const data: QrBillData = {
    iban,
    creditor,
    debtor,
    amount: Math.round(Number(input.totaleCHF ?? 0) * 100) / 100,
    currency: "CHF",
    referenceType: type,
    reference,
    message: numero ? `Fattura ${numero}` : "",
  };

  const reasons = validateQrBillData(data);
  return reasons.length > 0 ? { ok: false, reasons } : { ok: true, data };
}
