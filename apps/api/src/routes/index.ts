/**
 * Every API route, by path under /api/. Vercel's Hobby plan deploys at most 12 functions, so all routes ship as ONE
 * function (api/[...route].ts) that dispatches here; each module keeps its own Web-standard GET/POST/OPTIONS exports.
 * Imports are lazy so a cold start loads only the route that was called. Add a new route here (routes.test.ts checks it).
 */
export type Handler = (req: Request) => Promise<Response>;
export type RouteModule = Partial<Record<"GET" | "POST" | "OPTIONS", Handler>>;

export const ROUTES: Record<string, () => Promise<RouteModule>> = {
  "accept-invitation": () => import("./accept-invitation"),
  "account-settings": () => import("./account-settings"),
  "admin-files": () => import("./admin-files"),
  "approve-institution": () => import("./approve-institution"),
  "certificate-file": () => import("./certificate-file"),
  "create-invitation": () => import("./create-invitation"),
  "cron/purge-trash": () => import("./cron/purge-trash"),
  "cron/reconcile-txs": () => import("./cron/reconcile-txs"),
  "health": () => import("./health"),
  "institution-settings": () => import("./institution-settings"),
  "issue-certificate": () => import("./issue-certificate"),
  "original-file": () => import("./original-file"),
  "preview-certificate": () => import("./preview-certificate"),
  "login": () => import("./login"),
  "manage-file": () => import("./manage-file"),
  "manage-member": () => import("./manage-member"),
  "request-join": () => import("./request-join"),
  "manage-platform-admin": () => import("./manage-platform-admin"),
  "manage-user": () => import("./manage-user"),
  "public-portfolio": () => import("./public-portfolio"),
  "record-export": () => import("./record-export"),
  "register-institution": () => import("./register-institution"),
  "retry-chain-tx": () => import("./retry-chain-tx"),
  "review-file": () => import("./review-file"),
  "revoke-certificate": () => import("./revoke-certificate"),
  "share-link": () => import("./share-link"),
  "shared-file": () => import("./shared-file"),
  "suspend-user": () => import("./suspend-user"),
  "system-status": () => import("./system-status"),
  "test-otp": () => import("./test-otp"),
  "upload-file": () => import("./upload-file"),
  "upload-image": () => import("./upload-image"),
  "verify-certificate": () => import("./verify-certificate"),
  "wallet-history": () => import("./wallet-history"),
};

/** "/api/cron/purge-trash/" → "cron/purge-trash"; null for anything that is not a known route (no traversal possible: exact keys only). */
export function routeName(pathname: string): string | null {
  if (!pathname.startsWith("/api/")) return null;
  let rel = pathname.slice("/api/".length);
  while (rel.endsWith("/")) rel = rel.slice(0, -1);
  return Object.prototype.hasOwnProperty.call(ROUTES, rel) ? rel : null;
}

export async function dispatch(req: Request): Promise<Response> {
  const name = routeName(new URL(req.url).pathname);
  if (!name) return Response.json({ error: "not_found" }, { status: 404 });
  const mod = await ROUTES[name]!();
  const handler = mod[req.method as keyof RouteModule];
  return handler ? handler(req) : Response.json({ error: "method_not_allowed" }, { status: 405 });
}
