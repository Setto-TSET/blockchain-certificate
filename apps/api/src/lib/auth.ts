import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { need } from "./env";
import { ApiError } from "./handler";

const ROLES = ["learner", "educator", "institution_admin", "platform_admin", "super_admin"] as const;
export type UserRole = (typeof ROLES)[number];
const STRICT_ROLES: UserRole[] = ["institution_admin", "platform_admin", "super_admin"];
export type Caller = { id: string; email: string | undefined; role: UserRole; otp: boolean; token: string; authAt: number | null };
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

type Amr = { method: string; timestamp: number | null };
function amr(token: string): Amr[] {
  try {
    const part = token.split(".")[1] ?? "";
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { amr?: { method?: unknown; timestamp?: unknown }[] };
    return (claims.amr ?? []).flatMap((a) =>
      typeof a.method === "string"
        ? [{ method: a.method, timestamp: typeof a.timestamp === "number" && Number.isFinite(a.timestamp) ? a.timestamp : null }]
        : [],
    );
  } catch {
    return [];
  }
}
const REAUTH_SEC = 300;

export async function requireUser(req: Request, opts: { otp?: boolean; reauth?: boolean } = {}, db: AuthDb = admin()): Promise<Caller> {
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

  const entries = amr(token).filter((x) => OTP_METHODS.has(x.method));
  const otp = entries.length > 0;
  const stamps = entries.flatMap((x) => (x.timestamp === null ? [] : [x.timestamp]));
  const authAt = stamps.length ? Math.max(...stamps) : null;
  // Mirrors needsOtp in apps/web/src/features/auth/session.ts (§10.1): 2FA flag, admin role, or any issuing membership.
  let must = opts.otp === true || opts.reauth === true || profile.two_factor_enabled === true || STRICT_ROLES.includes(role);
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
  // D-021: reauth = a fresh emailed-code sign-in; amr timestamps survive refresh, so this is the real auth time.
  if (opts.reauth && (authAt === null || Date.now() / 1000 - authAt > REAUTH_SEC)) throw new ApiError(403, "reauth_required");
  return { id, email: data.user.email, role, otp, token, authAt };
}

// Platform roles only. Institution authority = authzFor().
export function requireRole(c: Caller, ...roles: UserRole[]): void {
  if (!roles.includes(c.role)) throw new ApiError(403, "forbidden");
}

/** Institution authority lives in SQL (can_issue / is_inst_admin, D-014). Ask it as the caller, never with service role. */
export type Authz = { canIssue(inst: string): Promise<boolean>; isInstAdmin(inst: string): Promise<boolean> };
type RpcClient = Pick<SupabaseClient, "rpc">;

/** Reads and calls as the signed-in person: row level security applies. */
export function userClient(token: string): SupabaseClient {
  return createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { authorization: `Bearer ${token}` } },
  });
}

export function authzFor(token: string, mk: (token: string) => RpcClient = userClient): Authz {
  const db = mk(token);
  const ask = async (fn: "can_issue" | "is_inst_admin", inst: string): Promise<boolean> => {
    const { data, error } = await db.rpc(fn, { inst });
    if (error) throw new Error("authz check failed");
    return data === true;
  };
  return { canIssue: (i) => ask("can_issue", i), isInstAdmin: (i) => ask("is_inst_admin", i) };
}
