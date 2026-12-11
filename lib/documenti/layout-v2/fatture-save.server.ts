// Solo server, sola lettura: prepara una fattura d'acconto o finale v2 per il
// salvataggio (e per l'anteprima, che non salva). Nessuna scrittura qui.
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepareDocumentoForPersist } from "@/lib/documenti/document-persist-rows";
import type { DocumentoArricchito } from "@/validation/documenti/extracted-document";
import {
  pickConfermaForInvoice,
  prepareFatturaV2Congelata,
  prepareFatturaV2ForSave,
  type FatturaV2Tipo,
  type FatturazioneV2,
} from "./fatture";
import { loadDocumentiCard, loadFatturaCongelata, loadRigheDocumento } from "./fatture.server";

export type FatturaV2SaveOptions = {
  /** Documento da salvare (acconto senza congelamento: riga d'acconto calcolata). */
  documento: DocumentoArricchito;
  totaliOverride?: { totNetto: number; iva: number; totaleCHF: number };
  righeRowsOverride?: Record<string, unknown>[];
  fatturazione?: FatturazioneV2;
};

/**
 * - `congela: true` (colonna `documenti.fatturazione` presente, o anteprima):
 *   posizioni della conferma copiate nella fattura e dati registrati;
 * - `congela: false`: come prima della correzione (acconto = una riga,
 *   finale = supplementi; il PDF legge la conferma).
 * Errori `FatturaV2Error` passano a chi chiama (422).
 */
export async function prepareFatturaV2Save(args: {
  supabase: SupabaseClient;
  siteId: string;
  documento: DocumentoArricchito & { tipoDocumento: FatturaV2Tipo };
  taskId: number | null;
  documentoId?: string | null;
  congela: boolean;
}): Promise<FatturaV2SaveOptions> {
  const { supabase, siteId, documento, taskId, documentoId } = args;
  const tipo = documento.tipoDocumento;
  const documentiCard = await loadDocumentiCard(supabase, siteId, taskId);

  if (!args.congela) {
    const prepared = prepareFatturaV2ForSave({ tipo, taskId, righe: documento.righe, documentiCard, documentoId });
    return prepared.tipo === "FATTURA_ACCONTO"
      ? { documento: { ...documento, righe: prepared.righe } }
      : { documento, totaliOverride: prepared.totali };
  }

  const esistente = await loadFatturaCongelata(supabase, siteId, documentoId);
  const conferma = esistente || taskId == null ? null : pickConfermaForInvoice(documentiCard);
  const righeConferma = conferma ? await loadRigheDocumento(supabase, conferma.id) : [];

  // In modifica il modulo mostra prima le posizioni copiate (non modificabili
  // qui: restano quelle registrate), poi i supplementi.
  const righeSupplementi = esistente ? documento.righe.slice(esistente.fatturazione.righeConferma) : documento.righe;
  const supplementi =
    tipo === "FATTURA_FINALE"
      ? prepareDocumentoForPersist({ ...documento, righe: righeSupplementi }).righeRows.map(
          ({ posizione: _posizione, ...row }) => row,
        )
      : [];

  const congelata = prepareFatturaV2Congelata({
    tipo,
    taskId,
    documentiCard,
    documentoId,
    righeConferma,
    supplementi,
    esistente,
  });
  return {
    documento,
    totaliOverride: congelata.totali,
    righeRowsOverride: congelata.righeRows,
    fatturazione: congelata.fatturazione,
  };
}
