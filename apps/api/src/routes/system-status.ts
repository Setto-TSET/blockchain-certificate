import { requireRole, requireUser } from "../lib/auth";
import { ApiError, json, withHandler } from "../lib/handler";
import { liveProbe, systemStatus } from "../lib/system";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "super_admin");
  return json(await systemStatus(liveProbe()));
});

export { handle as POST, handle as OPTIONS };
