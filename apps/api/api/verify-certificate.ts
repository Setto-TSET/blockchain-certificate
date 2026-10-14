import { z } from "zod";
import { clientIp, rateLimit, requireTurnstile } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { contractRegistry } from "../src/lib/registry";
import { supabaseStore } from "../src/lib/store";
import { MAX_VERIFY_FILE, type VerifyQuery, verifyCertificate } from "../src/lib/verify";

const bodySchema = z.union([
  z.object({ id: z.uuid(), turnstile: z.string() }).strict(),
  z.object({ cert_uid: z.string().regex(/^0x[0-9a-fA-F]{64}$/), turnstile: z.string() }).strict(),
]);

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const ip = clientIp(req);
  await rateLimit(`verify:${ip}`, 30, 60);

  let q: VerifyQuery;
  let token: unknown;
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_VERIFY_FILE + 64 * 1024) throw new ApiError(400, "file_invalid");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    token = form?.get("turnstile");
    if (!(file instanceof File)) throw new ApiError(400, "file_invalid");
    q = { file: new Uint8Array(await file.arrayBuffer()) };
  } else {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError(400, "invalid_input");
    token = parsed.data.turnstile;
    q = "id" in parsed.data ? { id: parsed.data.id } : { cert_uid: parsed.data.cert_uid };
  }
  await requireTurnstile(token, ip);
  return json(await verifyCertificate(q, { store: supabaseStore(), reg: contractRegistry() }));
});

export { handle as POST, handle as OPTIONS };
