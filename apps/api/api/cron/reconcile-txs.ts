import { ApiError, json, withHandler } from "../../src/lib/handler";
import { notifier } from "../../src/lib/notify";
import { reconcileTxs, requireCronSecret } from "../../src/lib/reconcile";
import { contractRegistry } from "../../src/lib/registry";
import { supabaseStore } from "../../src/lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  requireCronSecret(req);
  return json(await reconcileTxs({ store: supabaseStore(), reg: contractRegistry(), notify: notifier() }));
});

export { handle as POST };
