import { admin, authzFor, requireUser } from "../lib/auth";
import { rateLimit } from "../lib/guards";
import { ApiError, json, withHandler } from "../lib/handler";
import { imageMetaSchema, MAX_IMAGE, removeImage, supabaseImagesDb, uploadImage } from "../lib/images";
import { removeSignature, signatureMetaSchema, supabaseSignatureDb, uploadSignature } from "../lib/signature";

// D-040: multipart { file, kind, institution_id? } uploads; JSON { kind, institution_id?, remove: true } removes.
// D-071: kind "institution_signature" goes to the private signatures bucket instead of public-images.
const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req);
  await rateLimit(`image:${c.id}`, 20, 3600);
  const authz = authzFor(c.token);
  const deps = { db: supabaseImagesDb(admin()), authz };
  const sigDeps = () => ({ db: supabaseSignatureDb(admin()), authz });
  if ((req.headers.get("content-type") ?? "").startsWith("application/json")) {
    const body = (await req.json().catch(() => null)) as { remove?: unknown } & Record<string, unknown> | null;
    const { remove, ...rest } = body ?? {};
    const sig = signatureMetaSchema.safeParse(rest);
    if (remove === true && sig.success) return json(await removeSignature(c, sig.data, sigDeps()));
    const meta = imageMetaSchema.safeParse(rest);
    if (remove !== true || !meta.success) throw new ApiError(400, "invalid_input");
    return json(await removeImage(c, meta.data, deps));
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE + 64 * 1024) throw new ApiError(413, "image_too_large");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const inst = form?.get("institution_id");
  const fields = inst ? { kind: form?.get("kind"), institution_id: inst } : { kind: form?.get("kind") };
  if (!(file instanceof File)) throw new ApiError(400, "invalid_input");
  const upload = async () => ({ bytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name, declaredType: file.type });
  const sig = signatureMetaSchema.safeParse(fields);
  if (sig.success) return json(await uploadSignature(c, sig.data, await upload(), sigDeps()), 201);
  const meta = imageMetaSchema.safeParse(fields);
  if (!meta.success) throw new ApiError(400, "invalid_input");
  return json(await uploadImage(c, meta.data, await upload(), deps), 201);
});

export { handle as POST, handle as OPTIONS };
