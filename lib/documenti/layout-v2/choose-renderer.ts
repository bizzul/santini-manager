import { isLayoutV2DocType } from "./build-input";

export type DocumentRenderer = "v2" | "pdfme" | "classic";

/**
 * Quale renderer usa la rotta PDF.
 * - Flag `documenti_layout_v2_enabled` acceso e tipo con impaginazione v2:
 *   renderer v2, anche se lo spazio ha una carta intestata pdfme (che resta
 *   salvata e torna in uso spegnendo il flag).
 * - Altrimenti la scelta di oggi: pdfme se c'è la carta intestata, se no il
 *   renderer classico.
 */
export function chooseDocumentRenderer(args: {
  layoutV2Enabled: boolean;
  tipoDocumento: string | null | undefined;
  hasPdfmeOverlay: boolean;
}): DocumentRenderer {
  if (args.layoutV2Enabled && isLayoutV2DocType(args.tipoDocumento)) return "v2";
  return args.hasPdfmeOverlay ? "pdfme" : "classic";
}
