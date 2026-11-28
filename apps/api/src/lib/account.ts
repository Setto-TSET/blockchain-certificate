import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Caller, UserRole } from "./auth";
import { ApiError } from "./handler";
import { softDeleteUser, supabaseUsersDb, type UsersDb } from "./users";

// /me/settings (PROJECT_PLAN §8 settings, §10.1): the owner's own security switches. Both actions need a fresh reauth (route).
export const accountSettingsSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("two_factor"), enabled: z.boolean() }).strict(),
  z.object({ action: z.literal("delete"), confirm_email: z.string().trim().min(1).max(254) }).strict(),
]);
export type AccountSettingsInput = z.infer<typeof accountSettingsSchema>;

export type AccountDb = Pick<UsersDb, "userById" | "setBanned" | "markDeleted" | "audit"> & {
  /** Active memberships whose role can issue or manage (owner/admin/issuer) — those make 2FA mandatory. */
  issuingMemberships(userId: string): Promise<number>;
  setTwoFactor(userId: string, enabled: boolean): Promise<void>;
  /** Active, not deleted super_admin accounts. */
  activeSuperAdmins(): Promise<number>;
  /** Institutions this user owns that still have other active members. */
  ownedInstitutionsWithOthers(userId: string): Promise<number>;
};

// Same rule as needsOtp (apps/web/src/features/auth/session.ts) and requireUser (./auth.ts).
const STRICT_ROLES: UserRole[] = ["institution_admin", "platform_admin", "super_admin"];

export async function twoFactorForced(c: Pick<Caller, "id" | "role">, db: Pick<AccountDb, "issuingMemberships">): Promise<boolean> {
  return STRICT_ROLES.includes(c.role) || (await db.issuingMemberships(c.id)) > 0;
}

export async function accountSettings(c: Caller, input: AccountSettingsInput, d: { db: AccountDb; now?: Date }) {
  const me = await d.db.userById(c.id);
  if (!me || me.deleted_at) throw new ApiError(404, "not_found");

  if (input.action === "two_factor") {
    // The server is the gate: a forced account can never switch the second step off, whatever the client sends.
    if (!input.enabled && (await twoFactorForced(c, d.db))) throw new ApiError(409, "two_factor_forced");
    await d.db.setTwoFactor(c.id, input.enabled);
    await d.db.audit({ actor_id: c.id, action: input.enabled ? "user.two_factor_on" : "user.two_factor_off", target_type: "user", target_id: c.id });
    return { two_factor_enabled: input.enabled };
  }

  // Typed email = "I really mean this account". Compared with the account's own email, case-insensitively.
  if (input.confirm_email.toLowerCase() !== me.email.toLowerCase()) throw new ApiError(400, "confirm_email_mismatch");
  if (me.role === "super_admin" && (await d.db.activeSuperAdmins()) <= 1) throw new ApiError(409, "last_super_admin");
  if ((await d.db.ownedInstitutionsWithOthers(c.id)) > 0) throw new ApiError(409, "institution_has_members");
  await softDeleteUser(d.db, c.id, c.id, (d.now ?? new Date()).toISOString(), "user.delete_self");
  return { user_id: c.id, deleted: true };
}

export function supabaseAccountDb(db: SupabaseClient, appUrl: string): AccountDb {
  const users = supabaseUsersDb(db, appUrl);
  const count = (r: { count: number | null; error: unknown }): number => { if (r.error) throw new Error("account db error"); return r.count ?? 0; };
  return {
    userById: users.userById,
    setBanned: users.setBanned,
    markDeleted: users.markDeleted,
    audit: users.audit,
    async issuingMemberships(userId) {
      return count(await db.from("institution_members").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("status", "active").neq("member_role", "member"));
    },
    async setTwoFactor(userId, enabled) {
      const { error } = await db.from("profiles").update({ two_factor_enabled: enabled }).eq("id", userId);
      if (error) throw new Error("account db error");
    },
    async activeSuperAdmins() {
      return count(await db.from("profiles").select("id", { count: "exact", head: true })
        .eq("role", "super_admin").eq("is_active", true).is("deleted_at", null));
    },
    async ownedInstitutionsWithOthers(userId) {
      const { data, error } = await db.from("institutions").select("id").eq("owner_id", userId);
      if (error) throw new Error("account db error");
      const ids = (data ?? []).map((r: { id: string }) => r.id);
      if (!ids.length) return 0;
      const { data: rows, error: mErr } = await db.from("institution_members").select("institution_id")
        .in("institution_id", ids).eq("status", "active").neq("user_id", userId);
      if (mErr) throw new Error("account db error");
      return new Set((rows ?? []).map((r: { institution_id: string }) => r.institution_id)).size;
    },
  };
}
