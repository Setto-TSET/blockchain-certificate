import { afterEach, describe, expect, it, vi } from "vitest";

// Security gate (PROJECT_PLAN §13 Phase 5): every route that needs a signed-in user answers 401 before
// touching the DB, the chain or the request body. Public routes are listed so a new route has to pick a side.
type Route = { POST: (r: Request) => Promise<Response> };
const protectedRoutes: Record<string, () => Promise<Route>> = {
  "approve-institution": () => import("./routes/approve-institution"),
  "certificate-file": () => import("./routes/certificate-file"),
  "issue-certificate": () => import("./routes/issue-certificate"),
  "preview-certificate": () => import("./routes/preview-certificate"),
  "institution-settings": () => import("./routes/institution-settings"),
  "register-institution": () => import("./routes/register-institution"),
  "retry-chain-tx": () => import("./routes/retry-chain-tx"),
  "revoke-certificate": () => import("./routes/revoke-certificate"),
  "upload-file": () => import("./routes/upload-file"),
  "accept-invitation": () => import("./routes/accept-invitation"),
  "account-settings": () => import("./routes/account-settings"),
  "admin-files": () => import("./routes/admin-files"),
  "create-invitation": () => import("./routes/create-invitation"),
  "manage-file": () => import("./routes/manage-file"),
  "manage-member": () => import("./routes/manage-member"),
  "request-join": () => import("./routes/request-join"),
  "manage-platform-admin": () => import("./routes/manage-platform-admin"),
  "manage-user": () => import("./routes/manage-user"),
  "record-export": () => import("./routes/record-export"),
  "review-file": () => import("./routes/review-file"),
  "share-link": () => import("./routes/share-link"),
  "suspend-user": () => import("./routes/suspend-user"),
  "system-status": () => import("./routes/system-status"),
  "upload-image": () => import("./routes/upload-image"),
  "wallet-history": () => import("./routes/wallet-history"),
};
const publicRoutes = ["health", "login", "public-portfolio", "verify-certificate", "original-file", "test-otp", "cron/reconcile-txs", "cron/purge-trash", "shared-file"];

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
    const { POST } = await import("./routes/cron/reconcile-txs");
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
    const { templateDefaultsSchema } = await import("./lib/templateDefaults");
    for (const schema of [approvalSchema, registerSchema, issueSchema, revokeSchema, uploadMetaSchema, publicPortfolioSchema, templateDefaultsSchema]) {
      for (const extra of [{ status: "verified" }, { role: "super_admin" }, { student_id: "00000000-0000-0000-0000-000000000000" }]) {
        expect(schema.safeParse(extra).success).toBe(false);
        const keys = schema.safeParse(extra).error?.issues.map((i) => i.code) ?? [];
        expect(keys).toContain("unrecognized_keys");
      }
    }
  });

  it("every route file is in the router and classified as protected or public", async () => {
    const { readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { ROUTES } = await import("./routes");
    const dir = join(__dirname, "routes");
    const found = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && f !== "index.ts")
      .map((f) => f.replace(/\\/g, "/").replace(/\.ts$/, ""))
      .sort();
    expect(Object.keys(ROUTES).sort()).toEqual(found);
    expect(found).toEqual([...Object.keys(protectedRoutes), ...publicRoutes].sort());
  });

  it("Vercel deploys one function (Hobby limit 12) that dispatches by path", async () => {
    const { readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const fns = readdirSync(join(__dirname, "../api"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    expect(fns.length).toBeLessThanOrEqual(12);
    const { routeName, dispatch } = await import("./routes");
    expect(routeName("/api/cron/purge-trash/")).toBe("cron/purge-trash");
    for (const bad of ["/api/../env", "/api/index", "/api/constructor", "/x/health"]) expect(routeName(bad)).toBeNull();
    expect((await dispatch(new Request("https://api.test/api/nope", { method: "POST" }))).status).toBe(404);
    expect((await dispatch(new Request("https://api.test/api/health", { method: "DELETE" }))).status).toBe(405);
  });
});
