import { afterEach, describe, expect, it, vi } from "vitest";

// Security gate (PROJECT_PLAN §13 Phase 5): every route that needs a signed-in user answers 401 before
// touching the DB, the chain or the request body. Public routes are listed so a new route has to pick a side.
type Route = { POST: (r: Request) => Promise<Response> };
const protectedRoutes: Record<string, () => Promise<Route>> = {
  "approve-institution": () => import("../api/approve-institution"),
  "issue-certificate": () => import("../api/issue-certificate"),
  "register-institution": () => import("../api/register-institution"),
  "retry-chain-tx": () => import("../api/retry-chain-tx"),
  "revoke-certificate": () => import("../api/revoke-certificate"),
  "upload-file": () => import("../api/upload-file"),
};
const publicRoutes = ["health", "login", "public-portfolio", "verify-certificate", "test-otp", "cron/reconcile-txs"];

const call = (route: Route, authorization?: string) =>
  route.POST(new Request("https://api.test/x", {
    method: "POST",
    headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) },
    body: "{}",
  }));

describe("protected API routes", () => {
  afterEach(() => vi.unstubAllEnvs());

  for (const [name, load] of Object.entries(protectedRoutes)) {
    it(`${name}: 401 without a JWT and with a malformed Authorization header`, { timeout: 20_000 }, async () => {
      // requireUser builds the service client as a default argument (no request is sent), so it needs these set.
      vi.stubEnv("SUPABASE_URL", "https://unused.invalid");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "unused");
      const route = await load();
      for (const auth of [undefined, "Basic abc", "Bearer", "token-without-scheme"]) {
        const res = await call(route, auth);
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "unauthorized" });
      }
    });
  }

  it("cron/reconcile-txs: 401 without or with a wrong X-Cron-Secret", async () => {
    vi.stubEnv("CRON_SECRET", "s".repeat(64));
    const { POST } = await import("../api/cron/reconcile-txs");
    for (const secret of [undefined, "wrong", "s".repeat(63)]) {
      const res = await POST(new Request("https://api.test/x", { method: "POST", headers: secret ? { "x-cron-secret": secret } : {} }));
      expect(res.status).toBe(401);
    }
  });

  it("every request schema rejects fields the client must not set (status, role, ...)", async () => {
    const { approvalSchema, registerSchema } = await import("./lib/institution");
    const { issueSchema } = await import("./lib/issue");
    const { revokeSchema } = await import("./lib/revoke");
    const { uploadMetaSchema } = await import("./lib/upload");
    const { publicPortfolioSchema } = await import("./lib/publicPortfolio");
    for (const schema of [approvalSchema, registerSchema, issueSchema, revokeSchema, uploadMetaSchema, publicPortfolioSchema]) {
      for (const extra of [{ status: "verified" }, { role: "super_admin" }, { student_id: "00000000-0000-0000-0000-000000000000" }]) {
        expect(schema.safeParse(extra).success).toBe(false);
        const keys = schema.safeParse(extra).error?.issues.map((i) => i.code) ?? [];
        expect(keys).toContain("unrecognized_keys");
      }
    }
  });

  it("every file in api/ is classified as protected or public", async () => {
    const { readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = join(__dirname, "../api");
    const found = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts"))
      .map((f) => f.replace(/\\/g, "/").replace(/\.ts$/, ""))
      .sort();
    expect(found).toEqual([...Object.keys(protectedRoutes), ...publicRoutes].sort());
  });
});
