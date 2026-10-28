import { clientIp, rateLimit, requireTurnstile } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { contractRegistry } from "../src/lib/registry";
import { supabaseStore } from "../src/lib/store";
import { MAX_VERIFY_FILE, type VerifyQuery, verifyCertificate, verifyHashes, verifySchema } from "../src/lib/verify";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const ip = clientIp(req);
  await rateLimit(`verify:${ip}`, 30, 60);

  let q: VerifyQuery | { doc_hashes: string[] };
  let token: unknown;
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_VERIFY_FILE + 64 * 1024) throw new ApiError(400, "file_invalid");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    token = form?.get("turnstile");
    if (!(file instanceof File)) throw new ApiError(400, "file_invalid");
    q = { file: new Uint8Array(await file.arrayBuffer()) };
  } else {
    const parsed = verifySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError(400, "invalid_input");
    token = parsed.data.turnstile;
    const b = parsed.data;
    q = "id" in b ? { id: b.id } : "cert_uid" in b ? { cert_uid: b.cert_uid } : { doc_hashes: b.doc_hashes };
  }
  await requireTurnstile(token, ip);
  const d = { store: supabaseStore(), reg: contractRegistry() };
  if ("doc_hashes" in q) return json({ results: await verifyHashes(q.doc_hashes, d) });
  return json(await verifyCertificate(q, d));
});

export { handle as POST, handle as OPTIONS };
