import { scrub } from "./scrub";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  const h = new Headers(headers);
  h.set("content-type", "application/json");
  return new Response(JSON.stringify(body), { status, headers: h });
}

function withCors(req: Request, res: Response): Response {
  const origin = req.headers.get("origin");
  if (!origin || origin !== process.env.APP_URL) return res;
  const headers = new Headers(res.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-headers", "authorization, content-type");
  headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
  headers.set("vary", "Origin");
  return new Response(res.body, { status: res.status, headers });
}

export function withHandler(
  fn: (req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === "OPTIONS") return withCors(req, new Response(null, { status: 204 }));
    try {
      return withCors(req, await fn(req));
    } catch (err) {
      if (err instanceof ApiError) return withCors(req, json({ error: err.code }, err.status));
      console.error(scrub(err instanceof Error ? (err.stack ?? err.message) : String(err)));
      return withCors(req, json({ error: "internal_error" }, 500));
    }
  };
}
