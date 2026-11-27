import { authzFor, requireUser } from "../lib/auth";
import { sendTx } from "../lib/chain";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { notifier } from "../lib/notify";
import { contractRegistry } from "../lib/registry";
import { revokeCertificate, revokeSchema } from "../lib/revoke";
import { supabaseStore } from "../lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`revoke:${c.id}`, 20, 60);
  const parsed = revokeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await revokeCertificate(c, authzFor(c.token), parsed.data, { store: supabaseStore(), reg: contractRegistry(), send: sendTx, notify: notifier() }));
});

export { handle as POST, handle as OPTIONS };
