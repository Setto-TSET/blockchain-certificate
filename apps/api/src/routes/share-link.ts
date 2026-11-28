import { admin, requireUser } from "../lib/auth";
import { need } from "../lib/env";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { manageShare, shareSchema, supabaseSharesDb } from "../lib/shares";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`share:${c.id}`, 60, 3600);
  const parsed = shareSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await manageShare(c, parsed.data, { db: supabaseSharesDb(admin()), appUrl: need("APP_URL") }));
});

export { handle as POST, handle as OPTIONS };
