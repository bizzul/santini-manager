/**
 * Dati di un documento come li registra `saveDocumento` (funzione pura):
 * righe con codice articolo e totale, totali, destinatario e righe nel
 * formato di `righe_documento`. La usa anche l'anteprima del generatore v2,
 * così l'anteprima è il documento che verrà salvato.
 */
import { calcolaTotaleRiga, calcolaTotaliDocumento } from "@/lib/documenti/calcolo-totali";
import { assignArtCodes } from "@/lib/documenti/art-codes";
import { getDocumentTypeConfig, isCommercialType } from "@/lib/documenti/document-types";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";

export type DocumentTotals = { totNetto: number; iva: number; totaleCHF: number };

export function prepareDocumentoForPersist(
  documento: DocumentoArricchito,
  options?: { totaliOverride?: DocumentTotals },
) {
  const typeConfig = getDocumentTypeConfig(documento.tipoDocumento);
  const isCommercial = isCommercialType(documento.tipoDocumento);

  let righeConTotali = documento.righe;
  let totali = documento.totali;

  if (isCommercial) {
    const artCodes = assignArtCodes(documento.righe);
    righeConTotali = documento.righe.map((riga, index) => {
      const showDiscount = typeConfig?.showDiscount ?? true;
      const sconto = showDiscount ? riga.sconto : null;
      return {
        ...riga,
        art: artCodes[index],
        sconto,
        totaleRiga: calcolaTotaleRiga(riga.quantita, riga.prezzoUnitario, sconto, documento.tipoDocumento),
      };
    });
    totali = calcolaTotaliDocumento(righeConTotali, documento.tipoDocumento);
  }
  if (options?.totaliOverride) {
    totali = options.totaliOverride;
  }

  const d = documento.destinatario;
  const destinatario = {
    ragioneSociale: d.ragioneSociale,
    aca: d.aca,
    via: d.via,
    cap: d.cap,
    citta: d.citta,
    email: d.email ?? null,
    fornitoreId: d.fornitoreId ?? null,
    // «Vostro riferimento» e «Vostro ordine» (UI v2): chiavi scritte solo se
    // compilate, i documenti di oggi restano identici.
    ...(d.riferimento?.trim() ? { riferimento: d.riferimento.trim() } : {}),
    ...(d.ordine?.trim() ? { ordine: d.ordine.trim() } : {}),
  };

  // Righe nel formato di `righe_documento` (senza documento_id e site_id).
  const righeRows = isCommercial
    ? righeConTotali.map((riga, index) => ({
        posizione: index + 1,
        art: riga.art,
        descrizione: riga.descrizione,
        descrizione_estesa: riga.descrizioneEstesa ?? null,
        misure: riga.misure,
        unita: riga.unita,
        quantita: riga.quantita,
        prezzo_unitario: riga.prezzoUnitario,
        sconto: riga.sconto,
        totale_riga: riga.totaleRiga,
        articolo_id: riga.articoloId != null ? String(riga.articoloId) : null,
        articolo_source: riga.articoloSource && riga.articoloSource !== "none" ? riga.articoloSource : null,
        is_trasporto: riga.isTrasporto,
        immagine_url: riga.immagineUrl ?? null,
        configurazione: riga.configurazione ?? null,
        calcolo: riga.calcolo ?? null,
      }))
    : [];

  return { isCommercial, typeConfig, righeConTotali, totali, destinatario, righeRows };
}
