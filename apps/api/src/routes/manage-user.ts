import { admin, requireRole, requireUser } from "../lib/auth";
import { need } from "../lib/env";
import { ApiError, json, withHandler } from "../lib/handler";
import { manageUser, manageUserSchema, supabaseUsersDb } from "../lib/users";

// D-042 (book figs 42–48): staff delete accounts and verify members. Reauth like suspend-user: both change who can do what.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  requireRole(c, "platform_admin", "super_admin");
  const parsed = manageUserSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await manageUser(c, parsed.data, { db: supabaseUsersDb(admin(), need("APP_URL")) }));
});

export { handle as POST, handle as OPTIONS };
