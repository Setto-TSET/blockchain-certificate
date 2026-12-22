import { admin } from "../lib/auth";
import { clientIp, rateLimit, requireTurnstile } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { contractRegistry } from "../lib/registry";
import { supabaseStore } from "../lib/store";
import { type CheckEvent, MAX_VERIFY_FILE, type VerifyQuery, type VerifyBatch, verifyBatch, verifyCertificate, verifySchema } from "../lib/verify";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const ip = clientIp(req);
  await rateLimit(`verify:${ip}`, 30, 60);

  let q: VerifyQuery | VerifyBatch;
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
    q = "id" in b ? { id: b.id } : "cert_uid" in b ? { cert_uid: b.cert_uid } : { doc_hashes: b.doc_hashes, ids: b.ids };
  }
  await requireTurnstile(token, ip);
  const d = { store: supabaseStore(), reg: contractRegistry(), log: async (e: CheckEvent[]) => {
    const { error } = await admin().from("verification_events").insert(e);
    if (error) throw new Error("insert failed");
  } };
  if ("doc_hashes" in q) return json(await verifyBatch(q, d));
  return json(await verifyCertificate(q, d));
});

export { handle as POST, handle as OPTIONS };
