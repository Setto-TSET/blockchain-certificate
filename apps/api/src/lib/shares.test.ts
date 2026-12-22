import { describe, expect, it } from "vitest";
import { manageShare, newToken, openShare, shareSchema, type ShareItem, type ShareRow, type SharesDb } from "./shares";

const owner = { id: "u1", email: "a@x.test", role: "learner" as const, otp: false, token: "t", authAt: 0 };
const ITEM = "00000000-0000-4000-8000-0000000000b1";
const LINK = "00000000-0000-4000-8000-0000000000b2";
const TOKEN = "A".repeat(22);
const now = new Date("2026-11-27T00:00:00Z");
const item = (p: Partial<ShareItem> = {}): ShareItem => ({ id: ITEM, student_id: "u1", title: "รูปผลงาน", mime_type: "image/png", size_bytes: 10, created_at: "2026-11-01T00:00:00Z", file_url: "u1/a.png", deleted_at: null, ...p });
const row = (p: Partial<ShareRow> = {}): ShareRow => ({ id: LINK, token: TOKEN, item_id: ITEM, owner_id: "u1", expires_at: null, revoked_at: null, view_count: 0, ...p });

function db(o: { item?: ShareItem | null; row?: ShareRow | null } = {}) {
  const calls: unknown[][] = [];
  const d: SharesDb = {
    item: async () => (o.item === undefined ? item() : o.item),
    items: async (ids) => ids.map((id) => item({ id })),
    certs: async (ids) => ids.map((id) => ({ id, student_id: "u1", activity_name: "ค่าย", institution_name: "ม.ทดสอบ", status: id.endsWith("9") ? "pending" : "verified", file_url: `i1/${id}.pdf`, file_deleted_at: null, mime_type: "application/pdf",
      cert_uid: "0xuid", ipfs_cid: "bafy", tx_hash_issue: "0xtx", tx_hash_revoke: null, contract_address: "0xC", issuer_wallet: "0xW" })),
    insert: async (r) => { calls.push(["insert", r]); return { ...r, id: LINK, view_count: 0, revoked_at: null }; },
    byId: async () => (o.row === undefined ? row() : o.row),
    byToken: async () => (o.row === undefined ? row() : o.row),
    revoke: async (...a) => { calls.push(["revoke", ...a]); },
    listFor: async () => [{ ...row(), created_at: "2026-11-20T00:00:00Z", last_viewed_at: null }],
    listForCert: async () => [{ ...row({ item_id: null }), created_at: "2026-11-20T00:00:00Z", last_viewed_at: null }],
    countView: async (...a) => { calls.push(["view", ...a]); },
    ownerName: async () => "ธนกร",
    signUrl: async (p) => `https://signed/${p}`,
    signCertUrl: async (p) => `https://signed-cert/${p}`,
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  return { d, calls };
}

describe("newToken", () => {
  it("is 22 base62 characters and different each time", () => {
    const a = newToken(), b = newToken();
    expect(a).toMatch(/^[A-Za-z0-9]{22}$/);
    expect(a).not.toBe(b);
  });
});

describe("manageShare", () => {
  it("creates a link with expiry for the owner's own file", async () => {
    const { d, calls } = db();
    const r = await manageShare(owner, shareSchema.parse({ action: "create", item_id: ITEM, expires_in_days: 7 }), { db: d, appUrl: "https://app/", now, token: () => TOKEN });
    expect(r).toEqual({ id: LINK, token: TOKEN, url: `https://app/s/${TOKEN}`, expires_at: "2026-12-04T00:00:00.000Z" });
    expect(calls).toContainEqual(["audit", "share.create"]);
  });
  it("refuses other people's files and trashed files", async () => {
    await expect(manageShare(owner, { action: "create", item_id: ITEM, expires_in_days: null }, { db: db({ item: item({ student_id: "u2" }) }).d, appUrl: "a" })).rejects.toMatchObject({ code: "not_found" });
    await expect(manageShare(owner, { action: "create", item_id: ITEM, expires_in_days: null }, { db: db({ item: item({ deleted_at: "2026-11-02T00:00:00Z" }) }).d, appUrl: "a" })).rejects.toMatchObject({ code: "not_found" });
  });
  it("only the owner revokes, once", async () => {
    await expect(manageShare({ ...owner, id: "u2" }, { action: "revoke", id: LINK }, { db: db().d, appUrl: "a" })).rejects.toMatchObject({ code: "not_found" });
    const { d, calls } = db({ row: row({ revoked_at: "2026-11-20T00:00:00Z" }) });
    await manageShare(owner, { action: "revoke", id: LINK }, { db: d, appUrl: "a" });
    expect(calls).toEqual([]);
  });
  it("only offers 7, 30 days or no expiry", () => {
    expect(shareSchema.safeParse({ action: "create", item_id: ITEM, expires_in_days: 365 }).success).toBe(false);
  });
});

describe("list", () => {
  it("lists only the caller's links with full URLs", async () => {
    const r = await manageShare(owner, { action: "list", item_id: ITEM }, { db: db().d, appUrl: "https://app" })
    expect(r).toMatchObject({ links: [{ id: LINK, url: `https://app/s/${TOKEN}`, view_count: 0 }] })
  })
})

describe("openShare", () => {
  it("returns a short-lived file URL and counts the view", async () => {
    const { d, calls } = db();
    await expect(openShare({ token: TOKEN }, { db: d, now })).resolves.toMatchObject({ title: "รูปผลงาน", owner_name: "ธนกร", url: "https://signed/u1/a.png" });
    expect(calls).toContainEqual(["view", LINK, now.toISOString(), 0]);
  });
  it("expired, revoked, missing and trashed all look the same", async () => {
    for (const o of [{ row: row({ expires_at: "2026-11-01T00:00:00Z" }) }, { row: row({ revoked_at: "2026-11-01T00:00:00Z" }) }, { row: null }, { item: item({ deleted_at: "2026-11-01T00:00:00Z" }) }]) {
      await expect(openShare({ token: TOKEN }, { db: db(o).d, now })).rejects.toMatchObject({ code: "share_unavailable" });
    }
  });
});

describe("bundles (book figs 31–32)", () => {
  const CERT = "00000000-0000-4000-8000-0000000000c1";
  it("creates one link for the owner's files and certificates", async () => {
    const { d, calls } = db();
    const r = await manageShare(owner, shareSchema.parse({ action: "create_bundle", item_ids: [ITEM], cert_ids: [CERT], expires_in_days: null }), { db: d, appUrl: "https://app", now, token: () => TOKEN });
    expect(r.url).toBe(`https://app/s/${TOKEN}`);
    expect(calls[0]).toEqual(["insert", { token: TOKEN, item_id: null, owner_id: "u1", expires_at: null, item_ids: [ITEM], cert_ids: [CERT] }]);
  });
  it("refuses an empty bundle, someone else's file and a certificate still pending", async () => {
    expect(shareSchema.safeParse({ action: "create_bundle", item_ids: [], cert_ids: [], expires_in_days: null }).success).toBe(false);
    const other = db();
    other.d.items = async (ids) => ids.map((id) => item({ id, student_id: "u2" }));
    await expect(manageShare(owner, shareSchema.parse({ action: "create_bundle", item_ids: [ITEM], cert_ids: [], expires_in_days: 7 }), { db: other.d, appUrl: "x", now }))
      .rejects.toMatchObject({ code: "not_found" });
    await expect(manageShare(owner, shareSchema.parse({ action: "create_bundle", item_ids: [], cert_ids: ["00000000-0000-4000-8000-0000000000c9"], expires_in_days: 7 }), { db: db().d, appUrl: "x", now }))
      .rejects.toMatchObject({ code: "not_found" });
  });
  it("opens as a preview with signed file URLs and certificate ids", async () => {
    const { d } = db({ row: row({ item_id: null, item_ids: [ITEM], cert_ids: [CERT] }) });
    const r = await openShare({ token: TOKEN }, { db: d, now });
    expect(r).toMatchObject({ kind: "bundle", owner_name: "ธนกร", files: [{ id: ITEM, url: "https://signed/u1/a.png" }], certificates: [{ id: CERT, status: "verified", url: `https://signed-cert/i1/${CERT}.pdf` }] });
  });
  it("D-081: the link shows the codes; a trashed certificate file has no download and no CID", async () => {
    const { d } = db({ row: row({ item_id: null, item_ids: [], cert_ids: [CERT] }) });
    await expect(openShare({ token: TOKEN }, { db: d, now })).resolves.toMatchObject({ certificates: [{ codes: { cert_uid: "0xuid", ipfs_cid: "bafy", tx_hash_issue: "0xtx", contract_address: "0xC", issuer_wallet: "0xW" } }] });
    const certs = d.certs;
    d.certs = async (ids) => (await certs(ids)).map((c) => ({ ...c, file_deleted_at: "2026-11-01T00:00:00Z" }));
    await expect(openShare({ token: TOKEN }, { db: d, now })).resolves.toMatchObject({ certificates: [{ id: CERT, url: null, codes: { ipfs_cid: null } }] });
  });
  it("lists the caller's links for one certificate", async () => {
    const r = await manageShare(owner, shareSchema.parse({ action: "list_cert", cert_id: CERT }), { db: db().d, appUrl: "https://app" });
    expect(r).toMatchObject({ links: [{ id: LINK, url: `https://app/s/${TOKEN}` }] });
  });
});
