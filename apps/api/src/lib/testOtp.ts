import { createClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import { need } from "./env";
import { ApiError } from "./handler";

/** Seed accounts only (apps/api/scripts/seed.ts --dev). Real users never get this domain. */
export const TEST_DOMAIN = "@certchain.test";

export type TestOtpDeps = {
  enabled: boolean;
  emailOf(token: string): Promise<string | null>;
  /** A fresh session signed in with an emailed-code method (amr magiclink), minted without sending mail. */
  codeSession(email: string): Promise<{ access_token: string; refresh_token: string }>;
};

/**
 * Test accounts skip the emailed code (login 2FA and D-021 reauth). Two locks: TEST_OTP_BYPASS=true on the API
 * and a caller already signed in with the password of an @certchain.test account.
 */
export async function testOtp(token: string, deps: TestOtpDeps): Promise<{ access_token: string; refresh_token: string }> {
  if (!deps.enabled) throw new ApiError(404, "not_found");
  const email = (await deps.emailOf(token))?.toLowerCase();
  if (!email) throw new ApiError(401, "unauthorized");
  if (!email.endsWith(TEST_DOMAIN)) throw new ApiError(403, "forbidden");
  return deps.codeSession(email);
}

export function supabaseTestOtpDeps(): TestOtpDeps {
  const db = admin();
  return {
    enabled: process.env.TEST_OTP_BYPASS === "true",
    async emailOf(token) {
      const { data, error } = await db.auth.getUser(token);
      return error || !data.user ? null : (data.user.email ?? null);
    },
    async codeSession(email) {
      const link = await db.auth.admin.generateLink({ type: "magiclink", email });
      if (link.error) throw new Error("generate link failed", { cause: link.error.code });
      const anon = createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await anon.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
      if (error || !data.session) throw new Error("verify link failed", { cause: error?.code });
      return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
    },
  };
}
