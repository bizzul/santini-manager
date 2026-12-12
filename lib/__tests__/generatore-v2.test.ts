import { getVisibleDocumentTypes } from "@/lib/documenti/document-types";
import {
  draftToBozza,
  draftWithCliente,
  emptyDraftV2,
  missingForStep1,
  creaNuovoProgetto,
  draftDaDocumento,
  tipiDocumentoV2,
  codiciArtEditor,
  newOfferHref,
  progettoHint,
  clientSummaryLines,
  contactOptions,
  groupPosizioni,
  isDaQuotare,
  righeSummary,
  salutationPreview,
} from "@/lib/documenti/generatore-v2";
import type { RigaArricchita } from "@/validation/documenti/extracted-document";

const riga = (over: Partial<RigaArricchita>): RigaArricchita =>
  ({
    descrizione: "ZZTEST",
    misure: null,
    unita: "Pz.",
    quantita: 1,
    prezzoUnitario: 100,
    sconto: null,
    isTrasporto: false,
    articoloId: null,
    isNuovo: false,
    ...over,
  }) as RigaArricchita;

describe("generatore v2: passo 1", () => {
  const cliente = {
    businessName: "ZZTEST Immobiliare SA",
    address: "Via Stazione 8",
    zipCode: 6600,
    city: "Locarno",
    email: "info@zztest.example",
    contactPeople: [
      { name: "Arch. ZZTEST Keller", phone: "+41 91 000 00 00" },
      { name: "Arch. ZZTEST Keller" },
      { name: "  " },
    ],
  };
  it("persone di contatto senza doppioni e righe del riquadro", () => {
    expect(contactOptions(cliente)).toEqual(["Arch. ZZTEST Keller"]);
    expect(clientSummaryLines(cliente)).toEqual([
      "Via Stazione 8, 6600 Locarno",
      "info@zztest.example",
      "+41 91 000 00 00",
    ]);
    expect(clientSummaryLines({ businessName: "ZZTEST" })).toEqual([]);
  });
  it("apertura come nel PDF", () => {
    expect(salutationPreview("Arch. ZZTEST Keller")).toBe("Gentile Arch. ZZTEST Keller,");
    expect(salutationPreview("")).toBe("Gentili signore e signori,");
  });
});

describe("generatore v2: passo 2", () => {
  const righe = [
    riga({ descrizione: "Libera", prezzoUnitario: 650, unita: "forfait" }),
    riga({ descrizione: "Porta", articoloId: 12, articoloSource: "sell_product", quantita: 2, prezzoUnitario: 1000 }),
    riga({ descrizione: "Finestra", articoloId: 20, articoloSource: "sell_product", prezzoUnitario: 0 }),
    riga({ descrizione: "Porta 2", articoloId: 13, articoloSource: "sell_product", prezzoUnitario: 500 }),
  ];
  it("conteggio, da quotare e totale netto", () => {
    expect(isDaQuotare(righe[2])).toBe(true);
    expect(righeSummary(righe, "OFFERTA")).toEqual({ count: 4, daQuotare: 1, netto: 3150 });
  });
  it("gruppi e posizioni come nel PDF: capitoli nell'ordine, «Altre posizioni» in fondo", () => {
    const groups = groupPosizioni(righe, { "12": "Porte", "13": "Porte", "20": "Serramenti" }, "OFFERTA");
    expect(groups.map((g) => [g.nome, g.totale, g.items])).toEqual([
      ["Porte", 2500, [{ index: 1, pos: 1 }, { index: 3, pos: 2 }]],
      ["Serramenti", 0, [{ index: 2, pos: 3 }]],
      ["Altre posizioni", 650, [{ index: 0, pos: 4 }]],
    ]);
  });
});

describe("generatore v2: bozza del passo 1", () => {
  it("cliente dall'anagrafica, poi bozza per il wizard", () => {
    const d = draftWithCliente(emptyDraftV2({ oggetto: " ZZTEST app. 3 ", riferimento: "Arch. M. Prova", ordine: "x" }), {
      id: 9,
      businessName: "ZZTEST SA",
      address: "Via Prova 1",
      zipCode: 6500,
      city: "Bellinzona",
      contactPeople: [{ name: "Arch. ZZTEST" }],
    });
    expect(missingForStep1(d)).toEqual([]);
    expect(draftToBozza(d)).toEqual({
      tipoDocumento: "OFFERTA",
      destinatario: {
        tipo: "cliente",
        entityId: 9,
        ragioneSociale: "ZZTEST SA",
        aca: "Arch. ZZTEST",
        via: "Via Prova 1",
        cap: "6500",
        citta: "Bellinzona",
        email: null,
        riferimento: "Arch. M. Prova",
        // «Vostro ordine» solo nella conferma d'ordine.
        ordine: null,
      },
      oggetto: "ZZTEST app. 3",
      taskId: null,
      indirizzoLavori: null,
    });
  });

  it("manca cliente o oggetto", () => {
    expect(missingForStep1(emptyDraftV2())).toEqual(["cliente", "oggetto"]);
  });
});

describe("generatore v2: strada unica della nuova offerta (L2-6)", () => {
  const conCliente = draftWithCliente(emptyDraftV2({ oggetto: "ZZTEST", indirizzoLavori: " Via Cantonale 14, 6648 Minusio " }), {
    id: 9,
    businessName: "ZZTEST SA",
  });

  it("offerta, cliente dall'anagrafica, nessun progetto: nasce la card, con l'indirizzo dei lavori", () => {
    expect(creaNuovoProgetto(conCliente)).toBe(true);
    expect(draftToBozza(conCliente).indirizzoLavori).toBe("Via Cantonale 14, 6648 Minusio");
    expect(progettoHint(conCliente)).toMatch(/nasce la card nel Kanban Offerte/);
  });

  it("progetto scelto, cliente scritto a mano o altro tipo: nessuna card nuova, indirizzo non inviato", () => {
    for (const d of [
      { ...conCliente, taskId: 214, progettoCodice: "26-214" },
      { ...conCliente, destMode: "manuale" as const, entityId: null },
      { ...conCliente, tipoDocumento: "CONFERMA" },
      { ...conCliente, tipoDocumento: "PREVENTIVO" },
    ]) {
      expect(creaNuovoProgetto(d)).toBe(false);
      expect(draftToBozza(d).indirizzoLavori).toBeNull();
    }
    expect(progettoHint({ ...conCliente, destMode: "manuale", entityId: null })).toMatch(/solo con un cliente dell'anagrafica/);
  });

  it("card nata con la prima bozza: l'indirizzo dei lavori continua ad andare alla card", () => {
    const nato = { ...conCliente, taskId: 501, progettoCodice: "26-777-OFF", progettoNato: true };
    expect(creaNuovoProgetto(nato)).toBe(false);
    expect(draftToBozza(nato).indirizzoLavori).toBe("Via Cantonale 14, 6648 Minusio");
    expect(progettoHint(nato)).toMatch(/si aggiorna a ogni salvataggio/);
  });

  it("documento salvato → bozza del passo 1 (riapertura dall'elenco)", () => {
    const draft = draftDaDocumento(
      {
        tipoDocumento: "OFFERTA",
        oggetto: " ZZTEST Residenza ",
        destinatario: { clienteId: 9, ragioneSociale: "ZZTEST Immobiliare SA", cap: 6600, riferimento: "Arch. M. Prova" },
      },
      { taskId: 501, progettoCodice: "26-777-OFF" },
    );
    expect(draft).toMatchObject({
      destMode: "cliente",
      entityId: 9,
      cap: "6600",
      riferimento: "Arch. M. Prova",
      oggetto: "ZZTEST Residenza",
      taskId: 501,
      progettoCodice: "26-777-OFF",
      progettoNato: false,
    });
    expect(draftDaDocumento({ tipoDocumento: "LETTERA_UFFICIALE", destinatario: { fornitoreId: 3 } }, { taskId: null }))
      .toMatchObject({ destMode: "fornitore", entityId: 3 });
    expect(draftDaDocumento({ tipoDocumento: "OFFERTA", destinatario: { ragioneSociale: "A mano" } }, { taskId: null }))
      .toMatchObject({ destMode: "manuale", entityId: null, ragioneSociale: "A mano" });
  });

  it("tipo di documento: cinque in prima fila, gli altri in «Altro»", () => {
    const tipi = getVisibleDocumentTypes({ uiV2: true });
    const { primari, altri } = tipiDocumentoV2(tipi);
    expect(primari.map((t) => t.label)).toEqual([
      "Offerta",
      "Conferma d'ordine",
      "Fattura d'acconto",
      "Fattura finale",
      "Fattura",
    ]);
    expect(altri.map((t) => t.label)).toEqual([
      "Preventivo",
      "Lettera ufficiale",
      "Risposta a comunicazione",
      "Sollecito di pagamento",
      "Comunicazione / circolare",
    ]);
    // Senza UI v2 le fatture d'acconto e finali non ci sono: la prima fila si accorcia.
    expect(tipiDocumentoV2(getVisibleDocumentTypes({ uiV2: false })).primari.map((t) => t.id)).toEqual([
      "OFFERTA",
      "CONFERMA",
      "FATTURA",
    ]);
  });

  it("colonna «Art.»: gli stessi codici del PDF (HO-01…, TR-01 per il trasporto)", () => {
    const righe = [{}, { isTrasporto: true }, { art: "X" }, { configurazione: { internalCode: "FIN-1" } }];
    expect(codiciArtEditor("OFFERTA", righe)).toEqual(["HO-01", "TR-01", "HO-02", "HO-03"]);
    expect(codiciArtEditor("LETTERA_UFFICIALE", righe)).toEqual(["", "", "X", "FIN-1"]);
  });

  it("link «Nuova offerta»: generatore senza progetto, cliente se c'è", () => {
    expect(newOfferHref("zztest")).toBe("/sites/zztest/documenti?genera=OFFERTA");
    expect(newOfferHref("zztest", 9)).toBe("/sites/zztest/documenti?genera=OFFERTA&cliente=9");
  });
});
