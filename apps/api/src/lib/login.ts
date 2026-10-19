import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { admin } from "./auth";
import { need } from "./env";
import { ApiError } from "./handler";

export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MIN = 15;

export type LoginInput = { email: string; password: string; captcha?: string; ip: string; userAgent: string | null };
export type LoginEvent = { user_id: string | null; email: string; ip: string | null; user_agent: string | null; success: boolean };
export type SignInResult =
  | { ok: true; userId: string; accessToken: string; refreshToken: string }
  | { ok: false; code: string };
export type LoginDeps = {
  recentFailures(email: string, ip: string | null, since: Date): Promise<number>;
  record(e: LoginEvent): Promise<void>;
  signIn(email: string, password: string, captcha?: string): Promise<SignInResult>;
  now(): Date;
};

// Codes passed through to the web as-is; anything else becomes invalid_credentials so the reply never says whether an account exists.
const PASS_THROUGH = new Set(["email_not_confirmed", "captcha_failed", "over_request_rate_limit"]);

/** Password sign-in proxied through the API so failed attempts are counted on the server (D-024). */
export async function login(input: LoginInput, deps: LoginDeps): Promise<{ access_token: string; refresh_token: string }> {
  const email = input.email.trim().toLowerCase();
  // "unknown" is not a valid inet; such requests share one bucket keyed by email alone.
  const ip = input.ip === "unknown" ? null : input.ip;
  // ponytail: count-then-sign-in is not atomic; parallel bursts can slip a few extra tries past 5. The route's per-IP limit caps that.
  const since = new Date(deps.now().getTime() - FAILURE_WINDOW_MIN * 60_000);
  if ((await deps.recentFailures(email, ip, since)) >= MAX_FAILURES) throw new ApiError(429, "rate_limited");

  const r = await deps.signIn(email, input.password, input.captcha);
  await deps.record({ user_id: r.ok ? r.userId : null, email, ip, user_agent: input.userAgent?.slice(0, 512) ?? null, success: r.ok });
  if (!r.ok) {
    if (r.code === "over_request_rate_limit") throw new ApiError(429, "rate_limited");
    throw new ApiError(r.code === "captcha_failed" ? 403 : 401, PASS_THROUGH.has(r.code) ? r.code : "invalid_credentials");
  }
  return { access_token: r.accessToken, refresh_token: r.refreshToken };
}

export function supabaseLoginDeps(): LoginDeps {
  const db = admin();
  return {
    async recentFailures(email, ip, since) {
      let q = db.from("login_events").select("id", { count: "exact", head: true })
        .eq("email", email).eq("success", false).gte("created_at", since.toISOString());
      q = ip === null ? q.is("ip", null) : q.eq("ip", ip);
      const { count, error } = await q;
      if (error) throw new Error("login count failed", { cause: error.code });
      return count ?? 0;
    },
    async record(e) {
      const { error } = await db.from("login_events").insert(e);
      if (error) throw new Error("login record failed", { cause: error.code });
    },
    async signIn(email, password, captcha) {
      const anon = createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await anon.auth.signInWithPassword({ email, password, options: captcha ? { captchaToken: captcha } : {} });
      if (error || !data.session) {
        if (isAuthRetryableFetchError(error)) throw new Error("auth unreachable");
        return { ok: false, code: error?.code ?? "invalid_credentials" };
      }
      return { ok: true, userId: data.user.id, accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
    },
    now: () => new Date(),
  };
}
