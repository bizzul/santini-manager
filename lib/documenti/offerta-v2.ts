/**
 * Offerta dal generatore v2 (L2-6, decisioni di Matteo dell'11.12.2026):
 * funzioni pure.
 *
 * - L'offerta si salva solo con un cliente dell'anagrafica (la card ha
 *   bisogno di `clientId`; un cliente creato in automatico farebbe doppioni).
 * - Primo salvataggio, bozza o definitivo: nascono insieme la card nel Kanban
 *   Offerte (colonna «Elaborazione», o la prima colonna non «To do») e il
 *   documento. I salvataggi successivi aggiornano gli stessi.
 * - In bozza la card è `is_draft` (la card v2 mostra «Bozza»); il numero si
 *   assegna solo al passaggio a definitivo.
 */
import { calcolaTotaliDocumento } from "@/lib/documenti/calcolo-totali";

export const ORIGINE_GENERATORE_V2 = "generatore_v2" as const;

export const MESSAGGIO_CLIENTE_ANAGRAFICA = "Scegli il cliente dall'anagrafica o crealo.";

export const MESSAGGIO_BOZZA_FATTURE =
  "Le fatture d'acconto e finali non si salvano in bozza: si emettono quando sono pronte.";

export const MESSAGGIO_GIA_DEFINITIVO =
  "Il documento è già definitivo: non può tornare in bozza.";

/** Perché il salvataggio dal generatore v2 è bloccato; null se si può salvare. */
export function bloccoSalvataggioV2(documento: {
  tipoDocumento: string;
  destinatario: { clienteId?: number | null };
}): string | null {
  if (documento.tipoDocumento === "OFFERTA" && documento.destinatario.clienteId == null) {
    return MESSAGGIO_CLIENTE_ANAGRAFICA;
  }
  return null;
}

type Colonna = { id: number; title?: string | null; identifier?: string | null; position?: number | null };

const testo = (c: Colonna) => `${c.identifier ?? ""} ${c.title ?? ""}`.toUpperCase();
const isToDo = (c: Colonna) => /\bTO\s*-?\s*DO\b|\bTODO\b/.test(testo(c));

/** Colonna della card nuova: «Elaborazione», altrimenti la prima non «To do». */
export function colonnaOffertaV2<C extends Colonna>(colonne: C[]): C | null {
  const ordinate = [...colonne].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  return (
    ordinate.find((c) => testo(c).includes("ELABORAZ")) ??
    ordinate.find((c) => !isToDo(c)) ??
    ordinate[0] ??
    null
  );
}

// ---------- Cliente nuovo: doppioni ----------

export type ClienteNome = {
  id: number;
  businessName?: string | null;
  individualFirstName?: string | null;
  individualLastName?: string | null;
  city?: string | null;
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[,'’"-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Nomi con cui un cliente si riconosce (ragione sociale, nome e cognome nei due ordini). */
function nomiCliente(c: Omit<ClienteNome, "id" | "city">): string[] {
  const ragione = norm(c.businessName ?? "");
  const nome = norm(c.individualFirstName ?? "");
  const cognome = norm(c.individualLastName ?? "");
  return [ragione, [nome, cognome].filter(Boolean).join(" "), [cognome, nome].filter(Boolean).join(" ")].filter(
    Boolean,
  );
}

/**
 * Cliente già in anagrafica con lo stesso nome (maiuscole, accenti e
 * punteggiatura non contano). Null se non c'è.
 */
export function clienteDoppione<C extends ClienteNome>(
  clienti: C[],
  nuovo: Omit<ClienteNome, "id" | "city">,
): C | null {
  const cercati = new Set(nomiCliente(nuovo));
  if (!cercati.size) return null;
  return clienti.find((c) => nomiCliente(c).some((n) => cercati.has(n))) ?? null;
}

/** «Esiste già Rossi SA, Bellinzona: usarlo?» */
export function domandaDoppione(c: ClienteNome): string {
  const nome =
    (c.businessName ?? "").trim() ||
    [c.individualFirstName, c.individualLastName].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");
  const citta = (c.city ?? "").trim();
  return `Esiste già ${nome}${citta ? `, ${citta}` : ""}: usarlo?`;
}

// ---------- Card che segue il documento ----------

type DocumentoCard = {
  tipoDocumento: string;
  oggetto: string;
  destinatario: { clienteId?: number | null };
  righe?: { quantita: number; prezzoUnitario: number; sconto: number | null }[];
  totali?: { totNetto: number; iva: number; totaleCHF: number } | null;
  indirizzoLavori?: string | null;
};

/**
 * Campi della card collegata da aggiornare a ogni salvataggio successivo:
 * titolo, valore, cliente; indirizzo solo se scritto. Mai la colonna né
 * `is_draft` («Bozza» lo toglie lo spostamento della card, come oggi).
 * Valore = totale IVA inclusa, come alla creazione (`offerSellPriceFromDocument`).
 */
export function aggiornamentoCardV2(documento: DocumentoCard, opzioni: { nome: string }): Record<string, unknown> {
  const totali =
    documento.totali ??
    (documento.righe?.length ? calcolaTotaliDocumento(documento.righe, documento.tipoDocumento) : undefined);
  return {
    name: opzioni.nome,
    clientId: documento.destinatario.clienteId ?? null,
    sellPrice: totali?.totaleCHF ?? totali?.totNetto ?? 0,
    ...(documento.indirizzoLavori?.trim() ? { luogo: documento.indirizzoLavori.trim() } : {}),
  };
}
