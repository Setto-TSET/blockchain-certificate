import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./handler";
import type { Registry, Verdict } from "./registry";
import type { CertRow, Store, TxRow } from "./store";
import { fakeStore, recordingNotifier } from "./testing";
import { reconcileTxs, requireCronSecret } from "./reconcile";

const NOW = new Date("2026-10-20T00:00:00Z");
const tx = (kind: TxRow["kind"], ageMin: number): TxRow => ({ id: `t-${kind}`, kind, ref_id: "r1", tx_hash: "0xh", nonce: 1, created_at: new Date(NOW.getTime() - ageMin * 60_000).toISOString() });
const cert = { id: "r1", cert_uid: "0xu", student_id: null, institution_id: "i1" } as CertRow;
const v = (status: 0 | 1 | 2, revoked = false): Verdict => ({ status, cert: { docHash: "0x", studentIdHash: "0x", issuer: "0x", issuedAt: 1n, revoked, revokedAt: 0n } });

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
  const { notify, sent } = recordingNotifier();
  return { d: { store, reg, now: () => NOW, notify }, log, sent };
}

describe("reconcileTxs", () => {
  afterEach(() => vi.restoreAllMocks());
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
  it("approve_issuer not on chain after 15 min → tx failed, then the address without the right is given back", async () => {
    const log: unknown[][] = [];
    const { d } = setup([tx("approve_issuer", 16)], v(0), false, {
      markTx: async (id, p) => { log.push(["markTx", id, p.status]); }, releaseInstWallet: async (...a) => { log.push(["release", ...a]); },
    });
    expect(await reconcileTxs(d)).toMatchObject({ failed: 1 });
    expect(log).toEqual([["markTx", "t-approve_issuer", "failed"], ["release", "r1", tx("approve_issuer", 16).created_at]]);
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
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    let n = 0;
    const { d } = setup([tx("issue", 5), { ...tx("issue", 5), id: "t2" }], v(1), false, {
      certById: async () => { if (n++ === 0) throw new Error("boom"); return cert; },
    });
    expect(await reconcileTxs(d)).toMatchObject({ confirmed: 1 });
    expect(err).toHaveBeenCalledWith(expect.stringMatching(/^reconcile /));
  });
  it("one bad stale certificate does not stop the next", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    let n = 0;
    const { d, log } = setup([], v(0), false, {
      stalePendingCerts: async () => [cert, { ...cert, id: "r2" }],
      hasPendingTx: async () => { if (n++ === 0) throw new Error("boom"); return false; },
    });
    expect(await reconcileTxs(d)).toMatchObject({ staleCerts: 1 });
    expect(log).toContainEqual(["updateCert", "r2", { status: "failed" }, ["pending"]]);
    expect(err).toHaveBeenCalledWith(expect.stringMatching(/^reconcile /));
  });
  it("issue for a cert with a student settles to verified", async () => {
    const { d, log } = setup([tx("issue", 5)], v(1), false, { certById: async () => ({ ...cert, student_id: "s1" }) });
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateCert", "r1", expect.objectContaining({ status: "verified" }), ["pending"]]);
  });
  it("revoke is not landed when status is 2 but revoked=false (issuer suspended)", async () => {
    const { d, log } = setup([tx("revoke", 5)], v(2, false));
    expect(await reconcileTxs(d)).toMatchObject({ waiting: 1, confirmed: 0 });
    expect(log).toEqual([]);
  });
  it("approve with a null wallet_address is not landed", async () => {
    const { d, log } = setup([tx("approve_issuer", 5)], v(0), true, {
      institution: async () => ({ id: "r1", name: "I", status: "pending", wallet_address: null, logo_url: null }),
    });
    expect(await reconcileTxs(d)).toMatchObject({ waiting: 1, confirmed: 0 });
    expect(log).toEqual([]);
  });
  it("a fresh retry claim is not swept: the sweep only sees what stalePendingCerts returns (filter covered in store.test)", async () => {
    const { d, log } = setup([], v(0), false, { stalePendingCerts: async () => [] });
    expect(await reconcileTxs(d)).toMatchObject({ staleCerts: 0 });
    expect(log).toEqual([]);
  });
});

describe("requireCronSecret", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  it("fails closed when CRON_SECRET is unset", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "anything" } }))).toThrow();
  });
  it("accepts the exact secret and rejects anything else", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "s3cret" } }))).not.toThrow();
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "nope" } }))).toThrow(ApiError);
    expect(() => requireCronSecret(new Request("http://x"))).toThrow(ApiError);
  });
});

describe("reconcileTxs notifications", () => {
  it("notifies for each status it moved", async () => {
    const issue = setup([tx("issue", 5)], v(1));
    await reconcileTxs(issue.d);
    expect(issue.sent).toEqual([["certIssued", "r1"]]);
    const revoke = setup([tx("revoke", 5)], v(1, true));
    await reconcileTxs(revoke.d);
    expect(revoke.sent).toEqual([["certRevoked", "r1"]]);
    const approve = setup([tx("approve_issuer", 5)], v(1), true);
    await reconcileTxs(approve.d);
    expect(approve.sent).toEqual([["institutionDecision", "r1"]]);
  });
  it("no notification when the route already moved the status", async () => {
    const { d, sent } = setup([tx("issue", 5)], v(1), false, { updateCert: async () => false });
    await reconcileTxs(d);
    expect(sent).toEqual([]);
  });
});
