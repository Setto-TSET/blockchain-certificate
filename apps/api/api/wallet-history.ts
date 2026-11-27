import { z } from "zod";
import { admin, requireRole, requireUser } from "../src/lib/auth";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { liveWalletDeps, walletHistory } from "../src/lib/walletHistory";

const schema = z.object({ since: z.iso.datetime({ offset: true }).optional() }).strict();

// D-040: staff see the system wallet's money in / out (the wallet address and its transfers are public on chain anyway).
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "platform_admin", "super_admin");
  await rateLimit(`wallet-history:${c.id}`, 30, 60);
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await walletHistory(liveWalletDeps(admin()), { since: parsed.data.since ? new Date(parsed.data.since) : undefined }));
});

export { handle as POST, handle as OPTIONS };
