import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Caller } from "./auth";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { scanFile } from "./scan";

export const PORTFOLIO_BUCKET = "portfolio";
const DEFAULT_QUOTA_MB = 50;

export const uploadMetaSchema = z.object({
  context: z.literal("portfolio"), // MVP: other §15.13 contexts (institution_doc, template_bg, avatar, logo) come later
  title: z.string().trim().min(1).max(200),
}).strict();

export type UploadInput = { bytes: Uint8Array; fileName: string; declaredType: string; title: string };
export type UploadDeps = {
  usedBytes(userId: string): Promise<number>;
  quotaBytes(): Promise<number>;
  put(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  remove(path: string): Promise<void>;
  insertItem(row: { student_id: string; title: string; file_url: string; mime_type: string; doc_hash: string; size_bytes: number }): Promise<string>;
  audit(e: { actor_id: string; action: string; target_type: string; target_id: string; meta: Record<string, unknown> }): Promise<void>;
  uuid(): string;
};

/** POST /api/upload-file (§12.13, §15.13): scan in memory first — nothing touches Storage or the DB until the file passes. */
export async function uploadPortfolioFile(c: Caller, input: UploadInput, d: UploadDeps): Promise<{ id: string; path: string }> {
  const scan = scanFile(input.bytes, input.fileName, input.declaredType);
  if (!scan.ok) {
    // Keep only the reason and the first 16 bytes (to spot disguised types), never the content or file name.
    await d.audit({
      actor_id: c.id, action: "upload_rejected", target_type: "portfolio", target_id: c.id,
      meta: { reason: scan.reason, head: Buffer.from(input.bytes.subarray(0, 16)).toString("hex") },
    });
    throw new ApiError(422, `file_${scan.reason}`); // one message code per reason (withHandler sends only { error })
  }
  if ((await d.usedBytes(c.id)) + input.bytes.length > (await d.quotaBytes())) throw new ApiError(409, "quota_exceeded");

  // New uuid name under the owner's folder: the client never chooses the path (spec §5).
  const path = `${c.id}/${d.uuid()}.${scan.ext}`;
  await d.put(path, input.bytes, scan.mime);
  try {
    const id = await d.insertItem({
      student_id: c.id, title: input.title, file_url: path, mime_type: scan.mime, doc_hash: sha256Hex(input.bytes), size_bytes: input.bytes.length,
    });
    return { id, path };
  } catch (err) {
    await d.remove(path).catch(() => undefined); // no orphan file when the row could not be written
    throw err;
  }
}

export function supabaseUploadDeps(db: SupabaseClient): UploadDeps {
  return {
    async usedBytes(userId) {
      const { data, error } = await db.from("portfolio_items").select("size_bytes").eq("student_id", userId); // trashed files still count until purged
      if (error) throw new Error("quota read failed", { cause: error.code });
      return data.reduce((sum, r: { size_bytes: number }) => sum + Number(r.size_bytes), 0);
    },
    async quotaBytes() {
      const { data, error } = await db.from("system_config").select("value").eq("key", "portfolio_quota_mb").maybeSingle();
      if (error) throw new Error("quota config read failed", { cause: error.code });
      const mb = Number(data?.value);
      return (Number.isFinite(mb) && mb > 0 ? mb : DEFAULT_QUOTA_MB) * 1024 * 1024;
    },
    async put(path, bytes, mime) {
      const { error } = await db.storage.from(PORTFOLIO_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
      if (error) throw new Error("storage upload failed");
    },
    async remove(path) {
      await db.storage.from(PORTFOLIO_BUCKET).remove([path]);
    },
    async insertItem(row) {
      const { data, error } = await db.from("portfolio_items").insert(row).select("id").single();
      if (error) throw new Error("portfolio insert failed", { cause: error.code });
      return (data as { id: string }).id;
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
    uuid: () => crypto.randomUUID(),
  };
}
