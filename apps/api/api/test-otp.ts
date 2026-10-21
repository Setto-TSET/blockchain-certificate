import { clientIp, rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { supabaseTestOtpDeps, testOtp } from "../src/lib/testOtp";

// Dev/test only: off unless TEST_OTP_BYPASS=true. No body; the caller's password session is the input.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  await rateLimit(`test-otp:${clientIp(req)}`, 20, 60);
  const m = /^Bearer (\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new ApiError(401, "unauthorized");
  return json(await testOtp(m[1]!, supabaseTestOtpDeps()));
});

export { handle as POST, handle as OPTIONS };
