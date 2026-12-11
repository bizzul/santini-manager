/**
 * Fixture ZZTEST per l'impaginazione PDF v2: solo in memoria, mai nel database.
 * Dati inventati; nessun dato reale di una ditta.
 */
import type { LayoutV2DocRow, LayoutV2RigaRow, LayoutV2TaskRow } from "@/lib/documenti/layout-v2";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import type { DocumentoRiepilogo } from "@/lib/documenti/layout-v2/fatture";


export const ZZTEST_TEMPLATE: Pick<DocumentTemplate, "mittente" | "banca" | "colori" | "testiDocumenti"> = {
  mittente: {
    ragioneSociale: "ZZTEST Falegnameria SA",
    via: "Via delle Prove 1",
    cap: "6500",
    citta: "Bellinzona",
    iva: "CHE-000.000.000 IVA",
    telefono: "+41 91 000 00 00",
    email: "info@zztest.example",
    sito: "www.zztest.example",
  },
  banca: { nome: "Banca ZZTEST", iban: "CH44 3199 9123 0008 8901 2" },
  colori: { primario: "#F4A100" },
  testiDocumenti: {
    firmatario: "Luca Zztest, ufficio tecnico",
    OFFERTA: { validita: "30 giorni dalla data dell'offerta." },
  },
};

/** Stesso template senza telefono, sito, firmatario e validità: quelle righe non si stampano. */
export const ZZTEST_TEMPLATE_SENZA_CONTATTI: Pick<DocumentTemplate, "mittente" | "banca" | "colori" | "testiDocumenti"> = {
  ...ZZTEST_TEMPLATE,
  testiDocumenti: undefined,
  mittente: {
    ragioneSociale: "ZZTEST Falegnameria SA",
    via: "Via delle Prove 1",
    cap: "6500",
    citta: "Bellinzona",
    iva: "CHE-000.000.000 IVA",
    email: "info@zztest.example",
  },
};

export const ZZTEST_CATEGORIE = new Map<string, string>([
  ["9001", "Porte"],
  ["9002", "Serramenti"],
  ["9003", "Accessori"],
  ["9004", "Posa"],
]);

const sp = (id: string) => ({ articolo_id: id, articolo_source: "sell_product" });

export const ZZTEST_RIGHE: LayoutV2RigaRow[] = [
  {
    ...sp("9001"),
    art: "POR-0012-LEG",
    descrizione: "Porta d'entrata in rovere, 1 anta",
    descrizione_estesa:
      "Porta d'entrata in rovere massello, spessore 68 mm, pannello liscio con fresature orizzontali. Serratura multipunto a 3 punti, cilindro di sicurezza con 5 chiavi, soglia a taglio termico, doppia guarnizione perimetrale. Trattamento a olio naturale incolore.",
    misure: "Luce netta L 1000 × H 2150 mm",
    unita: "pz",
    quantita: 1,
    prezzo_unitario: 6850,
    totale_riga: 6850,
  },
  {
    ...sp("9001"),
    art: "POR-0031-LEG",
    descrizione: "Porta interna cantina, 1 anta",
    descrizione_estesa:
      "Porta interna tamburata, rivestimento laminato bianco, telaio in abete laccato. Cerniere a scomparsa, serratura a cilindro.",
    misure: "Luce netta L 800 × H 2000 mm",
    unita: "pz",
    quantita: 1,
    prezzo_unitario: 1480,
    totale_riga: 1480,
  },
  {
    ...sp("9002"),
    art: "SER-0104-LEG",
    descrizione: "Finestra 2 ante, legno-alluminio",
    descrizione_estesa:
      "Finestra in legno di pino lamellare con rivestimento esterno in alluminio, profilo IV 78. Vetro isolante triplo Ug 0.6 W/m²K, distanziatore caldo. Ferramenta con anta-ribalta sull'anta principale. Interno laccato bianco RAL 9016, esterno alluminio RAL 7016.",
    misure: "L 1200 × H 1400 mm",
    unita: "pz",
    quantita: 2,
    prezzo_unitario: 1690,
    totale_riga: 3380,
  },
  {
    ...sp("9002"),
    art: "SER-0101-LEG",
    descrizione: "Finestra 1 anta, legno-alluminio",
    descrizione_estesa: "Come posizione 3, ad un'anta con apertura anta-ribalta.",
    misure: "L 700 × H 1200 mm",
    unita: "pz",
    quantita: 2,
    prezzo_unitario: 1120,
    totale_riga: 2240,
  },
  {
    ...sp("9003"),
    art: "ACC-0207-LEG",
    descrizione: "Davanzale interno in rovere",
    descrizione_estesa:
      "Davanzale interno in rovere massello, spessore 26 mm, bordo arrotondato, trattamento a olio come la porta d'entrata.",
    misure: "Profondità 200 mm, lunghezze secondo le finestre",
    unita: "pz",
    quantita: 4,
    prezzo_unitario: 202.5,
    totale_riga: 810,
  },
  {
    ...sp("9004"),
    art: "POS-0002",
    descrizione: "Posa porte e finestre",
    descrizione_estesa:
      "Smontaggio dei serramenti esistenti, posa e fissaggio dei nuovi elementi, sigillatura perimetrale con nastri precompressi, regolazione e prova di funzionamento.",
    unita: "h",
    quantita: 32,
    prezzo_unitario: 95,
    totale_riga: 3040,
  },
  {
    art: "POS-0010",
    descrizione: "Smaltimento serramenti esistenti",
    descrizione_estesa: "Trasporto e smaltimento dei serramenti smontati presso centro autorizzato.",
    unita: "forf.",
    quantita: 1,
    prezzo_unitario: 650,
    totale_riga: 650,
    articolo_source: "none",
  },
];

/** Molte posizioni lunghe: capitoli che continuano su più pagine. */
export const ZZTEST_RIGHE_LUNGHE: LayoutV2RigaRow[] = Array.from({ length: 22 }, (_, i) => {
  const base = ZZTEST_RIGHE[i % 5];
  return {
    ...base,
    articolo_id: i < 12 ? "9002" : "9001",
    art: `${base.art}-${i + 1}`,
    descrizione_estesa: `${base.descrizione_estesa} ${i % 3 === 0 ? base.descrizione_estesa : ""}`.trim(),
  };
});

export const ZZTEST_DESTINATARIO = {
  ragioneSociale: "ZZTEST Immobiliare SA",
  aca: "Arch. Maria Prova",
  riferimento: "Arch. M. Prova",
  ordine: "e-mail del 24.09.2026",
  via: "Via Stazione 8",
  cap: "6600",
  citta: "Locarno",
};

export const ZZTEST_TASK: LayoutV2TaskRow = {
  luogo: "Via Cantonale 14, 6648 Minusio",
  termine_produzione: "2026-12-18",
  posa_data_inizio: "2027-01-12",
  posa_data_fine: "2027-01-14",
};

export function zztestDoc(
  tipo: "OFFERTA" | "CONFERMA",
  overrides: Partial<Omit<LayoutV2DocRow, "tipo_documento">> = {},
): LayoutV2DocRow & { tipo_documento: "OFFERTA" | "CONFERMA" } {
  return {
    tipo_documento: tipo,
    numero: tipo === "OFFERTA" ? "26 - 214" : "26 - 231",
    created_at: tipo === "OFFERTA" ? "2026-09-02T09:00:00Z" : "2026-09-24T09:00:00Z",
    oggetto: "ZZTEST Residenza Al Lago, app. 3 – porta d'entrata e finestre",
    destinatario: ZZTEST_DESTINATARIO,
    condizioni_pagamento: ["30 % alla conferma d'ordine (fattura d'acconto), saldo a collaudo, 30 giorni netto."],
    termine_fornitura: "6 settimane dalla conferma d'ordine e dalla verifica delle misure in cantiere.",
    note: "Non compreso: opere murarie, intonaci, tinteggi, ponteggi, allacciamenti elettrici.",
    tot_netto: 18450,
    iva: 1494.45,
    totale_chf: 19944.45,
    ...overrides,
  };
}

// ---------- Fatture (L2-3) ----------

export const ZZTEST_CONFERMA_DOC: DocumentoRiepilogo = {
  id: "zztest-conferma",
  tipo_documento: "CONFERMA",
  numero: "26 - 231",
  created_at: "2026-09-24T09:00:00Z",
  status: "final",
  tot_netto: 18450,
  iva: 1494.45,
  totale_chf: 19944.45,
  condizioni_pagamento: [
    "30 % alla conferma d'ordine (fattura d'acconto), saldo a collaudo, 30 giorni netto.",
  ],
};

export const ZZTEST_ACCONTO_DOC = {
  id: "zztest-acconto",
  tipo_documento: "FATTURA_ACCONTO" as const,
  numero: "26 - 240",
  created_at: "2026-10-01T09:00:00Z",
  status: "final",
  oggetto: "ZZTEST Residenza Al Lago, app. 3 – porta d'entrata e finestre",
  destinatario: ZZTEST_DESTINATARIO,
  condizioni_pagamento: ["10 giorni netto"],
  tot_netto: 5535,
  iva: 448.34,
  totale_chf: 5983.34,
};

export const ZZTEST_FINALE_DOC = {
  id: "zztest-finale",
  tipo_documento: "FATTURA_FINALE" as const,
  numero: "27 - 012",
  created_at: "2027-01-20T09:00:00Z",
  status: "final",
  oggetto: "ZZTEST Residenza Al Lago, app. 3 – porta d'entrata e finestre",
  destinatario: ZZTEST_DESTINATARIO,
  condizioni_pagamento: ["30 giorni netto"],
};

export const ZZTEST_SUPPLEMENTI: LayoutV2RigaRow[] = [
  {
    art: "SUP-0041",
    descrizione: "Maniglione esterno in acciaio inox, L 800 mm",
    descrizione_estesa: "Supplemento richiesto in cantiere il 14.01.2027, confermato dal cliente.",
    unita: "pz",
    quantita: 1,
    prezzo_unitario: 320,
    totale_riga: 320,
  },
];

export const ZZTEST_DOCUMENTI_CARD: DocumentoRiepilogo[] = [
  ZZTEST_CONFERMA_DOC,
  ZZTEST_ACCONTO_DOC,
];

export const ZZTEST_TASK_FATTURE = {
  ...ZZTEST_TASK,
  unique_code: "26-214",
  data_collaudo: "2027-01-15",
};
