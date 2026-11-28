import { requireRole, requireUser } from "../lib/auth";
import { sendTx } from "../lib/chain";
import { ApiError, json, withHandler } from "../lib/handler";
import { approvalSchema, setInstitutionApproval } from "../lib/institution";
import { notifier } from "../lib/notify";
import { contractRegistry } from "../lib/registry";
import { supabaseStore } from "../lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  requireRole(c, "platform_admin", "super_admin");
  const parsed = approvalSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await setInstitutionApproval(c, parsed.data, { store: supabaseStore(), reg: contractRegistry(), send: sendTx, notify: notifier() }));
});

export { handle as POST, handle as OPTIONS };
