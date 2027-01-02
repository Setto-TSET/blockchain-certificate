import { describe, expect, it } from "vitest";
import { managePlatformAdmin, supabaseUsersDb, manageUser, manageUserSchema, platformAdminSchema, setUserSuspended, suspendSchema, type UserRow, type UsersDb } from "./users";

const caller = (role: "platform_admin" | "super_admin", id = "u-staff") => ({ id, email: "s@x.test", role, otp: true, token: "t", authAt: 0 });
const U = "00000000-0000-4000-8000-000000000009";

function db(users: UserRow[] = [], inviteId = "u-invited", unconfirmed = false) {
  const calls: unknown[][] = [];
  const d: UsersDb = {
    userById: async (id) => users.find((u) => u.id === id) ?? null,
    userByEmail: async (e) => users.find((u) => u.email === e && !unconfirmed) ?? null,
    invitedStaff: async (e) => users.find((u) => u.email === e && u.role === "platform_admin") ?? null,
    setActive: async (...a) => { calls.push(["active", ...a]); },
    setRole: async (...a) => { calls.push(["role", ...a]); },
    setBanned: async (...a) => { calls.push(["ban", ...a]); },
    invite: async (e) => { calls.push(["invite", e]); return inviteId; },
    markDeleted: async (...a) => { calls.push(["deleted", ...a]); },
    setVerification: async (...a) => { calls.push(["verify", ...a]); },
    nameOf: async () => "ปกรณ์ ศรีสุข",
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  return { d, calls };
}
const learner: UserRow = { id: U, email: "l@x.test", role: "learner", is_active: true };

describe("setUserSuspended", () => {
  it("bans and deactivates, then restores", async () => {
    const s = db([learner]);
    await expect(setUserSuspended(caller("platform_admin"), suspendSchema.parse({ user_id: U, suspend: true }), { db: s.d })).resolves.toEqual({ user_id: U, is_active: false });
    expect(s.calls).toEqual([["ban", U, true], ["active", U, false], ["audit", "user.suspend"]]);
    const r = db([{ ...learner, is_active: false }]);
    await setUserSuspended(caller("platform_admin"), suspendSchema.parse({ user_id: U, suspend: false }), { db: r.d });
    expect(r.calls).toContainEqual(["audit", "user.unsuspend"]);
  });
  it("protects staff, super_admin and yourself", async () => {
    const staff = db([{ ...learner, role: "platform_admin" }]);
    await expect(setUserSuspended(caller("platform_admin"), { user_id: U, suspend: true }, { db: staff.d })).rejects.toMatchObject({ code: "forbidden" });
    await expect(setUserSuspended(caller("super_admin"), { user_id: U, suspend: true }, { db: staff.d })).resolves.toMatchObject({ is_active: false });
    const sup = db([{ ...learner, role: "super_admin" }]);
    await expect(setUserSuspended(caller("super_admin"), { user_id: U, suspend: true }, { db: sup.d })).rejects.toMatchObject({ code: "forbidden" });
    await expect(setUserSuspended(caller("super_admin", U), { user_id: U, suspend: true }, { db: db([learner]).d })).rejects.toMatchObject({ code: "user_self_change" });
  });
  it("is a no-op when already in the requested state", async () => {
    const s = db([learner]);
    await setUserSuspended(caller("platform_admin"), { user_id: U, suspend: false }, { db: s.d });
    expect(s.calls).toEqual([]);
  });
});

describe("managePlatformAdmin", () => {
  it("only a super_admin may call it", async () => {
    await expect(managePlatformAdmin(caller("platform_admin"), platformAdminSchema.parse({ action: "add", email: "l@x.test" }), { db: db([learner]).d })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("promotes an existing account, or invites a new email first", async () => {
    const s = db([learner]);
    await expect(managePlatformAdmin(caller("super_admin"), { action: "add", email: "L@X.test" }, { db: s.d })).resolves.toMatchObject({ user_id: U, invited: false });
    expect(s.calls).toContainEqual(["role", U, "platform_admin"]);
    // D-045: a staff account is verified the moment it is added.
    expect(s.calls).toContainEqual(["verify", U, expect.objectContaining({ verified_by: "u-staff", verified_by_label: "บัญชีเจ้าหน้าที่ระบบ", verification_rejected_at: null })]);
    const n = db();
    await expect(managePlatformAdmin(caller("super_admin"), { action: "add", email: "new@x.test" }, { db: n.d })).resolves.toMatchObject({ user_id: "u-invited", invited: true });
    expect(n.calls[0]).toEqual(["invite", "new@x.test"]);
  });
  it("removes somebody who was invited and never confirmed, with the tick that came with the right", async () => {
    const s = db([{ ...learner, role: "platform_admin" }], undefined, true);
    await expect(managePlatformAdmin(caller("super_admin"), { action: "remove", email: "L@X.test" }, { db: s.d })).resolves.toMatchObject({ user_id: U, role: "learner" });
    expect(s.calls).toEqual([
      ["role", U, "learner"],
      ["verify", U, { verified_at: null, verified_by: null, verified_institution_id: null, verified_by_label: null, verification_rejected_at: null }],
      ["audit", "platform_admin.remove"],
    ]);
    await expect(managePlatformAdmin(caller("super_admin"), { action: "remove", email: "l@x.test" }, { db: db([learner], undefined, true).d })).rejects.toMatchObject({ code: "not_found" });
  });
  it("an unconfirmed account is never promoted without a new invitation", async () => {
    const s = db([{ ...learner, role: "platform_admin" }], undefined, true);
    await expect(managePlatformAdmin(caller("super_admin"), { action: "add", email: "l@x.test" }, { db: s.d })).resolves.toMatchObject({ user_id: "u-invited", invited: true });
  });
  it("removes a platform_admin back to learner but never a super_admin or yourself", async () => {
    const s = db([{ ...learner, role: "platform_admin" }]);
    await expect(managePlatformAdmin(caller("super_admin"), { action: "remove", email: "l@x.test" }, { db: s.d })).resolves.toMatchObject({ role: "learner" });
    await expect(managePlatformAdmin(caller("super_admin"), { action: "remove", email: "l@x.test" }, { db: db([{ ...learner, role: "super_admin" }]).d })).rejects.toMatchObject({ code: "not_found" });
    await expect(managePlatformAdmin(caller("super_admin"), { action: "add", email: "l@x.test" }, { db: db([{ ...learner, role: "super_admin" }]).d })).rejects.toMatchObject({ code: "admin_is_super" });
    await expect(managePlatformAdmin(caller("super_admin", U), { action: "remove", email: "l@x.test" }, { db: db([{ ...learner, role: "platform_admin" }]).d })).rejects.toMatchObject({ code: "user_self_change" });
  });
});

describe("manageUser (book figs 42–48)", () => {
  const now = new Date("2026-11-27T00:00:00Z");
  const at = now.toISOString();
  it("deletes softly: ban + deleted_at, audited", async () => {
    const s = db([learner]);
    await expect(manageUser(caller("platform_admin"), manageUserSchema.parse({ action: "delete", user_id: U }), { db: s.d, now })).resolves.toEqual({ user_id: U, deleted: true });
    expect(s.calls).toEqual([["ban", U, true], ["deleted", U, at], ["audit", "user.delete"]]);
  });
  it("refuses self, super_admin, staff by a platform admin, and already deleted", async () => {
    const st = { ...learner, role: "platform_admin" as const };
    await expect(manageUser(caller("platform_admin", U), manageUserSchema.parse({ action: "delete", user_id: U }), { db: db([learner]).d })).rejects.toMatchObject({ code: "user_self_change" });
    await expect(manageUser(caller("super_admin"), manageUserSchema.parse({ action: "delete", user_id: U }), { db: db([{ ...learner, role: "super_admin" }]).d })).rejects.toMatchObject({ code: "forbidden" });
    await expect(manageUser(caller("platform_admin"), manageUserSchema.parse({ action: "delete", user_id: U }), { db: db([st]).d })).rejects.toMatchObject({ code: "forbidden" });
    await expect(manageUser(caller("platform_admin"), manageUserSchema.parse({ action: "delete", user_id: U }), { db: db([{ ...learner, deleted_at: at }]).d })).rejects.toMatchObject({ code: "not_found" });
  });
  it("verifies or rejects a member; staff are not verifiable", async () => {
    const s = db([learner]);
    await manageUser(caller("platform_admin"), manageUserSchema.parse({ action: "verify", user_id: U, approve: true }), { db: s.d, now });
    await manageUser(caller("platform_admin"), manageUserSchema.parse({ action: "verify", user_id: U, approve: false }), { db: s.d, now });
    expect(s.calls.filter((c) => c[0] === "verify")).toEqual([
      ["verify", U, { verified_at: at, verified_by: "u-staff", verified_institution_id: null, verified_by_label: "เจ้าหน้าที่ระบบ · ปกรณ์ ศรีสุข", verification_rejected_at: null }],
      ["verify", U, { verified_at: null, verified_by: null, verified_institution_id: null, verified_by_label: null, verification_rejected_at: at }],
    ]);
    await expect(manageUser(caller("super_admin"), manageUserSchema.parse({ action: "verify", user_id: U, approve: true }), { db: db([{ ...learner, role: "platform_admin" }]).d })).rejects.toMatchObject({ code: "not_verifiable" });
  });
});

it("supabaseUsersDb.invitedStaff matches the exact address of a live platform_admin", async () => {
  const seen: unknown[][] = [];
  const q = { select: () => q, eq: (...a: unknown[]) => { seen.push(["eq", ...a]); return q; }, is: (...a: unknown[]) => { seen.push(["is", ...a]); return q; }, maybeSingle: async () => ({ data: null, error: null }) };
  expect(await supabaseUsersDb({ from: () => q } as never, "http://x").invitedStaff("a_b@x.test")).toBeNull();
  expect(seen).toEqual([["eq", "role", "platform_admin"], ["eq", "email", "a_b@x.test"], ["is", "deleted_at", null]]);
});

describe("supabaseUsersDb.userByEmail", () => {
  it("resolves through confirmed_profile_id (exact, confirmed only), never a LIKE pattern", async () => {
    const seen: unknown[][] = [];
    const row = { id: "u1", email: "somchai_k@x.test", role: "learner", is_active: true, deleted_at: null };
    const q = { select: () => q, eq: (...a: unknown[]) => { seen.push(["eq", ...a]); return q; }, ilike: () => { throw new Error("ilike used"); }, maybeSingle: async () => ({ data: row, error: null }) };
    const fake = { rpc: async (...a: unknown[]) => { seen.push(["rpc", ...a]); return { data: "u1", error: null }; }, from: () => q };
    expect(await supabaseUsersDb(fake as never, "http://x").userByEmail("somchai_k@x.test")).toEqual(row);
    expect(seen).toEqual([["rpc", "confirmed_profile_id", { p_email: "somchai_k@x.test" }], ["eq", "id", "u1"]]);
  });
  it("no confirmed match = null (the caller then invites the exact address); RPC error never leaks", async () => {
    expect(await supabaseUsersDb({ rpc: async () => ({ data: null, error: null }) } as never, "http://x").userByEmail("a_b@x.test")).toBeNull();
    const bad = supabaseUsersDb({ rpc: async () => ({ data: null, error: { message: "secret detail" } }) } as never, "http://x");
    await expect(bad.userByEmail("a@x.test")).rejects.toThrow("users db error");
  });
});
