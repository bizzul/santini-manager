jest.mock("@/utils/supabase/server", () => ({
  createClient: jest.fn(),
}));

import { createClient } from "@/utils/supabase/server";
import {
  DOCUMENTI_LAYOUT_V2_SETTING_KEY,
  parseDocumentiLayoutV2Enabled,
} from "@/lib/documenti-layout-settings";
import {
  getDocumentiLayoutV2EnabledForSite,
  isDocumentiLayoutV2ForcedByEnv,
} from "@/lib/documenti-layout-settings.server";

function mockSettings(result: { data?: unknown; error?: unknown } | Error) {
  const eq = jest.fn();
  const chain = {
    select: () => chain,
    eq: (...args: unknown[]) => {
      eq(...args);
      return chain;
    },
    maybeSingle: () => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)),
  };
  jest.mocked(createClient).mockResolvedValue({ from: () => chain } as never);
  return eq;
}

describe("parseDocumentiLayoutV2Enabled", () => {
  it("acceso solo con true, \"true\" o { enabled: true }", () => {
    expect(parseDocumentiLayoutV2Enabled(true)).toBe(true);
    expect(parseDocumentiLayoutV2Enabled("TRUE")).toBe(true);
    expect(parseDocumentiLayoutV2Enabled({ enabled: true })).toBe(true);
    for (const v of [undefined, null, false, "false", "1", 1, {}, { enabled: false }]) {
      expect(parseDocumentiLayoutV2Enabled(v)).toBe(false);
    }
  });
});

describe("isDocumentiLayoutV2ForcedByEnv", () => {
  it("acceso solo con DOCUMENTI_LAYOUT_V2_FORCE uguale a \"1\"", () => {
    expect(isDocumentiLayoutV2ForcedByEnv({ DOCUMENTI_LAYOUT_V2_FORCE: "1" })).toBe(true);
    for (const v of [undefined, "", "0", "true", " 1"]) {
      expect(isDocumentiLayoutV2ForcedByEnv({ DOCUMENTI_LAYOUT_V2_FORCE: v })).toBe(false);
    }
  });

  it("ignora NEXT_PUBLIC_ e il flag di UI v2", () => {
    expect(isDocumentiLayoutV2ForcedByEnv({ NEXT_PUBLIC_DOCUMENTI_LAYOUT_V2_FORCE: "1" })).toBe(false);
    expect(isDocumentiLayoutV2ForcedByEnv({ UI_V2_FORCE: "1" })).toBe(false);
  });
});

describe("getDocumentiLayoutV2EnabledForSite", () => {
  const original = process.env.DOCUMENTI_LAYOUT_V2_FORCE;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    delete process.env.DOCUMENTI_LAYOUT_V2_FORCE;
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    if (original === undefined) delete process.env.DOCUMENTI_LAYOUT_V2_FORCE;
    else process.env.DOCUMENTI_LAYOUT_V2_FORCE = original;
    jest.mocked(createClient).mockReset();
    errorSpy.mockRestore();
  });

  it("spento di default: riga assente", async () => {
    const eq = mockSettings({ data: null });
    await expect(getDocumentiLayoutV2EnabledForSite("site-a")).resolves.toBe(false);
    expect(eq).toHaveBeenCalledWith("setting_key", DOCUMENTI_LAYOUT_V2_SETTING_KEY);
    expect(eq).toHaveBeenCalledWith("site_id", "site-a");
  });

  it("acceso con setting_value true", async () => {
    mockSettings({ data: { setting_value: true } });
    await expect(getDocumentiLayoutV2EnabledForSite("site-b")).resolves.toBe(true);
  });

  it("errore restituito o eccezione: spento", async () => {
    mockSettings({ data: { setting_value: true }, error: { message: "rls" } });
    await expect(getDocumentiLayoutV2EnabledForSite("site-c")).resolves.toBe(false);
    mockSettings(new Error("rete"));
    await expect(getDocumentiLayoutV2EnabledForSite("site-d")).resolves.toBe(false);
  });

  it("senza spazio: spento, senza leggere", async () => {
    await expect(getDocumentiLayoutV2EnabledForSite("")).resolves.toBe(false);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("con DOCUMENTI_LAYOUT_V2_FORCE=1: acceso senza leggere il database", async () => {
    process.env.DOCUMENTI_LAYOUT_V2_FORCE = "1";
    await expect(getDocumentiLayoutV2EnabledForSite("site-e")).resolves.toBe(true);
    expect(createClient).not.toHaveBeenCalled();
  });
});
