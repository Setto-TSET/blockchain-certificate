import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import { ApiError } from "./handler";
import { scanFile } from "./scan";
import type { AuditEntry } from "./store";

// D-040: profile photo (any signed-in user, own profile) and institution logo (institution admins). PNG/JPEG ≤ 2 MB.
export const IMAGE_BUCKET = "public-images";
export const MAX_IMAGE = 2 * 1024 * 1024;
/** D-073: every certificate PDF embeds its background, so keep it small (storage + IPFS). */
export const MAX_BACKGROUND = 1024 * 1024;
export const imageMetaSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("avatar") }).strict(),
  z.object({ kind: z.literal("institution_logo"), institution_id: z.uuid() }).strict(),
  // D-073: blank design for แบบเกียรติบัตรของสถาบัน. Never replaced or removed (issued certificates re-render from it).
  z.object({ kind: z.literal("cert_background"), institution_id: z.uuid() }).strict(),
]);
export type ImageMeta = z.infer<typeof imageMetaSchema>;

export type ImagesDb = {
  currentUrl(meta: ImageMeta, userId: string): Promise<string | null>;
  put(path: string, bytes: Uint8Array, mime: string): Promise<string>; // returns the public URL
  remove(path: string): Promise<void>;
  setUrl(meta: ImageMeta, userId: string, url: string | null): Promise<void>;
  audit(e: AuditEntry): Promise<void>;
};

/** Storage path from one of our own public URLs, so a replaced image can be removed (never a client-supplied path). */
export function pathFromUrl(url: string | null): string | null {
  const m = url ? /\/storage\/v1\/object\/public\/public-images\/(.+)$/.exec(url) : null;
  return m ? decodeURIComponent(m[1]!) : null;
}

export async function uploadImage(
  c: Caller, meta: ImageMeta, file: { bytes: Uint8Array; fileName: string; declaredType: string },
  d: { db: ImagesDb; authz: Authz; uuid?: () => string },
): Promise<{ url: string }> {
  const bg = meta.kind === "cert_background";
  if (meta.kind === "institution_logo" && !(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  if (bg && !(await d.authz.canIssue(meta.institution_id)) && !(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  if (file.bytes.length > (bg ? MAX_BACKGROUND : MAX_IMAGE)) throw new ApiError(413, bg ? "background_too_large" : "image_too_large");
  const scan = scanFile(file.bytes, file.fileName, file.declaredType);
  if (!scan.ok || scan.ext === "pdf") throw new ApiError(422, "image_invalid");
  const owner = meta.kind === "avatar" ? `avatars/${c.id}` : `institutions/${meta.institution_id}${bg ? "/backgrounds" : ""}`;
  const path = `${owner}/${(d.uuid ?? randomUUID)()}.${scan.ext}`;
  if (bg) {
    // Kept forever: certificates issued from it re-render from this exact file on retry (same hash).
    const url = await d.db.put(path, file.bytes, scan.mime);
    await d.db.audit({ actor_id: c.id, action: "image.cert_background", target_type: "institution", target_id: meta.institution_id });
    return { url };
  }
  const previous = pathFromUrl(await d.db.currentUrl(meta, c.id));
  const url = await d.db.put(path, file.bytes, scan.mime);
  try {
    await d.db.setUrl(meta, c.id, url);
  } catch (err) {
    await d.db.remove(path).catch(() => undefined);
    throw err;
  }
  if (previous) await d.db.remove(previous).catch(() => undefined);
  await d.db.audit({ actor_id: c.id, action: meta.kind === "avatar" ? "image.avatar" : "image.logo", target_type: meta.kind === "avatar" ? "user" : "institution", target_id: meta.kind === "avatar" ? c.id : meta.institution_id });
  return { url };
}

export async function removeImage(c: Caller, meta: ImageMeta, d: { db: ImagesDb; authz: Authz }): Promise<{ url: null }> {
  if (meta.kind === "cert_background") throw new ApiError(400, "invalid_input");
  if (meta.kind === "institution_logo" && !(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  const previous = pathFromUrl(await d.db.currentUrl(meta, c.id));
  await d.db.setUrl(meta, c.id, null);
  if (previous) await d.db.remove(previous).catch(() => undefined);
  const avatar = meta.kind === "avatar";
  await d.db.audit({ actor_id: c.id, action: "image.remove", target_type: avatar ? "user" : "institution", target_id: avatar ? c.id : meta.institution_id });
  return { url: null };
}

export function supabaseImagesDb(db: SupabaseClient): ImagesDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("images db error"); return r.data; };
  return {
    async currentUrl(meta, userId) {
      if (meta.kind === "cert_background") return null;
      if (meta.kind === "avatar") return (must(await db.from("profiles").select("avatar_url").eq("id", userId).maybeSingle()) as { avatar_url: string | null } | null)?.avatar_url ?? null;
      return (must(await db.from("institutions").select("logo_url").eq("id", meta.institution_id).maybeSingle()) as { logo_url: string | null } | null)?.logo_url ?? null;
    },
    // Every upload gets a new uuid name (the name is the version), so the browser may cache it for a year.
    async put(path, bytes, mime) {
      const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, bytes, { contentType: mime, upsert: false, cacheControl: "31536000" });
      if (error) throw new Error("image upload failed");
      return db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    },
    async remove(path) {
      const { error } = await db.storage.from(IMAGE_BUCKET).remove([path]);
      if (error) throw new Error("image remove failed");
    },
    async setUrl(meta, userId, url) {
      if (meta.kind === "cert_background") return;
      if (meta.kind === "avatar") must(await db.from("profiles").update({ avatar_url: url }).eq("id", userId));
      else must(await db.from("institutions").update({ logo_url: url }).eq("id", meta.institution_id));
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
  };
}
