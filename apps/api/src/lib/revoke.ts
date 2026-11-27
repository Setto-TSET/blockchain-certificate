import { z } from "zod";
import type { Authz, Caller } from "./auth";
import type { sendTx } from "./chain";
import { ApiError } from "./handler";
import type { Notifier } from "./notify";
import type { Registry } from "./registry";
import type { CertStatus, Store } from "./store";

export const revokeSchema = z.object({ certificate_id: z.uuid(), reason: z.string().trim().min(1).max(500) }).strict();
type Deps = { store: Store; reg: Registry; send: typeof sendTx; notify: Notifier };
const LIVE: CertStatus[] = ["verified", "unclaimed"];

export async function revokeCertificate(c: Caller, authz: Authz, input: z.infer<typeof revokeSchema>, d: Deps) {
  const row = await d.store.certById(input.certificate_id);
  // Unauthorised looks identical to unknown: 404 never reveals whether the certificate exists.
  if (!row) throw new ApiError(404, "not_found");
  const isAdmin = await authz.isInstAdmin(row.institution_id);
  if (!isAdmin && !(row.issued_by === c.id && (await authz.canIssue(row.institution_id)))) throw new ApiError(404, "not_found");
  if (!LIVE.includes(row.status)) throw new ApiError(409, "not_revocable");
  if (await d.store.hasPendingTx(row.id)) throw new ApiError(409, "chain_pending");
  // ponytail: check-then-act, concurrent revokes race and the last writer wins revoke_reason; add a row lock/RPC if that matters.
  // Reason first: if the tx outcome is uncertain, reconcile flips the status and the reason is already stored.
  if (!(await d.store.updateCert(row.id, { revoke_reason: input.reason }, LIVE))) throw new ApiError(409, "not_revocable");

  let txHash: string | null = null;
  const v = await d.reg.verify(row.cert_uid);
  if (v.status === 0) throw new Error("certificate missing on-chain");
  if (!v.cert.revoked) {
    await d.store.audit({ actor_id: c.id, action: "certificate.revoke.requested", target_type: "certificate", target_id: row.id });
    ({ txHash } = await d.send("revoke", row.id, d.reg.revokePlan(row.cert_uid)));
  } else {
    // Already revoked on-chain (e.g. reconcile confirmed): recover the earlier hash instead of writing null.
    txHash = await d.store.confirmedTxHash(row.id, "revoke");
  }

  // false = reconcile already settled it (and notified)
  const changed = await d.store.updateCert(row.id, { status: "revoked", revoked_at: new Date().toISOString(), ...(txHash ? { tx_hash_revoke: txHash } : {}) }, LIVE);
  // The reason is deliberately not in meta: it may contain personal data.
  await d.store.audit({ actor_id: c.id, action: "certificate.revoke", target_type: "certificate", target_id: row.id, meta: { tx_hash: txHash } });
  if (changed) await d.notify.certRevoked(row.id);
  return { id: row.id, status: "revoked" as const, tx_hash: txHash };
}
