import { admin, authzFor, requireUser } from "../src/lib/auth";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { exportSchema, recordExport } from "../src/lib/system";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  const parsed = exportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const staff = c.role === "platform_admin" || c.role === "super_admin";
  // Institution admins may only record exports of their own institution's audit page.
  if (!staff && !(parsed.data.category === "institution_audit" && parsed.data.institution_id && (await authzFor(c.token).isInstAdmin(parsed.data.institution_id)))) {
    throw new ApiError(403, "forbidden");
  }
  return json(await recordExport(c, parsed.data, async (e) => {
    const { error } = await admin().from("audit_logs").insert(e);
    if (error) console.error("audit_logs insert failed");
  }));
});

export { handle as POST, handle as OPTIONS };
