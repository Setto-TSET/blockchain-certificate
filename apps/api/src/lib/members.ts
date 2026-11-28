import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import { ApiError } from "./handler";
import type { Notifier } from "./notify";
import type { AuditEntry } from "./store";

// PROJECT_PLAN §7 create-invitation / accept-invitation / manage-member. Owner is never granted or changed here.
const GRANTABLE = ["admin", "issuer", "member"] as const;
type MemberRole = "owner" | (typeof GRANTABLE)[number];
type MemberStatus = "pending" | "active" | "removed";

export const inviteSchema = z.object({
  institution_id: z.uuid(),
  member_role: z.enum(GRANTABLE),
  max_uses: z.number().int().min(1).max(100).default(1),
  expires_in_hours: z.number().int().min(1).max(24 * 30).default(24 * 7),
  email: z.email().max(254).optional(),
}).strict();
export const acceptSchema = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/) }).strict();
export const manageSchema = z.object({
  institution_id: z.uuid(),
  user_id: z.uuid(),
  action: z.enum(["approve", "reject", "set_role", "remove", "verify"]),
  member_role: z.enum(GRANTABLE).optional(),
}).strict().refine((v) => v.action !== "set_role" || v.member_role !== undefined, { message: "member_role required" });

/** D-051: a signed-in user asks to join an approved institution (or withdraws a pending ask). */
export const joinSchema = z.object({ institution_id: z.uuid(), action: z.enum(["request", "cancel"]) }).strict();

export type Invitation = { id: string; institution_id: string; code: string; member_role: MemberRole; email: string | null; max_uses: number | null; used_count: number; expires_at: string | null; created_by: string | null };
export type Membership = { member_role: MemberRole; status: MemberStatus };

/** What the member routes need from the database; the route wires it to the service-role client. */
export type MembersDb = {
  institutionName(id: string): Promise<string | null>;
  /** For join requests: only approved, non-platform institutions accept members. */
  joinableInstitution(id: string): Promise<boolean>;
  insertInvitation(row: Omit<Invitation, "id" | "used_count">): Promise<void>;
  invitationByCode(code: string): Promise<Invitation | null>;
  /** Compare-and-set so two people cannot both take the last use. */
  bumpInvitation(id: string, from: number): Promise<boolean>;
  membership(inst: string, user: string): Promise<Membership | null>;
  upsertMember(row: { institution_id: string; user_id: string; member_role: MemberRole; status: MemberStatus; invited_by: string | null; joined_at: string | null }): Promise<void>;
  updateMember(inst: string, user: string, patch: Partial<{ member_role: MemberRole; status: MemberStatus; joined_at: string }>): Promise<void>;
  /** D-045: true when the profile already carries a verification (from staff or any institution). */
  isVerified(user: string): Promise<boolean>;
  verifyProfile(user: string, v: { verified_at: string; verified_by: string; verified_institution_id: string; verified_by_label: string }): Promise<void>;
  audit(e: AuditEntry): Promise<void>;
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
export function newCode(pick: (n: number) => number = randomInt): string {
  return Array.from({ length: 8 }, () => ALPHABET[pick(ALPHABET.length)]).join("");
}

export async function createInvitation(
  c: Caller, input: z.infer<typeof inviteSchema>,
  d: { db: MembersDb; authz: Authz; appUrl: string; now?: Date; code?: () => string },
) {
  if (!(await d.authz.isInstAdmin(input.institution_id))) throw new ApiError(403, "forbidden");
  const now = d.now ?? new Date();
  const code = (d.code ?? newCode)();
  const expires_at = new Date(now.getTime() + input.expires_in_hours * 3_600_000).toISOString();
  await d.db.insertInvitation({
    institution_id: input.institution_id, code, member_role: input.member_role,
    email: input.email?.toLowerCase() ?? null, max_uses: input.max_uses, expires_at, created_by: c.id,
  });
  await d.db.audit({ actor_id: c.id, action: "member.invite", target_type: "institution", target_id: input.institution_id, meta: { member_role: input.member_role, max_uses: input.max_uses } });
  return { code, link: `${d.appUrl.replace(/\/$/, "")}/join/${code}`, expires_at, member_role: input.member_role };
}

export async function acceptInvitation(c: Caller, input: z.infer<typeof acceptSchema>, d: { db: MembersDb; now?: Date }) {
  const inv = await d.db.invitationByCode(input.code);
  if (!inv) throw new ApiError(404, "invitation_invalid");
  const now = d.now ?? new Date();
  if (inv.expires_at && new Date(inv.expires_at) <= now) throw new ApiError(410, "invitation_expired");
  if (inv.email && inv.email !== (c.email ?? "").toLowerCase()) throw new ApiError(403, "invitation_wrong_email");
  const name = (await d.db.institutionName(inv.institution_id)) ?? "";

  const existing = await d.db.membership(inv.institution_id, c.id);
  if (existing?.status === "active") return { institution_id: inv.institution_id, institution_name: name, member_role: existing.member_role, already: true };

  if (inv.max_uses !== null && inv.used_count >= inv.max_uses) throw new ApiError(410, "invitation_used_up");
  if (!(await d.db.bumpInvitation(inv.id, inv.used_count))) throw new ApiError(409, "invitation_used_up");

  // An existing owner row is never downgraded by an invitation.
  const role = existing?.member_role === "owner" ? "owner" : inv.member_role;
  await d.db.upsertMember({ institution_id: inv.institution_id, user_id: c.id, member_role: role, status: "active", invited_by: inv.created_by, joined_at: now.toISOString() });
  await d.db.audit({ actor_id: c.id, action: "member.join", target_type: "institution", target_id: inv.institution_id, meta: { member_role: role } });
  return { institution_id: inv.institution_id, institution_name: name, member_role: role, already: false };
}

export async function manageMember(c: Caller, input: z.infer<typeof manageSchema>, d: { db: MembersDb; authz: Authz; now?: Date; notify?: Pick<Notifier, "joinDecided"> }) {
  if (!(await d.authz.isInstAdmin(input.institution_id))) throw new ApiError(403, "forbidden");
  if (input.user_id === c.id) throw new ApiError(409, "member_self_change");
  const m = await d.db.membership(input.institution_id, input.user_id);
  if (!m || m.status === "removed") throw new ApiError(404, "not_found");
  if (m.member_role === "owner") throw new ApiError(409, "member_owner_locked");

  const now = (d.now ?? new Date()).toISOString();
  // An institution vouches for its own members (D-045): approving a join, or an explicit verify, adds the tick —
  // never over an existing verification, so "ยืนยันโดย" keeps the first verifier.
  const vouch = async () => {
    if (await d.db.isVerified(input.user_id)) return false;
    const name = (await d.db.institutionName(input.institution_id)) ?? "สถาบัน";
    await d.db.verifyProfile(input.user_id, { verified_at: now, verified_by: c.id, verified_institution_id: input.institution_id, verified_by_label: name });
    return true;
  };
  if (input.action === "approve") {
    if (m.status !== "pending") throw new ApiError(409, "member_not_pending");
    await d.db.updateMember(input.institution_id, input.user_id, { status: "active", joined_at: now });
    await vouch();
  } else if (input.action === "reject") {
    if (m.status !== "pending") throw new ApiError(409, "member_not_pending");
    await d.db.updateMember(input.institution_id, input.user_id, { status: "removed" });
  } else if (input.action === "verify") {
    if (m.status !== "active") throw new ApiError(409, "member_not_active");
    if (!(await vouch())) throw new ApiError(409, "already_verified");
  } else if (input.action === "set_role") {
    // Roles apply to people already in the institution: a pending request is approved first.
    if (m.status !== "active") throw new ApiError(409, "member_not_active");
    await d.db.updateMember(input.institution_id, input.user_id, { member_role: input.member_role! });
  } else {
    await d.db.updateMember(input.institution_id, input.user_id, { status: "removed" });
  }
  await d.db.audit({
    actor_id: c.id, action: `member.${input.action}`, target_type: "institution", target_id: input.institution_id,
    meta: { user_id: input.user_id, ...(input.member_role ? { member_role: input.member_role } : {}) },
  });
  if (input.action === "approve" || input.action === "reject") await d.notify?.joinDecided(input.institution_id, input.user_id, input.action === "approve");
  return { user_id: input.user_id, action: input.action, member_role: input.action === "set_role" ? input.member_role : m.member_role };
}

/**
 * D-051: request = a pending "member" row the institution approves in คำขอเข้าร่วมสถาบัน (until then the user is a
 * general user). Asking again after a rejection or removal reopens the same row as a plain member. cancel withdraws a pending ask.
 */
export async function requestJoin(c: Caller, input: z.infer<typeof joinSchema>, d: { db: MembersDb; notify?: Pick<Notifier, "joinRequested"> }) {
  if (c.role === "platform_admin" || c.role === "super_admin") throw new ApiError(409, "staff_cannot_join");
  const m = await d.db.membership(input.institution_id, c.id);
  if (input.action === "cancel") {
    if (!m || m.status !== "pending") throw new ApiError(409, "member_not_pending");
    await d.db.updateMember(input.institution_id, c.id, { status: "removed" });
    await d.db.audit({ actor_id: c.id, action: "member.join_cancel", target_type: "institution", target_id: input.institution_id });
    return { institution_id: input.institution_id, status: "removed" as const };
  }
  if (m?.status === "active") throw new ApiError(409, "already_member");
  if (m?.status === "pending") return { institution_id: input.institution_id, status: "pending" as const };
  if (!(await d.db.joinableInstitution(input.institution_id))) throw new ApiError(404, "not_found");
  await d.db.upsertMember({ institution_id: input.institution_id, user_id: c.id, member_role: "member", status: "pending", invited_by: null, joined_at: null });
  await d.db.audit({ actor_id: c.id, action: "member.join_request", target_type: "institution", target_id: input.institution_id });
  await d.notify?.joinRequested(input.institution_id);
  return { institution_id: input.institution_id, status: "pending" as const };
}

/** Service-role implementation (writes to institution_members are server-only, D-014). */
export function supabaseMembersDb(db: SupabaseClient): MembersDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("members db error"); return r.data; };
  return {
    async institutionName(id) {
      return (must(await db.from("institutions").select("name").eq("id", id).maybeSingle()) as { name: string } | null)?.name ?? null;
    },
    async joinableInstitution(id) {
      const r = must(await db.from("institutions").select("status, is_platform").eq("id", id).maybeSingle()) as { status: string; is_platform: boolean } | null;
      return !!r && r.status === "approved" && !r.is_platform;
    },
    async insertInvitation(row) { must(await db.from("invitations").insert(row)); },
    async invitationByCode(code) {
      return must(await db.from("invitations").select("id, institution_id, code, member_role, email, max_uses, used_count, expires_at, created_by").eq("code", code).maybeSingle()) as Invitation | null;
    },
    async bumpInvitation(id, from) {
      const rows = must(await db.from("invitations").update({ used_count: from + 1 }).eq("id", id).eq("used_count", from).select("id")) as unknown[];
      return rows.length === 1;
    },
    async membership(inst, user) {
      return must(await db.from("institution_members").select("member_role, status").eq("institution_id", inst).eq("user_id", user).maybeSingle()) as Membership | null;
    },
    async upsertMember(row) { must(await db.from("institution_members").upsert(row, { onConflict: "institution_id,user_id" })); },
    async updateMember(inst, user, patch) { must(await db.from("institution_members").update(patch).eq("institution_id", inst).eq("user_id", user)); },
    async isVerified(user) {
      return Boolean((must(await db.from("profiles").select("verified_at").eq("id", user).maybeSingle()) as { verified_at: string | null } | null)?.verified_at);
    },
    async verifyProfile(user, v) { must(await db.from("profiles").update({ ...v, verification_rejected_at: null }).eq("id", user)); },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
  };
}
