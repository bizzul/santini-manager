/**
 * Costruisce l'ingresso del renderer v2 dai dati già letti (funzione pura).
 * La lettura dal database sta nella rotta PDF; qui nessun accesso.
 */
import { calcolaTotaleRiga, calcolaTotaliDocumento } from "@/lib/documenti/calcolo-totali";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import { rigaDatiFromConfigurazione } from "./model";
import type { LayoutV2DocType, LayoutV2Input, LayoutV2Riga } from "./types";

export const LAYOUT_V2_DOC_TYPES: readonly LayoutV2DocType[] = ["OFFERTA", "CONFERMA"];

export function isLayoutV2DocType(tipo: string | null | undefined): tipo is LayoutV2DocType {
  return (LAYOUT_V2_DOC_TYPES as readonly string[]).includes(tipo ?? "");
}

export type LayoutV2DocRow = {
  tipo_documento: string;
  numero?: string | null;
  created_at?: string | null;
  oggetto?: string | null;
  destinatario?: unknown;
  condizioni_pagamento?: string[] | null;
  termine_fornitura?: string | null;
  note?: string | null;
  tot_netto?: number | string | null;
  iva?: number | string | null;
  totale_chf?: number | string | null;
};

export type LayoutV2RigaRow = {
  art?: string | null;
  descrizione: string;
  descrizione_estesa?: string | null;
  misure?: string | null;
  unita?: string | null;
  quantita?: number | string | null;
  prezzo_unitario?: number | string | null;
  sconto?: number | string | null;
  totale_riga?: number | string | null;
  articolo_id?: string | null;
  articolo_source?: string | null;
  configurazione?: unknown;
};

export type LayoutV2TaskRow = {
  luogo?: string | null;
  termine_produzione?: string | null;
  posa_data_inizio?: string | null;
  posa_data_fine?: string | null;
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Id del prodotto di vendita da cui viene la riga (per il capitolo), se c'è. */
export function sellProductIdOfRiga(riga: Pick<LayoutV2RigaRow, "articolo_id" | "articolo_source">): string | null {
  if (riga.articolo_source !== "sell_product") return null;
  const id = str(riga.articolo_id);
  return id && /^\d+$/.test(id) ? id : null;
}

export function buildLayoutV2Input(args: {
  doc: LayoutV2DocRow & { tipo_documento: LayoutV2DocType };
  righe: LayoutV2RigaRow[];
  template: Pick<DocumentTemplate, "mittente" | "banca" | "colori" | "testiDocumenti">;
  task?: LayoutV2TaskRow | null;
  /** Nome della categoria per id del prodotto di vendita. */
  categoriaBySellProductId?: Map<string, string>;
  offertaRiferimento?: { numero?: string | null; data?: string | null } | null;
  logoPng?: Uint8Array | null;
}): LayoutV2Input {
  const { doc, template } = args;
  const tipo = doc.tipo_documento;
  const categorie = args.categoriaBySellProductId ?? new Map<string, string>();

  const righe: LayoutV2Riga[] = args.righe.map((r) => {
    const quantita = num(r.quantita);
    const prezzoUnitario = num(r.prezzo_unitario);
    const sconto = num(r.sconto);
    const totaleRiga =
      num(r.totale_riga) ?? calcolaTotaleRiga(quantita ?? 0, prezzoUnitario ?? 0, sconto, tipo);
    const spId = sellProductIdOfRiga(r);
    return {
      art: str(r.art),
      descrizione: r.descrizione ?? "",
      descrizioneEstesa: str(r.descrizione_estesa),
      misure: str(r.misure),
      dati: rigaDatiFromConfigurazione(r.configurazione),
      unita: str(r.unita),
      quantita,
      prezzoUnitario,
      sconto,
      totaleRiga,
      capitolo: spId ? (categorie.get(spId) ?? null) : null,
    };
  });

  const stored =
    num(doc.tot_netto) !== null
      ? { totNetto: num(doc.tot_netto)!, iva: num(doc.iva) ?? 0, totaleCHF: num(doc.totale_chf) ?? 0 }
      : null;
  const totali =
    stored ??
    calcolaTotaliDocumento(
      righe.map((r) => ({ quantita: r.quantita ?? 0, prezzoUnitario: r.prezzoUnitario ?? 0, sconto: r.sconto ?? null })),
      tipo,
    );

  const dest = (doc.destinatario ?? {}) as Record<string, unknown>;

  return {
    tipo,
    numero: str(doc.numero),
    data: str(doc.created_at),
    oggetto: str(doc.oggetto),
    indirizzoCantiere: str(args.task?.luogo),
    offertaRiferimento: tipo === "CONFERMA" ? (args.offertaRiferimento ?? null) : null,
    produzioneEntro: tipo === "CONFERMA" ? str(args.task?.termine_produzione) : null,
    posaInizio: tipo === "CONFERMA" ? str(args.task?.posa_data_inizio) : null,
    posaFine: tipo === "CONFERMA" ? str(args.task?.posa_data_fine) : null,
    destinatario: {
      ragioneSociale: str(dest.ragioneSociale) ?? "",
      aca: str(dest.aca),
      riferimento: str(dest.riferimento),
      ordine: tipo === "CONFERMA" ? str(dest.ordine) : null,
      via: str(dest.via),
      cap: str(dest.cap),
      citta: str(dest.citta),
    },
    righe,
    totali,
    condizioniPagamento: Array.isArray(doc.condizioni_pagamento) ? doc.condizioni_pagamento : [],
    termineFornitura: str(doc.termine_fornitura),
    note: str(doc.note),
    mittente: {
      ragioneSociale: template.mittente.ragioneSociale,
      via: template.mittente.via,
      cap: template.mittente.cap,
      citta: template.mittente.citta,
      iva: template.mittente.iva,
      telefono: template.mittente.telefono ?? null,
      email: template.mittente.email ?? null,
      sito: template.mittente.sito ?? null,
    },
    banca: { nome: template.banca.nome, iban: template.banca.iban },
    logoPng: args.logoPng ?? null,
    accentColor: template.colori?.primario ?? null,
    testi: {
      saluti: template.testiDocumenti?.saluti ?? null,
      firmatario: template.testiDocumenti?.firmatario ?? null,
      validita: tipo === "OFFERTA" ? (template.testiDocumenti?.OFFERTA?.validita ?? null) : null,
      apertura: template.testiDocumenti?.[tipo]?.apertura ?? null,
      accettazione: template.testiDocumenti?.[tipo]?.accettazione ?? null,
      notaAccettazione: template.testiDocumenti?.[tipo]?.notaAccettazione ?? null,
    },
  };
}
