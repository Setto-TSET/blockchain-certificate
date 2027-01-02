import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./handler";
import type { Registry } from "./registry";
import type { InstRow } from "./store";
import { fakeStore, recordingNotifier } from "./testing";
import { approvalSchema, registerInstitution, registerSchema, setInstitutionApproval } from "./institution";

const staff = { id: "u-staff", email: undefined, role: "platform_admin" as const, otp: true, token: "t", authAt: 0 };
const pending: InstRow = { id: "i1", name: "โรงเรียน", status: "pending", wallet_address: null, logo_url: null };
const ADDR = "0x" + "2".repeat(40);

function setup(inst: InstRow | null, approvedOnChain: boolean, o: { pendingTx?: boolean; updateOk?: boolean; claimed?: string } = {}) {
  const { pendingTx = false, updateOk = true, claimed } = o;
  const calls: unknown[][] = [];
  const { notify, sent } = recordingNotifier();
  const issuerPlan = vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xa", wait: async () => null }) }));
  const reg = { isApprovedIssuer: async () => approvedOnChain, issuerPlan } as unknown as Registry;
  const d = {
    store: fakeStore({
      institution: async () => inst,
      claimInstWallet: async (_id, a) => { calls.push(["claim", a]); return claimed ?? a; },
      hasPendingTx: async () => pendingTx,
      releaseInstWallet: async (...a) => { calls.push(["release", ...a]); },
      updateInstitution: async (...a) => { calls.push(["update", ...a]); return updateOk; },
      closeRequests: async (...a) => { calls.push(["close", ...a]); },
      vouchOwner: async (id, by) => { calls.push(["vouchOwner", id, by]); },
      audit: async (e) => { calls.push(["audit", e.action]); },
    }),
    reg, send: vi.fn(async () => ({ txHash: "0xa", gasUsed: 1n })), newAddress: () => ADDR, notify,
  };
  return { d, calls, issuerPlan, sent };
}

describe("approval vouches for the owner (D-045)", () => {
  it("approving an institution verifies its owner and gives the owner a joined date", async () => {
    const { d, calls } = setup(pending, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(calls).toContainEqual(["vouchOwner", "i1", "u-staff"]);
  });
  it("re-approving an already approved institution backfills the owner too", async () => {
    const { d, calls } = setup({ ...pending, status: "approved", wallet_address: ADDR }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(calls).toContainEqual(["vouchOwner", "i1", "u-staff"]);
  });
  it("suspending does not touch the owner's verification", async () => {
    const { d, calls } = setup({ ...pending, status: "approved", wallet_address: ADDR }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false, reason: "x" }, d);
    expect(calls.some((c) => c[0] === "vouchOwner")).toBe(false);
  });
});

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
    expect(calls).toContainEqual(["update", "i1", expect.objectContaining({ status: "approved" }), expect.any(Array)]);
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
  it("409 chain_pending while a tx for the institution is pending", async () => {
    const { d } = setup(pending, false, { pendingTx: true });
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
    expect(d.send).not.toHaveBeenCalled();
  });
  it("approve writes approved_by with the final status, guarded by from[]", async () => {
    const { d, calls } = setup(pending, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(calls.filter((x) => x[0] === "update")).toEqual([["update", "i1", { status: "approved", approved_at: expect.any(String), approved_by: "u-staff" }, ["pending", "suspended", "approved"]]]);
  });
  it("approve with send throwing chain_pending or Error writes nothing to the institution", async () => {
    for (const err of [new ApiError(503, "chain_pending"), new Error("boom")]) {
      const { d, calls } = setup(pending, false);
      d.send = vi.fn(async () => { throw err; });
      await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d)).rejects.toBe(err);
      expect(calls.filter((x) => x[0] === "update")).toHaveLength(0);
    }
  });
  // Staff read "approved with an address" as "may issue": an address without the right must not stay behind.
  it("approved without an address: a failed chain step gives the new address back and keeps the first error", async () => {
    const boom = new Error("boom");
    const sending = setup({ ...pending, status: "approved" }, false);
    sending.d.send = vi.fn(async () => { throw boom; });
    const reading = setup({ ...pending, status: "approved" }, false);
    reading.d.reg = { ...reading.d.reg, isApprovedIssuer: async () => { throw boom; } } as Registry;
    const releasing = setup({ ...pending, status: "approved" }, false);
    releasing.d.send = vi.fn(async () => { throw boom; });
    releasing.d.store.releaseInstWallet = async (...a) => { releasing.calls.push(["release", ...a]); throw new Error("db down"); };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const s of [sending, reading, releasing]) {
      await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, s.d)).rejects.toBe(boom);
      const [, , since] = s.calls.find(([what, id]) => what === "release" && id === "i1") ?? [];
      // A minute before the call, so that clocks that differ a little do not hide a transaction of somebody else.
      expect(Date.now() - Date.parse(since as string)).toBeGreaterThanOrEqual(60_000);
      expect(Date.now() - Date.parse(since as string)).toBeLessThan(70_000);
    }
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
  it("an address the institution already had is never given back", async () => {
    const { d, calls } = setup({ ...pending, status: "approved", wallet_address: ADDR }, false);
    d.send = vi.fn(async () => { throw new Error("boom"); });
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d)).rejects.toThrow("boom");
    expect(calls.some(([what]) => what === "release")).toBe(false);
  });
  it("the platform's own issuer cannot be suspended, but can be approved again", async () => {
    const platform = { ...pending, status: "approved" as const, wallet_address: ADDR, is_platform: true };
    const a = setup(platform, true);
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: false }, a.d)).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(a.d.send).not.toHaveBeenCalled();
    expect(a.calls).toEqual([]);
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, setup({ ...platform, status: "suspended" }, false).d)).resolves.toMatchObject({ status: "approved" });
  });
  it("re-approving an approved institution already approved on-chain returns early with no tx and only the idempotent close", async () => {
    const { d, calls } = setup({ ...pending, status: "approved", wallet_address: ADDR, approved_by: "u-old" }, true);
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(r).toEqual({ id: "i1", status: "approved", wallet_address: ADDR, tx_hash: null });
    expect(d.send).not.toHaveBeenCalled();
    expect(calls).toEqual([["close", "i1", "approved", "u-staff", undefined], ["vouchOwner", "i1", "u-staff"]]);
  });
  it("re-approving already-approved: closes requests and backfills approved_by when null, no tx", async () => {
    const { d, calls } = setup({ ...pending, status: "approved", wallet_address: ADDR, approved_by: null }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(d.send).not.toHaveBeenCalled();
    expect(calls).toContainEqual(["close", "i1", "approved", "u-staff", undefined]);
    expect(calls).toContainEqual(["update", "i1", { approved_by: "u-staff" }, ["approved"]]);
  });
  it("re-approving keeps an existing approved_by", async () => {
    const { d, calls } = setup({ ...pending, status: "approved", wallet_address: ADDR, approved_by: "u-old" }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(calls.filter((x) => x[0] === "update")).toHaveLength(0);
    expect(calls).toContainEqual(["close", "i1", "approved", "u-staff", undefined]);
  });
  it("suspend an already-suspended institution whose chain is not approved: no tx, still 200 + closeRequests + audit", async () => {
    const { d, calls } = setup({ ...pending, status: "suspended", wallet_address: ADDR }, false);
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: false }, d);
    expect(d.send).not.toHaveBeenCalled();
    expect(r.status).toBe("suspended");
    expect(calls).toContainEqual(["update", "i1", { status: "suspended" }, ["pending", "approved", "suspended"]]);
    expect(calls).toContainEqual(["close", "i1", "suspended", "u-staff", undefined]);
    expect(calls).toContainEqual(["audit", "institution.suspend"]);
  });
  it("suspend with DB suspended but chain still approved: sends revoke_issuer and writes the audit", async () => {
    const { d, calls } = setup({ ...pending, status: "suspended", wallet_address: ADDR }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false }, d);
    expect(d.send).toHaveBeenCalledWith("revoke_issuer", "i1", expect.anything());
    expect(calls).toContainEqual(["audit", "institution.suspend"]);
  });
  it("audits the intent before the chain write (approve and suspend)", async () => {
    const a = setup(pending, false);
    a.d.send = vi.fn(async () => { expect(a.calls).toContainEqual(["audit", "institution.approve.requested"]); return { txHash: "0xa", gasUsed: 1n }; });
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, a.d);
    const s = setup({ ...pending, status: "approved", wallet_address: ADDR }, true);
    s.d.send = vi.fn(async () => { expect(s.calls).toContainEqual(["audit", "institution.suspend.requested"]); return { txHash: "0xa", gasUsed: 1n }; });
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false }, s.d);
    expect(a.d.send).toHaveBeenCalled();
    expect(s.d.send).toHaveBeenCalled();
  });
  it("uses the address returned by claimInstWallet (race winner)", async () => {
    const WIN = "0x" + "3".repeat(40);
    const { d, issuerPlan } = setup(pending, false, { claimed: WIN });
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(issuerPlan).toHaveBeenCalledWith(WIN, true);
    expect(r.wallet_address).toBe(WIN);
  });
  it("409 chain_pending when the conditional status write matches nothing", async () => {
    const a = setup(pending, false, { updateOk: false });
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, a.d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
    const s = setup({ ...pending, status: "approved", wallet_address: ADDR }, true, { updateOk: false });
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: false }, s.d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
  });
});

describe("registerInstitution", () => {
  const me = { id: "u1", email: "a@x.th", role: "learner", otp: false, token: "t", authAt: null } as const;
  const input = { name: "สถาบัน", address: "กรุงเทพฯ", contact_email: "c@x.th", website: "" };
  const db = (res: { data: unknown; error: { code?: string; message?: string } | null }) => {
    const rpc = vi.fn(async () => res);
    return { rpc };
  };
  it("calls the SQL function as the caller and returns pending", async () => {
    const d = db({ data: "i1", error: null });
    expect(await registerInstitution(me, input, d)).toEqual({ id: "i1", status: "pending" });
    expect(d.rpc).toHaveBeenCalledWith("register_institution", { p_user: "u1", p_name: "สถาบัน", p_address: "กรุงเทพฯ", p_contact_email: "c@x.th", p_website: null });
  });
  it("maps a second registration to 409 already_registered", async () => {
    await expect(registerInstitution(me, input, db({ data: null, error: { code: "P0001", message: "already_registered" } })))
      .rejects.toMatchObject({ status: 409, code: "already_registered" });
  });
  it("other DB errors are internal, never leaked", async () => {
    await expect(registerInstitution(me, input, db({ data: null, error: { code: "23505", message: "dup key secret" } })))
      .rejects.not.toBeInstanceOf(ApiError);
  });
  it("schema: trims, requires email, website must be http(s)", () => {
    expect(registerSchema.safeParse({ ...input, name: "  x  " }).data?.name).toBe("x");
    expect(registerSchema.safeParse({ ...input, contact_email: "nope" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...input, website: "javascript:alert(1)" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...input, website: "https://ex.ac.th" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...input, extra: 1 }).success).toBe(false);
  });
});

describe("setInstitutionApproval notifications", () => {
  it("approving a pending institution notifies once, after the write", async () => {
    const { d, sent } = setup(pending, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(sent).toEqual([["institutionDecision", "i1"]]);
  });
  it("already approved: no notification", async () => {
    const { d, sent } = setup({ ...pending, status: "approved", wallet_address: ADDR }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(sent).toEqual([]);
  });
  it("reject / suspend passes the reason; repeating a suspend does not notify again", async () => {
    const first = setup(pending, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false, reason: "เอกสารไม่ครบ" }, first.d);
    expect(first.sent).toEqual([["institutionDecision", "i1", "เอกสารไม่ครบ"]]);
    const again = setup({ ...pending, status: "suspended" }, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false }, again.d);
    expect(again.sent).toEqual([]);
  });
  it("chain_pending: nothing written, nothing sent (reconcile notifies later)", async () => {
    const { d, sent } = setup(pending, false);
    d.send.mockRejectedValueOnce(new ApiError(409, "chain_pending"));
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d)).rejects.toMatchObject({ code: "chain_pending" });
    expect(sent).toEqual([]);
  });
});
