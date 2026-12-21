import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import { ApiError } from "./handler";
import { scanFile } from "./scan";
import type { AuditEntry } from "./store";

// D-071 ลายเซ็นผู้ลงนาม: one PNG per institution (background removed in the browser), private bucket, read only by the
// renderer with the service role. Not the public-images flow: a bare signature must never be downloadable by URL.
export const SIGNATURE_BUCKET = "signatures";
export const MAX_SIGNATURE = 512 * 1024;
export const SIGNATURE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/;
export const signatureMetaSchema = z.object({ kind: z.literal("institution_signature"), institution_id: z.uuid() }).strict();
export type SignatureMeta = z.infer<typeof signatureMetaSchema>;

export type SignatureDb = {
  /** null = no such institution. */
  current(instId: string): Promise<{ signer_name: string | null; signature_path: string | null } | null>;
  put(path: string, bytes: Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  setPath(instId: string, path: string | null): Promise<void>;
  audit(e: AuditEntry): Promise<void>;
};
type Deps = { db: SignatureDb; authz: Authz; uuid?: () => string };

export async function uploadSignature(
  c: Caller, meta: SignatureMeta, file: { bytes: Uint8Array; fileName: string; declaredType: string }, d: Deps,
): Promise<{ signature_path: string }> {
  if (!(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  if (file.bytes.length > MAX_SIGNATURE) throw new ApiError(413, "image_too_large");
  const scan = scanFile(file.bytes, file.fileName, file.declaredType);
  if (!scan.ok || scan.ext !== "png") throw new ApiError(422, "image_invalid");
  const cur = await d.db.current(meta.institution_id);
  if (!cur) throw new ApiError(404, "not_found");
  // The signature belongs to the saved default signer: without one there is no name to print it under.
  if (!cur.signer_name) throw new ApiError(409, "signer_required");
  const path = `${meta.institution_id}/${(d.uuid ?? randomUUID)()}.png`;
  await d.db.put(path, file.bytes);
  try {
    await d.db.setPath(meta.institution_id, path);
  } catch (err) {
    await d.db.remove(path).catch(() => undefined);
    throw err;
  }
  if (cur.signature_path) await d.db.remove(cur.signature_path).catch(() => undefined);
  await d.db.audit({ actor_id: c.id, action: "institution.signature", target_type: "institution", target_id: meta.institution_id, meta: { set: true } });
  return { signature_path: path };
}

export async function removeSignature(c: Caller, meta: SignatureMeta, d: Omit<Deps, "uuid">): Promise<{ signature_path: null }> {
  if (!(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  const cur = await d.db.current(meta.institution_id);
  if (!cur) throw new ApiError(404, "not_found");
  await d.db.setPath(meta.institution_id, null);
  if (cur.signature_path) await d.db.remove(cur.signature_path).catch(() => undefined);
  await d.db.audit({ actor_id: c.id, action: "institution.signature", target_type: "institution", target_id: meta.institution_id, meta: { set: false } });
  return { signature_path: null };
}

export function supabaseSignatureDb(db: SupabaseClient): SignatureDb {
  return {
    async current(instId) {
      const { data, error } = await db.from("institutions").select("default_signer_name,default_signature_path").eq("id", instId).maybeSingle();
      if (error) throw new Error("institutions read failed");
      const row = data as { default_signer_name: string | null; default_signature_path: string | null } | null;
      return row ? { signer_name: row.default_signer_name, signature_path: row.default_signature_path } : null;
    },
    async put(path, bytes) {
      const { error } = await db.storage.from(SIGNATURE_BUCKET).upload(path, bytes, { contentType: "image/png", upsert: false });
      if (error) throw new Error("signature upload failed");
    },
    async remove(path) {
      const { error } = await db.storage.from(SIGNATURE_BUCKET).remove([path]);
      if (error) throw new Error("signature remove failed");
    },
    async setPath(instId, path) {
      const { error } = await db.from("institutions").update({ default_signature_path: path }).eq("id", instId);
      if (error) throw new Error("institutions update failed");
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
  };
}

/** Renderer side: service-role download of a stored signature. Only our own path shape, PNG, ≤ 512 KB. Failure = no signature. */
export async function fetchSignature(path: string, db: SupabaseClient): Promise<Uint8Array | null> {
  if (!SIGNATURE_PATH.test(path)) return null;
  try {
    const { data, error } = await db.storage.from(SIGNATURE_BUCKET).download(path);
    if (error || !data) return null;
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (bytes.length > MAX_SIGNATURE) return null;
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? bytes : null;
  } catch {
    return null;
  }
}
