jest.mock("next/server", () => ({
  NextResponse: {
    json: jest.fn((body: unknown, init?: { status?: number }) => ({
      body,
      status: init?.status ?? 200,
    })),
  },
}));

jest.mock("@/utils/supabase/api-auth", () => ({
  resolveApiAuth: jest.fn(),
}));

import { resolveApiAuth } from "@/utils/supabase/api-auth";
import { requireApiAccess } from "@/lib/api/require-api-access";

const req = { headers: { get: () => null } };
const SITE = "7ce3bca0-2293-4328-bee3-b8347c581b5b";

function mockAuth(user: unknown, rpcResult?: { data: unknown; error: unknown }) {
  const rpc = jest.fn().mockResolvedValue(rpcResult ?? { data: true, error: null });
  (resolveApiAuth as jest.Mock).mockResolvedValue({
    supabase: { rpc },
    user,
    source: "cookie",
    accessToken: null,
  });
  return rpc;
}

describe("requireApiAccess", () => {
  it("rifiuta con 401 senza utente", async () => {
    mockAuth(null);
    const result = await requireApiAccess(req, SITE);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(401);
  });

  it("accetta un utente loggato senza controllo di spazio", async () => {
    const rpc = mockAuth({ id: "u1" });
    const result = await requireApiAccess(req);
    expect(result.ok).toBe(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("verifica l'appartenenza allo spazio con user_can_access_site", async () => {
    const rpc = mockAuth({ id: "u1" }, { data: true, error: null });
    const result = await requireApiAccess(req, SITE);
    expect(result.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("user_can_access_site", {
      target_site_id: SITE,
    });
  });

  it("rifiuta con 403 un utente di un altro spazio", async () => {
    mockAuth({ id: "u1" }, { data: false, error: null });
    const result = await requireApiAccess(req, SITE);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(403);
  });

  it("rifiuta con 403 se il controllo fallisce", async () => {
    mockAuth({ id: "u1" }, { data: null, error: { message: "boom" } });
    const result = await requireApiAccess(req, SITE);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(403);
  });
});
