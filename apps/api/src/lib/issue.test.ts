import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { certUidOf, docHashOf, studentHashOf, type Registry, type Verdict } from "./registry";
import type { CertRow, InstRow, Store } from "./store";
import { fakeStore, recordingNotifier } from "./testing";
import { createCertificate, finishIssue, issueSchema, retryCertificate, templateFields, type IssueDeps } from "./issue";

const PDF = new TextEncoder().encode("%PDF-1.7 fake");
const HASH = sha256Hex(PDF);
const caller = { id: "u-issuer", email: "t@x.test", role: "educator" as const, otp: true, token: "t", authAt: 0 };
const inst: InstRow = { id: "i1", name: "โรงเรียน", status: "approved", wallet_address: "0x" + "1".repeat(40), logo_url: null };
const allow = { canIssue: async () => true, isInstAdmin: async () => false };
const input = {
  institution_id: "33333333-3333-4333-8333-333333333333", recipient_name: "สมหญิง", activity_name: "ค่าย",
  student_email: "s@x.test", idempotency_key: "11111111-1111-4111-8111-111111111111",
};
const ID = "22222222-2222-4222-8222-222222222222";

function row(p: Partial<CertRow> = {}): CertRow {
  return {
    id: ID, cert_uid: certUidOf(ID), institution_id: "i1", issued_by: "u-issuer", student_id: null, student_email: "s@x.test",
    activity_name: "ค่าย", description: null, doc_hash: HASH, ipfs_cid: null, file_url: `i1/${ID}.pdf`, status: "pending",
    tx_hash_issue: null, tx_hash_revoke: null, revoke_reason: null, expires_at: null, idempotency_key: input.idempotency_key,
    metadata: { recipient_name: "สมหญิง", activity_name: "ค่าย", institution_name: "โรงเรียน", issue_date: "2026-10-19" },
    created_at: "2026-10-19T00:00:00Z", ...p,
  };
}
const notOnChain: Verdict = { status: 0, cert: { docHash: "0x" + "0".repeat(64), studentIdHash: "0x", issuer: "0x", issuedAt: 0n, revoked: false, revokedAt: 0n } };

function deps(store: Partial<Store>, over: Partial<IssueDeps> = {}, verdict: Verdict = notOnChain) {
  const updates: unknown[][] = [];
  const { notify, sent } = recordingNotifier();
  const issuePlan = vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xtx", wait: async () => null }) }));
  const reg = { verify: async () => verdict, issuePlan } as unknown as Registry;
  const d: IssueDeps = {
    store: fakeStore({
      updateCert: async (...a) => { updates.push(a); return true; },
      upload: async () => {}, audit: async () => {}, institution: async () => inst,
      studentIdByEmail: async () => null, certByIdem: async () => null, insertCert: async () => "ok",
      ...store,
    }),
    reg, send: vi.fn(async () => ({ txHash: "0xtx", gasUsed: 1n })), pin: vi.fn(async () => "bafycid"),
    render: vi.fn(async () => PDF), now: () => new Date("2026-10-19T03:00:00Z"), newId: () => ID, notify, ...over,
  };
  return { d, updates, issuePlan, sent };
}

describe("issueSchema", () => {
  it("rejects unknown keys (no status / student_id from the client)", () => {
    expect(issueSchema.safeParse({ ...input, status: "verified" }).success).toBe(false);
    expect(issueSchema.safeParse({ ...input, student_id: "x" }).success).toBe(false);
  });
  it("normalises the email and trims names", () => {
    const r = issueSchema.parse({ ...input, student_email: " S@X.Test ", recipient_name: "  สมหญิง " });
    expect(r.student_email).toBe("s@x.test");
    expect(r.recipient_name).toBe("สมหญิง");
  });
});

describe("createCertificate", () => {
  it("403 when can_issue is false", async () => {
    const { d } = deps({});
    await expect(createCertificate(caller, { ...allow, canIssue: async () => false }, input, d)).rejects.toMatchObject({ status: 403, code: "forbidden" });
  });
  it("returns the existing result for a repeated idempotency key from the same issuer", async () => {
    const { d } = deps({ certByIdem: async () => row({ status: "verified", tx_hash_issue: "0xold", ipfs_cid: "c" }) });
    expect(await createCertificate(caller, allow, input, d)).toEqual({ id: ID, cert_uid: certUidOf(ID), status: "verified", tx_hash: "0xold", cid: "c" });
    expect(d.send).not.toHaveBeenCalled();
  });
  it("409 when the idempotency key belongs to another issuer", async () => {
    const { d } = deps({ certByIdem: async () => row({ issued_by: "someone-else" }) });
    await expect(createCertificate(caller, allow, input, d)).rejects.toMatchObject({ status: 409, code: "idempotency_conflict" });
  });
  it("409 institution_not_ready when the institution has no on-chain address", async () => {
    const { d } = deps({ institution: async () => ({ ...inst, wallet_address: null }) });
    await expect(createCertificate(caller, allow, input, d)).rejects.toMatchObject({ code: "institution_not_ready" });
  });
  it("happy path: render → insert pending → upload → pin → tx → unclaimed (no account)", async () => {
    let inserted: Record<string, unknown> = {};
    const { d, updates, issuePlan } = deps({ insertCert: async (r) => { inserted = r; return "ok"; } });
    const r = await createCertificate(caller, allow, input, d);
    expect(inserted).toMatchObject({ id: ID, cert_uid: certUidOf(ID), doc_hash: HASH, status: "pending", issued_by: "u-issuer", student_id: null, file_url: `i1/${ID}.pdf`, category: "other" });
    expect((inserted.metadata as Record<string, string>).issue_date).toBe("2026-10-19");
    expect(issuePlan).toHaveBeenCalledWith({ certUid: certUidOf(ID), docHash: docHashOf(HASH), ipfsCid: "bafycid", issuer: inst.wallet_address, studentIdHash: studentHashOf(null, ID) });
    expect(r).toEqual({ id: ID, cert_uid: certUidOf(ID), status: "unclaimed", tx_hash: "0xtx", cid: "bafycid" });
    expect(updates.at(-1)).toEqual([ID, expect.objectContaining({ status: "unclaimed", tx_hash_issue: "0xtx" }), ["pending"]]);
  });
  it("stores the chosen template, signer and logo in metadata for the render (D-050)", async () => {
    let inserted: Record<string, unknown> = {};
    const { d } = deps({ insertCert: async (r) => { inserted = r; return "ok"; }, institution: async () => ({ ...inst, logo_url: "https://x/logo.png" }) });
    await createCertificate(caller, allow, { ...input, template: "award", signer_name: "ผอ.", signer_title: "ผู้อำนวยการ" }, d);
    expect(inserted.metadata).toMatchObject({ template: "award", signer_name: "ผอ.", signer_title: "ผู้อำนวยการ", logo_url: "https://x/logo.png" });
    expect(d.render).toHaveBeenCalledWith(expect.objectContaining({ template: "award", signer_name: "ผอ." }), ID);
  });
  it("D-071: the signature is printed only under the saved default signer's exact name", () => {
    const PATH = "i1/s.png";
    const withSig = { logo_url: null, default_signer_name: "ดร.สมศักดิ์", default_signature_path: PATH };
    expect(templateFields({ signer_name: "ดร.สมศักดิ์" }, withSig)).toMatchObject({ signature_path: PATH });
    expect(templateFields({ signer_name: "คนอื่น" }, withSig)).not.toHaveProperty("signature_path");
    expect(templateFields({}, withSig)).not.toHaveProperty("signature_path");
    expect(templateFields({ signer_name: "ดร.สมศักดิ์" }, { ...withSig, default_signature_path: null })).not.toHaveProperty("signature_path");
    expect(templateFields({ signer_name: "ดร.สมศักดิ์" }, { logo_url: null })).not.toHaveProperty("signature_path");
  });
  it("uploaded file (book fig 19): anchors the institution's own bytes, never renders", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    let inserted: Record<string, unknown> = {};
    const { d, issuePlan } = deps({ insertCert: async (r) => { inserted = r; return "ok"; } });
    await createCertificate(caller, allow, input, d, { bytes: png, ext: "png", mime: "image/png" });
    expect(d.render).not.toHaveBeenCalled();
    const hash = sha256Hex(png);
    expect(inserted).toMatchObject({ doc_hash: hash, file_url: `i1/${ID}.png`, mime_type: "image/png" });
    expect((inserted.metadata as Record<string, string>).source).toBe("upload");
    expect(d.pin).toHaveBeenCalledWith(png, `${ID}.png`);
    expect(issuePlan).toHaveBeenCalledWith(expect.objectContaining({ docHash: docHashOf(hash) }));
  });
  it("uses the recipient uuid hash when the email has an account → verified", async () => {
    const { d, issuePlan } = deps({ studentIdByEmail: async () => "u-student" });
    const r = await createCertificate(caller, allow, input, d);
    expect(issuePlan).toHaveBeenCalledWith(expect.objectContaining({ studentIdHash: studentHashOf("u-student", ID) }));
    expect(r.status).toBe("verified");
  });
  it("insert race on the idempotency key returns the winner row", async () => {
    let calls = 0;
    const { d } = deps({ insertCert: async () => "duplicate", certByIdem: async () => (calls++ === 0 ? null : row()) });
    expect((await createCertificate(caller, allow, input, d)).status).toBe("pending");
    expect(d.send).not.toHaveBeenCalled();
  });
});

describe("finishIssue", () => {
  it("chain_pending leaves the row pending and rethrows", async () => {
    const { d, updates } = deps({}, { send: vi.fn(async () => { throw new ApiError(503, "chain_pending"); }) });
    await expect(finishIssue(row(), inst, d, PDF)).rejects.toMatchObject({ code: "chain_pending" });
    expect(updates.some(([, p]) => (p as { status?: string }).status === "failed")).toBe(false);
  });
  it("other errors mark the row failed and surface issue_failed (502)", async () => {
    const { d, updates } = deps({}, { pin: vi.fn(async () => { throw new Error("pinata 500"); }) });
    await expect(finishIssue(row(), inst, d, PDF)).rejects.toMatchObject({ status: 502, code: "issue_failed" });
    expect(updates.at(-1)).toEqual([ID, { status: "failed" }, ["pending"]]);
  });
  it("skips sending when the chain already has this certificate with the same hash", async () => {
    const { d } = deps({ confirmedTxHash: async () => "0xold" }, {}, { status: 1, cert: { ...notOnChain.cert, docHash: docHashOf(HASH) } });
    const r = await finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF);
    expect(d.send).not.toHaveBeenCalled();
    expect(r.status).toBe("unclaimed");
  });
  it("refuses when the chain holds a different hash for this certUid", async () => {
    const { d } = deps({}, {}, { status: 1, cert: { ...notOnChain.cert, docHash: docHashOf("cd".repeat(32)) } });
    await expect(finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF)).rejects.toMatchObject({ code: "issue_failed" });
  });
  it("recovers the tx hash from chain_txs when already on chain and the row has none", async () => {
    const { d, updates } = deps({ confirmedTxHash: async () => "0xprev" }, {}, { status: 1, cert: { ...notOnChain.cert, docHash: docHashOf(HASH) } });
    const r = await finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF);
    expect(d.send).not.toHaveBeenCalled();
    expect(r.tx_hash).toBe("0xprev");
    expect(updates.at(-1)).toEqual([ID, expect.objectContaining({ status: "unclaimed", tx_hash_issue: "0xprev" }), ["pending"]]);
  });
  it("never writes a null tx_hash_issue", async () => {
    const { d, updates } = deps({ confirmedTxHash: async () => null }, {}, { status: 1, cert: { ...notOnChain.cert, docHash: docHashOf(HASH) } });
    await finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF);
    expect(updates.at(-1)?.[1]).not.toHaveProperty("tx_hash_issue");
  });
  it("refuses a certificate revoked on chain (status 2)", async () => {
    const { d, updates } = deps({}, {}, { status: 2, cert: { ...notOnChain.cert, docHash: docHashOf(HASH) } });
    await expect(finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF)).rejects.toMatchObject({ status: 502, code: "issue_failed" });
    expect(updates.at(-1)).toEqual([ID, { status: "failed" }, ["pending"]]);
  });
  it("lost final claim: returns the current row and skips the issue audit", async () => {
    const audit = vi.fn(async () => {});
    const { d } = deps({ updateCert: async (_id, p) => !("issued_at" in p), certById: async () => row({ status: "verified", tx_hash_issue: "0xwin", ipfs_cid: "c" }), audit });
    const r = await finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF);
    expect(r).toEqual({ id: ID, cert_uid: certUidOf(ID), status: "verified", tx_hash: "0xwin", cid: "c" });
    expect(audit).not.toHaveBeenCalled();
  });
  it("chain_pending after a successful pin keeps ipfs_cid persisted", async () => {
    const { d, updates } = deps({}, { send: vi.fn(async () => { throw new ApiError(503, "chain_pending"); }) });
    await expect(finishIssue(row(), inst, d, PDF)).rejects.toMatchObject({ code: "chain_pending" });
    expect(updates[0]).toEqual([ID, { ipfs_cid: "bafycid" }]);
  });
  it("re-renders when the stored file is missing and refuses a hash mismatch", async () => {
    const { d } = deps({ download: async () => null }, { render: vi.fn(async () => new TextEncoder().encode("different")) });
    await expect(finishIssue(row(), inst, d)).rejects.toMatchObject({ code: "issue_failed" });
    expect(d.send).not.toHaveBeenCalled();
  });
});

describe("retryCertificate", () => {
  it("only failed rows, claimed atomically (status failed → pending)", async () => {
    const { d, updates } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => false, download: async () => PDF });
    await retryCertificate(caller, allow, ID, d);
    expect(updates[0]).toEqual([ID, { status: "pending", issued_at: expect.any(String) }, ["failed"]]);
  });
  it("409 not_retryable when another retry already claimed it", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => false, updateCert: async () => false });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 409, code: "not_retryable" });
  });
  it("409 chain_pending while a tx for this certificate is still pending", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => true });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
  });
  it("404 (not 403) for an issuer retrying another issuer certificate (non-admin)", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed", issued_by: "other" }) });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
  it("404 for the original issuer who lost can_issue", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed" }) });
    await expect(retryCertificate(caller, { ...allow, canIssue: async () => false }, ID, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
  it("an institution admin can retry another issuer certificate", async () => {
    const { d, updates } = deps({ certById: async () => row({ status: "failed", issued_by: "other" }), hasPendingTx: async () => false, download: async () => PDF });
    await retryCertificate(caller, { canIssue: async () => false, isInstAdmin: async () => true }, ID, d);
    expect(updates[0]).toEqual([ID, { status: "pending", issued_at: expect.any(String) }, ["failed"]]);
  });
  it("non-failed row is not_retryable before any claim", async () => {
    const { d, updates } = deps({ certById: async () => row({ status: "verified" }) });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 409, code: "not_retryable" });
    expect(updates).toHaveLength(0);
  });
  it("409 institution_not_ready on retry", async () => {
    const { d, updates } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => false, institution: async () => ({ ...inst, status: "suspended" }) });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ code: "institution_not_ready" });
    expect(updates).toHaveLength(0);
  });
  it("404 for an unknown id", async () => {
    const { d } = deps({ certById: async () => null });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
});

describe("issue notifications", () => {
  it("notifies after the final status write", async () => {
    const { d, sent } = deps({});
    await createCertificate(caller, allow, input, d);
    expect(sent).toEqual([["certIssued", ID]]);
  });
  it("no notification when issuing fails or another writer finished the row", async () => {
    const failed = deps({}, { pin: vi.fn(async () => { throw new Error("pinata down"); }) });
    await expect(createCertificate(caller, allow, input, failed.d)).rejects.toMatchObject({ code: "issue_failed" });
    expect(failed.sent).toEqual([]);
    const lost = deps({ updateCert: async (_id, p) => !("status" in p && p.status !== "failed" && p.issued_at), certById: async () => row({ status: "verified" }) });
    await createCertificate(caller, allow, input, lost.d);
    expect(lost.sent).toEqual([]);
  });
});

describe("custom background (D-073)", () => {
  const BASE = "http://127.0.0.1:54321";
  const custom = { background_url: `${BASE}/storage/v1/object/public/public-images/institutions/i1/backgrounds/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`, name_x: 0.5, name_y: 0.45, name_size: 36, name_color: "#16283f" };
  beforeEach(() => { vi.stubEnv("SUPABASE_URL", BASE); });
  afterEach(() => { vi.unstubAllEnvs(); });
  it("stores only the layout in metadata (no template, signer or logo) and renders with it", async () => {
    let inserted: Record<string, unknown> = {};
    const { d } = deps({ insertCert: async (r) => { inserted = r; return "ok"; }, institution: async () => ({ ...inst, logo_url: "https://x/logo.png" }) });
    await createCertificate(caller, allow, { ...input, custom, template: "award", signer_name: "ผอ." }, d);
    expect(inserted.metadata).toMatchObject({ recipient_name: "สมหญิง", custom });
    expect(inserted.metadata).not.toHaveProperty("template");
    expect(inserted.metadata).not.toHaveProperty("logo_url");
    expect(inserted.metadata).not.toHaveProperty("signer_name");
    expect(d.render).toHaveBeenCalledWith(expect.objectContaining({ custom }), ID);
  });
  it("400 for a background outside this institution's folder, before anything is stored", async () => {
    const insertCert = vi.fn(async () => "ok" as const);
    const { d } = deps({ insertCert });
    const other = { ...custom, background_url: custom.background_url.replace("/i1/", "/i2/") };
    await expect(createCertificate(caller, allow, { ...input, custom: other }, d)).rejects.toMatchObject({ status: 400, code: "invalid_input" });
    expect(insertCert).not.toHaveBeenCalled();
  });
  it("an uploaded file ignores the layout", async () => {
    let inserted: Record<string, unknown> = {};
    const { d } = deps({ insertCert: async (r) => { inserted = r; return "ok"; } });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    await createCertificate(caller, allow, { ...input, custom: { ...custom, background_url: "https://evil.test/x.png" } }, d, { bytes: png, ext: "png", mime: "image/png" });
    expect(inserted.metadata).not.toHaveProperty("custom");
  });
  it("schema bounds", () => {
    const ok = (c: unknown) => issueSchema.safeParse({ ...input, custom: c }).success;
    expect(ok(custom)).toBe(true);
    expect(ok({ ...custom, name_size: 100 })).toBe(false);
    expect(ok({ ...custom, name_x: 1 })).toBe(false);
    expect(ok({ ...custom, name_color: "red" })).toBe(false);
    expect(ok({ ...custom, extra: 1 })).toBe(false);
  });
});
