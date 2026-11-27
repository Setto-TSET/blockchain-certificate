import { admin, authzFor, requireUser } from "../src/lib/auth";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { imageMetaSchema, MAX_IMAGE, removeImage, supabaseImagesDb, uploadImage } from "../src/lib/images";

// D-037: multipart { file, kind, institution_id? } uploads; JSON { kind, institution_id?, remove: true } removes.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`image:${c.id}`, 20, 3600);
  const deps = { db: supabaseImagesDb(admin()), authz: authzFor(c.token) };
  if ((req.headers.get("content-type") ?? "").startsWith("application/json")) {
    const body = (await req.json().catch(() => null)) as { remove?: unknown } & Record<string, unknown> | null;
    const { remove, ...rest } = body ?? {};
    const meta = imageMetaSchema.safeParse(rest);
    if (remove !== true || !meta.success) throw new ApiError(400, "invalid_input");
    return json(await removeImage(c, meta.data, deps));
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE + 64 * 1024) throw new ApiError(413, "image_too_large");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const inst = form?.get("institution_id");
  const meta = imageMetaSchema.safeParse(inst ? { kind: form?.get("kind"), institution_id: inst } : { kind: form?.get("kind") });
  if (!(file instanceof File) || !meta.success) throw new ApiError(400, "invalid_input");
  return json(await uploadImage(c, meta.data, { bytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name, declaredType: file.type }, deps), 201);
});

export { handle as POST, handle as OPTIONS };
