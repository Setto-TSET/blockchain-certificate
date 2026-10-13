import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { need } from "./env";
import { ApiError } from "./handler";

export type UserRole = "learner" | "educator" | "institution_admin" | "platform_admin" | "super_admin";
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
  const m = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new ApiError(401, "unauthorized");
  const token = m[1]!;
  // getUser verifies the token with Supabase Auth; claims are only read after that succeeds.
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "unauthorized");

  const { data: profile } = await db.from("profiles").select("role,is_active").eq("id", data.user.id).maybeSingle();
  if (!profile) throw new ApiError(403, "profile_missing");
  if (!profile.is_active) throw new ApiError(403, "account_suspended");

  const otp = amrMethods(token).some((x) => OTP_METHODS.has(x));
  if (opts.otp && !otp) throw new ApiError(403, "otp_required");
  return { id: data.user.id, email: data.user.email, role: profile.role as UserRole, otp };
}

export function requireRole(c: Caller, ...roles: UserRole[]): void {
  if (!roles.includes(c.role)) throw new ApiError(403, "forbidden");
}
