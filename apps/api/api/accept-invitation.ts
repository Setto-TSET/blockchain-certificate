import { admin, requireUser } from "../src/lib/auth";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { acceptInvitation, acceptSchema, supabaseMembersDb } from "../src/lib/members";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  const parsed = acceptSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invitation_invalid");
  return json(await acceptInvitation(c, parsed.data, { db: supabaseMembersDb(admin()) }));
});

export { handle as POST, handle as OPTIONS };
