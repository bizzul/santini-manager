/**
 * Impaginazione PDF v2 dei documenti (lotto 2, docs/ui-v2/DOCUMENTI-LAYOUT.md).
 * Ingresso del renderer: tutto già letto e normalizzato, nessun accesso al
 * database qui dentro. Si costruisce con `buildLayoutV2Input`.
 */
export type LayoutV2DocType = "OFFERTA" | "CONFERMA";

export type LayoutV2Mittente = {
  ragioneSociale: string;
  via?: string | null;
  cap?: string | null;
  citta?: string | null;
  iva?: string | null;
  telefono?: string | null;
  email?: string | null;
  sito?: string | null;
};

export type LayoutV2Banca = { nome?: string | null; iban?: string | null };

export type LayoutV2Destinatario = {
  ragioneSociale: string;
  aca?: string | null;
  /** «Vostro riferimento» (chiave `riferimento` in `documenti.destinatario`). */
  riferimento?: string | null;
  /** Solo conferma: «Vostro ordine» (chiave `ordine` in `documenti.destinatario`). */
  ordine?: string | null;
  via?: string | null;
  cap?: string | null;
  citta?: string | null;
};

export type LayoutV2Riga = {
  art?: string | null;
  /** Testo breve, in grassetto sulla prima riga. */
  descrizione: string;
  /** Testo lungo, dentro la colonna Descrizione. */
  descrizioneEstesa?: string | null;
  misure?: string | null;
  /** «Dati:» (DIN, Uw/Ud, persone e ore). Oggi senza fonte: vedi `rigaDatiFromConfigurazione`. */
  dati?: string | null;
  unita?: string | null;
  quantita?: number | null;
  prezzoUnitario?: number | null;
  sconto?: number | null;
  totaleRiga: number;
  /** Capitolo = categoria del prodotto; null = «Altre posizioni». */
  capitolo?: string | null;
};

export type LayoutV2Input = {
  tipo: LayoutV2DocType;
  numero?: string | null;
  /** Data del documento (ISO o aaaa-mm-gg). */
  data?: string | null;
  oggetto?: string | null;
  /** Indirizzo del cantiere (`Task.luogo`). */
  indirizzoCantiere?: string | null;
  /** Solo conferma: offerta di riferimento. */
  offertaRiferimento?: { numero?: string | null; data?: string | null } | null;
  /** Solo conferma: date della card. */
  produzioneEntro?: string | null;
  posaInizio?: string | null;
  posaFine?: string | null;
  destinatario: LayoutV2Destinatario;
  righe: LayoutV2Riga[];
  totali: { totNetto: number; iva: number; totaleCHF: number };
  condizioniPagamento?: string[] | null;
  termineFornitura?: string | null;
  note?: string | null;
  mittente: LayoutV2Mittente;
  banca: LayoutV2Banca;
  /** PNG del logo dello spazio, già scaricato. */
  logoPng?: Uint8Array | null;
  /** Colore d'accento dello spazio (`colori.primario`), es. "#1e3a5f". */
  accentColor?: string | null;
  /** Testi personalizzati dello spazio; se mancano, i testi predefiniti. */
  testi?: LayoutV2Testi | null;
};

export type LayoutV2Testi = {
  apertura?: string | null;
  saluti?: string | null;
  firmatario?: string | null;
  /** Solo offerta. */
  validita?: string | null;
  accettazione?: string | null;
  notaAccettazione?: string | null;
};
