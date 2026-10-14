import { describe, expect, it } from "vitest";
import { ApiError } from "./handler";
import type { Registry, Verdict } from "./registry";
import type { CertRow, Store, TxRow } from "./store";
import { fakeStore } from "./testing";
import { reconcileTxs, requireCronSecret } from "./reconcile";

const NOW = new Date("2026-10-20T00:00:00Z");
const tx = (kind: TxRow["kind"], ageMin: number): TxRow => ({ id: `t-${kind}`, kind, ref_id: "r1", tx_hash: "0xh", nonce: 1, created_at: new Date(NOW.getTime() - ageMin * 60_000).toISOString() });
const cert = { id: "r1", cert_uid: "0xu", student_id: null, institution_id: "i1" } as CertRow;
const v = (status: 0 | 1 | 2, revoked = false): Verdict => ({ status, cert: { docHash: "0x", studentIdHash: "0x", issuer: "0x", issuedAt: 1n, revoked, revokedAt: 0n, ipfsCid: "" } });

function setup(txs: TxRow[], verdict: Verdict, approved = false, extra: Partial<Store> = {}) {
  const log: unknown[][] = [];
  const store = fakeStore({
    pendingTxs: async () => txs, certById: async () => cert,
    institution: async () => ({ id: "r1", name: "I", status: "pending", wallet_address: "0xa", logo_url: null }),
    markTx: async (...a) => { log.push(["markTx", ...a]); },
    updateCert: async (...a) => { log.push(["updateCert", ...a]); return true; },
    updateInstitution: async (...a) => { log.push(["updateInstitution", ...a]); return true; },
    stalePendingCerts: async () => [], hasPendingTx: async () => false, ...extra,
  });
  const reg = { verify: async () => verdict, isApprovedIssuer: async () => approved } as unknown as Registry;
  return { d: { store, reg, now: () => NOW }, log };
}

describe("reconcileTxs", () => {
  it("issue seen on-chain → tx confirmed, certificate unclaimed with the tx hash", async () => {
    const { d, log } = setup([tx("issue", 5)], v(1));
    expect(await reconcileTxs(d)).toMatchObject({ confirmed: 1 });
    expect(log).toContainEqual(["markTx", "t-issue", expect.objectContaining({ status: "confirmed" })]);
    expect(log).toContainEqual(["updateCert", "r1", expect.objectContaining({ status: "unclaimed", tx_hash_issue: "0xh" }), ["pending"]]);
  });
  it("issue not on chain after 15 min → tx failed, certificate failed", async () => {
    const { d, log } = setup([tx("issue", 16)], v(0));
    expect(await reconcileTxs(d)).toMatchObject({ failed: 1 });
    expect(log).toContainEqual(["updateCert", "r1", { status: "failed" }, ["pending"]]);
  });
  it("issue not on chain yet but young → waiting, nothing written", async () => {
    const { d, log } = setup([tx("issue", 5)], v(0));
    expect(await reconcileTxs(d)).toMatchObject({ waiting: 1 });
    expect(log).toEqual([]);
  });
  it("revoke seen on-chain → certificate revoked", async () => {
    const { d, log } = setup([tx("revoke", 5)], v(2, true));
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateCert", "r1", expect.objectContaining({ status: "revoked", tx_hash_revoke: "0xh" }), ["verified", "unclaimed"]]);
  });
  it("approve_issuer seen on-chain → institution approved", async () => {
    const { d, log } = setup([tx("approve_issuer", 5)], v(0), true);
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateInstitution", "r1", expect.objectContaining({ status: "approved" }), ["pending", "suspended"]]);
  });
  it("revoke_issuer seen on-chain → institution suspended", async () => {
    const { d, log } = setup([tx("revoke_issuer", 5)], v(0), false);
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateInstitution", "r1", { status: "suspended" }, ["pending", "approved"]]);
  });
  it("a row with no tx hash / nonce is still settled from chain state", async () => {
    const { d } = setup([{ ...tx("issue", 20), tx_hash: null, nonce: null }], v(0));
    expect(await reconcileTxs(d)).toMatchObject({ failed: 1 });
  });
  it("issue settled from a row with a null tx_hash leaves no tx_hash_issue key", async () => {
    const { d, log } = setup([{ ...tx("issue", 5), tx_hash: null }], v(1));
    await reconcileTxs(d);
    const call = log.find((l) => l[0] === "updateCert") as unknown[];
    expect(call[2]).not.toHaveProperty("tx_hash_issue");
  });
  it("stale pending certificates without a pending tx → failed", async () => {
    const { d, log } = setup([], v(0), false, { stalePendingCerts: async () => [cert] });
    expect(await reconcileTxs(d)).toMatchObject({ staleCerts: 1 });
    expect(log).toContainEqual(["updateCert", "r1", { status: "failed" }, ["pending"]]);
  });
  it("one bad row does not stop the others", async () => {
    let n = 0;
    const { d } = setup([tx("issue", 5), { ...tx("issue", 5), id: "t2" }], v(1), false, {
      certById: async () => { if (n++ === 0) throw new Error("boom"); return cert; },
    });
    expect(await reconcileTxs(d)).toMatchObject({ confirmed: 1 });
  });
});

describe("requireCronSecret", () => {
  it("accepts the exact secret and rejects anything else", () => {
    process.env.CRON_SECRET = "s3cret";
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "s3cret" } }))).not.toThrow();
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "nope" } }))).toThrow(ApiError);
    expect(() => requireCronSecret(new Request("http://x"))).toThrow(ApiError);
  });
});
