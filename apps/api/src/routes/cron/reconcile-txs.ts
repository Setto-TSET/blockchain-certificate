import { ApiError, json, withHandler } from "../../lib/handler";
import { notifier } from "../../lib/notify";
import { reconcileTxs, requireCronSecret } from "../../lib/reconcile";
import { contractRegistry } from "../../lib/registry";
import { supabaseStore } from "../../lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  requireCronSecret(req);
  return json(await reconcileTxs({ store: supabaseStore(), reg: contractRegistry(), notify: notifier() }));
});

export { handle as POST };
