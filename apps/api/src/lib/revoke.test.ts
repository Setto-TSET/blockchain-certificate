import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./handler";
import { certUidOf, type Registry, type Verdict } from "./registry";
import type { CertRow, Store } from "./store";
import { fakeStore, recordingNotifier } from "./testing";
import { revokeCertificate, revokeSchema } from "./revoke";

const ID = "22222222-2222-4222-8222-222222222222";
const caller = { id: "u-issuer", email: undefined, role: "educator" as const, otp: true, token: "t", authAt: 0 };
const base = { id: ID, cert_uid: certUidOf(ID), institution_id: "i1", issued_by: "u-issuer", status: "verified" } as CertRow;
const chain = (revoked: boolean, status: 0 | 1 | 2 = 1): Verdict => ({ status, cert: { docHash: "0x", studentIdHash: "0x", issuer: "0x", issuedAt: 1n, revoked, revokedAt: 0n, ipfsCid: "c" } });
const issuerOnly = { canIssue: async () => true, isInstAdmin: async () => false };
const input = { certificate_id: ID, reason: "ข้อมูลผิด" };

function setup(store: Partial<Store>, verdict = chain(false)) {
  const updates: unknown[][] = [];
  const audits: unknown[] = [];
  const { notify, sent } = recordingNotifier();
  const reg = { verify: async () => verdict, revokePlan: vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xr", wait: async () => null }) })) } as unknown as Registry;
  const d = {
    store: fakeStore({ certById: async () => base, hasPendingTx: async () => false, updateCert: async (...a) => { updates.push(a); return true; }, audit: async (e) => { audits.push(e); }, ...store }),
    reg,
    send: vi.fn(async () => ({ txHash: "0xr", gasUsed: 1n })), notify,
  };
  return { d, updates, audits, sent };
}

describe("revokeSchema", () => {
  it("is strict and requires a reason", () => {
    expect(revokeSchema.safeParse({ certificate_id: ID, reason: "  " }).success).toBe(false);
    expect(revokeSchema.safeParse({ ...input, status: "revoked" }).success).toBe(false);
  });
});

describe("revokeCertificate", () => {
  it("issuer revokes own certificate: reason saved first, then tx, then revoked", async () => {
    const { d, updates, audits } = setup({});
    expect(await revokeCertificate(caller, issuerOnly, input, d)).toEqual({ id: ID, status: "revoked", tx_hash: "0xr" });
    expect(updates[0]).toEqual([ID, { revoke_reason: "ข้อมูลผิด" }, ["verified", "unclaimed"]]);
    expect(d.send).toHaveBeenCalledWith("revoke", ID, expect.anything());
    expect(updates[1]).toEqual([ID, expect.objectContaining({ status: "revoked", tx_hash_revoke: "0xr" }), ["verified", "unclaimed"]]);
    expect(JSON.stringify(audits)).not.toContain("ข้อมูลผิด");
    expect(audits).toContainEqual(expect.objectContaining({ action: "certificate.revoke" }));
  });
  it("issuer cannot revoke a certificate issued by someone else (404, same as unknown id)", async () => {
    const { d } = setup({ certById: async () => ({ ...base, issued_by: "other" }) });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
  it("unknown certificate id is 404 not_found", async () => {
    const { d } = setup({ certById: async () => null });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
  it("institution admin can revoke any certificate of the institution", async () => {
    const { d } = setup({ certById: async () => ({ ...base, issued_by: "other" }) });
    await expect(revokeCertificate(caller, { canIssue: async () => false, isInstAdmin: async () => true }, input, d)).resolves.toMatchObject({ status: "revoked" });
  });
  it("409 not_revocable for pending / failed / revoked rows", async () => {
    for (const status of ["pending", "failed", "revoked"] as const) {
      const { d } = setup({ certById: async () => ({ ...base, status }) });
      await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ code: "not_revocable" });
    }
  });
  it("409 chain_pending while another tx for it is pending", async () => {
    const { d } = setup({ hasPendingTx: async () => true });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
  });
  it("already revoked on-chain: no tx, DB catches up", async () => {
    const { d } = setup({ confirmedTxHash: async () => null }, chain(true, 2));
    await revokeCertificate(caller, issuerOnly, input, d);
    expect(d.send).not.toHaveBeenCalled();
  });
  it("already revoked on-chain: recovers the earlier confirmed hash, never writes a null hash", async () => {
    const a = setup({ confirmedTxHash: async () => "0xold" }, chain(true, 2));
    expect(await revokeCertificate(caller, issuerOnly, input, a.d)).toMatchObject({ tx_hash: "0xold" });
    expect(a.updates[1]).toEqual([ID, expect.objectContaining({ tx_hash_revoke: "0xold" }), ["verified", "unclaimed"]]);
    const b = setup({ confirmedTxHash: async () => null }, chain(true, 2));
    await revokeCertificate(caller, issuerOnly, input, b.d);
    expect(b.updates[1]?.[1]).not.toHaveProperty("tx_hash_revoke");
  });
  it("audits the intent before sending the revoke tx", async () => {
    const { d, audits } = setup({});
    d.send = vi.fn(async () => { expect(audits).toContainEqual(expect.objectContaining({ action: "certificate.revoke.requested", actor_id: "u-issuer" })); return { txHash: "0xr", gasUsed: 1n }; });
    await revokeCertificate(caller, issuerOnly, input, d);
    expect(d.send).toHaveBeenCalled();
  });
  it("missing on-chain is an internal error", async () => {
    const { d } = setup({}, { status: 0 } as Verdict);
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toThrow("certificate missing on-chain");
  });
  it("chain_pending keeps the status (reason already stored)", async () => {
    const { d, updates } = setup({});
    d.send = vi.fn(async () => { throw new ApiError(503, "chain_pending"); });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ code: "chain_pending" });
    expect(updates).toHaveLength(1);
  });
});

describe("revokeCertificate notifications", () => {
  it("notifies the recipient after the certificate is marked revoked", async () => {
    const { d, sent } = setup({});
    await revokeCertificate(caller, issuerOnly, input, d);
    expect(sent).toEqual([["certRevoked", ID]]);
  });
  it("no notification when reconcile already settled the row", async () => {
    let n = 0;
    const { d, sent } = setup({ updateCert: async () => ++n === 1 });
    await revokeCertificate(caller, issuerOnly, input, d);
    expect(sent).toEqual([]);
  });
});
