import { describe, expect, it } from "vitest";
import { ApiError } from "./handler";
import { requireRole, requireUser, type AuthDb } from "./auth";

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (amr: { method: string }[]) => `${b64({ alg: "HS256" })}.${b64({ sub: "u1", amr })}.sig`;

function fakeDb(opts: { user?: { id: string; email?: string } | null; profile?: { role: string; is_active: boolean } | null }): AuthDb {
  return {
    auth: {
      getUser: async () =>
        opts.user ? { data: { user: opts.user }, error: null } : { data: { user: null }, error: { message: "bad jwt" } },
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: opts.profile ?? null, error: null }) }),
      }),
    }),
  } as unknown as AuthDb;
}

const req = (token?: string) =>
  new Request("http://x/api/y", { headers: token ? { authorization: `Bearer ${token}` } : {} });

async function code(p: Promise<unknown>) {
  try { await p; return "ok"; } catch (e) { return e instanceof ApiError ? `${e.status}:${e.code}` : "other"; }
}

describe("requireUser", () => {
  const ok = { user: { id: "u1", email: "a@x" }, profile: { role: "learner", is_active: true } };

  it("401 without a bearer token", async () => {
    expect(await code(requireUser(req(), {}, fakeDb(ok)))).toBe("401:unauthorized");
  });
  it("401 when Supabase rejects the token", async () => {
    expect(await code(requireUser(req(jwt([])), {}, fakeDb({ user: null })))).toBe("401:unauthorized");
  });
  it("403 when the profile is missing", async () => {
    expect(await code(requireUser(req(jwt([])), {}, fakeDb({ ...ok, profile: null })))).toBe("403:profile_missing");
  });
  it("403 when the account is suspended", async () => {
    expect(await code(requireUser(req(jwt([])), {}, fakeDb({ ...ok, profile: { role: "learner", is_active: false } }))))
      .toBe("403:account_suspended");
  });
  it("returns the caller with role and otp flag", async () => {
    const c = await requireUser(req(jwt([{ method: "otp" }])), {}, fakeDb(ok));
    expect(c).toEqual({ id: "u1", email: "a@x", role: "learner", otp: true });
  });
  it("403 otp_required when a code-verified session is required but the session used only a password", async () => {
    expect(await code(requireUser(req(jwt([{ method: "password" }])), { otp: true }, fakeDb(ok)))).toBe("403:otp_required");
  });
});

describe("requireRole", () => {
  it("passes for an allowed role and rejects others", () => {
    const c = { id: "u1", email: undefined, role: "learner" as const, otp: false };
    expect(() => requireRole(c, "learner", "educator")).not.toThrow();
    expect(() => requireRole(c, "platform_admin")).toThrow(ApiError);
  });
});
