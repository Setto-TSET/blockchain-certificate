import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import { scrub, type sendTx } from "./chain";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import type { Notifier } from "./notify";
import type { pinFile } from "./pinata";
import { certUidOf, docHashOf, studentHashOf, type Registry } from "./registry";
import { backgroundOwned, customSchema, type renderAny } from "./customCert";
import { bangkokDate, TEMPLATES } from "./render";
import type { CertRow, CertStatus, InstRow, NewCert, Store } from "./store";

const text = (max: number) => z.string().trim().min(1).max(max);
export const issueSchema = z.object({
  institution_id: z.uuid(),
  recipient_name: text(120),
  activity_name: text(120),
  description: z.string().trim().max(1000).optional(),
  student_email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  category: z.enum(["activity", "academic", "training", "skill", "award", "other"]).optional(),
  expires_at: z.iso.datetime({ offset: true }).optional(),
  idempotency_key: z.uuid(),
  // System-generated file only (D-050): ignored when the institution uploads its own file.
  template: z.enum(TEMPLATES).optional(),
  signer_name: z.string().trim().min(1).max(80).optional(),
  signer_title: z.string().trim().min(1).max(80).optional(),
  // D-073 แบบเกียรติบัตรของสถาบัน: replaces template/signer/logo; ignored when the institution uploads its own file.
  custom: customSchema.optional(),
}).strict();

export type IssueDeps = {
  store: Store; reg: Registry; send: typeof sendTx; pin: typeof pinFile; render: typeof renderAny;
  now?: () => Date; newId?: () => string; notify: Notifier;
};
export type IssueInput = z.infer<typeof issueSchema>;
/** A file the institution designed itself (book fig 19, D-042): already scanned; hashed and anchored as-is instead of rendering. */
export type IssueUpload = { bytes: Uint8Array; ext: "pdf" | "png" | "jpg"; mime: string };
export type IssueResult = { id: string; cert_uid: string; status: CertStatus; tx_hash: string | null; cid: string | null };

const result = (r: CertRow): IssueResult => ({ id: r.id, cert_uid: r.cert_uid, status: r.status, tx_hash: r.tx_hash_issue, cid: r.ipfs_cid });
function sameIssuer(c: Caller, r: CertRow): IssueResult {
  if (r.issued_by !== c.id) throw new ApiError(409, "idempotency_conflict");
  return result(r);
}
/**
 * Template choice + signer, stored in metadata so a fallback re-render draws the same file.
 * D-071: the saved signature belongs to the saved default signer, so it is printed only when the signer on this
 * certificate is exactly that name — never under another person's name.
 */
export function templateFields(
  input: Pick<IssueInput, "template" | "signer_name" | "signer_title" | "custom">,
  inst: Pick<InstRow, "logo_url" | "default_signer_name" | "default_signature_path">,
) {
  // The institution's design already carries everything except the name: template, signer and logo are not drawn.
  if (input.custom) return { custom: input.custom };
  return {
    template: input.template ?? "classic",
    ...(input.signer_name ? { signer_name: input.signer_name } : {}),
    ...(input.signer_name && input.signer_title ? { signer_title: input.signer_title } : {}),
    ...(inst.logo_url ? { logo_url: inst.logo_url } : {}),
    ...(inst.default_signature_path && input.signer_name && input.signer_name === inst.default_signer_name ? { signature_path: inst.default_signature_path } : {}),
  };
}

const ready = (i: InstRow | null): i is InstRow & { wallet_address: string } => !!i && i.status === "approved" && !!i.wallet_address;

export async function createCertificate(c: Caller, authz: Authz, input: IssueInput, d: IssueDeps, upload?: IssueUpload): Promise<IssueResult> {
  if (!(await authz.canIssue(input.institution_id))) throw new ApiError(403, "forbidden");
  const prior = await d.store.certByIdem(input.idempotency_key);
  if (prior) return sameIssuer(c, prior);

  const inst = await d.store.institution(input.institution_id);
  if (!ready(inst)) throw new ApiError(409, "institution_not_ready");
  if (input.custom && !upload && !backgroundOwned(input.custom.background_url, inst.id)) throw new ApiError(400, "invalid_input");

  const now = d.now ?? (() => new Date());
  const id = (d.newId ?? randomUUID)();
  const metadata = {
    recipient_name: input.recipient_name, activity_name: input.activity_name,
    institution_name: inst.name, issue_date: bangkokDate(now()),
    ...(upload ? { source: "upload" } : templateFields(input, inst)),
  };
  const bytes = upload ? upload.bytes : await d.render(metadata, id);
  const row: NewCert = {
    id, cert_uid: certUidOf(id), institution_id: inst.id, issued_by: c.id,
    student_id: await d.store.studentIdByEmail(input.student_email), student_email: input.student_email,
    activity_name: input.activity_name, description: input.description ?? null, doc_hash: sha256Hex(bytes),
    file_url: `${inst.id}/${id}.${upload?.ext ?? "pdf"}`, status: "pending", expires_at: input.expires_at ?? null,
    idempotency_key: input.idempotency_key, metadata,
    category: input.category ?? "other", mime_type: upload?.mime ?? "application/pdf", contract_address: process.env.CONTRACT_ADDRESS ?? null,
  };
  if ((await d.store.insertCert(row)) === "duplicate") {
    const winner = await d.store.certByIdem(input.idempotency_key);
    if (!winner) throw new Error("idempotency race without a row");
    return sameIssuer(c, winner);
  }
  await d.store.audit({ actor_id: c.id, action: "certificate.create", target_type: "certificate", target_id: id });
  return finishIssue(
    { ...row, ipfs_cid: null, tx_hash_issue: null, tx_hash_revoke: null, revoke_reason: null, created_at: now().toISOString() },
    inst, d, bytes,
  );
}

/** Safe to call repeatedly (issue and retry): every step checks what already exists before acting. */
export async function finishIssue(row: CertRow, inst: InstRow, d: IssueDeps, given?: Uint8Array): Promise<IssueResult> {
  try {
    const stored = given || !row.file_url ? null : await d.store.download(row.file_url);
    const bytes = given ?? stored ?? (await d.render(row.metadata, row.id));
    if (sha256Hex(bytes) !== row.doc_hash) throw new Error("file hash mismatch");
    if (!stored && row.file_url) await d.store.upload(row.file_url, bytes);

    const cid = row.ipfs_cid ?? (await d.pin(bytes, row.file_url?.split("/").pop() ?? `${row.id}.pdf`));
    if (!row.ipfs_cid) await d.store.updateCert(row.id, { ipfs_cid: cid });

    let txHash = row.tx_hash_issue;
    const v = await d.reg.verify(row.cert_uid);
    if (v.status === 0) {
      if (!inst.wallet_address) throw new Error("institution has no address");
      ({ txHash } = await d.send("issue", row.id, d.reg.issuePlan({
        certUid: row.cert_uid, docHash: docHashOf(row.doc_hash), ipfsCid: cid,
        issuer: inst.wallet_address, studentIdHash: studentHashOf(row.student_id, row.id),
      })));
    } else {
      if (v.status !== 1) throw new Error("certificate revoked or issuer not approved on chain");
      if (v.cert.docHash.toLowerCase() !== docHashOf(row.doc_hash).toLowerCase()) throw new Error("chain doc hash mismatch");
      // Already on chain (earlier send confirmed but the DB write was lost): recover the hash from chain_txs.
      txHash ??= await d.store.confirmedTxHash(row.id, "issue");
    }
    const status: CertStatus = row.student_id ? "verified" : "unclaimed";
    const issued_at = (d.now ?? (() => new Date()))().toISOString();
    const won = await d.store.updateCert(row.id, { status, ...(txHash ? { tx_hash_issue: txHash } : {}), issued_at }, ["pending"]);
    if (!won) {
      // Someone else (reconcile or a concurrent retry) already finished this row.
      const cur = await d.store.certById(row.id);
      if (!cur) throw new Error("certificate vanished");
      return result(cur);
    }
    await d.store.audit({ actor_id: row.issued_by, action: "certificate.issue", target_type: "certificate", target_id: row.id, meta: { tx_hash: txHash } });
    await d.notify.certIssued(row.id);
    return { id: row.id, cert_uid: row.cert_uid, status, tx_hash: txHash, cid };
  } catch (e) {
    if (e instanceof ApiError && e.code === "chain_pending") throw e;
    console.error(`issue ${row.id} failed: ${scrub(e instanceof Error ? e.message : String(e))}`);
    await d.store.updateCert(row.id, { status: "failed" }, ["pending"]);
    throw new ApiError(502, "issue_failed");
  }
}

export async function retryCertificate(c: Caller, authz: Authz, certId: string, d: IssueDeps): Promise<IssueResult> {
  const row = await d.store.certById(certId);
  if (!row) throw new ApiError(404, "not_found");
  // Unauthorised callers get 404, never 403: the response must not reveal whether the id exists.
  const isAdmin = await authz.isInstAdmin(row.institution_id);
  if (!isAdmin && !(row.issued_by === c.id && (await authz.canIssue(row.institution_id)))) throw new ApiError(404, "not_found");
  if (row.status !== "failed") throw new ApiError(409, "not_retryable");
  if (await d.store.hasPendingTx(row.id)) throw new ApiError(409, "chain_pending");
  const inst = await d.store.institution(row.institution_id);
  if (!ready(inst)) throw new ApiError(409, "institution_not_ready");
  // Atomic claim: two concurrent retries cannot both send.
  // issued_at stamps the attempt while pending (so the stale sweep measures from now, not created_at); overwritten on success. publicCert never shows pending rows.
  if (!(await d.store.updateCert(row.id, { status: "pending", issued_at: (d.now ?? (() => new Date()))().toISOString() }, ["failed"]))) throw new ApiError(409, "not_retryable");
  await d.store.audit({ actor_id: c.id, action: "certificate.retry", target_type: "certificate", target_id: row.id });
  return finishIssue({ ...row, status: "pending" }, inst, d);
}
