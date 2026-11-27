import { admin, requireRole, requireUser } from "../src/lib/auth";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { reviewFiles, reviewSchema, supabaseReviewDb } from "../src/lib/review";

// D-043: platform staff review uploaded files (list the queue, verify or reject with a note).
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "platform_admin", "super_admin");
  await rateLimit(`review:${c.id}`, 120, 60);
  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await reviewFiles(c, parsed.data, { db: supabaseReviewDb(admin()) }));
});

export { handle as POST, handle as OPTIONS };
