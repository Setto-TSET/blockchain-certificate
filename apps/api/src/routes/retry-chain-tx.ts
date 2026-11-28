import { z } from "zod";
import { authzFor, requireUser } from "../lib/auth";
import { sendTx } from "../lib/chain";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { retryCertificate } from "../lib/issue";
import { notifier } from "../lib/notify";
import { pinFile } from "../lib/pinata";
import { contractRegistry } from "../lib/registry";
import { renderCertificate } from "../lib/render";
import { supabaseStore } from "../lib/store";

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
