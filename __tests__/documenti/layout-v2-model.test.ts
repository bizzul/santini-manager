import {
  ALTRE_POSIZIONI,
  buildLayoutV2Input,
  companyHeaderLines,
  conditionsBlock,
  documentInfoRows,
  footerParts,
  groupRigheByCapitolo,
  isLayoutV2DocType,
  layoutV2Filename,
  openingText,
  signatureTexts,
  DEFAULT_OPENING_TEXT,
  paginateFlow,
  recipientLines,
  rigaDatiFromConfigurazione,
  sellProductIdOfRiga,
  type FlowBlock,
} from "@/lib/documenti/layout-v2";
import {
  ZZTEST_CATEGORIE,
  ZZTEST_RIGHE,
  ZZTEST_TASK,
  ZZTEST_TEMPLATE,
  ZZTEST_TEMPLATE_SENZA_CONTATTI,
  zztestDoc,
} from "../fixtures/layout-v2-zztest";

const offerta = () =>
  buildLayoutV2Input({
    doc: zztestDoc("OFFERTA"),
    righe: ZZTEST_RIGHE,
    template: ZZTEST_TEMPLATE,
    task: ZZTEST_TASK,
    categoriaBySellProductId: ZZTEST_CATEGORIE,
  });

describe("layout v2: dati", () => {
  it("solo offerta e conferma passano dal renderer v2", () => {
    expect(isLayoutV2DocType("OFFERTA")).toBe(true);
    expect(isLayoutV2DocType("CONFERMA")).toBe(true);
    for (const t of ["FATTURA", "PREVENTIVO", "LETTERA_UFFICIALE", "", null]) {
      expect(isLayoutV2DocType(t)).toBe(false);
    }
  });

  it("capitoli per categoria, nell'ordine di comparsa, Altre posizioni per ultime", () => {
    const caps = groupRigheByCapitolo(offerta().righe);
    expect(caps.map((c) => [c.numero, c.nome, c.righe.map((r) => r.pos)])).toEqual([
      [1, "Porte", [1, 2]],
      [2, "Serramenti", [3, 4]],
      [3, "Accessori", [5]],
      [4, "Posa", [6]],
      [5, ALTRE_POSIZIONI, [7]],
    ]);
    expect(caps.map((c) => c.subtotale)).toEqual([8330, 5620, 810, 3040, 650]);
    const mixed = groupRigheByCapitolo([
      { descrizione: "a", totaleRiga: 1 },
      { descrizione: "b", totaleRiga: 2, capitolo: "Porte" },
    ]);
    expect(mixed.map((c) => c.nome)).toEqual(["Porte", ALTRE_POSIZIONI]);
  });

  it("capitolo solo da prodotti di vendita con id numerico", () => {
    expect(sellProductIdOfRiga({ articolo_id: "9001", articolo_source: "sell_product" })).toBe("9001");
    expect(sellProductIdOfRiga({ articolo_id: "9001", articolo_source: "inventory" })).toBeNull();
    expect(sellProductIdOfRiga({ articolo_id: "abc", articolo_source: "sell_product" })).toBeNull();
  });

  it("riga Dati: oggi nessuna fonte, aggancio su configurazione.dati", () => {
    expect(rigaDatiFromConfigurazione(null)).toBeNull();
    expect(rigaDatiFromConfigurazione({ larghezzaMm: 1000 })).toBeNull();
    expect(rigaDatiFromConfigurazione({ dati: " DIN destra " })).toBe("DIN destra");
    expect(rigaDatiFromConfigurazione({ dati: ["DIN destra", "", "Uw 0.9"] })).toBe("DIN destra · Uw 0.9");
    expect(offerta().righe.every((r) => r.dati === null)).toBe(true);
  });

  it("testata e piede: le righe senza dato non si stampano", () => {
    expect(companyHeaderLines(offerta().mittente).map((l) => l.text)).toEqual([
      "ZZTEST Falegnameria SA",
      "Via delle Prove 1 · 6500 Bellinzona",
      "Tel. +41 91 000 00 00",
      "info@zztest.example",
    ]);
    const senza = buildLayoutV2Input({ doc: zztestDoc("OFFERTA"), righe: [], template: ZZTEST_TEMPLATE_SENZA_CONTATTI });
    expect(companyHeaderLines(senza.mittente).map((l) => l.text)).toEqual([
      "ZZTEST Falegnameria SA",
      "Via delle Prove 1 · 6500 Bellinzona",
      "info@zztest.example",
    ]);
    expect(footerParts(senza, 1, 2)).toEqual({
      left: "ZZTEST Falegnameria SA · CHE-000.000.000 IVA",
      middle: "IBAN CH44 3199 9123 0008 8901 2",
      right: "Offerta 26 - 214 · Pagina 1 di 2",
      sito: "",
    });
  });

  it("dati del documento e destinatario", () => {
    const o = offerta();
    expect(documentInfoRows(o)).toEqual([
      { label: "Offerta N°", value: "26 - 214", strong: true },
      { label: "Data", value: "02.09.2026" },
      { label: "Oggetto", value: "ZZTEST Residenza Al Lago, app. 3 – porta d'entrata e finestre" },
      { label: "Indirizzo", value: "Via Cantonale 14, 6648 Minusio" },
      { label: "Vostro riferimento", value: "Arch. M. Prova" },
    ]);
    expect(recipientLines(o)).toEqual([
      "ZZTEST Immobiliare SA",
      "a.c.a. Arch. Maria Prova",
      "Via Stazione 8",
      "6600 Locarno",
    ]);
    const c = buildLayoutV2Input({
      doc: zztestDoc("CONFERMA"),
      righe: [],
      template: ZZTEST_TEMPLATE,
      task: ZZTEST_TASK,
      offertaRiferimento: { numero: "26 - 214", data: "2026-09-02" },
    });
    expect(documentInfoRows(c).map((r) => r.label)).toEqual([
      "Conferma d'ordine N°",
      "Data",
      "Vostro ordine",
      "Offerta",
      "Oggetto",
      "Indirizzo",
      "Vostro riferimento",
    ]);
    expect(documentInfoRows(c)[2]).toEqual({ label: "Vostro ordine", value: "e-mail del 24.09.2026" });
    expect(documentInfoRows(c)[3]).toEqual({ label: "Offerta", value: "26 - 214 del 02.09.2026" });
    const senzaRif = buildLayoutV2Input({
      doc: zztestDoc("OFFERTA", { destinatario: { ragioneSociale: "ZZTEST SA", ordine: "ignorato" } }),
      righe: [],
      template: ZZTEST_TEMPLATE,
    });
    expect(documentInfoRows(senzaRif).map((r) => r.label)).not.toContain("Vostro riferimento");
    expect(documentInfoRows(senzaRif).map((r) => r.label)).not.toContain("Vostro ordine");
  });

  it("apertura con appellativo a capo, senza frasi su prezzi e IVA", () => {
    const o = openingText(offerta());
    expect(o.salutation).toBe("Gentile Arch. Maria Prova,");
    expect(o.body).not.toMatch(/IVA|prezz/i);
    const senzaAca = buildLayoutV2Input({
      doc: zztestDoc("OFFERTA", { destinatario: { ragioneSociale: "ZZTEST SA" } }),
      righe: [],
      template: ZZTEST_TEMPLATE,
    });
    expect(openingText(senzaAca).salutation).toBe("Gentili signore e signori,");
  });

  it("testi: quelli dello spazio, altrimenti i predefiniti", () => {
    expect(signatureTexts(offerta())).toEqual({
      greeting: "Con i migliori saluti",
      company: "ZZTEST Falegnameria SA",
      signer: "Luca Zztest, ufficio tecnico",
      acceptanceTitle: "Accettazione dell'offerta",
      acceptanceNote: "Firmando accettate l'offerta e le condizioni indicate.",
    });
    const template = {
      ...ZZTEST_TEMPLATE,
      testiDocumenti: {
        saluti: "Cordiali saluti",
        OFFERTA: { apertura: "Testo offerta ZZTEST." },
        CONFERMA: { apertura: "Testo conferma ZZTEST.", notaAccettazione: "Ritornare firmata." },
      },
    };
    const o = buildLayoutV2Input({ doc: zztestDoc("OFFERTA"), righe: [], template });
    expect(openingText(o).body).toBe("Testo offerta ZZTEST.");
    expect(signatureTexts(o).greeting).toBe("Cordiali saluti");
    expect(signatureTexts(o).acceptanceTitle).toBe("Accettazione dell'offerta");
    const c = buildLayoutV2Input({ doc: zztestDoc("CONFERMA"), righe: [], template });
    expect(openingText(c).body).toBe("Testo conferma ZZTEST.");
    expect(signatureTexts(c)).toMatchObject({
      acceptanceTitle: "Per accettazione della conferma d'ordine",
      acceptanceNote: "Ritornare firmata.",
    });
    const vuoti = buildLayoutV2Input({
      doc: zztestDoc("OFFERTA"),
      righe: [],
      template: { ...ZZTEST_TEMPLATE, testiDocumenti: { OFFERTA: { apertura: "   " } } },
    });
    expect(openingText(vuoti).body).toBe(DEFAULT_OPENING_TEXT.OFFERTA);
  });

  it("condizioni: offerta e conferma (con date della card)", () => {
    expect(conditionsBlock(offerta())).toMatchObject({
      title: "Date, pagamento e condizioni",
      rows: [
        { label: "Pagamento" },
        { label: "Termine di fornitura" },
        { label: "Validità", value: "30 giorni dalla data dell'offerta." },
        { label: "Note" },
      ],
    });
    const senzaValidita = buildLayoutV2Input({ doc: zztestDoc("OFFERTA"), righe: [], template: ZZTEST_TEMPLATE_SENZA_CONTATTI });
    expect(conditionsBlock(senzaValidita)!.rows.map((r) => r.label)).not.toContain("Validità");
    const c = buildLayoutV2Input({ doc: zztestDoc("CONFERMA"), righe: [], template: ZZTEST_TEMPLATE, task: ZZTEST_TASK });
    const block = conditionsBlock(c)!;
    expect(block.title).toBe("Date, pagamento e condizioni");
    expect(block.rows.slice(0, 2)).toEqual([
      { label: "Produzione", value: "pronta entro il 18.12.2026" },
      { label: "Posa", value: "12.01.2027 – 14.01.2027" },
    ]);
    const vuota = buildLayoutV2Input({
      doc: zztestDoc("OFFERTA", { condizioni_pagamento: [], termine_fornitura: null, note: null }),
      righe: [],
      template: ZZTEST_TEMPLATE_SENZA_CONTATTI,
    });
    expect(conditionsBlock(vuota)).toBeNull();
  });

  it("totali: quelli salvati; se mancano, il calcolo esistente al centesimo", () => {
    expect(offerta().totali).toEqual({ totNetto: 18450, iva: 1494.45, totaleCHF: 19944.45 });
    const senza = buildLayoutV2Input({
      doc: zztestDoc("OFFERTA", { tot_netto: null, iva: null, totale_chf: null }),
      righe: [{ descrizione: "x", quantita: 3, prezzo_unitario: 33.33 }],
      template: ZZTEST_TEMPLATE,
    });
    expect(senza.righe[0].totaleRiga).toBe(99.99);
    expect(senza.totali).toEqual({ totNetto: 99.99, iva: 8.1, totaleCHF: 108.09 });
  });

  it("nome del file", () => {
    expect(layoutV2Filename({ tipo: "CONFERMA", numero: "26 - 231" })).toBe("conferma-d-ordine-26-231.pdf");
    expect(layoutV2Filename({ tipo: "OFFERTA", numero: null })).toBe("offerta.pdf");
  });
});

describe("layout v2: divisione in pagine", () => {
  const opts = { firstPageHeight: 100, nextPageHeight: 200, tableHeaderHeight: 10, continuedHeadingHeight: 8 };
  const kinds = (pages: ReturnType<typeof paginateFlow>) =>
    pages.map((p) => p.map((i) => (i.kind === "block" ? i.index : i.kind === "tableHeader" ? "H" : `C${i.chapter}`)));

  it("tutto in una pagina: intestazione una volta sola", () => {
    const blocks: FlowBlock[] = [
      { kind: "intro", height: 20 },
      { kind: "chapter", height: 10, chapter: 1 },
      { kind: "row", height: 20, chapter: 1 },
      { kind: "subtotal", height: 5, chapter: 1 },
      { kind: "closing", height: 20 },
    ];
    expect(kinds(paginateFlow(blocks, opts))).toEqual([[0, "H", 1, 2, 3, 4]]);
  });

  it("capitolo che continua: intestazione ripetuta e «(continua)»", () => {
    const blocks: FlowBlock[] = [
      { kind: "intro", height: 20 },
      { kind: "chapter", height: 10, chapter: 1 },
      { kind: "row", height: 30, chapter: 1 },
      { kind: "row", height: 30, chapter: 1 },
      { kind: "row", height: 30, chapter: 1 },
      { kind: "subtotal", height: 5, chapter: 1 },
    ];
    expect(kinds(paginateFlow(blocks, opts))).toEqual([
      [0, "H", 1, 2, 3],
      ["H", "C1", 4, 5],
    ]);
  });

  it("il titolo di capitolo non resta solo in fondo alla pagina", () => {
    const blocks: FlowBlock[] = [
      { kind: "intro", height: 60 },
      { kind: "chapter", height: 10, chapter: 1 },
      { kind: "row", height: 25, chapter: 1 },
    ];
    expect(kinds(paginateFlow(blocks, opts))).toEqual([[0], ["H", 1, 2]]);
  });

  it("totali, condizioni e firme non si spezzano e non ripetono l'intestazione", () => {
    const blocks: FlowBlock[] = [
      { kind: "chapter", height: 10, chapter: 1 },
      { kind: "row", height: 60, chapter: 1 },
      { kind: "closing", height: 25 },
    ];
    expect(kinds(paginateFlow(blocks, opts))).toEqual([["H", 0, 1], [2]]);
  });
});
