import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { need } from "./env";
import { ApiError } from "./handler";

const ROLES = ["learner", "educator", "institution_admin", "platform_admin", "super_admin"] as const;
export type UserRole = (typeof ROLES)[number];
const STRICT_ROLES: UserRole[] = ["institution_admin", "platform_admin", "super_admin"];
export type Caller = { id: string; email: string | undefined; role: UserRole; otp: boolean };
export type AuthDb = Pick<SupabaseClient, "auth" | "from">;

let _admin: SupabaseClient | undefined;
/** Service-role client. Server only — never import from apps/web. */
export function admin(): SupabaseClient {
  _admin ??= createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _admin;
}

// Same rule as apps/web/src/features/auth/session.ts (D-011): methods that prove an emailed code was used.
const OTP_METHODS = new Set(["otp", "email/signup", "magiclink"]);

function amrMethods(token: string): string[] {
  try {
    const part = token.split(".")[1] ?? "";
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { amr?: { method?: string }[] };
    return (claims.amr ?? []).flatMap((a) => (a.method ? [a.method] : []));
  } catch {
    return [];
  }
}

export async function requireUser(req: Request, opts: { otp?: boolean } = {}, db: AuthDb = admin()): Promise<Caller> {
  const m = /^Bearer (\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new ApiError(401, "unauthorized");
  const token = m[1]!;
  // getUser verifies the token with Supabase Auth; claims are only read after that succeeds.
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "unauthorized");
  const id = data.user.id;

  const { data: profile, error: pErr } = await db
    .from("profiles")
    .select("role,is_active,two_factor_enabled")
    .eq("id", id)
    .maybeSingle();
  if (pErr) throw new Error("profile lookup failed");
  if (!profile) throw new ApiError(403, "profile_missing");
  if (!profile.is_active) throw new ApiError(403, "account_suspended");
  const role = ROLES.find((r) => r === profile.role);
  if (!role) throw new Error("unknown role");

  const otp = amrMethods(token).some((x) => OTP_METHODS.has(x));
  // Mirrors needsOtp in apps/web/src/features/auth/session.ts (§10.1): 2FA flag, admin role, or any issuing membership.
  let must = opts.otp === true || profile.two_factor_enabled === true || STRICT_ROLES.includes(role);
  if (!must && !otp) {
    const { data: members, error: mErr } = await db
      .from("institution_members")
      .select("member_role")
      .eq("user_id", id)
      .eq("status", "active");
    if (mErr) throw new Error("membership lookup failed");
    must = (members ?? []).some((x: { member_role: string }) => x.member_role !== "member");
  }
  if (must && !otp) throw new ApiError(403, "otp_required");
  return { id, email: data.user.email, role, otp };
}

export function requireRole(c: Caller, ...roles: UserRole[]): void {
  if (!roles.includes(c.role)) throw new ApiError(403, "forbidden");
}
