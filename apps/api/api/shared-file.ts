import { admin } from "../src/lib/auth";
import { clientIp, rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { openSchema, openShare, supabaseSharesDb } from "../src/lib/shares";

// Public (no session): anyone holding a share token. Rate-limited per IP so tokens cannot be brute-forced.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  await rateLimit(`shared:${clientIp(req)}`, 60, 60);
  const parsed = openSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(404, "share_unavailable");
  return json(await openShare(parsed.data, { db: supabaseSharesDb(admin()) }));
});

export { handle as POST, handle as OPTIONS };
