jest.mock("@/utils/supabase/server", () => ({
  createClient: jest.fn(),
}));

import { createClient } from "@/utils/supabase/server";
import {
  getUiV2EnabledForSite,
  isUiV2ForcedByEnv,
} from "@/lib/ui-version-settings.server";

describe("isUiV2ForcedByEnv", () => {
  it("vale acceso solo con UI_V2_FORCE uguale a \"1\"", () => {
    expect(isUiV2ForcedByEnv({ UI_V2_FORCE: "1" })).toBe(true);
  });

  it.each([undefined, "", "0", "true", "yes", " 1"])(
    "resta spento con UI_V2_FORCE=%p",
    (value) => {
      expect(isUiV2ForcedByEnv({ UI_V2_FORCE: value })).toBe(false);
    },
  );

  it("ignora la variante NEXT_PUBLIC_", () => {
    expect(isUiV2ForcedByEnv({ NEXT_PUBLIC_UI_V2_FORCE: "1" })).toBe(false);
  });
});

describe("getUiV2EnabledForSite con UI_V2_FORCE", () => {
  const original = process.env.UI_V2_FORCE;

  afterEach(() => {
    if (original === undefined) delete process.env.UI_V2_FORCE;
    else process.env.UI_V2_FORCE = original;
    jest.mocked(createClient).mockReset();
  });

  it("con UI_V2_FORCE=1 vale acceso senza leggere il database", async () => {
    process.env.UI_V2_FORCE = "1";
    await expect(getUiV2EnabledForSite("site-force-on")).resolves.toBe(true);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("senza UI_V2_FORCE legge site_settings come prima", async () => {
    delete process.env.UI_V2_FORCE;
    const maybeSingle = jest
      .fn()
      .mockResolvedValue({ data: { setting_value: false } });
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle,
    };
    jest
      .mocked(createClient)
      .mockResolvedValue({ from: () => chain } as never);

    await expect(getUiV2EnabledForSite("site-force-off")).resolves.toBe(false);
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });
});
