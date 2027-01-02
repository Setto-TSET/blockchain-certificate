import { z } from "zod";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { ticketFor } from "./original";
import { certUidOf, docHashOf, type Registry, type Verdict } from "./registry";
import type { PublicCert, Store } from "./store";


export type VerifyStatus = "verified" | "unverified" | "revoked" | "expired";
export type VerifyQuery = { id: string } | { cert_uid: string } | { file: Uint8Array } | { doc_hash: string };
export type VerifyResult = {
  status: VerifyStatus;
  // D-081: no codes here (tx hash, certificate id, certUid, issuer wallet, contract); they come with the owner's share link.
  // doc_hash lets a client check the original it fetched against the chain before using it.
  chain: { issued_at: string; revoked: boolean; doc_hash: string } | null;
  // original_ticket opens the original (original-file), to draw the preview with its codes blurred and to compare a copy (D-035).
  certificate: PublicFacts | null;
};
export type PublicFacts = Pick<PublicCert, "activity_name" | "recipient_name" | "institution" | "issued_by_name" | "issued_at" | "expires_at"> & { original_ticket: string | null };
/** Built field by field (allow-list), so a new column cannot leak by accident. */
const factsOf = (c: PublicCert, now: Date): PublicFacts => ({
  activity_name: c.activity_name, recipient_name: c.recipient_name, institution: c.institution, issued_by_name: c.issued_by_name,
  issued_at: c.issued_at, expires_at: c.expires_at, original_ticket: c.file_url && ticketFor(c.doc_hash, now),
});
export const MAX_VERIFY_FILE = 4 * 1024 * 1024; // Vercel request body limit is 4.5 MB
export const MAX_VERIFY_BATCH = 20; // one request for every file in a ZIP (one Turnstile token, one rate-limit hit)
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

/** JSON body of POST /api/verify-certificate (the PDF upload is multipart and checked separately). */
export const verifySchema = z.union([
  z.object({ id: z.uuid(), turnstile: z.string() }).strict(),
  z.object({ cert_uid: z.string().regex(/^0x[0-9a-fA-F]{64}$/), turnstile: z.string() }).strict(),
  // Batch (D-035): hashes of files read in the browser, plus link ids read from QR codes of files whose hash
  // is not on chain (a modified copy). One request per upload, so one Turnstile token.
  z.object({
    doc_hashes: z.array(z.string().regex(/^[0-9a-fA-F]{64}$/)).max(MAX_VERIFY_BATCH),
    ids: z.array(z.uuid()).max(MAX_VERIFY_BATCH),
    turnstile: z.string(),
  }).strict().refine((b) => b.doc_hashes.length + b.ids.length > 0 && b.doc_hashes.length + b.ids.length <= MAX_VERIFY_BATCH),
]);

/** One line of the check log (D-083). Never who asked: no IP, browser or submitted code. */
export type CheckEvent = { certificate_id: string | null; method: "code" | "file" | "copy"; status: VerifyStatus };
type VerifyDeps = { store: Store; reg: Registry; now?: () => Date; log?: (e: CheckEvent[]) => Promise<void> };
type Looked = { result: VerifyResult; certificate_id: string | null };

export async function verifyCertificate(q: VerifyQuery, d: VerifyDeps): Promise<VerifyResult> {
  const l = await lookup(q, d);
  await record(d, [{ certificate_id: l.certificate_id, method: "file" in q || "doc_hash" in q ? "file" : "code", status: l.result.status }]);
  return publicAnswer(l);
}

/** Best effort: a checker always gets the answer, even when the log cannot be written. */
async function record(d: VerifyDeps, events: CheckEvent[]) {
  if (events.length) await d.log?.(events).catch(() => console.error("verification_events insert failed"));
}

function publicAnswer({ result: r }: Looked): VerifyResult {
  // The preview would show the name an owner has hidden, so there is none for those.
  return r.certificate && !r.certificate.recipient_name ? { ...r, certificate: { ...r.certificate, original_ticket: null } } : r;
}

async function lookup(q: VerifyQuery, d: VerifyDeps): Promise<Looked> {
  let v: Verdict;
  let by: { cert_uid: string } | { doc_hash: string };
  if ("file" in q) {
    if (q.file.length > MAX_VERIFY_FILE || !PDF_MAGIC.every((b, i) => q.file[i] === b)) throw new ApiError(400, "file_invalid");
    const hex = sha256Hex(q.file);
    v = await d.reg.verifyByHash(docHashOf(hex));
    by = { doc_hash: hex };
  } else if ("doc_hash" in q) {
    // Hashed in the browser (D-035): the file itself never leaves the user's device.
    const hex = q.doc_hash.toLowerCase();
    v = await d.reg.verifyByHash(docHashOf(hex));
    by = { doc_hash: hex };
  } else {
    const uid = "id" in q ? certUidOf(q.id) : q.cert_uid.toLowerCase();
    v = await d.reg.verify(uid);
    by = { cert_uid: uid };
  }
  // The chain is the source of truth (§7): nothing from the DB is shown for a certificate the chain does not know.
  if (v.status === 0) return { result: { status: "unverified", chain: null, certificate: null }, certificate_id: null };

  const row = await d.store.publicCert(by);
  const certificate = row && docHashOf(row.doc_hash) === v.cert.docHash.toLowerCase() ? row : null;
  const now = (d.now ?? (() => new Date()))();
  const expired = certificate?.expires_at ? new Date(certificate.expires_at) < now : false;
  const result: VerifyResult = {
    status: v.status === 2 ? "revoked" : expired ? "expired" : "verified",
    chain: {
      issued_at: new Date(Number(v.cert.issuedAt) * 1000).toISOString(), revoked: v.cert.revoked,
      doc_hash: v.cert.docHash.toLowerCase().replace(/^0x/, ""),
    },
    certificate: certificate && factsOf(certificate, now),
  };
  return { result, certificate_id: certificate?.id ?? null };
}

export type VerifyBatch = { doc_hashes: string[]; ids: string[] };

/** Browser-computed hashes and QR ids in one call; each answer list keeps its input order. */
export async function verifyBatch(b: VerifyBatch, d: VerifyDeps): Promise<{ hashes: VerifyResult[]; ids: VerifyResult[] }> {
  const [hashes, ids] = await Promise.all([
    Promise.all(b.doc_hashes.map((doc_hash) => lookup({ doc_hash }, d))),
    Promise.all(b.ids.map((id) => lookup({ id }, d))),
  ]);
  // A copy sends its own unknown hash plus the id from its QR code: that is one check, logged by the id.
  const unknown = hashes.filter((h) => h.result.status === "unverified");
  const event = (method: CheckEvent["method"]) => (l: Looked): CheckEvent => ({ certificate_id: l.certificate_id, method, status: l.result.status });
  await record(d, [
    ...hashes.filter((h) => h.result.status !== "unverified").map(event("file")),
    ...unknown.slice(ids.length).map(event("file")),
    ...ids.map(event("copy")),
  ]);
  return { hashes: hashes.map(publicAnswer), ids: ids.map((l) => l.result) };
}
