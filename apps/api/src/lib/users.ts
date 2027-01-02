import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Caller, UserRole } from "./auth";
import { ApiError } from "./handler";
import type { AuditEntry } from "./store";

// PROJECT_PLAN §7 suspend-user / manage-platform-admin. profiles.role and is_active are service-role writes (CLAUDE.md).
export const suspendSchema = z.object({ user_id: z.uuid(), suspend: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();
/** Book figs 42–48 (D-042): delete an account (soft) or answer a member's verification request. */
export const manageUserSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete"), user_id: z.uuid() }).strict(),
  z.object({ action: z.literal("verify"), user_id: z.uuid(), approve: z.boolean() }).strict(),
]);
export const platformAdminSchema = z.object({ action: z.enum(["add", "remove"]), email: z.email().max(254) }).strict();

export type UserRow = { id: string; email: string; role: UserRole; is_active: boolean; deleted_at?: string | null };
export type UsersDb = {
  userById(id: string): Promise<UserRow | null>;
  /** Exact (case-insensitive) match on a CONFIRMED, non-deleted account only; ambiguity = null. Never a pattern match. */
  userByEmail(email: string): Promise<UserRow | null>;
  /** The platform_admin with this exact address, also one who was invited and has not confirmed it. Only for taking the right away. */
  invitedStaff(email: string): Promise<UserRow | null>;
  setActive(id: string, active: boolean): Promise<void>;
  setRole(id: string, role: UserRole): Promise<void>;
  /** Supabase Auth ban, so existing refresh tokens stop working too. */
  setBanned(id: string, banned: boolean): Promise<void>;
  /** Soft delete: deleted_at + inactive; the row stays for certificates and the audit trail. */
  markDeleted(id: string, at: string): Promise<void>;
  setVerification(id: string, v: Verification): Promise<void>;
  /** Display name for the "ยืนยันโดย" label. */
  nameOf(id: string): Promise<string>;
  /** Sends the "set your password" email through Supabase Auth SMTP and returns the new user id. */
  invite(email: string): Promise<string>;
  audit(e: AuditEntry): Promise<void>;
};
const STAFF: UserRole[] = ["platform_admin", "super_admin"];

/** D-045: who verified, as stored on the profile (verified_by_label is a snapshot the owner and public can read). */
export type Verification = {
  verified_at: string | null; verified_by: string | null; verified_institution_id?: string | null;
  verified_by_label?: string | null; verification_rejected_at: string | null;
};
export const STAFF_ACCOUNT_LABEL = "บัญชีเจ้าหน้าที่ระบบ";
export const staffVerifier = (name: string) => `เจ้าหน้าที่ระบบ · ${name}`;

export async function setUserSuspended(c: Caller, input: z.infer<typeof suspendSchema>, d: { db: UsersDb }) {
  if (input.user_id === c.id) throw new ApiError(409, "user_self_change");
  const u = await d.db.userById(input.user_id);
  if (!u) throw new ApiError(404, "not_found");
  // Staff accounts can only be suspended by a super_admin; a super_admin cannot be suspended from the app.
  if (u.role === "super_admin" || (STAFF.includes(u.role) && c.role !== "super_admin")) throw new ApiError(403, "forbidden");
  if (u.is_active === !input.suspend) return { user_id: u.id, is_active: u.is_active };
  await d.db.setBanned(u.id, input.suspend);
  await d.db.setActive(u.id, !input.suspend);
  await d.db.audit({ actor_id: c.id, action: input.suspend ? "user.suspend" : "user.unsuspend", target_type: "user", target_id: u.id, meta: input.reason ? { reason: input.reason } : undefined });
  return { user_id: u.id, is_active: !input.suspend };
}

/**
 * The one account deletion (D-042): ban in Supabase Auth so refresh tokens die, then soft-delete the profile (the row stays
 * for certificates and the audit trail). Used by staff (manage-user) and by the owner (account-settings).
 */
export async function softDeleteUser(db: Pick<UsersDb, "setBanned" | "markDeleted" | "audit">, actorId: string, userId: string, at: string, action: "user.delete" | "user.delete_self") {
  await db.setBanned(userId, true);
  await db.markDeleted(userId, at);
  await db.audit({ actor_id: actorId, action, target_type: "user", target_id: userId });
}

export async function manageUser(c: Caller, input: z.infer<typeof manageUserSchema>, d: { db: UsersDb; now?: Date }) {
  if (input.user_id === c.id) throw new ApiError(409, "user_self_change");
  const u = await d.db.userById(input.user_id);
  if (!u || u.deleted_at) throw new ApiError(404, "not_found");
  const at = (d.now ?? new Date()).toISOString();
  if (input.action === "delete") {
    // Same rule as suspend: staff accounts only by a super_admin, never a super_admin.
    if (u.role === "super_admin" || (STAFF.includes(u.role) && c.role !== "super_admin")) throw new ApiError(403, "forbidden");
    await softDeleteUser(d.db, c.id, u.id, at, "user.delete");
    return { user_id: u.id, deleted: true };
  }
  if (STAFF.includes(u.role)) throw new ApiError(409, "not_verifiable");
  await d.db.setVerification(u.id, input.approve
    ? { verified_at: at, verified_by: c.id, verified_institution_id: null, verified_by_label: staffVerifier(await d.db.nameOf(c.id)), verification_rejected_at: null }
    : { verified_at: null, verified_by: null, verified_institution_id: null, verified_by_label: null, verification_rejected_at: at });
  await d.db.audit({ actor_id: c.id, action: input.approve ? "user.verify" : "user.verify_reject", target_type: "user", target_id: u.id });
  return { user_id: u.id, verified: input.approve };
}

export async function managePlatformAdmin(c: Caller, input: z.infer<typeof platformAdminSchema>, d: { db: UsersDb; now?: Date }) {
  if (c.role !== "super_admin") throw new ApiError(403, "forbidden");
  const email = input.email.toLowerCase();
  let u = await d.db.userByEmail(email);
  if (input.action === "add") {
    let invited = false;
    if (!u) {
      const id = await d.db.invite(email);
      invited = true;
      u = { id, email, role: "learner", is_active: true };
    }
    if (u.role === "super_admin") throw new ApiError(409, "admin_is_super");
    if (u.role !== "platform_admin") await d.db.setRole(u.id, "platform_admin");
    // Staff are verified by being staff (D-045): the tick appears as soon as the account is added.
    await d.db.setVerification(u.id, {
      verified_at: (d.now ?? new Date()).toISOString(), verified_by: c.id, verified_institution_id: null,
      verified_by_label: STAFF_ACCOUNT_LABEL, verification_rejected_at: null,
    });
    await d.db.audit({ actor_id: c.id, action: "platform_admin.add", target_type: "user", target_id: u.id, meta: { invited } });
    return { user_id: u.id, role: "platform_admin" as const, invited };
  }
  const unconfirmed = u ? null : await d.db.invitedStaff(email);
  u ??= unconfirmed;
  if (!u || u.role !== "platform_admin") throw new ApiError(404, "not_found");
  if (u.id === c.id) throw new ApiError(409, "user_self_change");
  await d.db.setRole(u.id, "learner");
  // Nobody has shown that the address is theirs (it may be mistyped): the tick that came with the right goes too.
  if (unconfirmed) await d.db.setVerification(u.id, { verified_at: null, verified_by: null, verified_institution_id: null, verified_by_label: null, verification_rejected_at: null });
  await d.db.audit({ actor_id: c.id, action: "platform_admin.remove", target_type: "user", target_id: u.id });
  return { user_id: u.id, role: "learner" as const, invited: false };
}

export function supabaseUsersDb(db: SupabaseClient, appUrl: string): UsersDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("users db error"); return r.data; };
  const COLS = "id, email, role, is_active, deleted_at";
  return {
    async userById(id) { return must(await db.from("profiles").select(COLS).eq("id", id).maybeSingle()) as UserRow | null; },
    // Was .ilike(): "_" in a typed address matched any character, so a self-registered lookalike (or an unconfirmed
    // pre-registration of the real address) could be promoted to platform_admin. Same rule as issue lookup (0009).
    async userByEmail(email) {
      const { data, error } = await db.rpc("confirmed_profile_id", { p_email: email });
      if (error) throw new Error("users db error");
      return typeof data === "string" ? ((must(await db.from("profiles").select(COLS).eq("id", data).maybeSingle()) as UserRow | null)) : null;
    },
    async invitedStaff(email) {
      return must(await db.from("profiles").select(COLS).eq("role", "platform_admin").eq("email", email).is("deleted_at", null).maybeSingle()) as UserRow | null;
    },
    async markDeleted(id, at) { must(await db.from("profiles").update({ deleted_at: at, is_active: false }).eq("id", id)); },
    async setVerification(id, v) { must(await db.from("profiles").update(v).eq("id", id)); },
    async nameOf(id) {
      const p = must(await db.from("profiles").select("first_name, last_name, email").eq("id", id).maybeSingle()) as { first_name: string | null; last_name: string | null; email: string } | null;
      return [p?.first_name, p?.last_name].filter(Boolean).join(" ") || p?.email || "เจ้าหน้าที่ระบบ";
    },
    async setActive(id, active) { must(await db.from("profiles").update({ is_active: active }).eq("id", id)); },
    async setRole(id, role) {
      must(await db.from("profiles").update(STAFF.includes(role) ? { role, two_factor_enabled: true } : { role }).eq("id", id));
    },
    async setBanned(id, banned) {
      const { error } = await db.auth.admin.updateUserById(id, { ban_duration: banned ? "876000h" : "none" });
      if (error) throw new Error("ban update failed");
    },
    async invite(email) {
      const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${appUrl.replace(/\/$/, "")}/login` });
      if (error || !data.user) throw new ApiError(502, "invite_failed");
      return data.user.id;
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
  };
}
