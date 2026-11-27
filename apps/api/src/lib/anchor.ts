import type { SupabaseClient } from "@supabase/supabase-js";
import type { Authz, Caller } from "./auth";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { createCertificate, finishIssue, type IssueDeps, type IssueResult, type IssueUpload } from "./issue";
import { PORTFOLIO_BUCKET } from "./upload";
import type { AuditEntry } from "./store";

/**
 * D-044: anchor a staff-verified upload exactly like an issued certificate — the same bytes are pinned to IPFS,
 * their SHA-256 goes on chain under the platform issuer ("CertChain · ตรวจสอบโดยเจ้าหน้าที่ระบบ", the system wallet),
 * and the portfolio item links to the certificate row. Safe to repeat: the item id is the idempotency key.
 */
export const PLATFORM_NAME = "CertChain · ตรวจสอบโดยเจ้าหน้าที่ระบบ";

export type AnchorItem = { id: string; student_id: string; title: string | null; file_url: string; mime_type: string | null; doc_hash: string | null; review_status: string; certificate_id: string | null; deleted_at: string | null };
export type PlatformInst = { id: string; wallet_address: string | null; status: string };
export type AnchorDb = {
  item(id: string): Promise<AnchorItem | null>;
  owner(id: string): Promise<{ name: string; email: string }>;
  download(path: string): Promise<Uint8Array | null>;
  /** A live certificate that already anchors these exact bytes (the chain refuses the same hash twice). */
  certByHash(hash: string): Promise<{ id: string; status: string } | null>;
  platform(): Promise<PlatformInst | null>;
  createPlatform(ownerId: string, address: string, at: string): Promise<PlatformInst>;
  linkCertificate(itemId: string, certId: string): Promise<void>;
  audit(e: AuditEntry): Promise<void>;
};
export type AnchorDeps = { db: AnchorDb; issue: IssueDeps; systemAddress: string; now?: Date };
export type AnchorResult = { certificate_id: string; status: IssueResult["status"]; tx_hash: string | null; cid: string | null; doc_hash: string; reused: boolean };

const EXT: Record<string, IssueUpload["ext"]> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" };
// The platform issuer is allowed to issue only through this path (staff are not institution members).
const platformAuthz: Authz = { canIssue: async () => true, isInstAdmin: async () => false };

async function ensurePlatform(c: Caller, d: AnchorDeps): Promise<PlatformInst & { wallet_address: string }> {
  const at = (d.now ?? new Date()).toISOString();
  const inst = (await d.db.platform()) ?? (await d.db.createPlatform(c.id, d.systemAddress, at));
  const addr = inst.wallet_address ?? d.systemAddress;
  if (!(await d.issue.reg.isApprovedIssuer(addr))) {
    // One-time: approve the platform issuer on chain (gas from the system wallet).
    await d.issue.send("approve_issuer", inst.id, d.issue.reg.issuerPlan(addr, true));
    await d.db.audit({ actor_id: c.id, action: "institution.approve", target_type: "institution", target_id: inst.id, meta: { platform: true } });
  }
  return { ...inst, wallet_address: addr };
}

export async function anchorItem(c: Caller, itemId: string, d: AnchorDeps): Promise<AnchorResult> {
  const item = await d.db.item(itemId);
  if (!item || item.deleted_at) throw new ApiError(404, "not_found");
  if (item.review_status !== "verified") throw new ApiError(409, "not_verified");
  const ext = item.mime_type ? EXT[item.mime_type] : undefined;
  if (!ext || !item.doc_hash) throw new ApiError(409, "not_anchorable");

  const bytes = await d.db.download(item.file_url);
  if (!bytes) throw new ApiError(404, "not_found");
  // The upload stored its fingerprint; anchoring different bytes would make the verify page lie.
  if (sha256Hex(bytes) !== item.doc_hash) throw new ApiError(409, "file_changed");

  const existing = await d.db.certByHash(item.doc_hash);
  if (existing && existing.status !== "failed" && existing.id !== item.certificate_id) {
    await d.db.linkCertificate(item.id, existing.id);
    return { certificate_id: existing.id, status: existing.status as IssueResult["status"], tx_hash: null, cid: null, doc_hash: item.doc_hash, reused: true };
  }

  const inst = await ensurePlatform(c, d);
  const prior = await d.issue.store.certByIdem(item.id);
  let r: IssueResult;
  if (prior && prior.status === "failed") {
    // Retry after a failed send: claim the row, then the same safe-to-repeat finisher the issue path uses.
    if (!(await d.issue.store.updateCert(prior.id, { status: "pending", issued_at: (d.now ?? new Date()).toISOString() }, ["failed"]))) throw new ApiError(409, "chain_pending");
    const full = await d.issue.store.institution(inst.id);
    if (!full) throw new Error("platform institution vanished");
    r = await finishIssue({ ...prior, status: "pending" }, full, d.issue, bytes);
  } else if (prior) {
    r = { id: prior.id, cert_uid: prior.cert_uid, status: prior.status, tx_hash: prior.tx_hash_issue, cid: prior.ipfs_cid };
  } else {
    const owner = await d.db.owner(item.student_id);
    r = await createCertificate(c, platformAuthz, {
      institution_id: inst.id, recipient_name: owner.name.slice(0, 120), activity_name: (item.title || "เอกสาร").slice(0, 120),
      student_email: owner.email, category: "other", idempotency_key: item.id,
    }, d.issue, { bytes, ext, mime: item.mime_type! });
  }
  await d.db.linkCertificate(item.id, r.id);
  await d.db.audit({ actor_id: c.id, action: "file.anchor", target_type: "portfolio_item", target_id: item.id, meta: { certificate_id: r.id, status: r.status, tx_hash: r.tx_hash } });
  return { certificate_id: r.id, status: r.status, tx_hash: r.tx_hash, cid: r.cid, doc_hash: item.doc_hash, reused: false };
}

export function supabaseAnchorDb(db: SupabaseClient): AnchorDb {
  const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw new Error("anchor db error"); return r.data; };
  return {
    async item(id) {
      return must(await db.from("portfolio_items").select("id, student_id, title, file_url, mime_type, doc_hash, review_status, certificate_id, deleted_at").eq("id", id).maybeSingle()) as AnchorItem | null;
    },
    async owner(id) {
      const p = must(await db.from("profiles").select("first_name, last_name, email").eq("id", id).single()) as { first_name: string | null; last_name: string | null; email: string };
      return { name: [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email, email: p.email };
    },
    async download(path) {
      const { data, error } = await db.storage.from(PORTFOLIO_BUCKET).download(path);
      return error || !data ? null : new Uint8Array(await data.arrayBuffer());
    },
    async certByHash(hash) {
      return must(await db.from("certificates").select("id, status").eq("doc_hash", hash).neq("status", "failed").limit(1).maybeSingle()) as { id: string; status: string } | null;
    },
    async platform() {
      return must(await db.from("institutions").select("id, wallet_address, status").eq("is_platform", true).maybeSingle()) as PlatformInst | null;
    },
    async createPlatform(ownerId, address, at) {
      return must(await db.from("institutions").insert({
        owner_id: ownerId, name: PLATFORM_NAME, address: "ระบบ CertChain (ไม่ใช่สถาบันการศึกษา)", status: "approved", approved_at: at, approved_by: ownerId,
        wallet_address: address, is_platform: true,
      }).select("id, wallet_address, status").single()) as PlatformInst;
    },
    async linkCertificate(itemId, certId) { must(await db.from("portfolio_items").update({ certificate_id: certId }).eq("id", itemId)); },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed");
    },
  };
}
