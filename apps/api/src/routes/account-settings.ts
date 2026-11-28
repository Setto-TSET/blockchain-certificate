import { accountSettings, accountSettingsSchema, supabaseAccountDb } from "../lib/account";
import { admin, requireUser } from "../lib/auth";
import { need } from "../lib/env";
import { ApiError, json, withHandler } from "../lib/handler";

// /me/settings: switch 2FA on/off and delete your own account. Any signed-in role; both are security changes, so reauth (D-021).
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  const parsed = accountSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await accountSettings(c, parsed.data, { db: supabaseAccountDb(admin(), need("APP_URL")) }));
});

export { handle as POST, handle as OPTIONS };
