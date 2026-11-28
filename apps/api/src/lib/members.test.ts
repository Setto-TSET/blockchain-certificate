import { describe, expect, it } from "vitest";
import type { Authz } from "./auth";
import { ApiError } from "./handler";
import { acceptInvitation, acceptSchema, createInvitation, inviteSchema, joinSchema, manageMember, manageSchema, newCode, requestJoin, type Invitation, type MembersDb, type Membership } from "./members";

const admin = { id: "u-admin", email: "a@x.test", role: "educator" as const, otp: true, token: "t", authAt: 0 };
const joiner = { ...admin, id: "u-new", email: "New@X.test" };
const INST = "00000000-0000-4000-8000-000000000001";
const USER = "00000000-0000-4000-8000-000000000002";
const authz = (isAdmin: boolean): Authz => ({ canIssue: async () => isAdmin, isInstAdmin: async () => isAdmin });

function db(o: { inv?: Invitation | null; member?: Membership | null; bump?: boolean; verified?: boolean; joinable?: boolean } = {}) {
  const calls: unknown[][] = [];
  const d: MembersDb = {
    institutionName: async () => "วิทยาลัยตัวอย่าง",
    joinableInstitution: async () => o.joinable ?? true,
    insertInvitation: async (r) => { calls.push(["insertInvitation", r]); },
    invitationByCode: async () => o.inv ?? null,
    bumpInvitation: async (...a) => { calls.push(["bump", ...a]); return o.bump ?? true; },
    membership: async () => o.member ?? null,
    upsertMember: async (r) => { calls.push(["upsert", r]); },
    updateMember: async (...a) => { calls.push(["update", ...a]); },
    isVerified: async () => o.verified ?? false,
    verifyProfile: async (...a) => { calls.push(["vouch", ...a]); },
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  return { d, calls };
}
const inv = (p: Partial<Invitation> = {}): Invitation => ({ id: "inv1", institution_id: INST, code: "ABCD1234", member_role: "issuer", email: null, max_uses: 1, used_count: 0, expires_at: "2026-12-01T00:00:00Z", created_by: "u-admin", ...p });
const now = new Date("2026-11-27T00:00:00Z");

describe("schemas", () => {
  it("never lets a client grant owner", () => {
    expect(inviteSchema.safeParse({ institution_id: INST, member_role: "owner" }).success).toBe(false);
    expect(manageSchema.safeParse({ institution_id: INST, user_id: USER, action: "set_role", member_role: "owner" }).success).toBe(false);
  });
  it("set_role needs a role; codes are normalised to upper case", () => {
    expect(manageSchema.safeParse({ institution_id: INST, user_id: USER, action: "set_role" }).success).toBe(false);
    expect(acceptSchema.parse({ code: " abcd1234 " }).code).toBe("ABCD1234");
  });
  it("newCode is 8 chars from A–Z0–9", () => {
    expect(newCode()).toMatch(/^[A-Z0-9]{8}$/);
  });
});

describe("createInvitation", () => {
  it("refuses non-admins", async () => {
    await expect(createInvitation(admin, inviteSchema.parse({ institution_id: INST, member_role: "member" }), { db: db().d, authz: authz(false), appUrl: "https://app" })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("stores the code with expiry and returns a join link", async () => {
    const { d, calls } = db();
    const r = await createInvitation(admin, inviteSchema.parse({ institution_id: INST, member_role: "issuer", expires_in_hours: 24 }), { db: d, authz: authz(true), appUrl: "https://app/", now, code: () => "ZZZZ0000" });
    expect(r).toEqual({ code: "ZZZZ0000", link: "https://app/join/ZZZZ0000", expires_at: "2026-11-28T00:00:00.000Z", member_role: "issuer" });
    expect(calls).toContainEqual(["audit", "member.invite"]);
  });
});

describe("acceptInvitation", () => {
  it("joins as the invited role and uses up one use", async () => {
    const { d, calls } = db({ inv: inv() });
    const r = await acceptInvitation(joiner, { code: "ABCD1234" }, { db: d, now });
    expect(r).toMatchObject({ institution_id: INST, member_role: "issuer", already: false });
    expect(calls).toContainEqual(["bump", "inv1", 0]);
    expect(calls).toContainEqual(["upsert", expect.objectContaining({ user_id: "u-new", status: "active", member_role: "issuer" })]);
  });
  it("rejects expired, used up, unknown and other-email invitations", async () => {
    await expect(acceptInvitation(joiner, { code: "X" }, { db: db().d, now })).rejects.toMatchObject({ code: "invitation_invalid" });
    await expect(acceptInvitation(joiner, { code: "X" }, { db: db({ inv: inv({ expires_at: "2026-11-01T00:00:00Z" }) }).d, now })).rejects.toMatchObject({ code: "invitation_expired" });
    await expect(acceptInvitation(joiner, { code: "X" }, { db: db({ inv: inv({ used_count: 1 }) }).d, now })).rejects.toMatchObject({ code: "invitation_used_up" });
    await expect(acceptInvitation(joiner, { code: "X" }, { db: db({ inv: inv({ email: "other@x.test" }) }).d, now })).rejects.toMatchObject({ code: "invitation_wrong_email" });
  });
  it("matches the invited email case-insensitively", async () => {
    await expect(acceptInvitation(joiner, { code: "X" }, { db: db({ inv: inv({ email: "new@x.test" }) }).d, now })).resolves.toMatchObject({ already: false });
  });
  it("loses the race cleanly when someone took the last use", async () => {
    await expect(acceptInvitation(joiner, { code: "X" }, { db: db({ inv: inv(), bump: false }).d, now })).rejects.toBeInstanceOf(ApiError);
  });
  it("is idempotent for an active member and never downgrades an owner", async () => {
    const active = db({ inv: inv(), member: { member_role: "admin", status: "active" } });
    await expect(acceptInvitation(joiner, { code: "X" }, { db: active.d, now })).resolves.toMatchObject({ already: true, member_role: "admin" });
    expect(active.calls.find((c) => c[0] === "bump")).toBeUndefined();
    const owner = db({ inv: inv(), member: { member_role: "owner", status: "removed" } });
    await acceptInvitation(joiner, { code: "X" }, { db: owner.d, now });
    expect(owner.calls).toContainEqual(["upsert", expect.objectContaining({ member_role: "owner" })]);
  });
});

describe("manageMember", () => {
  const go = (input: object, member: Membership | null, isAdmin = true) =>
    manageMember(admin, manageSchema.parse({ institution_id: INST, user_id: USER, ...input }), { db: db({ member }).d, authz: authz(isAdmin), now });
  it("approves pending, changes role and removes", async () => {
    await expect(go({ action: "approve" }, { member_role: "member", status: "pending" })).resolves.toMatchObject({ action: "approve" });
    await expect(go({ action: "set_role", member_role: "issuer" }, { member_role: "member", status: "active" })).resolves.toMatchObject({ member_role: "issuer" });
    await expect(go({ action: "remove" }, { member_role: "issuer", status: "active" })).resolves.toMatchObject({ action: "remove" });
  });
  it("guards owner, self, non-admins and missing members", async () => {
    await expect(go({ action: "remove" }, { member_role: "owner", status: "active" })).rejects.toMatchObject({ code: "member_owner_locked" });
    await expect(go({ action: "remove" }, { member_role: "member", status: "active" }, false)).rejects.toMatchObject({ code: "forbidden" });
    await expect(go({ action: "remove" }, null)).rejects.toMatchObject({ code: "not_found" });
    await expect(go({ action: "approve" }, { member_role: "member", status: "active" })).rejects.toMatchObject({ code: "member_not_pending" });
    await expect(manageMember(admin, manageSchema.parse({ institution_id: INST, user_id: USER, action: "remove" }), { db: db().d, authz: authz(true) }).catch((e) => e)).resolves.toBeInstanceOf(ApiError);
  });
  it("institution vouches (D-045): approve and verify add the tick with the institution's name, never over an existing one", async () => {
    const run = (action: string, member: Membership, verified = false) => {
      const x = db({ member, verified });
      return manageMember(admin, manageSchema.parse({ institution_id: INST, user_id: USER, action }), { db: x.d, authz: authz(true), now }).then(() => x.calls, (e) => { throw e; });
    };
    const vouch = ["vouch", USER, { verified_at: now.toISOString(), verified_by: "u-admin", verified_institution_id: INST, verified_by_label: "วิทยาลัยตัวอย่าง" }];
    expect(await run("approve", { member_role: "member", status: "pending" })).toContainEqual(vouch);
    expect(await run("verify", { member_role: "member", status: "active" })).toContainEqual(vouch);
    expect(await run("approve", { member_role: "member", status: "pending" }, true)).not.toContainEqual(expect.arrayContaining(["vouch"]));
    await expect(run("verify", { member_role: "member", status: "active" }, true)).rejects.toMatchObject({ code: "already_verified" });
    await expect(run("verify", { member_role: "member", status: "pending" })).rejects.toMatchObject({ code: "member_not_active" });
  });
  it("refuses to change yourself", async () => {
    const self = { ...admin, id: USER };
    await expect(manageMember(self, manageSchema.parse({ institution_id: INST, user_id: USER, action: "remove" }), { db: db({ member: { member_role: "admin", status: "active" } }).d, authz: authz(true) })).rejects.toMatchObject({ code: "member_self_change" });
  });
});

describe("requestJoin (D-051)", () => {
  const notify = () => { const sent: unknown[][] = []; return { sent, n: { joinRequested: async (i: string) => { sent.push(["joinRequested", i]); } } }; };

  it("creates a pending plain-member row and tells the institution", async () => {
    const { d, calls } = db();
    const { sent, n } = notify();
    expect(await requestJoin(joiner, { institution_id: INST, action: "request" }, { db: d, notify: n })).toEqual({ institution_id: INST, status: "pending" });
    expect(calls).toContainEqual(["upsert", { institution_id: INST, user_id: "u-new", member_role: "member", status: "pending", invited_by: null, joined_at: null }]);
    expect(sent).toEqual([["joinRequested", INST]]);
  });
  it("asking again while pending changes nothing; members cannot ask again", async () => {
    const pending = db({ member: { member_role: "member", status: "pending" } });
    await requestJoin(joiner, { institution_id: INST, action: "request" }, { db: pending.d });
    expect(pending.calls).toEqual([]);
    await expect(requestJoin(joiner, { institution_id: INST, action: "request" }, { db: db({ member: { member_role: "issuer", status: "active" } }).d })).rejects.toMatchObject({ code: "already_member" });
  });
  it("after a rejection the same row reopens as a plain member (old role is not restored)", async () => {
    const { d, calls } = db({ member: { member_role: "admin", status: "removed" } });
    await requestJoin(joiner, { institution_id: INST, action: "request" }, { db: d });
    expect(calls).toContainEqual(["upsert", expect.objectContaining({ member_role: "member", status: "pending" })]);
  });
  it("only approved, non-platform institutions; staff accounts cannot join", async () => {
    await expect(requestJoin(joiner, { institution_id: INST, action: "request" }, { db: db({ joinable: false }).d })).rejects.toMatchObject({ code: "not_found" });
    await expect(requestJoin({ ...joiner, role: "platform_admin" }, { institution_id: INST, action: "request" }, { db: db().d })).rejects.toMatchObject({ code: "staff_cannot_join" });
  });
  it("cancel withdraws a pending ask only", async () => {
    const { d, calls } = db({ member: { member_role: "member", status: "pending" } });
    await requestJoin(joiner, { institution_id: INST, action: "cancel" }, { db: d });
    expect(calls).toContainEqual(["update", INST, "u-new", { status: "removed" }]);
    await expect(requestJoin(joiner, { institution_id: INST, action: "cancel" }, { db: db().d })).rejects.toMatchObject({ code: "member_not_pending" });
  });
  it("schema accepts only request/cancel", () => {
    expect(joinSchema.safeParse({ institution_id: INST, action: "approve" }).success).toBe(false);
  });
});

describe("manageMember reject / set_role (D-051)", () => {
  it("reject closes a pending request and tells the person", async () => {
    const { d, calls } = db({ member: { member_role: "member", status: "pending" } });
    const sent: unknown[][] = [];
    await manageMember(admin, { institution_id: INST, user_id: USER, action: "reject" }, { db: d, authz: authz(true), notify: { joinDecided: async (...a) => { sent.push(a); } } });
    expect(calls).toContainEqual(["update", INST, USER, { status: "removed" }]);
    expect(sent).toEqual([[INST, USER, false]]);
  });
  it("roles are set only for people already in the institution", async () => {
    await expect(manageMember(admin, { institution_id: INST, user_id: USER, action: "set_role", member_role: "issuer" }, { db: db({ member: { member_role: "member", status: "pending" } }).d, authz: authz(true) }))
      .rejects.toMatchObject({ code: "member_not_active" });
  });
});
