// D-068 prototype lab: renders one certificate on an uploaded blank design, in memory only
// (no DB, no storage, no IPFS, no chain). Used by apps/web/custom-lab.html.
//   pnpm -C apps/api exec tsx scripts/custom-lab-server.ts   → http://localhost:3199
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { customSchema, MAX_BACKGROUND, renderCustomCertificate } from "../src/lib/customCert";

const PORT = Number(process.env.PORT ?? 3199);

createServer((req, res) => {
  const origin = req.headers.origin ?? "";
  // Local lab only: answer pages served from this machine, nothing else.
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-headers", "content-type");
  }
  if (req.method === "OPTIONS") return void res.writeHead(204).end();
  if (req.method !== "POST" || req.url !== "/render") return void res.writeHead(404).end();

  const chunks: Buffer[] = [];
  let size = 0;
  req.on("data", (c: Buffer) => {
    size += c.length;
    if (size > 2 * MAX_BACKGROUND) req.destroy();
    else chunks.push(c);
  });
  req.on("end", () => {
    void (async () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { background: string; name: string; preview?: boolean; layout: unknown };
        const bg = new Uint8Array(Buffer.from(body.background, "base64"));
        if (bg.length > MAX_BACKGROUND) return void res.writeHead(413, { "content-type": "application/json" }).end(JSON.stringify({ error: "background_too_large" }));
        const layout = customSchema.parse({ ...(body.layout as object), background_url: "https://lab.local/bg" });
        const name = String(body.name ?? "").trim() || "ชื่อ-นามสกุลผู้รับ";
        const pdf = await renderCustomCertificate(name, layout, randomUUID(), "https://certchain-web.vercel.app", {
          preview: body.preview === true, fetchBackground: async () => bg,
        });
        res.writeHead(200, { "content-type": "application/pdf" }).end(Buffer.from(pdf));
      } catch (e) {
        res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: e instanceof Error ? e.message : "bad_request" }));
      }
    })();
  });
}).listen(PORT, () => console.log(`custom lab render server on http://localhost:${PORT}`));
