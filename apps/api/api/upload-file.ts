import { admin, requireUser } from "../src/lib/auth";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { MAX_UPLOAD } from "../src/lib/scan";
import { supabaseUploadDeps, uploadMetaSchema, uploadPortfolioFile } from "../src/lib/upload";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`upload:${c.id}`, 20, 3600);
  // Refuse before reading the body; multipart framing adds a little over the file itself.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 64 * 1024) throw new ApiError(413, "file_too_large");
  if (!(req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) throw new ApiError(400, "invalid_input");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const meta = uploadMetaSchema.safeParse({ context: form?.get("context"), title: form?.get("title") });
  if (!(file instanceof File) || !meta.success) throw new ApiError(400, "invalid_input");
  const r = await uploadPortfolioFile(c, {
    bytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name, declaredType: file.type, title: meta.data.title,
  }, supabaseUploadDeps(admin()));
  return json(r, 201);
});

export { handle as POST, handle as OPTIONS };
