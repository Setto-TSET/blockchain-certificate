import { admin, requireRole, requireUser } from "../src/lib/auth";
import { listFiles, listSchema, supabaseFilesDb } from "../src/lib/files";
import { ApiError, json, withHandler } from "../src/lib/handler";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  requireRole(c, "platform_admin", "super_admin");
  const parsed = listSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json({ files: await listFiles(parsed.data, supabaseFilesDb(admin(), process.env.PINATA_JWT)) });
});

export { handle as POST, handle as OPTIONS };
