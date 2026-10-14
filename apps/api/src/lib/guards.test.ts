import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./handler";
import { clientIp, rateLimit, requireTurnstile, type RpcDb } from "./guards";

afterEach(() => vi.unstubAllEnvs());

const rpcDb = (result: { data: unknown; error: unknown }): RpcDb => ({ rpc: async () => result }) as unknown as RpcDb;

async function code(p: Promise<unknown>) {
  try { await p; return "ok"; } catch (e) { return e instanceof ApiError ? `${e.status}:${e.code}` : "other"; }
}

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" } }))).toBe("1.1.1.1");
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "3.3.3.3, 4.4.4.4" } }))).toBe("3.3.3.3");
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});

describe("rateLimit", () => {
  it("passes when under the limit", async () => {
    expect(await code(rateLimit("k", 5, 60, rpcDb({ data: true, error: null })))).toBe("ok");
  });
  it("429 when over the limit", async () => {
    expect(await code(rateLimit("k", 5, 60, rpcDb({ data: false, error: null })))).toBe("429:rate_limited");
  });
  it("passes key, limit and window to the rpc", async () => {
    const calls: unknown[] = [];
    const db = { rpc: async (n: string, a: unknown) => (calls.push([n, a]), { data: true, error: null }) } as unknown as RpcDb;
    await rateLimit("k", 5, 60, db);
    expect(calls).toEqual([["check_rate_limit", { p_key: "k", p_limit: 5, p_window: "60 seconds" }]]);
  });
  it("fails closed when the database errors", async () => {
    expect(await code(rateLimit("k", 5, 60, rpcDb({ data: null, error: { message: "down" } })))).toBe("other");
  });
});

describe("requireTurnstile", () => {
  it("omits remoteip when the client IP is unknown", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    let sent: Record<string, unknown> = {};
    const f = (async (_u: unknown, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ success: true }));
    }) as unknown as typeof fetch;
    await requireTurnstile("tok", "unknown", f);
    expect("remoteip" in sent).toBe(false);
  });
  const okFetch = (success: boolean) => (async () => new Response(JSON.stringify({ success }))) as unknown as typeof fetch;

  it("400 when the token is missing", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile(undefined, "1.1.1.1", okFetch(true)))).toBe("400:captcha_failed");
  });
  it("403 when Cloudflare says no", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile("t", "1.1.1.1", okFetch(false)))).toBe("403:captcha_failed");
  });
  it("passes when Cloudflare says yes", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile("t", "1.1.1.1", okFetch(true)))).toBe("ok");
  });
  it("403 when the action differs from the expected one", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    const f = (async () => new Response(JSON.stringify({ success: true, action: "other" }))) as unknown as typeof fetch;
    expect(await code(requireTurnstile("t", "1.1.1.1", f, { action: "login" }))).toBe("403:captcha_failed");
  });
  it("403 when the hostname differs from the expected one", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    const f = (async () => new Response(JSON.stringify({ success: true, hostname: "evil.test" }))) as unknown as typeof fetch;
    expect(await code(requireTurnstile("t", "1.1.1.1", f, { hostname: "app.test" }))).toBe("403:captcha_failed");
  });
  it("400 when the token is oversized", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile("x".repeat(2049), "1.1.1.1", okFetch(true)))).toBe("400:captcha_failed");
  });
  it("throws a non-ApiError when the secret is missing", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await code(requireTurnstile("t", "1.1.1.1", okFetch(true)))).toBe("other");
  });
  it("sends the secret, token and remoteip with a timeout signal", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "sek");
    let init: RequestInit | undefined;
    const f = (async (_u: unknown, i?: RequestInit) => ((init = i), new Response(JSON.stringify({ success: true })))) as unknown as typeof fetch;
    await requireTurnstile("tok", "9.9.9.9", f);
    expect(JSON.parse(String(init?.body))).toEqual({ secret: "sek", response: "tok", remoteip: "9.9.9.9" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
  it("403 when the response is not JSON", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    const bad = (async () => new Response("<html>")) as unknown as typeof fetch;
    expect(await code(requireTurnstile("t", "1.1.1.1", bad))).toBe("403:captcha_failed");
  });
});
