import { admin } from "../../src/lib/auth";
import { purgeTrash, supabaseFilesDb } from "../../src/lib/files";
import { ApiError, json, withHandler } from "../../src/lib/handler";
import { requireCronSecret } from "../../src/lib/reconcile";

// D-036: called daily by pg_cron with X-Cron-Secret; files trashed > 30 days ago are removed for good.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  requireCronSecret(req);
  return json(await purgeTrash(supabaseFilesDb(admin(), process.env.PINATA_JWT)));
});

export { handle as POST };
