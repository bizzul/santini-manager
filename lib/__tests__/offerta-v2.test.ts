import {
  MESSAGGIO_CLIENTE_ANAGRAFICA,
  aggiornamentoCardV2,
  bloccoSalvataggioV2,
  clienteDoppione,
  colonnaOffertaV2,
  domandaDoppione,
} from "@/lib/documenti/offerta-v2";

describe("offerta dal generatore v2: regole", () => {
  it("offerta senza cliente dall'anagrafica: salvataggio bloccato; altri tipi no", () => {
    expect(bloccoSalvataggioV2({ tipoDocumento: "OFFERTA", destinatario: { clienteId: null } })).toBe(
      MESSAGGIO_CLIENTE_ANAGRAFICA,
    );
    expect(bloccoSalvataggioV2({ tipoDocumento: "OFFERTA", destinatario: { clienteId: 9 } })).toBeNull();
    expect(bloccoSalvataggioV2({ tipoDocumento: "LETTERA_UFFICIALE", destinatario: { clienteId: null } })).toBeNull();
  });

  it("colonna: «Elaborazione», altrimenti la prima non «To do», altrimenti la prima", () => {
    const todo = { id: 1, title: "To do", identifier: "TODO", position: 1 };
    const inviata = { id: 3, title: "Inviata", identifier: "INVIATA", position: 3 };
    expect(colonnaOffertaV2([inviata, todo, { id: 2, title: "Elaborazione", identifier: "ELAB", position: 2 }])?.id).toBe(2);
    expect(colonnaOffertaV2([inviata, todo])?.id).toBe(3);
    expect(colonnaOffertaV2([{ ...todo, title: "TO-DO", identifier: "X" }])?.id).toBe(1);
    expect(colonnaOffertaV2([])).toBeNull();
  });

  it("doppioni: stesso nome senza badare a maiuscole, accenti, punti e ordine nome/cognome", () => {
    const clienti = [
      { id: 1, businessName: "Rossi SA", city: "Bellinzona" },
      { id: 2, individualFirstName: "José", individualLastName: "Müller", city: "Lugano" },
    ];
    expect(clienteDoppione(clienti, { businessName: " rossi s.a. " })?.id).toBe(1);
    expect(clienteDoppione(clienti, { businessName: "ROSSI  SA" })?.id).toBe(1);
    expect(clienteDoppione(clienti, { individualFirstName: "Muller", individualLastName: "Jose" })?.id).toBe(2);
    expect(clienteDoppione(clienti, { businessName: "Bianchi SA" })).toBeNull();
    expect(clienteDoppione(clienti, { businessName: "" })).toBeNull();
    expect(domandaDoppione(clienti[0])).toBe("Esiste già Rossi SA, Bellinzona: usarlo?");
  });

  it("card che segue il documento: titolo, cliente, valore IVA inclusa, indirizzo solo se scritto; mai colonna né bozza", () => {
    const doc = {
      tipoDocumento: "OFFERTA",
      oggetto: "ZZTEST",
      destinatario: { clienteId: 9 },
      righe: [{ quantita: 2, prezzoUnitario: 500, sconto: null }],
    };
    expect(aggiornamentoCardV2(doc, { nome: "ZZTEST" })).toEqual({
      name: "ZZTEST",
      clientId: 9,
      sellPrice: 1081,
    });
    expect(aggiornamentoCardV2({ ...doc, indirizzoLavori: " Via Prova 1 " }, { nome: "ZZTEST" })).toEqual({
      name: "ZZTEST",
      clientId: 9,
      sellPrice: 1081,
      luogo: "Via Prova 1",
    });
  });
});
