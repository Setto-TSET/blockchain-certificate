import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Caller } from "./auth";
import { ApiError } from "./handler";
import { CERT_BUCKET, type AuditEntry } from "./store";

// D-039 file library (/admin/files): certificate PDFs on IPFS + portfolio files in Supabase Storage.
// Delete = move to trash for 30 days; restore any time before that; the purge cron then removes the file for good.
export const TRASH_DAYS = 30;
const DAY_MS = 86_400_000;
const PORTFOLIO_BUCKET = "portfolio";

export type Source = "ipfs" | "storage";
export type Kind = "pdf" | "image" | "other";
export const listSchema = z.object({
  view: z.enum(["active", "trash"]),
  source: z.enum(["ipfs", "storage"]).optional(),
  kind: z.enum(["pdf", "image", "other"]).optional(),
  q: z.string().trim().max(100).optional(),
}).strict();
export const manageFileSchema = z.object({ source: z.enum(["ipfs", "storage"]), id: z.uuid(), action: z.enum(["delete", "restore", "open"]) }).strict();

export type CertFile = {
  id: string; activity_name: string; mime_type: string | null; status: string; created_at: string | null;
  file_deleted_at: string | null; file_purged_at: string | null; ipfs_cid: string | null; file_url: string | null; owner: string; institution: string | null;
};
export type ItemFile = {
  id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null;
  deleted_at: string | null; file_url: string; owner: string;
};
export type FileRow = {
  id: string; source: Source; name: string; kind: Kind; mime: string | null; size_bytes: number | null;
  owner: string; institution: string | null; cert_status: string | null; created_at: string | null;
  deleted_at: string | null; purge_at: string | null; deletable: boolean;
};

export type FilesDb = {
  certFiles(trash: boolean): Promise<CertFile[]>;
  itemFiles(trash: boolean): Promise<ItemFile[]>;
  cert(id: string): Promise<CertFile | null>;
  item(id: string): Promise<ItemFile | null>;
  setCertTrash(id: string, at: string | null, by: string | null): Promise<void>;
  setItemTrash(id: string, at: string | null, by: string | null): Promise<void>;
  signedUrl(bucket: string, path: string): Promise<string>;
  expiredCerts(before: string): Promise<CertFile[]>;
  expiredItems(before: string): Promise<ItemFile[]>;
  unpin(cid: string): Promise<void>;
  removeObject(path: string): Promise<void>;
  markCertPurged(id: string, at: string): Promise<void>;
  deleteItem(id: string): Promise<void>;
  audit(e: AuditEntry): Promise<void>;
};

export function kindOf(mime: string | null): Kind {
  if (!mime) return "other";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  return "other";
}
const purgeAt = (deleted: string | null) => (deleted ? new Date(new Date(deleted).getTime() + TRASH_DAYS * DAY_MS).toISOString() : null);
/** Only certificates that no longer prove anything may lose their file (user decision, D-039). */
export const certDeletable = (status: string) => status === "revoked" || status === "failed";

export async function listFiles(input: z.infer<typeof listSchema>, db: FilesDb): Promise<FileRow[]> {
  const trash = input.view === "trash";
  const [certs, items] = await Promise.all([
    input.source === "storage" ? Promise.resolve([]) : db.certFiles(trash),
    input.source === "ipfs" ? Promise.resolve([]) : db.itemFiles(trash),
  ]);
  const rows: FileRow[] = [
    ...certs.map((c): FileRow => ({
      id: c.id, source: "ipfs", name: c.activity_name, kind: kindOf(c.mime_type ?? "application/pdf"), mime: c.mime_type ?? "application/pdf",
      size_bytes: null, owner: c.owner, institution: c.institution, cert_status: c.status, created_at: c.created_at,
      deleted_at: c.file_deleted_at, purge_at: purgeAt(c.file_deleted_at), deletable: certDeletable(c.status),
    })),
    ...items.map((i): FileRow => ({
      id: i.id, source: "storage", name: i.title || "ผลงานไม่มีชื่อ", kind: kindOf(i.mime_type), mime: i.mime_type,
      size_bytes: i.size_bytes, owner: i.owner, institution: null, cert_status: null, created_at: i.created_at,
      deleted_at: i.deleted_at, purge_at: purgeAt(i.deleted_at), deletable: true,
    })),
  ];
  const q = input.q?.toLowerCase();
  return rows
    .filter((r) => (!input.kind || r.kind === input.kind) && (!q || `${r.name} ${r.owner} ${r.institution ?? ""}`.toLowerCase().includes(q)))
    .sort((a, b) => ((trash ? b.deleted_at : b.created_at) ?? "").localeCompare((trash ? a.deleted_at : a.created_at) ?? ""));
}

export async function manageFile(
  c: Caller, input: z.infer<typeof manageFileSchema>,
  d: { db: FilesDb; now?: Date },
): Promise<{ id: string; action: string; url?: string }> {
  const now = d.now ?? new Date();
  const audit = (action: string, meta?: Record<string, unknown>) =>
    d.db.audit({ actor_id: c.id, action, target_type: input.source === "ipfs" ? "certificate" : "portfolio_item", target_id: input.id, meta });

  if (input.source === "ipfs") {
    const f = await d.db.cert(input.id);
    if (!f || !f.ipfs_cid || f.file_purged_at) throw new ApiError(404, "not_found");
    if (input.action === "open") {
      if (!f.file_url) throw new ApiError(404, "not_found");
      return { id: f.id, action: "open", url: await d.db.signedUrl(CERT_BUCKET, f.file_url) };
    }
    if (input.action === "delete") {
      if (!certDeletable(f.status)) throw new ApiError(409, "file_in_use");
      if (f.file_deleted_at) return { id: f.id, action: "delete" };
      await d.db.setCertTrash(f.id, now.toISOString(), c.id);
      await audit("file.trash", { source: "ipfs" });
      return { id: f.id, action: "delete" };
    }
    if (!f.file_deleted_at) return { id: f.id, action: "restore" };
    await d.db.setCertTrash(f.id, null, null);
    await audit("file.restore", { source: "ipfs" });
    return { id: f.id, action: "restore" };
  }

  const f = await d.db.item(input.id);
  if (!f) throw new ApiError(404, "not_found");
  if (input.action === "open") return { id: f.id, action: "open", url: await d.db.signedUrl(PORTFOLIO_BUCKET, f.file_url) };
  if (input.action === "delete") {
    if (f.deleted_at) return { id: f.id, action: "delete" };
    await d.db.setItemTrash(f.id, now.toISOString(), c.id);
    await audit("file.trash", { source: "storage" });
    return { id: f.id, action: "delete" };
  }
  if (!f.deleted_at) return { id: f.id, action: "restore" };
  await d.db.setItemTrash(f.id, null, null);
  await audit("file.restore", { source: "storage" });
  return { id: f.id, action: "restore" };
}

/** Cron: files trashed more than 30 days ago are removed for good. One failure never stops the rest. */
export async function purgeTrash(db: FilesDb, now = new Date()) {
  const before = new Date(now.getTime() - TRASH_DAYS * DAY_MS).toISOString();
  const [certs, items] = await Promise.all([db.expiredCerts(before), db.expiredItems(before)]);
  let purged = 0;
  const failed: { source: Source; id: string }[] = [];
  for (const c of certs) {
    try {
      if (c.ipfs_cid) await db.unpin(c.ipfs_cid);
      await db.markCertPurged(c.id, now.toISOString());
      await db.audit({ actor_id: null, action: "file.purge", target_type: "certificate", target_id: c.id, meta: { source: "ipfs" } });
      purged += 1;
    } catch {
      failed.push({ source: "ipfs", id: c.id });
    }
  }
  for (const i of items) {
    try {
      await db.removeObject(i.file_url);
      await db.deleteItem(i.id);
      await db.audit({ actor_id: null, action: "file.purge", target_type: "portfolio_item", target_id: i.id, meta: { source: "storage" } });
      purged += 1;
    } catch {
      failed.push({ source: "storage", id: i.id });
    }
  }
  return { purged, failed };
}

const fullName = (p: { first_name: string | null; last_name: string | null; email: string } | null, fallback: string | null) =>
  (p ? [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email : null) ?? fallback ?? "—";

export function supabaseFilesDb(db: SupabaseClient, pinataJwt: string | undefined, fetchFn: typeof fetch = fetch): FilesDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("files db error"); return r.data; };
  type RawCert = { id: string; activity_name: string; mime_type: string | null; status: string; created_at: string | null; file_deleted_at: string | null; file_purged_at: string | null; ipfs_cid: string | null; file_url: string | null; student_email: string | null; metadata: { recipient_name?: string } | null; institutions: { name: string } | null; student: { first_name: string | null; last_name: string | null; email: string } | null };
  type RawItem = { id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null; deleted_at: string | null; file_url: string; student: { first_name: string | null; last_name: string | null; email: string } | null };
  const CERT: string = "id,activity_name,mime_type,status,created_at,file_deleted_at,file_purged_at,ipfs_cid,file_url,student_email,metadata,institutions(name),student:profiles!certificates_student_id_fkey(first_name,last_name,email)";
  const ITEM: string = "id,title,mime_type,size_bytes,created_at,deleted_at,file_url,student:profiles!portfolio_items_student_id_fkey(first_name,last_name,email)";
  const toCert = (r: RawCert): CertFile => ({
    id: r.id, activity_name: r.activity_name, mime_type: r.mime_type, status: r.status, created_at: r.created_at,
    file_deleted_at: r.file_deleted_at, file_purged_at: r.file_purged_at, ipfs_cid: r.ipfs_cid, file_url: r.file_url,
    owner: fullName(r.student, r.metadata?.recipient_name ?? r.student_email), institution: r.institutions?.name ?? null,
  });
  const toItem = (r: RawItem): ItemFile => ({
    id: r.id, title: r.title, mime_type: r.mime_type, size_bytes: r.size_bytes, created_at: r.created_at,
    deleted_at: r.deleted_at, file_url: r.file_url, owner: fullName(r.student, null),
  });
  const audit = async (e: AuditEntry) => {
    const { error } = await db.from("audit_logs").insert(e);
    if (error) console.error("audit_logs insert failed");
  };
  return {
    async certFiles(trash) {
      const base = db.from("certificates").select(CERT).not("ipfs_cid", "is", null).is("file_purged_at", null);
      const r = trash
        ? await base.not("file_deleted_at", "is", null).order("file_deleted_at", { ascending: false }).limit(2000)
        : await base.is("file_deleted_at", null).order("created_at", { ascending: false }).limit(2000);
      return (must(r) as unknown as RawCert[]).map(toCert);
    },
    async itemFiles(trash) {
      const base = db.from("portfolio_items").select(ITEM);
      const r = trash
        ? await base.not("deleted_at", "is", null).order("deleted_at", { ascending: false }).limit(2000)
        : await base.is("deleted_at", null).order("created_at", { ascending: false }).limit(2000);
      return (must(r) as unknown as RawItem[]).map(toItem);
    },
    async cert(id) {
      const r = must(await db.from("certificates").select(CERT).eq("id", id).maybeSingle()) as unknown as RawCert | null;
      return r ? toCert(r) : null;
    },
    async item(id) {
      const r = must(await db.from("portfolio_items").select(ITEM).eq("id", id).maybeSingle()) as unknown as RawItem | null;
      return r ? toItem(r) : null;
    },
    async setCertTrash(id, at, by) { must(await db.from("certificates").update({ file_deleted_at: at, file_deleted_by: by }).eq("id", id)); },
    async setItemTrash(id, at, by) { must(await db.from("portfolio_items").update({ deleted_at: at, deleted_by: by }).eq("id", id)); },
    async signedUrl(bucket, path) {
      const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 300);
      if (error || !data) throw new ApiError(502, "file_unavailable");
      return data.signedUrl;
    },
    async expiredCerts(before) {
      return (must(await db.from("certificates").select(CERT).lt("file_deleted_at", before).is("file_purged_at", null).limit(500)) as unknown as RawCert[]).map(toCert);
    },
    async expiredItems(before) {
      return (must(await db.from("portfolio_items").select(ITEM).lt("deleted_at", before).limit(500)) as unknown as RawItem[]).map(toItem);
    },
    async unpin(cid) {
      if (!pinataJwt) throw new Error("PINATA_JWT missing");
      const r = await fetchFn(`https://api.pinata.cloud/pinning/unpin/${encodeURIComponent(cid)}`, { method: "DELETE", headers: { authorization: `Bearer ${pinataJwt}` } });
      // 404 = already gone from our pins: purging can still complete.
      if (!r.ok && r.status !== 404) throw new Error(`unpin failed ${r.status}`);
    },
    async removeObject(path) {
      const { error } = await db.storage.from(PORTFOLIO_BUCKET).remove([path]);
      if (error) throw new Error("storage remove failed");
    },
    async markCertPurged(id, at) { must(await db.from("certificates").update({ file_purged_at: at }).eq("id", id)); },
    async deleteItem(id) { must(await db.from("portfolio_items").delete().eq("id", id)); },
    audit,
  };
}
