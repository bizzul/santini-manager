const mockGetUser = jest.fn();
const mockAdminUpdate = jest.fn().mockResolvedValue({ error: null });
const mockServiceUpdateSelect = jest.fn();

jest.mock("@/utils/supabase/server", () => ({
  createClient: jest.fn(async () => ({ auth: { getUser: mockGetUser } })),
  createServiceClient: jest.fn(() => ({
    auth: { admin: { updateUserById: mockAdminUpdate } },
    from: () => ({
      update: () => ({ eq: () => ({ select: mockServiceUpdateSelect }) }),
    }),
  })),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn() }));
jest.mock("nanoid", () => ({ customAlphabet: () => () => "abc1234" }));
jest.mock("uuid", () => ({ v4: () => "uuid" }));
jest.mock("@/lib/domains", () => ({ addDomainToVercel: jest.fn(), removeDomainFromVercelProject: jest.fn(), validDomainRegex: /./ }));
jest.mock("@/lib/auth", () => ({ withSiteAuth: (fn: unknown) => fn }));

import { completeSignupProfile, updateUserPassword } from "@/lib/actions";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  jest.clearAllMocks();
});

describe("updateUserPassword", () => {
  it("rifiuta senza sessione e non tocca la password", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const r = await updateUserPassword(OTHER, "segreta123");
    expect(r.success).toBe(false);
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it("rifiuta se l'id non è quello dell'utente loggato", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME } } });
    const r = await updateUserPassword(OTHER, "segreta123");
    expect(r.success).toBe(false);
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it("imposta la password dell'utente loggato", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME } } });
    const r = await updateUserPassword(ME, "segreta123");
    expect(r.success).toBe(true);
    expect(mockAdminUpdate).toHaveBeenCalledWith(ME, expect.objectContaining({ password: "segreta123" }));
  });
});

describe("completeSignupProfile", () => {
  it("rifiuta senza sessione", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const r = await completeSignupProfile({ firstName: "Anna", lastName: "Rossi" });
    expect(r.success).toBe(false);
    expect(mockServiceUpdateSelect).not.toHaveBeenCalled();
  });

  it("aggiorna il profilo dell'utente loggato", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME } } });
    mockServiceUpdateSelect.mockResolvedValue({ data: [{ authId: ME }], error: null });
    const r = await completeSignupProfile({ firstName: " Anna ", lastName: "Rossi" });
    expect(r).toEqual({ success: true, authId: ME });
  });
});
