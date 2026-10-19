import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import { need } from "./env";
import { ApiError } from "./handler";

export type RpcDb = Pick<SupabaseClient, "rpc">;

/**
 * Trusts x-real-ip / x-forwarded-for, which only Vercel sets reliably; anywhere else they are spoofable.
 * If a proxy such as Cloudflare is ever put in front, read cf-connecting-ip instead.
 */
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
  if (error) throw new Error("rate limit check failed", { cause: error.code });
  if (data !== true) throw new ApiError(429, "rate_limited");
}

export async function requireTurnstile(
  token: unknown,
  ip: string,
  fetchFn: typeof fetch = fetch,
  want?: { action?: string; hostname?: string },
): Promise<void> {
  const secret = need("TURNSTILE_SECRET_KEY");
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) throw new ApiError(400, "captcha_failed");
  const res = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ secret, response: token, ...(ip !== "unknown" ? { remoteip: ip } : {}) }),
  });
  const body = (await res.json().catch(() => ({}))) as { success?: unknown; action?: unknown; hostname?: unknown };
  if (body.success !== true) throw new ApiError(403, "captcha_failed");
  if (want?.action !== undefined && body.action !== want.action) throw new ApiError(403, "captcha_failed");
  if (want?.hostname !== undefined && body.hostname !== want.hostname) throw new ApiError(403, "captcha_failed");
}
