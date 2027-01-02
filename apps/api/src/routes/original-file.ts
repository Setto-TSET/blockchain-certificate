import { clientIp, rateLimit } from "../lib/guards";
import { ApiError, withHandler } from "../lib/handler";
import { openOriginal, originalSchema } from "../lib/original";
import { supabaseStore } from "../lib/store";

// Public (no session): the ticket comes from verify-certificate, which asked for the CAPTCHA.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  await rateLimit(`original:${clientIp(req)}`, 60, 60);
  const parsed = originalSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const bytes = await openOriginal(parsed.data, { store: supabaseStore() });
  return new Response(Buffer.from(bytes), { status: 200, headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } });
});

export { handle as POST, handle as OPTIONS };
