import { admin, requireUser } from "../lib/auth";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { joinSchema, requestJoin, supabaseMembersDb } from "../lib/members";
import { notifier } from "../lib/notify";

/** D-051: ask to join an approved institution, or withdraw a pending ask. */
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`join:${c.id}`, 10, 60);
  const parsed = joinSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await requestJoin(c, parsed.data, { db: supabaseMembersDb(admin()), notify: notifier() }));
});

export { handle as POST, handle as OPTIONS };
