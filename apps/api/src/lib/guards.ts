import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import { need } from "./env";
import { ApiError } from "./handler";

export type RpcDb = Pick<SupabaseClient, "rpc">;

/** Vercel sets x-real-ip / x-forwarded-for itself; the first entry is the client. */
export function clientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Postgres-backed limiter (DECISIONS #6). A database error fails closed (500), never open. */
export async function rateLimit(key: string, limit: number, windowSec: number, db: RpcDb = admin()): Promise<void> {
  const { data, error } = await db.rpc("check_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window: `${windowSec} seconds`,
  });
  if (error) throw new Error("rate limit check failed");
  if (data !== true) throw new ApiError(429, "rate_limited");
}

export async function requireTurnstile(token: unknown, ip: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const secret = need("TURNSTILE_SECRET_KEY");
  if (typeof token !== "string" || token.length === 0) throw new ApiError(400, "captcha_failed");
  const res = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret, response: token, remoteip: ip }),
  });
  const body = (await res.json().catch(() => ({}))) as { success?: unknown };
  if (body.success !== true) throw new ApiError(403, "captcha_failed");
}
