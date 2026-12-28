import { createHash, timingSafeEqual } from "node:crypto";
import { scrub } from "./chain";
import { need } from "./env";
import { ApiError } from "./handler";
import type { Notifier } from "./notify";
import type { Registry } from "./registry";
import type { CertRow, Store, TxRow } from "./store";

const FAIL_AFTER_MS = 15 * 60_000;
const digest = (s: string) => createHash("sha256").update(s).digest();

export function requireCronSecret(req: Request): void {
  const got = req.headers.get("x-cron-secret");
  if (!got || !timingSafeEqual(digest(got), digest(need("CRON_SECRET")))) throw new ApiError(401, "unauthorized");
}

type Deps = { store: Store; reg: Registry; now?: () => Date; notify: Notifier };

type Seen = { landed: boolean; cert?: CertRow | null };

/** Has this tx's effect reached the chain? The chain, not the receipt, is the truth — works for rows without a hash. */
async function landed(t: TxRow, d: Deps): Promise<Seen> {
  if (t.kind === "issue" || t.kind === "revoke") {
    const cert = await d.store.certById(t.ref_id);
    if (!cert) return { landed: false };
    const v = await d.reg.verify(cert.cert_uid);
    return { landed: t.kind === "issue" ? v.status !== 0 : v.cert.revoked, cert };
  }
  const inst = await d.store.institution(t.ref_id);
  if (!inst?.wallet_address) return { landed: false };
  const approved = await d.reg.isApprovedIssuer(inst.wallet_address);
  return { landed: t.kind === "approve_issuer" ? approved : !approved };
}

// never write a null hash over an existing one
const hash = <K extends "tx_hash_issue" | "tx_hash_revoke">(k: K, t: TxRow) => (t.tx_hash ? { [k]: t.tx_hash } as Record<K, string> : {});

// Entity first, then the tx row: a crash in between leaves the tx pending, so the next tick finishes the job.
async function settle(t: TxRow, cert: CertRow | null | undefined, d: Deps, at: string): Promise<void> {
  let changed: boolean;
  if (t.kind === "issue") {
    changed = await d.store.updateCert(t.ref_id, { status: cert?.student_id ? "verified" : "unclaimed", ...hash("tx_hash_issue", t), issued_at: at }, ["pending"]);
  } else if (t.kind === "revoke") {
    changed = await d.store.updateCert(t.ref_id, { status: "revoked", revoked_at: at, ...hash("tx_hash_revoke", t) }, ["verified", "unclaimed"]);
  } else if (t.kind === "approve_issuer") {
    changed = await d.store.updateInstitution(t.ref_id, { status: "approved", approved_at: at }, ["pending", "suspended"]);
  } else {
    changed = await d.store.updateInstitution(t.ref_id, { status: "suspended" }, ["pending", "approved"]);
  }
  await d.store.markTx(t.id, { status: "confirmed", confirmed_at: at });
  // Only the writer that moved the status notifies, so the route and reconcile never both send.
  if (changed) {
    if (t.kind === "issue") await d.notify.certIssued(t.ref_id);
    else if (t.kind === "revoke") await d.notify.certRevoked(t.ref_id);
    else await d.notify.institutionDecision(t.ref_id);
  }
}

const logFail = (what: string, e: unknown) => console.error(`reconcile ${what}: ${scrub(e instanceof Error ? e.message : String(e))}`);

// ponytail: no automatic nonce-gap repair. A burned-but-unfilled nonce stalls every later tx (a retry gets a HIGHER nonce
// and queues behind the gap; it does NOT fix it). Manual fix: `pnpm -C apps/api fill-nonce-gap --fill` (see docs/api.md).
// If gaps recur, add detection (chain latest nonce vs pending nonce) here.
export async function reconcileTxs(d: Deps) {
  const now = (d.now ?? (() => new Date()))();
  const at = now.toISOString();
  const out = { confirmed: 0, failed: 0, waiting: 0, staleCerts: 0 };
  for (const t of await d.store.pendingTxs(120, 25)) {
    try {
      const seen = await landed(t, d);
      if (seen.landed) {
        await settle(t, seen.cert, d, at);
        out.confirmed++;
      } else if (now.getTime() - new Date(t.created_at).getTime() > FAIL_AFTER_MS) {
        await d.store.markTx(t.id, { status: "failed", error: "reconcile: no on-chain effect after 15 min" });
        if (t.kind === "issue") await d.store.updateCert(t.ref_id, { status: "failed" }, ["pending"]);
        if (t.kind === "approve_issuer") await d.store.releaseInstWallet(t.ref_id, t.created_at);
        out.failed++;
      } else {
        out.waiting++;
      }
    } catch (e) {
      logFail(t.id, e);
    }
  }
  for (const c of await d.store.stalePendingCerts(900, 25)) {
    try {
      if (await d.store.hasPendingTx(c.id)) continue;
      await d.store.updateCert(c.id, { status: "failed" }, ["pending"]);
      out.staleCerts++;
    } catch (e) {
      logFail(c.id, e);
    }
  }
  return out;
}
