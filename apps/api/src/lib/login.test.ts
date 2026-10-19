import { describe, expect, it } from "vitest";
import { login, type LoginDeps, type LoginEvent, type SignInResult } from "./login";

const NOW = new Date("2026-10-20T10:00:00Z");
const USER = "11111111-1111-4111-8111-111111111111";

function deps(opts: { failures?: LoginEvent[]; result?: SignInResult } = {}) {
  const events: (LoginEvent & { at: Date })[] = (opts.failures ?? []).map((e) => ({ ...e, at: new Date(NOW.getTime() - 60_000) }));
  let signIns = 0;
  const d: LoginDeps = {
    recentFailures: async (email, ip, since) =>
      events.filter((e) => !e.success && e.email === email && e.ip === ip && e.at >= since).length,
    record: async (e) => { events.push({ ...e, at: NOW }); },
    signIn: async () => { signIns++; return opts.result ?? { ok: false, code: "invalid_credentials" }; },
    now: () => NOW,
  };
  return { d, events, signIns: () => signIns };
}
const fail = (email = "a@x.th", ip: string | null = "1.1.1.1"): LoginEvent => ({ user_id: null, email, ip, user_agent: null, success: false });
const input = { email: " A@x.th ", password: "pw123456", ip: "1.1.1.1", userAgent: "UA" };

describe("login", () => {
  it("6th try after 5 failures → 429 without calling Supabase", async () => {
    const t = deps({ failures: Array.from({ length: 5 }, () => fail()) });
    await expect(login(input, t.d)).rejects.toMatchObject({ status: 429, code: "rate_limited" });
    expect(t.signIns()).toBe(0);
  });
  it("failures from another IP or email do not count", async () => {
    const t = deps({ failures: [...Array.from({ length: 5 }, () => fail("b@x.th")), ...Array.from({ length: 5 }, () => fail("a@x.th", "2.2.2.2"))] });
    await expect(login(input, t.d)).rejects.toMatchObject({ status: 401, code: "invalid_credentials" });
    expect(t.signIns()).toBe(1);
  });
  it("wrong password and unknown email look the same and both are recorded", async () => {
    for (const code of ["invalid_credentials", "user_not_found", "validation_failed"]) {
      const t = deps({ result: { ok: false, code } });
      await expect(login(input, t.d)).rejects.toMatchObject({ status: 401, code: "invalid_credentials" });
      expect(t.events.at(-1)).toMatchObject({ email: "a@x.th", ip: "1.1.1.1", user_agent: "UA", success: false, user_id: null });
    }
  });
  it("keeps email_not_confirmed and maps Supabase limits and captcha", async () => {
    await expect(login(input, deps({ result: { ok: false, code: "email_not_confirmed" } }).d)).rejects.toMatchObject({ status: 401, code: "email_not_confirmed" });
    await expect(login(input, deps({ result: { ok: false, code: "over_request_rate_limit" } }).d)).rejects.toMatchObject({ status: 429, code: "rate_limited" });
    await expect(login(input, deps({ result: { ok: false, code: "captcha_failed" } }).d)).rejects.toMatchObject({ status: 403, code: "captcha_failed" });
  });
  it("success records user_id and returns tokens only", async () => {
    const t = deps({ result: { ok: true, userId: USER, accessToken: "at", refreshToken: "rt" } });
    expect(await login(input, t.d)).toEqual({ access_token: "at", refresh_token: "rt" });
    expect(t.events.at(-1)).toMatchObject({ user_id: USER, success: true });
  });
  it("unknown IP is stored as null and still counted", async () => {
    const t = deps({ failures: Array.from({ length: 5 }, () => fail("a@x.th", null)) });
    await expect(login({ ...input, ip: "unknown" }, t.d)).rejects.toMatchObject({ status: 429 });
  });
});
