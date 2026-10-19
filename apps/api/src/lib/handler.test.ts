import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, json, withHandler } from "./handler";

const APP = "http://localhost:5173";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("json", () => {
  it("returns JSON body with status", async () => {
    const res = json({ ok: true }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual({ ok: true });
  });
});

describe("withHandler", () => {
  it("passes through the handler response", async () => {
    const h = withHandler(async () => json({ ok: true }));
    const res = await h(new Request("http://x/api/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("maps ApiError to { error: code } with its status", async () => {
    const h = withHandler(async () => {
      throw new ApiError(403, "forbidden");
    });
    const res = await h(new Request("http://x/api/y"));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
  });

  it("hides unknown errors as internal_error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const h = withHandler(async () => {
      throw new Error("db password leaked in message");
    });
    const res = await h(new Request("http://x/api/y"));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: "internal_error" });
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("scrubs URLs from logged unexpected errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const h = withHandler(async () => { throw new Error("rpc failed https://sepolia.example/v3/abcdefabcdefabcdef1234"); });
    await h(new Request("http://x/api/y"));
    const logged = String(spy.mock.calls[0]?.[0]);
    expect(logged).not.toContain("sepolia.example");
    expect(logged).toContain("[url]");
  });

  it("answers OPTIONS with 204 without calling the handler", async () => {
    vi.stubEnv("APP_URL", APP);
    const fn = vi.fn(async () => json({}));
    const res = await withHandler(fn)(
      new Request("http://x/api/y", { method: "OPTIONS", headers: { Origin: APP } }),
    );
    expect(res.status).toBe(204);
    expect(fn).not.toHaveBeenCalled();
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
  });

  it("adds CORS only for APP_URL origin", async () => {
    vi.stubEnv("APP_URL", APP);
    const h = withHandler(async () => json({ ok: true }));
    const ok = await h(new Request("http://x/api/y", { headers: { Origin: APP } }));
    const evil = await h(new Request("http://x/api/y", { headers: { Origin: "https://evil.example" } }));
    expect(ok.headers.get("access-control-allow-origin")).toBe(APP);
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("adds CORS headers to error responses too", async () => {
    vi.stubEnv("APP_URL", APP);
    const h = withHandler(async () => {
      throw new ApiError(401, "unauthorized");
    });
    const res = await h(new Request("http://x/api/y", { headers: { Origin: APP } }));
    expect(res.headers.get("access-control-allow-origin")).toBe(APP);
  });
});
