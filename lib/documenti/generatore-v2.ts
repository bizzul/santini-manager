/**
 * Generatore documenti v2 (mockup 25–26): regole pure dei passi 1 e 2.
 * Nessun React, nessun database.
 */
import { calcolaTotaleRiga, roundCurrency } from "@/lib/documenti/calcolo-totali";
import { groupRigheByCapitolo, salutationFor } from "@/lib/documenti/layout-v2/model";
import { sellProductIdOfRiga } from "@/lib/documenti/layout-v2/build-input";
import type { RigaArricchita } from "@/validation/documenti/extracted-document";
import { isCommercialType } from "@/lib/documenti/document-types";
import { assignArtCodes } from "@/lib/documenti/art-codes";

type ClienteLike = {
  businessName?: string | null;
  individualFirstName?: string | null;
  individualLastName?: string | null;
  individualTitle?: string | null;
  address?: string | null;
  city?: string | null;
  zipCode?: number | string | null;
  email?: string | null;
  contactPeople?: Array<{ name?: string | null; role?: string | null; email?: string | null; phone?: string | null }> | null;
};

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

/** Persone a cui intestare il documento («Alla cortese attenzione di»), senza doppioni. */
export function contactOptions(c: ClienteLike): string[] {
  const out: string[] = [];
  for (const p of c.contactPeople ?? []) {
    const name = clean(p?.name);
    if (name && !out.includes(name)) out.push(name);
  }
  const person = [clean(c.individualFirstName), clean(c.individualLastName)].filter(Boolean).join(" ");
  if (person) {
    const titled = clean(c.individualTitle) ? `${clean(c.individualTitle)} ${person}` : person;
    if (!out.includes(titled)) out.push(titled);
  }
  return out;
}

/** Righe del riquadro del cliente: indirizzo, e-mail, telefoni delle persone. Solo ciò che c'è. */
export function clientSummaryLines(c: ClienteLike): string[] {
  const luogo = [clean(c.zipCode), clean(c.city)].filter(Boolean).join(" ");
  const indirizzo = [clean(c.address), luogo].filter(Boolean).join(", ");
  const lines = [indirizzo, clean(c.email)].filter(Boolean);
  const phones = (c.contactPeople ?? []).map((p) => clean(p?.phone)).filter(Boolean);
  if (phones[0]) lines.push(phones[0]);
  return lines;
}

/** Apertura come la stampa il PDF v2 («Gentile …,»). */
export function salutationPreview(aca: string | null | undefined): string {
  return salutationFor({ aca: aca ?? null });
}

/** Riga senza prezzo: da quotare (dal listino al passo 3, o a mano). */
export function isDaQuotare(r: Pick<RigaArricchita, "prezzoUnitario" | "calcolo">): boolean {
  return !(Number(r.prezzoUnitario) > 0) || r.calcolo?.stato === "da_quotare";
}

export function rowTotal(r: Pick<RigaArricchita, "quantita" | "prezzoUnitario" | "sconto">, tipo: string): number {
  const q = Number(r.quantita) || 0;
  const p = Number(r.prezzoUnitario) || 0;
  return calcolaTotaleRiga(q, p, r.sconto ?? null, tipo);
}

/** «7 righe · 1 da quotare» e totale netto delle righe con prezzo. */
export function righeSummary(righe: RigaArricchita[], tipo: string) {
  const daQuotare = righe.filter((r) => isDaQuotare(r)).length;
  const netto = roundCurrency(righe.filter((r) => !isDaQuotare(r)).reduce((s, r) => s + rowTotal(r, tipo), 0));
  return { count: righe.length, daQuotare, netto };
}

export type GruppoPosizioniV2 = {
  numero: number;
  nome: string;
  totale: number;
  /** Indici nel campo `righe` del modulo, nell'ordine e con la «Pos.» del PDF. */
  items: Array<{ index: number; pos: number }>;
};

/**
 * Posizioni raggruppate come le stampa il PDF v2 (capitolo = categoria del
 * prodotto di vendita; i nomi arrivano dall'anteprima). Stessa funzione del
 * renderer, così «Pos.» coincide.
 */
export function groupPosizioni(
  righe: RigaArricchita[],
  capitoli: Record<string, string>,
  tipo: string,
): GruppoPosizioniV2[] {
  const tagged = righe.map((r, index) => {
    const spId = sellProductIdOfRiga({
      articolo_id: r.articoloId != null ? String(r.articoloId) : null,
      articolo_source: r.articoloSource ?? null,
    });
    return {
      descrizione: r.descrizione,
      totaleRiga: isDaQuotare(r) ? 0 : rowTotal(r, tipo),
      capitolo: spId ? (capitoli[spId] ?? null) : null,
      index,
    };
  });
  return groupRigheByCapitolo(tagged).map((cap) => ({
    numero: cap.numero,
    nome: cap.nome,
    totale: cap.subtotale,
    items: cap.righe.map((r) => ({ index: (r as unknown as { index: number }).index, pos: r.pos })),
  }));
}

/** Etichetta delle misure dalla configurazione («1000 × 2150 mm»), o null. */
export function misureLabel(conf: RigaArricchita["configurazione"]): string | null {
  const l = Number(conf?.larghezzaMm) || 0;
  const h = Number(conf?.altezzaMm) || 0;
  if (!(l > 0 && h > 0)) return null;
  return `${l} × ${h} mm`;
}

/* -------------------------------------------------------------------------- */
/* Passo 1: bozza di cliente e oggetto                                          */
/* -------------------------------------------------------------------------- */

export type DestinatarioModeV2 = "cliente" | "fornitore" | "manuale";

export type GeneratoreDraftV2 = {
  tipoDocumento: string;
  destMode: DestinatarioModeV2;
  entityId: number | null;
  ragioneSociale: string;
  aca: string;
  via: string;
  cap: string;
  citta: string;
  email: string;
  riferimento: string;
  ordine: string;
  oggetto: string;
  taskId: number | null;
  /** Codice del progetto collegato, per mostrarlo («26-214»). */
  progettoCodice: string | null;
  /** Solo nuova offerta senza progetto: va in `Task.luogo` della card che nasce. */
  indirizzoLavori: string;
  /**
   * La card è nata con il primo salvataggio di questo documento (bozza o
   * definitivo): i salvataggi successivi la aggiornano, indirizzo compreso.
   */
  progettoNato: boolean;
};

/** Tipi in prima fila nel passo 1 (controllo a schermo dell'11.12.2026). */
export const TIPI_PRIMA_FILA_V2 = ["OFFERTA", "CONFERMA", "FATTURA_ACCONTO", "FATTURA_FINALE", "FATTURA"] as const;

/** Prima fila nell'ordine fisso, il resto nel menù «Altro» (ordine di oggi). */
export function tipiDocumentoV2<T extends { id: string }>(tipi: T[]): { primari: T[]; altri: T[] } {
  const primari = TIPI_PRIMA_FILA_V2.map((id) => tipi.find((t) => t.id === id)).filter((t): t is T => Boolean(t));
  const altri = tipi.filter((t) => !(TIPI_PRIMA_FILA_V2 as readonly string[]).includes(t.id));
  return { primari, altri };
}

/**
 * Colonna «Art.» del passo 2: il codice che il PDF stamperà. Nei documenti
 * commerciali è posizionale (HO-01, HO-02, TR-01 per il trasporto), assegnato
 * al salvataggio da `prepareDocumentoForPersist`; negli altri il codice della
 * riga o quello interno della configurazione.
 */
export function codiciArtEditor(
  tipoDocumento: string,
  righe: Array<{ isTrasporto?: boolean | null; art?: string | null; configurazione?: { internalCode?: string | null } | null }>,
): string[] {
  if (isCommercialType(tipoDocumento)) {
    return assignArtCodes(righe.map((r) => ({ isTrasporto: Boolean(r.isTrasporto) })));
  }
  return righe.map((r) => r.art ?? r.configurazione?.internalCode ?? "");
}

export function emptyDraftV2(over: Partial<GeneratoreDraftV2> = {}): GeneratoreDraftV2 {
  return {
    tipoDocumento: "OFFERTA",
    destMode: "cliente",
    entityId: null,
    ragioneSociale: "",
    aca: "",
    via: "",
    cap: "",
    citta: "",
    email: "",
    riferimento: "",
    ordine: "",
    oggetto: "",
    taskId: null,
    progettoCodice: null,
    indirizzoLavori: "",
    progettoNato: false,
    ...over,
  };
}

export function clientDisplayNameV2(c: ClienteLike & { id?: number }): string {
  return (
    clean(c.businessName) ||
    [clean(c.individualFirstName), clean(c.individualLastName)].filter(Boolean).join(" ") ||
    (c.id != null ? `Cliente #${c.id}` : "")
  );
}

/** Dati del destinatario presi dall'anagrafica del cliente (a.c.a.: prima persona di contatto). */
export function draftWithCliente(
  draft: GeneratoreDraftV2,
  c: (ClienteLike & { id: number }) | null | undefined,
): GeneratoreDraftV2 {
  if (!c) return { ...draft, entityId: null };
  return {
    ...draft,
    destMode: "cliente",
    entityId: c.id,
    ragioneSociale: clientDisplayNameV2(c),
    aca: contactOptions(c)[0] ?? "",
    via: clean(c.address),
    cap: clean(c.zipCode),
    citta: clean(c.city),
    email: clean(c.email),
  };
}

type FornitoreLike = {
  id: number;
  name: string;
  address?: string | null;
  cap?: number | string | null;
  location?: string | null;
  email?: string | null;
  contact?: string | null;
};

export function draftWithFornitore(draft: GeneratoreDraftV2, s: FornitoreLike | null | undefined): GeneratoreDraftV2 {
  if (!s) return { ...draft, entityId: null };
  return {
    ...draft,
    destMode: "fornitore",
    entityId: s.id,
    ragioneSociale: clean(s.name),
    aca: clean(s.contact),
    via: clean(s.address),
    cap: clean(s.cap),
    citta: clean(s.location),
    email: clean(s.email),
  };
}

/** Cosa manca per passare al passo 2. */
export function missingForStep1(draft: GeneratoreDraftV2): string[] {
  const missing: string[] = [];
  if (!draft.ragioneSociale.trim()) missing.push(draft.destMode === "fornitore" ? "fornitore" : "cliente");
  if (!draft.oggetto.trim()) missing.push("oggetto");
  return missing;
}

/** Bozza del passo 1 nel formato del wizard (`BozzaPasso1`). */
export function draftToBozza(draft: GeneratoreDraftV2) {
  const opt = (v: string) => (v.trim() ? v.trim() : null);
  return {
    tipoDocumento: draft.tipoDocumento,
    destinatario: {
      tipo: draft.destMode,
      entityId: draft.destMode !== "manuale" ? draft.entityId : null,
      ragioneSociale: draft.ragioneSociale.trim(),
      aca: opt(draft.aca),
      via: opt(draft.via),
      cap: opt(draft.cap),
      citta: opt(draft.citta),
      email: opt(draft.email),
      riferimento: opt(draft.riferimento),
      ordine: draft.tipoDocumento === "CONFERMA" ? opt(draft.ordine) : null,
    },
    oggetto: draft.oggetto.trim(),
    taskId: draft.taskId,
    indirizzoLavori: creaNuovoProgetto(draft) || draft.progettoNato ? opt(draft.indirizzoLavori) : null,
  };
}

/**
 * Generatore v2 riaperto su un documento salvato («Modifica» di un'offerta in
 * bozza dall'elenco): la bozza del passo 1 dai dati del documento.
 */
export function draftDaDocumento(
  documento: {
    tipoDocumento: string;
    oggetto?: string | null;
    destinatario: {
      clienteId?: number | null;
      fornitoreId?: number | null;
      ragioneSociale?: string | null;
      aca?: string | null;
      via?: string | null;
      cap?: string | number | null;
      citta?: string | null;
      email?: string | null;
      riferimento?: string | null;
      ordine?: string | null;
    };
  },
  progetto: { taskId: number | null; progettoCodice?: string | null },
): GeneratoreDraftV2 {
  const d = documento.destinatario;
  const destMode: DestinatarioModeV2 =
    d.clienteId != null ? "cliente" : d.fornitoreId != null ? "fornitore" : "manuale";
  return emptyDraftV2({
    tipoDocumento: documento.tipoDocumento,
    destMode,
    entityId: d.clienteId ?? d.fornitoreId ?? null,
    ragioneSociale: clean(d.ragioneSociale),
    aca: clean(d.aca),
    via: clean(d.via),
    cap: clean(d.cap),
    citta: clean(d.citta),
    email: clean(d.email),
    riferimento: clean(d.riferimento),
    ordine: clean(d.ordine),
    oggetto: clean(documento.oggetto),
    taskId: progetto.taskId,
    progettoCodice: progetto.progettoCodice ?? null,
  });
}

/**
 * Strada unica (L2-6): un'offerta senza progetto e con il cliente
 * dall'anagrafica crea al salvataggio la sua card nel Kanban Offerte
 * (`shouldCreateOfferTaskForDocument`, regola di oggi). Card e documento
 * nascono insieme.
 */
export function creaNuovoProgetto(
  draft: Pick<GeneratoreDraftV2, "tipoDocumento" | "taskId" | "destMode" | "entityId">,
): boolean {
  return (
    draft.tipoDocumento === "OFFERTA" &&
    draft.taskId == null &&
    draft.destMode === "cliente" &&
    draft.entityId != null
  );
}

/** Frase sotto il campo «Progetto» del passo 1. */
export function progettoHint(
  draft: Pick<GeneratoreDraftV2, "tipoDocumento" | "taskId" | "destMode" | "entityId" | "progettoCodice"> & {
    progettoNato?: boolean;
  },
): string | null {
  if (draft.tipoDocumento === "OFFERTA") {
    if (draft.progettoNato) return "Card creata nel Kanban Offerte con il primo salvataggio: si aggiorna a ogni salvataggio.";
    if (draft.taskId != null) return "L'offerta si aggiunge ai documenti di questo progetto.";
    if (creaNuovoProgetto(draft)) {
      return "Al primo salvataggio, anche in bozza, nasce la card nel Kanban Offerte collegata a questa offerta.";
    }
    return "L'offerta si salva solo con un cliente dell'anagrafica: sceglilo o crealo.";
  }
  if (draft.tipoDocumento === "PREVENTIVO") {
    return "Collega il preventivo a una card del Kanban Offerte, o lascialo senza progetto.";
  }
  return draft.taskId == null
    ? "Nessun progetto collegato: apri il generatore dalla scheda del progetto per collegarlo."
    : null;
}

/**
 * «Nuova offerta» con UI v2 (Kanban Offerte, scheda cliente, Documenti):
 * apre il generatore senza progetto; la card nasce al salvataggio.
 */
export function newOfferHref(domain: string, clientId?: number | null): string {
  const params = new URLSearchParams({ genera: "OFFERTA" });
  if (clientId) params.set("cliente", String(clientId));
  return `/sites/${domain}/documenti?${params.toString()}`;
}
