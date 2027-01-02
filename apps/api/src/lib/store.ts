import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import type { TxKind } from "./chain";
import type { RenderMeta } from "./render";

export type CertStatus = "pending" | "verified" | "unclaimed" | "revoked" | "failed";
export type CertRow = {
  id: string; cert_uid: string; institution_id: string; issued_by: string | null; student_id: string | null;
  student_email: string | null; activity_name: string; description: string | null; doc_hash: string;
  ipfs_cid: string | null; file_url: string | null; status: CertStatus; tx_hash_issue: string | null;
  tx_hash_revoke: string | null; revoke_reason: string | null; expires_at: string | null;
  idempotency_key: string | null; metadata: RenderMeta; created_at: string;
};
export type NewCert = Omit<CertRow, "created_at" | "tx_hash_issue" | "tx_hash_revoke" | "revoke_reason" | "ipfs_cid"> & {
  category: "activity" | "academic" | "training" | "skill" | "award" | "other"; mime_type: string; contract_address: string | null;
};
export type CertPatch = Partial<Pick<CertRow, "status" | "ipfs_cid" | "tx_hash_issue" | "tx_hash_revoke" | "revoke_reason">> & { issued_at?: string; revoked_at?: string };
export type InstRow = { id: string; name: string; status: "pending" | "approved" | "suspended"; wallet_address: string | null; is_platform?: boolean; logo_url: string | null; approved_by?: string | null;
  default_signer_name?: string | null; default_signature_path?: string | null };
export type TxRow = { id: string; kind: TxKind; ref_id: string; tx_hash: string | null; nonce: number | null; created_at: string };
export type PublicCert = {
  id: string; cert_uid: string; doc_hash: string; activity_name: string; recipient_name: string | null;
  institution: { name: string; logo_url: string | null }; issued_by_name: string | null;
  issued_at: string | null; expires_at: string | null; ipfs_cid: string | null;
  tx_hash_issue: string | null; tx_hash_revoke: string | null;
};
export type AuditEntry = { actor_id: string | null; action: string; target_type: string; target_id: string; meta?: Record<string, unknown> };
export type Store = {
  certById(id: string): Promise<CertRow | null>;
  certByIdem(key: string): Promise<CertRow | null>;
  insertCert(row: NewCert): Promise<"ok" | "duplicate">;
  /** Conditional update: only rows whose status is in `from` (if given). Returns whether a row changed. */
  updateCert(id: string, patch: CertPatch, from?: CertStatus[]): Promise<boolean>;
  stalePendingCerts(olderThanSec: number, limit: number): Promise<CertRow[]>;
  publicCert(by: { cert_uid: string } | { doc_hash: string }): Promise<PublicCert | null>;
  institution(id: string): Promise<InstRow | null>;
  /** Sets wallet_address only if still null; returns the address now stored. */
  claimInstWallet(id: string, addr: string): Promise<string>;
  /**
   * Clears the address of an approved institution that did not get the right to issue. Does nothing while a transaction
   * waits, or when one sent since `since` went through; an older one belongs to an earlier address or contract.
   */
  releaseInstWallet(id: string, since: string): Promise<void>;
  updateInstitution(id: string, patch: { status?: InstRow["status"]; approved_at?: string; approved_by?: string }, from?: InstRow["status"][]): Promise<boolean>;
  closeRequests(instId: string, status: "approved" | "suspended", reviewer: string, reason: string | undefined): Promise<void>;
  /**
   * Approving an institution also vouches for its owner (D-045): the owner's profile gets "ยืนยันโดย เจ้าหน้าที่ระบบ · <staff>"
   * unless it is already verified, and the owner's membership gets a joined date if it never had one.
   */
  vouchOwner(instId: string, staffId: string, at: string): Promise<void>;
  /** Owner of a CONFIRMED account with this email, else null. */
  studentIdByEmail(email: string): Promise<string | null>;
  hasPendingTx(refId: string): Promise<boolean>;
  confirmedTxHash(refId: string, kind: TxKind): Promise<string | null>;
  pendingTxs(olderThanSec: number, limit: number): Promise<TxRow[]>;
  markTx(id: string, patch: { status: "confirmed" | "failed"; error?: string; confirmed_at?: string }): Promise<void>;
  upload(path: string, bytes: Uint8Array): Promise<void>;
  download(path: string): Promise<Uint8Array | null>;
  audit(e: AuditEntry): Promise<void>;
};

export const CERT_BUCKET = "certificates";

const CERT_COLS =
  "id,cert_uid,institution_id,issued_by,student_id,student_email,activity_name,description,doc_hash,ipfs_cid,file_url,status,tx_hash_issue,tx_hash_revoke,revoke_reason,expires_at,idempotency_key,metadata,created_at";
const ago = (sec: number) => new Date(Date.now() - sec * 1000).toISOString();

// Never include the PostgREST message: it can echo row data.
function fail(what: string): never {
  throw new Error(`${what} failed`);
}

type PublicRow = {
  id: string; cert_uid: string; doc_hash: string; activity_name: string; visibility: boolean; metadata: Partial<RenderMeta> | null;
  issued_at: string | null; expires_at: string | null; ipfs_cid: string | null; file_deleted_at: string | null; tx_hash_issue: string | null; tx_hash_revoke: string | null;
  institutions: { name: string; logo_url: string | null } | null; issuer: { first_name: string | null; last_name: string | null } | null;
};

export function supabaseStore(db: SupabaseClient = admin()): Store {
  async function one<T>(p: PromiseLike<{ data: unknown; error: unknown }>, what: string): Promise<T | null> {
    const { data, error } = await p;
    if (error) fail(what);
    return (data ?? null) as T | null;
  }
  async function many<T>(p: PromiseLike<{ data: unknown; error: unknown }>, what: string): Promise<T[]> {
    const { data, error } = await p;
    if (error) fail(what);
    return (data ?? []) as T[];
  }
  return {
    certById: (id) => one<CertRow>(db.from("certificates").select(CERT_COLS).eq("id", id).maybeSingle(), "certificates read"),
    certByIdem: (k) => one<CertRow>(db.from("certificates").select(CERT_COLS).eq("idempotency_key", k).maybeSingle(), "certificates read"),
    async insertCert(row) {
      const { error } = await db.from("certificates").insert(row);
      if (!error) return "ok";
      if ((error as { code?: string }).code === "23505") return "duplicate";
      fail("certificates insert");
    },
    async updateCert(id, patch, from) {
      let q = db.from("certificates").update(patch).eq("id", id);
      if (from) q = q.in("status", from);
      return (await many(q.select("id"), "certificates update")).length > 0;
    },
    stalePendingCerts(sec, limit) {
      const t = ago(sec);
      return many<CertRow>(db.from("certificates").select(CERT_COLS).eq("status", "pending").or(`issued_at.lt.${t},and(issued_at.is.null,created_at.lt.${t})`).limit(limit), "certificates read");
    },
    async publicCert(by) {
      const [col, val] = "cert_uid" in by ? ["cert_uid", by.cert_uid] : ["doc_hash", by.doc_hash];
      const r = await one<PublicRow>(
        db.from("certificates")
          .select("id,cert_uid,doc_hash,activity_name,visibility,metadata,issued_at,expires_at,ipfs_cid,file_deleted_at,tx_hash_issue,tx_hash_revoke,institutions(name,logo_url),issuer:profiles!certificates_issued_by_fkey(first_name,last_name)")
          .eq(col, val)
          .in("status", ["verified", "unclaimed", "revoked"])
          .maybeSingle(),
        "certificates read",
      );
      if (!r) return null;
      const name = [r.issuer?.first_name, r.issuer?.last_name].filter(Boolean).join(" ");
      return {
        id: r.id, cert_uid: r.cert_uid, doc_hash: r.doc_hash, activity_name: r.activity_name,
        recipient_name: r.visibility ? (r.metadata?.recipient_name ?? null) : null,
        institution: { name: r.institutions?.name ?? "", logo_url: r.institutions?.logo_url ?? null },
        issued_by_name: name || null, issued_at: r.issued_at, expires_at: r.expires_at, ipfs_cid: r.file_deleted_at ? null : r.ipfs_cid, // D-039: a trashed file is not offered
        tx_hash_issue: r.tx_hash_issue, tx_hash_revoke: r.tx_hash_revoke,
      };
    },
    institution: (id) => one<InstRow>(db.from("institutions").select("id,name,status,wallet_address,is_platform,logo_url,approved_by,default_signer_name,default_signature_path").eq("id", id).maybeSingle(), "institutions read"),
    async claimInstWallet(id, addr) {
      const { error } = await db.from("institutions").update({ wallet_address: addr }).eq("id", id).is("wallet_address", null);
      if (error) fail("institutions update");
      const r = await one<{ wallet_address: string | null }>(db.from("institutions").select("wallet_address").eq("id", id).maybeSingle(), "institutions read");
      if (!r?.wallet_address) fail("institutions wallet");
      return r.wallet_address;
    },
    async releaseInstWallet(id, since) {
      const kept = await many(
        db.from("chain_txs").select("id").eq("ref_id", id).or(`status.eq.pending,and(status.eq.confirmed,created_at.gte.${since})`).limit(1),
        "chain_txs read",
      );
      if (kept.length > 0) return;
      const { error } = await db.from("institutions").update({ wallet_address: null }).eq("id", id).eq("status", "approved").eq("is_platform", false);
      if (error) fail("institutions update");
    },
    async updateInstitution(id, patch, from) {
      let q = db.from("institutions").update(patch).eq("id", id);
      if (from) q = q.in("status", from);
      return (await many(q.select("id"), "institutions update")).length > 0;
    },
    async vouchOwner(instId, staffId, at) {
      const inst = await one<{ owner_id: string }>(db.from("institutions").select("owner_id").eq("id", instId).maybeSingle(), "institutions read");
      if (!inst) return;
      const staff = await one<{ first_name: string | null; last_name: string | null; email: string }>(
        db.from("profiles").select("first_name, last_name, email").eq("id", staffId).maybeSingle(), "profiles read");
      const name = [staff?.first_name, staff?.last_name].filter(Boolean).join(" ") || staff?.email || "เจ้าหน้าที่ระบบ";
      const { error: vErr } = await db.from("profiles")
        .update({ verified_at: at, verified_by: staffId, verified_institution_id: null, verified_by_label: `เจ้าหน้าที่ระบบ · ${name}`, verification_rejected_at: null })
        .eq("id", inst.owner_id).is("verified_at", null);
      if (vErr) fail("profiles update");
      const { error: jErr } = await db.from("institution_members").update({ joined_at: at })
        .eq("institution_id", instId).eq("user_id", inst.owner_id).eq("member_role", "owner").is("joined_at", null);
      if (jErr) fail("institution_members update");
    },
    async closeRequests(instId, status, reviewer, reason) {
      const { error } = await db.from("verification_requests")
        .update({ status, reviewed_by: reviewer, reviewed_at: new Date().toISOString(), ...(reason ? { reject_reason: reason } : {}) })
        .eq("institution_id", instId).eq("status", "pending");
      if (error) fail("verification_requests update");
    },
    async studentIdByEmail(email) {
      // Confirmed accounts only (0009): an unconfirmed signup must not take someone else's certificate. Unmatched = unclaimed,
      // and the claim trigger binds it once that address is confirmed.
      const { data, error } = await db.rpc("confirmed_profile_id", { p_email: email });
      if (error) fail("confirmed_profile_id");
      return typeof data === "string" ? data : null;
    },
    async hasPendingTx(refId) {
      return (await many(db.from("chain_txs").select("id").eq("ref_id", refId).eq("status", "pending").limit(1), "chain_txs read")).length > 0;
    },
    async confirmedTxHash(refId, kind) {
      const rows = await many<{ tx_hash: string | null }>(
        db.from("chain_txs").select("tx_hash").eq("ref_id", refId).eq("kind", kind).eq("status", "confirmed").order("confirmed_at", { ascending: false }).limit(1),
        "chain_txs read",
      );
      return rows[0]?.tx_hash ?? null;
    },
    pendingTxs: (sec, limit) =>
      many<TxRow>(db.from("chain_txs").select("id,kind,ref_id,tx_hash,nonce,created_at").eq("status", "pending").lt("created_at", ago(sec)).order("created_at").limit(limit), "chain_txs read"),
    async markTx(id, patch) {
      const { error } = await db.from("chain_txs").update(patch).eq("id", id).eq("status", "pending");
      if (error) fail("chain_txs update");
    },
    async upload(path, bytes) {
      const ext = path.split(".").pop();
      const contentType = ext === "png" ? "image/png" : ext === "jpg" ? "image/jpeg" : "application/pdf";
      const { error } = await db.storage.from(CERT_BUCKET).upload(path, bytes, { contentType, upsert: true });
      if (error) fail("storage upload");
    },
    async download(path) {
      const { data, error } = await db.storage.from(CERT_BUCKET).download(path);
      if (error) {
        const e = error as { statusCode?: string | number; status?: number; message?: string };
        if (String(e.statusCode) === "404" || e.status === 404 || /not found/i.test(e.message ?? "")) return null;
        fail("storage download");
      }
      if (!data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed"); // an audit failure must not undo a finished chain write
    },
  };
}
