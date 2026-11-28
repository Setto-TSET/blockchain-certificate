import { describe, expect, it } from "vitest";
import { kindOf, listFiles, manageFile, purgeTrash, type CertFile, type FilesDb, type ItemFile } from "./files";

const staff = { id: "u-staff", email: undefined, role: "platform_admin" as const, otp: true, token: "t", authAt: 0 };
const ID = "00000000-0000-4000-8000-0000000000a1";
const now = new Date("2026-11-27T00:00:00Z");
const cert = (p: Partial<CertFile> = {}): CertFile => ({ id: ID, activity_name: "ค่ายวิทย์", mime_type: "application/pdf", status: "revoked", created_at: "2026-10-01T00:00:00Z", file_deleted_at: null, file_purged_at: null, ipfs_cid: "bafyX", owner: "ธนกร", institution: "วิทยาลัย", ...p });
const item = (p: Partial<ItemFile> = {}): ItemFile => ({ id: ID, title: "รูปผลงาน", mime_type: "image/png", size_bytes: 1000, created_at: "2026-10-02T00:00:00Z", deleted_at: null, file_url: "u1/a.png", owner: "พิมพ์", ...p });

function db(o: { certs?: CertFile[]; items?: ItemFile[]; unpinFails?: boolean } = {}) {
  const calls: unknown[][] = [];
  const d: FilesDb = {
    certFiles: async (trash) => (o.certs ?? []).filter((c) => Boolean(c.file_deleted_at) === trash),
    itemFiles: async (trash) => (o.items ?? []).filter((i) => Boolean(i.deleted_at) === trash),
    cert: async () => o.certs?.[0] ?? null,
    item: async () => o.items?.[0] ?? null,
    setCertTrash: async (...a) => { calls.push(["certTrash", ...a]); },
    setItemTrash: async (...a) => { calls.push(["itemTrash", ...a]); },
    signedUrl: async (p) => `https://signed/${p}`,
    expiredCerts: async () => (o.certs ?? []).filter((c) => c.file_deleted_at),
    expiredItems: async () => (o.items ?? []).filter((i) => i.deleted_at),
    unpin: async (cid) => { if (o.unpinFails) throw new Error("403"); calls.push(["unpin", cid]); },
    removeObject: async (p) => { calls.push(["remove", p]); },
    markCertPurged: async (id) => { calls.push(["purged", id]); },
    deleteItem: async (id) => { calls.push(["deleteItem", id]); },
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  return { d, calls };
}

describe("kindOf", () => {
  it("groups by type", () => {
    expect(kindOf("application/pdf")).toBe("pdf");
    expect(kindOf("image/jpeg")).toBe("image");
    expect(kindOf(null)).toBe("other");
  });
});

describe("listFiles", () => {
  it("merges both sources, filters by kind and search, marks live certificates as not deletable", async () => {
    const { d } = db({ certs: [cert({ status: "verified" })], items: [item()] });
    const all = await listFiles({ view: "active" }, d);
    expect(all.map((r) => r.source).sort()).toEqual(["ipfs", "storage"]);
    expect(all.find((r) => r.source === "ipfs")?.deletable).toBe(false);
    expect(await listFiles({ view: "active", kind: "image" }, d)).toHaveLength(1);
    expect(await listFiles({ view: "active", q: "วิทยาลัย" }, d)).toHaveLength(1);
    expect(await listFiles({ view: "active", source: "storage" }, d)).toHaveLength(1);
  });
  it("trash rows carry the purge date 30 days after deletion", async () => {
    const { d } = db({ items: [item({ deleted_at: "2026-11-01T00:00:00Z" })] });
    const [r] = await listFiles({ view: "trash" }, d);
    expect(r?.purge_at).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("manageFile", () => {
  it("refuses to trash the PDF of a live certificate", async () => {
    await expect(manageFile(staff, { source: "ipfs", id: ID, action: "delete" }, { db: db({ certs: [cert({ status: "verified" })] }).d, gateway: "g" })).rejects.toMatchObject({ code: "file_in_use" });
  });
  it("trashes and restores a revoked certificate's PDF and a portfolio file, with audit", async () => {
    const c = db({ certs: [cert()] });
    await manageFile(staff, { source: "ipfs", id: ID, action: "delete" }, { db: c.d, gateway: "g", now });
    expect(c.calls).toContainEqual(["certTrash", ID, now.toISOString(), "u-staff"]);
    const r = db({ items: [item({ deleted_at: "2026-11-20T00:00:00Z" })] });
    await manageFile(staff, { source: "storage", id: ID, action: "restore" }, { db: r.d, gateway: "g" });
    expect(r.calls).toEqual([["itemTrash", ID, null, null], ["audit", "file.restore"]]);
  });
  it("opens IPFS through the gateway and storage through a signed URL; purged files are gone", async () => {
    await expect(manageFile(staff, { source: "ipfs", id: ID, action: "open" }, { db: db({ certs: [cert()] }).d, gateway: "https://gw/ipfs/" })).resolves.toMatchObject({ url: "https://gw/ipfs/bafyX" });
    await expect(manageFile(staff, { source: "storage", id: ID, action: "open" }, { db: db({ items: [item()] }).d, gateway: "g" })).resolves.toMatchObject({ url: "https://signed/u1/a.png" });
    await expect(manageFile(staff, { source: "ipfs", id: ID, action: "restore" }, { db: db({ certs: [cert({ file_purged_at: "2026-11-01T00:00:00Z" })] }).d, gateway: "g" })).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("purgeTrash", () => {
  it("unpins expired certificate files, removes expired portfolio files, and keeps going after a failure", async () => {
    const ok = db({ certs: [cert({ file_deleted_at: "2026-10-01T00:00:00Z" })], items: [item({ deleted_at: "2026-10-01T00:00:00Z" })] });
    await expect(purgeTrash(ok.d, now)).resolves.toEqual({ purged: 2, failed: [] });
    expect(ok.calls).toEqual(expect.arrayContaining([["unpin", "bafyX"], ["purged", ID], ["remove", "u1/a.png"], ["deleteItem", ID]]));
    const bad = db({ certs: [cert({ file_deleted_at: "2026-10-01T00:00:00Z" })], items: [item({ deleted_at: "2026-10-01T00:00:00Z" })], unpinFails: true });
    await expect(purgeTrash(bad.d, now)).resolves.toEqual({ purged: 1, failed: [{ source: "ipfs", id: ID }] });
  });
});
