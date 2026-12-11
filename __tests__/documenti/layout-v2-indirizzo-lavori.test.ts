/**
 * @jest-environment node
 *
 * L2-6: nell'anteprima di una nuova offerta (card non ancora nata) l'indirizzo
 * dei lavori scritto nel generatore si stampa come quello della card. Con una
 * card vale `Task.luogo`. Client finto in sola lettura, dati ZZTEST.
 */
jest.mock("@/lib/pdf-report-branding", () => ({ getPdfLogoBuffer: jest.fn(async () => null) }));
jest.mock("@/lib/documenti/layout-v2/render", () => ({
  renderLayoutV2Pdf: jest.fn(async () => ({ bytes: new Uint8Array([1]), filename: "x.pdf" })),
}));

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateLayoutV2DocumentBytes } from "@/lib/documenti/layout-v2/generate.server";
import { renderLayoutV2Pdf } from "@/lib/documenti/layout-v2/render";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import { ZZTEST_TEMPLATE } from "../fixtures/layout-v2-zztest";

function fakeSupabase(task: Record<string, unknown> | null): SupabaseClient {
  const from = () => {
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "neq", "order", "limit", "lte"]) chain[m] = () => chain;
    chain.maybeSingle = async () => ({ data: task, error: null });
    chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
    return chain;
  };
  return { from } as unknown as SupabaseClient;
}

const doc = (over: Record<string, unknown>) => ({
  tipo_documento: "OFFERTA" as const,
  numero: null,
  created_at: "2026-12-11T09:00:00Z",
  oggetto: "ZZTEST",
  destinatario: { ragioneSociale: "ZZTEST SA" },
  ...over,
});

async function indirizzo(supabase: SupabaseClient, d: Record<string, unknown>) {
  jest.mocked(renderLayoutV2Pdf).mockClear();
  await generateLayoutV2DocumentBytes({
    supabase,
    siteId: "site-zztest",
    doc: doc(d) as never,
    righe: [],
    template: ZZTEST_TEMPLATE as DocumentTemplate,
  });
  return jest.mocked(renderLayoutV2Pdf).mock.calls[0][0].indirizzoCantiere;
}

describe("indirizzo dei lavori nel PDF v2", () => {
  it("nuova offerta senza card: l'indirizzo scritto nel generatore", async () => {
    expect(await indirizzo(fakeSupabase(null), { task_id: null, indirizzo_lavori: "Via Cantonale 14, 6648 Minusio" })).toBe(
      "Via Cantonale 14, 6648 Minusio",
    );
  });

  it("con la card: Task.luogo, l'indirizzo dell'anteprima non conta", async () => {
    const supabase = fakeSupabase({ luogo: "Via del Progetto 1, 6500 Bellinzona" });
    expect(await indirizzo(supabase, { task_id: 7, indirizzo_lavori: "altro" })).toBe("Via del Progetto 1, 6500 Bellinzona");
  });

  it("senza card e senza indirizzo: nessuna riga", async () => {
    expect(await indirizzo(fakeSupabase(null), { task_id: null })).toBeFalsy();
  });
});
