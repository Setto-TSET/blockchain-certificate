import { admin } from "../src/lib/auth";
import { clientIp, rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { loadPublicPortfolio, publicPortfolioSchema, supabasePublicPortfolioDeps } from "../src/lib/publicPortfolio";

// Public: no session. 60/min/IP keeps slug guessing slow (10 random [a-z0-9] chars ≈ 3.6e15 values).
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  await rateLimit(`public-portfolio:${clientIp(req)}`, 60, 60);
  const parsed = publicPortfolioSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await loadPublicPortfolio(parsed.data.slug, supabasePublicPortfolioDeps(admin())));
});

export { handle as POST, handle as OPTIONS };
