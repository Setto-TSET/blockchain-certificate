import { authzFor, requireUser } from "../src/lib/auth";
import { sendTx } from "../src/lib/chain";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { createCertificate, issueSchema } from "../src/lib/issue";
import { notifier } from "../src/lib/notify";
import { pinFile } from "../src/lib/pinata";
import { contractRegistry } from "../src/lib/registry";
import { renderCertificate } from "../src/lib/render";
import { supabaseStore } from "../src/lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`issue:${c.id}`, 20, 60);
  const parsed = issueSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const r = await createCertificate(c, authzFor(c.token), parsed.data, {
    store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate, notify: notifier(),
  });
  return json(r, 201);
});

export { handle as POST, handle as OPTIONS };
