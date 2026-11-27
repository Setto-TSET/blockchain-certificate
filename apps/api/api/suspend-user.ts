import { admin, requireRole, requireUser } from "../src/lib/auth";
import { need } from "../src/lib/env";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { setUserSuspended, supabaseUsersDb, suspendSchema } from "../src/lib/users";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  requireRole(c, "platform_admin", "super_admin");
  const parsed = suspendSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await setUserSuspended(c, parsed.data, { db: supabaseUsersDb(admin(), need("APP_URL")) }));
});

export { handle as POST, handle as OPTIONS };
