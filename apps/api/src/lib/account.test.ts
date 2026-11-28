import { describe, expect, it } from "vitest";
import { accountSettings, accountSettingsSchema, twoFactorForced, type AccountDb } from "./account";
import type { UserRole } from "./auth";
import type { UserRow } from "./users";

const ME = "00000000-0000-4000-8000-0000000000a1";
const caller = (role: UserRole = "learner") => ({ id: ME, email: "me@x.test", role, otp: true, token: "t", authAt: 0 });
const row = (over: Partial<UserRow> = {}): UserRow => ({ id: ME, email: "Me@X.test", role: "learner", is_active: true, deleted_at: null, ...over });

function fake(o: { me?: UserRow | null; issuing?: number; supers?: number; owned?: number } = {}) {
  const calls: unknown[][] = [];
  const db: AccountDb = {
    userById: async () => (o.me === undefined ? row() : o.me),
    setBanned: async (...a) => { calls.push(["ban", ...a]); },
    markDeleted: async (...a) => { calls.push(["deleted", ...a]); },
    audit: async (e) => { calls.push(["audit", e.action, e.target_id]); },
    issuingMemberships: async () => o.issuing ?? 0,
    setTwoFactor: async (...a) => { calls.push(["2fa", ...a]); },
    activeSuperAdmins: async () => o.supers ?? 1,
    ownedInstitutionsWithOthers: async () => o.owned ?? 0,
  };
  return { db, calls };
}
const NOW = new Date("2026-11-28T00:00:00Z");

describe("accountSettingsSchema", () => {
  it("accepts the two actions and rejects extra fields", () => {
    expect(accountSettingsSchema.safeParse({ action: "two_factor", enabled: true }).success).toBe(true);
    expect(accountSettingsSchema.safeParse({ action: "delete", confirm_email: "me@x.test" }).success).toBe(true);
    expect(accountSettingsSchema.safeParse({ action: "two_factor", enabled: true, user_id: ME }).success).toBe(false);
    expect(accountSettingsSchema.safeParse({ action: "delete" }).success).toBe(false);
    expect(accountSettingsSchema.safeParse({ action: "role", role: "super_admin" }).success).toBe(false);
  });
});

describe("twoFactorForced", () => {
  it("admin roles and issuing memberships force it; plain learners do not", async () => {
    for (const role of ["institution_admin", "platform_admin", "super_admin"] as const) {
      expect(await twoFactorForced({ id: ME, role }, fake().db)).toBe(true);
    }
    expect(await twoFactorForced({ id: ME, role: "educator" }, fake({ issuing: 1 }).db)).toBe(true);
    expect(await twoFactorForced({ id: ME, role: "learner" }, fake().db)).toBe(false);
  });
});

describe("accountSettings: two_factor", () => {
  it("turns 2FA on and off for an optional account, with an audit row", async () => {
    const s = fake();
    await expect(accountSettings(caller(), { action: "two_factor", enabled: true }, { db: s.db })).resolves.toEqual({ two_factor_enabled: true });
    await expect(accountSettings(caller(), { action: "two_factor", enabled: false }, { db: s.db })).resolves.toEqual({ two_factor_enabled: false });
    expect(s.calls).toEqual([["2fa", ME, true], ["audit", "user.two_factor_on", ME], ["2fa", ME, false], ["audit", "user.two_factor_off", ME]]);
  });
  it("refuses to switch it off where it is forced, but switching on is fine", async () => {
    const issuer = fake({ issuing: 2 });
    await expect(accountSettings(caller("educator"), { action: "two_factor", enabled: false }, { db: issuer.db })).rejects.toMatchObject({ status: 409, code: "two_factor_forced" });
    const staff = fake();
    await expect(accountSettings(caller("platform_admin"), { action: "two_factor", enabled: false }, { db: staff.db })).rejects.toMatchObject({ code: "two_factor_forced" });
    expect([...issuer.calls, ...staff.calls]).toEqual([]);
    await expect(accountSettings(caller("platform_admin"), { action: "two_factor", enabled: true }, { db: staff.db })).resolves.toEqual({ two_factor_enabled: true });
  });
  it("404 for a deleted or missing profile", async () => {
    await expect(accountSettings(caller(), { action: "two_factor", enabled: true }, { db: fake({ me: null }).db })).rejects.toMatchObject({ code: "not_found" });
    await expect(accountSettings(caller(), { action: "two_factor", enabled: true }, { db: fake({ me: row({ deleted_at: "x" }) }).db })).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("accountSettings: delete", () => {
  it("soft-deletes the caller exactly like staff deletion (ban, mark deleted, audit)", async () => {
    const s = fake();
    await expect(accountSettings(caller(), { action: "delete", confirm_email: " me@x.TEST".trim() }, { db: s.db, now: NOW })).resolves.toEqual({ user_id: ME, deleted: true });
    expect(s.calls).toEqual([["ban", ME, true], ["deleted", ME, NOW.toISOString()], ["audit", "user.delete_self", ME]]);
  });
  it("needs the account's own email typed in", async () => {
    const s = fake();
    await expect(accountSettings(caller(), { action: "delete", confirm_email: "other@x.test" }, { db: s.db })).rejects.toMatchObject({ status: 400, code: "confirm_email_mismatch" });
    expect(s.calls).toEqual([]);
  });
  it("refuses the last super_admin, allows one of several", async () => {
    const last = fake({ me: row({ role: "super_admin" }), supers: 1 });
    await expect(accountSettings(caller("super_admin"), { action: "delete", confirm_email: "me@x.test" }, { db: last.db })).rejects.toMatchObject({ status: 409, code: "last_super_admin" });
    expect(last.calls).toEqual([]);
    const two = fake({ me: row({ role: "super_admin" }), supers: 2 });
    await expect(accountSettings(caller("super_admin"), { action: "delete", confirm_email: "me@x.test" }, { db: two.db, now: NOW })).resolves.toMatchObject({ deleted: true });
  });
  it("refuses an owner whose institution still has other active members", async () => {
    const s = fake({ me: row({ role: "institution_admin" }), owned: 1 });
    await expect(accountSettings(caller("institution_admin"), { action: "delete", confirm_email: "me@x.test" }, { db: s.db })).rejects.toMatchObject({ status: 409, code: "institution_has_members" });
    expect(s.calls).toEqual([]);
  });
});
