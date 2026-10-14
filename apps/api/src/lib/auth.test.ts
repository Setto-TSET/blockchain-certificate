import { describe, expect, it } from "vitest";
import { ApiError } from "./handler";
import { authzFor, requireRole, requireUser, type AuthDb } from "./auth";

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (amr: { method: string; timestamp?: unknown }[]) => `${b64({ alg: "HS256" })}.${b64({ sub: "u1", amr })}.sig`;
let TOKEN = "";

type Profile = { role: string; is_active: boolean; two_factor_enabled?: boolean };
function fakeDb(opts: {
  user?: { id: string; email?: string } | null;
  profile?: Profile | null;
  profileError?: boolean;
  members?: { member_role: string }[];
  memberError?: boolean;
}): AuthDb {
  return {
    auth: {
      getUser: async (t: string) => {
        expect(t).toBe(TOKEN);
        return opts.user ? { data: { user: opts.user }, error: null } : { data: { user: null }, error: { message: "bad jwt" } };
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: (col: string, val: string) => {
          if (table === "profiles") {
            expect([col, val]).toEqual(["id", "u1"]);
            return {
              maybeSingle: async () => ({
                data: opts.profile ?? null,
                error: opts.profileError ? { message: "db" } : null,
              }),
            };
          }
          expect([table, col, val]).toEqual(["institution_members", "user_id", "u1"]);
          return {
            eq: async (c2: string, v2: string) => {
              expect([c2, v2]).toEqual(["status", "active"]);
              return { data: opts.members ?? [], error: opts.memberError ? { message: "db" } : null };
            },
          };
        },
      }),
    }),
  } as unknown as AuthDb;
}

const req = (token?: string) => {
  TOKEN = token ?? "";
  return new Request("http://x/api/y", { headers: token ? { authorization: `Bearer ${token}` } : {} });
};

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
    expect(c).toEqual({ id: "u1", email: "a@x", role: "learner", otp: true, token: TOKEN, authAt: null });
  });
  it("403 otp_required when a code-verified session is required but the session used only a password", async () => {
    expect(await code(requireUser(req(jwt([{ method: "password" }])), { otp: true }, fakeDb(ok)))).toBe("403:otp_required");
  });
  const pw = () => req(jwt([{ method: "password" }]));
  it("403 otp_required automatically for a strict role", async () => {
    const db = fakeDb({ ...ok, profile: { role: "institution_admin", is_active: true } });
    expect(await code(requireUser(pw(), {}, db))).toBe("403:otp_required");
  });
  it("403 otp_required automatically when two_factor_enabled", async () => {
    const db = fakeDb({ ...ok, profile: { role: "learner", is_active: true, two_factor_enabled: true } });
    expect(await code(requireUser(pw(), {}, db))).toBe("403:otp_required");
  });
  it("403 otp_required automatically for an issuing membership", async () => {
    const db = fakeDb({ ...ok, members: [{ member_role: "issuer" }] });
    expect(await code(requireUser(pw(), {}, db))).toBe("403:otp_required");
  });
  it("passes a plain learner on a password session", async () => {
    const c = await requireUser(pw(), {}, fakeDb({ ...ok, members: [{ member_role: "member" }] }));
    expect(c.otp).toBe(false);
  });
  it("passes opts.otp with an OTP session", async () => {
    const c = await requireUser(req(jwt([{ method: "otp" }])), { otp: true }, fakeDb(ok));
    expect(c.otp).toBe(true);
  });
  it("fails closed (non-ApiError) when the profile lookup errors", async () => {
    expect(await code(requireUser(pw(), {}, fakeDb({ ...ok, profileError: true })))).toBe("other");
  });
  it("fails closed (non-ApiError) when the membership lookup errors", async () => {
    expect(await code(requireUser(pw(), {}, fakeDb({ ...ok, memberError: true })))).toBe("other");
  });
  it("throws on an unknown role", async () => {
    expect(await code(requireUser(pw(), {}, fakeDb({ ...ok, profile: { role: "wizard", is_active: true } })))).toBe("other");
  });
  it("accepts a lowercase bearer scheme", async () => {
    TOKEN = jwt([]);
    const r = new Request("http://x", { headers: { authorization: `bearer ${TOKEN}` } });
    expect((await requireUser(r, {}, fakeDb(ok))).id).toBe("u1");
  });
});

describe("requireRole", () => {
  it("passes for an allowed role and rejects others", () => {
    const c = { id: "u1", email: undefined, role: "learner" as const, otp: false, token: "t", authAt: null };
    expect(() => requireRole(c, "learner", "educator")).not.toThrow();
    expect(() => requireRole(c, "platform_admin")).toThrow(expect.objectContaining({ status: 403, code: "forbidden" }));
  });
});

describe("reauth", () => {
  const now = Math.floor(Date.now() / 1000);
  const ok = { user: { id: "u1", email: "a@x" } };
  it("passes when the latest OTP amr entry is within 5 minutes", async () => {
    const token = jwt([{ method: "password", timestamp: now - 10 }, { method: "otp", timestamp: now - 60 }]);
    const c = await requireUser(req(token), { reauth: true }, fakeDb({ ...ok, profile: { role: "institution_admin", is_active: true } }));
    expect(c.authAt).toBe(now - 60);
    expect(c.token).toBe(token);
  });
  it("rejects an OTP older than 5 minutes", async () => {
    const token = jwt([{ method: "otp", timestamp: now - 301 }]);
    expect(await code(requireUser(req(token), { reauth: true }, fakeDb({ ...ok, profile: { role: "learner", is_active: true } })))).toBe("403:reauth_required");
  });
  it("rejects a password-only session with otp_required, not reauth_required", async () => {
    const token = jwt([{ method: "password", timestamp: now }]);
    expect(await code(requireUser(req(token), { reauth: true }, fakeDb({ ...ok, profile: { role: "learner", is_active: true } })))).toBe("403:otp_required");
  });
  it("ignores a non-numeric timestamp", async () => {
    const token = jwt([{ method: "otp", timestamp: "soon" }]);
    expect(await code(requireUser(req(token), { reauth: true }, fakeDb({ ...ok, profile: { role: "learner", is_active: true } })))).toBe("403:reauth_required");
  });
});

describe("authzFor", () => {
  it("calls can_issue / is_inst_admin with the caller's token and returns true only for data === true", async () => {
    const calls: unknown[] = [];
    const mk = (t: string) => ({
      rpc: async (fn: string, args: unknown) => { calls.push([t, fn, args]); return { data: fn === "can_issue", error: null }; },
    });
    const a = authzFor("tok", mk as never);
    expect(await a.canIssue("i1")).toBe(true);
    expect(await a.isInstAdmin("i1")).toBe(false);
    expect(calls).toEqual([["tok", "can_issue", { inst: "i1" }], ["tok", "is_inst_admin", { inst: "i1" }]]);
  });
  it("throws when the rpc errors - never treats an error as allowed", async () => {
    const mk = () => ({ rpc: async () => ({ data: null, error: { code: "x" } }) });
    await expect(authzFor("tok", mk as never).canIssue("i1")).rejects.toThrow("authz check failed");
  });
});
