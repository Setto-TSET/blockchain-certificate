import { admin, authzFor, requireUser } from "../lib/auth";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { setTemplateDefaults, supabaseTemplateDefaultsDb, templateDefaultsSchema } from "../lib/templateDefaults";

/** POST { institution_id, default_template, default_signer_name, default_signer_title } — owner/admin only (แม่แบบเกียรติบัตร page). */
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`inst-settings:${c.id}`, 30, 60);
  const parsed = templateDefaultsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await setTemplateDefaults(c, authzFor(c.token), parsed.data, supabaseTemplateDefaultsDb(admin())));
});

export { handle as POST, handle as OPTIONS };
