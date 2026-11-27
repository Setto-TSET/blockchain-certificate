import { admin, authzFor, requireUser } from "../src/lib/auth";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { manageMember, manageSchema, supabaseMembersDb } from "../src/lib/members";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  const parsed = manageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await manageMember(c, parsed.data, { db: supabaseMembersDb(admin()), authz: authzFor(c.token) }));
});

export { handle as POST, handle as OPTIONS };
