import { admin } from "../../lib/auth";
import { purgeTrash, supabaseFilesDb } from "../../lib/files";
import { ApiError, json, withHandler } from "../../lib/handler";
import { requireCronSecret } from "../../lib/reconcile";

// D-039: called daily by pg_cron with X-Cron-Secret; files trashed > 30 days ago are removed for good.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  requireCronSecret(req);
  return json(await purgeTrash(supabaseFilesDb(admin(), process.env.PINATA_JWT)));
});

export { handle as POST };
