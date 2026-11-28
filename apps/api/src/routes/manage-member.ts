import { admin, authzFor, requireUser } from "../lib/auth";
import { ApiError, json, withHandler } from "../lib/handler";
import { manageMember, manageSchema, supabaseMembersDb } from "../lib/members";
import { notifier } from "../lib/notify";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  const parsed = manageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await manageMember(c, parsed.data, { db: supabaseMembersDb(admin()), authz: authzFor(c.token), notify: notifier() }));
});

export { handle as POST, handle as OPTIONS };
