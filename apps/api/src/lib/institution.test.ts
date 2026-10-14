import { describe, expect, it, vi } from "vitest";
import type { Registry } from "./registry";
import type { InstRow } from "./store";
import { fakeStore } from "./testing";
import { approvalSchema, setInstitutionApproval } from "./institution";

const staff = { id: "u-staff", email: undefined, role: "platform_admin" as const, otp: true, token: "t", authAt: 0 };
const pending: InstRow = { id: "i1", name: "โรงเรียน", status: "pending", wallet_address: null, logo_url: null };
const ADDR = "0x" + "2".repeat(40);

function setup(inst: InstRow | null, approvedOnChain: boolean) {
  const calls: unknown[][] = [];
  const issuerPlan = vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xa", wait: async () => null }) }));
  const reg = { isApprovedIssuer: async () => approvedOnChain, issuerPlan } as unknown as Registry;
  const d = {
    store: fakeStore({
      institution: async () => inst,
      claimInstWallet: async (_id, a) => { calls.push(["claim", a]); return a; },
      updateInstitution: async (...a) => { calls.push(["update", ...a]); },
      closeRequests: async (...a) => { calls.push(["close", ...a]); },
      audit: async () => {},
    }),
    reg, send: vi.fn(async () => ({ txHash: "0xa", gasUsed: 1n })), newAddress: () => ADDR,
  };
  return { d, calls, issuerPlan };
}

describe("approvalSchema", () => {
  it("is strict (no wallet_address / status from the client)", () => {
    expect(approvalSchema.safeParse({ institution_id: "00000000-0000-4000-8000-000000000000", approve: true, wallet_address: "0x" }).success).toBe(false);
  });
});

describe("setInstitutionApproval", () => {
  it("approve: creates an address once, approveIssuer on-chain, then marks approved and closes requests", async () => {
    const { d, calls, issuerPlan } = setup(pending, false);
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(calls[0]).toEqual(["claim", ADDR]);
    expect(issuerPlan).toHaveBeenCalledWith(ADDR, true);
    expect(d.send).toHaveBeenCalledWith("approve_issuer", "i1", expect.anything());
    expect(calls).toContainEqual(["update", "i1", expect.objectContaining({ status: "approved" })]);
    expect(calls).toContainEqual(["close", "i1", "approved", "u-staff", undefined]);
    expect(r).toEqual({ id: "i1", status: "approved", wallet_address: ADDR, tx_hash: "0xa" });
  });
  it("approve when already approved on-chain: no tx", async () => {
    const { d } = setup({ ...pending, wallet_address: ADDR }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(d.send).not.toHaveBeenCalled();
  });
  it("suspend: revokeIssuer on-chain only if currently approved", async () => {
    const { d, issuerPlan } = setup({ ...pending, status: "approved", wallet_address: ADDR }, true);
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: false, reason: "เอกสารไม่ครบ" }, d);
    expect(issuerPlan).toHaveBeenCalledWith(ADDR, false);
    expect(d.send).toHaveBeenCalledWith("revoke_issuer", "i1", expect.anything());
    expect(r.status).toBe("suspended");
  });
  it("reject a pending institution with no address: no tx", async () => {
    const { d } = setup(pending, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false }, d);
    expect(d.send).not.toHaveBeenCalled();
  });
  it("404 for an unknown institution", async () => {
    const { d } = setup(null, false);
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d)).rejects.toMatchObject({ status: 404 });
  });
});