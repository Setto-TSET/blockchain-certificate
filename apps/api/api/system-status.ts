import { requireRole, requireUser } from "../src/lib/auth";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { liveProbe, systemStatus } from "../src/lib/system";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "super_admin");
  return json(await systemStatus(liveProbe()));
});

export { handle as POST, handle as OPTIONS };
