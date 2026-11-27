import { describe, expect, it, vi } from "vitest";
import { anchorItem, type AnchorDb, type AnchorItem } from "./anchor";
import { sha256Hex } from "./crypto";
import type { IssueDeps } from "./issue";
import type { Registry, Verdict } from "./registry";
import type { CertRow, InstRow } from "./store";
import { fakeStore } from "./testing";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const HASH = sha256Hex(PNG);
const SYS = "0x" + "a".repeat(40);
const staff = { id: "u-staff", email: "s@x.test", role: "platform_admin" as const, otp: true, token: "t", authAt: 0 };
const ITEM = "44444444-4444-4444-8444-444444444444";
const CERT = "55555555-5555-4555-8555-555555555555";
const item = (p: Partial<AnchorItem> = {}): AnchorItem => ({ id: ITEM, student_id: "u-learner", title: "เกียรติบัตรค่ายภาษา", file_url: "u-learner/a.png", mime_type: "image/png", doc_hash: HASH, review_status: "verified", certificate_id: null, deleted_at: null, ...p });
const platform: InstRow = { id: "p1", name: "CertChain", status: "approved", wallet_address: SYS, logo_url: null };
const notOnChain: Verdict = { status: 0, cert: { docHash: "0x", studentIdHash: "0x", issuer: "0x", issuedAt: 0n, revoked: false, revokedAt: 0n } };

function setup(o: { item?: AnchorItem; bytes?: Uint8Array | null; byHash?: { id: string; status: string } | null; approved?: boolean; prior?: CertRow | null; platformRow?: boolean } = {}) {
  const calls: unknown[][] = [];
  const db: AnchorDb = {
    item: async () => o.item ?? item(),
    owner: async () => ({ name: "ธนกร ใจดี", email: "t@x.th" }),
    download: async () => (o.bytes === undefined ? PNG : o.bytes),
    certByHash: async () => o.byHash ?? null,
    platform: async () => (o.platformRow === false ? null : { id: "p1", wallet_address: SYS, status: "approved" }),
    createPlatform: async (...a) => { calls.push(["createPlatform", ...a]); return { id: "p1", wallet_address: SYS, status: "approved" }; },
    linkCertificate: async (...a) => { calls.push(["link", ...a]); },
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  const issuePlan = vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xtx", wait: async () => null }) }));
  const reg = { verify: async () => notOnChain, isApprovedIssuer: async () => o.approved ?? true, issuePlan, issuerPlan: vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xap", wait: async () => null }) })) } as unknown as Registry;
  let inserted: Record<string, unknown> | null = null;
  const issue: IssueDeps = {
    store: fakeStore({
      certByIdem: async () => o.prior ?? null, insertCert: async (r) => { inserted = r as unknown as Record<string, unknown>; return "ok"; },
      institution: async () => platform, studentIdByEmail: async () => "u-learner", updateCert: async () => true, upload: async () => {}, audit: async () => {},
    }),
    reg, send: vi.fn(async (kind: string) => ({ txHash: kind === "approve_issuer" ? "0xap" : "0xtx", gasUsed: 1n })), pin: vi.fn(async () => "bafyfile"),
    render: vi.fn(async () => new Uint8Array()), notify: { certIssued: vi.fn(async () => {}) } as unknown as IssueDeps['notify'], newId: () => CERT, now: () => new Date("2026-11-28T00:00:00Z"),
  };
  return { db, issue, calls, inserted: () => inserted, d: { db, issue, systemAddress: SYS, now: new Date("2026-11-28T00:00:00Z") } };
}

describe("anchorItem (D-047)", () => {
  it("pins the exact uploaded bytes, records their SHA-256 on chain under the platform issuer and links the item", async () => {
    const s = setup();
    const r = await anchorItem(staff, ITEM, s.d);
    expect(r).toMatchObject({ certificate_id: CERT, status: "verified", tx_hash: "0xtx", cid: "bafyfile", doc_hash: HASH, reused: false });
    expect(s.issue.render).not.toHaveBeenCalled();
    expect(s.issue.pin).toHaveBeenCalledWith(PNG, `${CERT}.png`);
    expect(s.inserted()).toMatchObject({ institution_id: "p1", doc_hash: HASH, idempotency_key: ITEM, activity_name: "เกียรติบัตรค่ายภาษา", student_email: "t@x.th", mime_type: "image/png" });
    expect(s.calls).toContainEqual(["link", ITEM, CERT]);
  });
  it("approves the platform issuer on chain once, creating its institution row if needed", async () => {
    const s = setup({ approved: false, platformRow: false });
    await anchorItem(staff, ITEM, s.d);
    expect(s.calls[0]).toEqual(["createPlatform", "u-staff", SYS, "2026-11-28T00:00:00.000Z"]);
    expect(s.issue.send).toHaveBeenNthCalledWith(1, "approve_issuer", "p1", expect.anything());
  });
  it("reuses a certificate that already anchors the same bytes instead of sending a second tx", async () => {
    const s = setup({ byHash: { id: "c-old", status: "verified" } });
    expect(await anchorItem(staff, ITEM, s.d)).toMatchObject({ certificate_id: "c-old", reused: true });
    expect(s.issue.send).not.toHaveBeenCalled();
  });
  it("refuses unverified, changed or unsupported files", async () => {
    await expect(anchorItem(staff, ITEM, setup({ item: item({ review_status: "pending" }) }).d)).rejects.toMatchObject({ code: "not_verified" });
    await expect(anchorItem(staff, ITEM, setup({ bytes: new Uint8Array([9]) }).d)).rejects.toMatchObject({ code: "file_changed" });
    await expect(anchorItem(staff, ITEM, setup({ item: item({ mime_type: "image/webp" }) }).d)).rejects.toMatchObject({ code: "not_anchorable" });
  });
  it("retries a failed send through the same row (no double issue)", async () => {
    const prior = { id: CERT, cert_uid: "0xu", institution_id: "p1", issued_by: "u-other", student_id: "u-learner", student_email: "t@x.th", activity_name: "x", description: null, doc_hash: HASH, ipfs_cid: null, file_url: `p1/${CERT}.png`, status: "failed", tx_hash_issue: null, tx_hash_revoke: null, revoke_reason: null, expires_at: null, idempotency_key: ITEM, metadata: {}, created_at: "x" } as unknown as CertRow;
    const s = setup({ prior });
    const r = await anchorItem(staff, ITEM, s.d);
    expect(r.status).toBe("verified");
    expect(s.inserted()).toBeNull();
  });
});
