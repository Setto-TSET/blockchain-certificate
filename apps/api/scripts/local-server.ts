// Local API server: runs the Vercel function files in apps/api/api/** on plain Node,
// so the API can be tested on this machine without `vercel login` / `vercel dev`.
// Handlers are Web-standard (Request -> Response) exported per HTTP method.
// Usage: pnpm -C apps/api dev:local   (reads ../../.env)
import { createServer, type IncomingMessage } from "node:http";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

type Handler = (req: Request) => Promise<Response>;

const PORT = Number(process.env.PORT ?? 3000);
const API_DIR = resolve(process.cwd(), "api"); // run from apps/api (pnpm -C apps/api)

function resolveRoute(pathname: string): string | null {
  if (!pathname.startsWith("/api/")) return null;
  let rel = pathname.slice("/api/".length);
  while (rel.endsWith("/")) rel = rel.slice(0, -1);
  // No traversal: every segment is a plain route name (checked per segment, so no backtracking regex).
  if (!rel || !rel.split("/").every((seg) => /^[a-z0-9-]+$/.test(seg))) return null;
  const file = join(API_DIR, `${rel}.ts`);
  return existsSync(file) ? file : null;
}

async function readBody(req: IncomingMessage): Promise<Blob | undefined> {
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  for await (const chunk of req) chunks.push(new Uint8Array(chunk as Buffer));
  return new Blob(chunks);
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  let status = 500;
  try {
    const file = resolveRoute(url.pathname);
    const mod: Record<string, unknown> | null = file ? await import(pathToFileURL(file).href) : null;
    const handler = mod?.[req.method ?? "GET"] as Handler | undefined;
    let response: Response;
    if (!mod) response = Response.json({ error: "not_found" }, { status: 404 });
    else if (!handler) response = Response.json({ error: "method_not_allowed" }, { status: 405 });
    else {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === "string") headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(", "));
      }
      const body = await readBody(req);
      response = await handler(new Request(url, { method: req.method, headers, body }));
    }
    status = response.status;
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "internal_error" }));
  } finally {
    console.log(`${req.method} ${url.pathname} -> ${status} (${Date.now() - started} ms)`);
  }
});

server.listen(PORT, () => console.log(`local API on http://localhost:${PORT}  (CORS origin: ${process.env.APP_URL})`));
