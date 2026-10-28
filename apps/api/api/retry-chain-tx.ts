import { z } from "zod";
import { authzFor, requireUser } from "../src/lib/auth";
import { sendTx } from "../src/lib/chain";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { retryCertificate } from "../src/lib/issue";
import { notifier } from "../src/lib/notify";
import { pinFile } from "../src/lib/pinata";
import { contractRegistry } from "../src/lib/registry";
import { renderCertificate } from "../src/lib/render";
import { supabaseStore } from "../src/lib/store";

const schema = z.object({ certificate_id: z.uuid() }).strict();

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`retry:${c.id}`, 10, 60);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await retryCertificate(c, authzFor(c.token), parsed.data.certificate_id, {
    store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate, notify: notifier(),
  }));
});

export { handle as POST, handle as OPTIONS };
