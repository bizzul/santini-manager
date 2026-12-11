/**
 * Divisione in pagine dell'impaginazione v2 (funzione pura).
 *
 * Riceve i blocchi del flusso con la loro altezza già misurata e restituisce
 * cosa va su ogni pagina:
 * - l'intestazione della tabella si ripete su ogni pagina che contiene
 *   posizioni;
 * - un capitolo che continua su una pagina nuova riporta «(continua)»;
 * - il titolo di un capitolo non resta mai da solo in fondo a una pagina;
 * - totali, condizioni e firme non si spezzano.
 */
export type FlowBlock =
  | { kind: "intro"; height: number }
  | { kind: "chapter"; height: number; chapter: number }
  | { kind: "row"; height: number; chapter: number }
  | { kind: "subtotal"; height: number; chapter: number }
  | { kind: "closing"; height: number };

export type PlacedItem =
  | { kind: "block"; index: number }
  | { kind: "tableHeader" }
  | { kind: "chapterContinued"; chapter: number };

export type PaginateOptions = {
  /** Spazio del flusso sulla pagina 1 e sulle seguenti (stessa unità delle altezze). */
  firstPageHeight: number;
  nextPageHeight: number;
  tableHeaderHeight: number;
  continuedHeadingHeight: number;
};

const isTable = (b: FlowBlock) => b.kind === "chapter" || b.kind === "row" || b.kind === "subtotal";

export function paginateFlow(blocks: FlowBlock[], opts: PaginateOptions): PlacedItem[][] {
  const pages: PlacedItem[][] = [[]];
  let remaining = opts.firstPageHeight;
  let headerOnPage = false;
  let pageHasContent = false;

  const newPage = () => {
    pages.push([]);
    remaining = opts.nextPageHeight;
    headerOnPage = false;
    pageHasContent = false;
  };
  const place = (item: PlacedItem, height: number) => {
    pages[pages.length - 1].push(item);
    remaining -= height;
    pageHasContent = true;
  };

  blocks.forEach((block, index) => {
    if (!isTable(block)) {
      if (pageHasContent && block.height > remaining) newPage();
      place({ kind: "block", index }, block.height);
      return;
    }

    // Il titolo del capitolo deve stare con la prima posizione che segue.
    const next = blocks[index + 1];
    const needed =
      block.height +
      (block.kind === "chapter" && next?.kind === "row" ? next.height : 0) +
      (headerOnPage ? 0 : opts.tableHeaderHeight);

    let continued = false;
    if (pageHasContent && needed > remaining) {
      newPage();
      continued = block.kind !== "chapter";
    }
    if (!headerOnPage) {
      place({ kind: "tableHeader" }, opts.tableHeaderHeight);
      headerOnPage = true;
    }
    if (continued) {
      place({ kind: "chapterContinued", chapter: block.chapter }, opts.continuedHeadingHeight);
    }
    place({ kind: "block", index }, block.height);
  });

  return pages;
}
