import { describe, expect, it } from "vitest";
import { managePlatformAdmin, platformAdminSchema, setUserSuspended, suspendSchema, type UserRow, type UsersDb } from "./users";

const caller = (role: "platform_admin" | "super_admin", id = "u-staff") => ({ id, email: "s@x.test", role, otp: true, token: "t", authAt: 0 });
const U = "00000000-0000-4000-8000-000000000009";

function db(users: UserRow[] = [], inviteId = "u-invited") {
  const calls: unknown[][] = [];
  const d: UsersDb = {
    userById: async (id) => users.find((u) => u.id === id) ?? null,
    userByEmail: async (e) => users.find((u) => u.email === e) ?? null,
    setActive: async (...a) => { calls.push(["active", ...a]); },
    setRole: async (...a) => { calls.push(["role", ...a]); },
    setBanned: async (...a) => { calls.push(["ban", ...a]); },
    invite: async (e) => { calls.push(["invite", e]); return inviteId; },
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
    const n = db();
    await expect(managePlatformAdmin(caller("super_admin"), { action: "add", email: "new@x.test" }, { db: n.d })).resolves.toMatchObject({ user_id: "u-invited", invited: true });
    expect(n.calls[0]).toEqual(["invite", "new@x.test"]);
  });
  it("removes a platform_admin back to learner but never a super_admin or yourself", async () => {
    const s = db([{ ...learner, role: "platform_admin" }]);
    await expect(managePlatformAdmin(caller("super_admin"), { action: "remove", email: "l@x.test" }, { db: s.d })).resolves.toMatchObject({ role: "learner" });
    await expect(managePlatformAdmin(caller("super_admin"), { action: "remove", email: "l@x.test" }, { db: db([{ ...learner, role: "super_admin" }]).d })).rejects.toMatchObject({ code: "not_found" });
    await expect(managePlatformAdmin(caller("super_admin"), { action: "add", email: "l@x.test" }, { db: db([{ ...learner, role: "super_admin" }]).d })).rejects.toMatchObject({ code: "admin_is_super" });
    await expect(managePlatformAdmin(caller("super_admin", U), { action: "remove", email: "l@x.test" }, { db: db([{ ...learner, role: "platform_admin" }]).d })).rejects.toMatchObject({ code: "user_self_change" });
  });
});
