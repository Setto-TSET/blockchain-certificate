import { admin, authzFor, requireUser } from "../lib/auth";
import { need } from "../lib/env";
import { ApiError, json, withHandler } from "../lib/handler";
import { createInvitation, inviteSchema, supabaseMembersDb } from "../lib/members";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  const parsed = inviteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await createInvitation(c, parsed.data, { db: supabaseMembersDb(admin()), authz: authzFor(c.token), appUrl: need("APP_URL") }));
});

export { handle as POST, handle as OPTIONS };
