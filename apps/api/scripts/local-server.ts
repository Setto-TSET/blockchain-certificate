// Local API server: serves the same router as the Vercel function (api/[...route].ts → src/routes) on plain Node,
// so the API can be tested on this machine without `vercel login` / `vercel dev`.
// Usage: pnpm -C apps/api dev:local   (reads ../../.env)
import { createServer, type IncomingMessage } from "node:http";
import { dispatch } from "../src/routes";

const PORT = Number(process.env.PORT ?? 3000);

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
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === "string") headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(", "));
    }
    const body = await readBody(req);
    const response = await dispatch(new Request(url, { method: req.method, headers, body }));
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
