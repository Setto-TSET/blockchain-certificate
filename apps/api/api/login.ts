import { z } from "zod";
import { clientIp, rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { login, supabaseLoginDeps } from "../src/lib/login";

// The Turnstile token is not checked here: tokens are single-use, so Supabase Auth (CAPTCHA on) verifies it.
const bodySchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(1024),
  turnstile: z.string().max(2048).optional(),
}).strict();

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const ip = clientIp(req);
  await rateLimit(`login:${ip}`, 30, 60);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const { email, password, turnstile } = parsed.data;
  return json(await login({ email, password, captcha: turnstile, ip, userAgent: req.headers.get("user-agent") }, supabaseLoginDeps()));
});

export { handle as POST, handle as OPTIONS };
