import { admin, requireRole, requireUser } from "../src/lib/auth";
import { manageFile, manageFileSchema, supabaseFilesDb } from "../src/lib/files";
import { ApiError, json, withHandler } from "../src/lib/handler";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const parsed = manageFileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  // Moving to trash needs a fresh identity check; opening and restoring do not.
  const c = await requireUser(req, { reauth: parsed.data.action === "delete" });
  requireRole(c, "platform_admin", "super_admin");
  const gateway = process.env.VITE_IPFS_GATEWAY ?? "https://gateway.pinata.cloud/ipfs";
  return json(await manageFile(c, parsed.data, { db: supabaseFilesDb(admin(), process.env.PINATA_JWT), gateway }));
});

export { handle as POST, handle as OPTIONS };
