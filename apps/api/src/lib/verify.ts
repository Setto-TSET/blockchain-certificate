import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { certUidOf, docHashOf, type Registry, type Verdict } from "./registry";
import type { PublicCert, Store } from "./store";


export type VerifyStatus = "verified" | "unverified" | "revoked" | "expired";
export type VerifyQuery = { id: string } | { cert_uid: string } | { file: Uint8Array };
export type VerifyResult = {
  status: VerifyStatus;
  // The CID is not on chain (D-033): read certificate.ipfs_cid; chain.docHash still proves the file.
  chain: { issuer: string; issued_at: string; revoked: boolean; contract_address: string } | null;
  certificate: PublicCert | null;
};
export const MAX_VERIFY_FILE = 4 * 1024 * 1024; // Vercel request body limit is 4.5 MB
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export async function verifyCertificate(q: VerifyQuery, d: { store: Store; reg: Registry; now?: () => Date; contract?: string }): Promise<VerifyResult> {
  let v: Verdict;
  let by: { cert_uid: string } | { doc_hash: string };
  if ("file" in q) {
    if (q.file.length > MAX_VERIFY_FILE || !PDF_MAGIC.every((b, i) => q.file[i] === b)) throw new ApiError(400, "file_invalid");
    const hex = sha256Hex(q.file);
    v = await d.reg.verifyByHash(docHashOf(hex));
    by = { doc_hash: hex };
  } else {
    const uid = "id" in q ? certUidOf(q.id) : q.cert_uid.toLowerCase();
    v = await d.reg.verify(uid);
    by = { cert_uid: uid };
  }
  // The chain is the source of truth (§7): nothing from the DB is shown for a certificate the chain does not know.
  if (v.status === 0) return { status: "unverified", chain: null, certificate: null };

  const row = await d.store.publicCert(by);
  const certificate = row && docHashOf(row.doc_hash) === v.cert.docHash.toLowerCase() ? row : null;
  const now = (d.now ?? (() => new Date()))();
  const expired = certificate?.expires_at ? new Date(certificate.expires_at) < now : false;
  return {
    status: v.status === 2 ? "revoked" : expired ? "expired" : "verified",
    chain: {
      issuer: v.cert.issuer, issued_at: new Date(Number(v.cert.issuedAt) * 1000).toISOString(),
      revoked: v.cert.revoked, contract_address: d.contract ?? process.env.CONTRACT_ADDRESS ?? "",
    },
    certificate,
  };
}
