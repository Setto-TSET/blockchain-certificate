import { describe, expect, it } from "vitest";
import type { Authz } from "./auth";
import { imageMetaSchema, MAX_BACKGROUND, pathFromUrl, removeImage, uploadImage, type ImagesDb } from "./images";

const user = { id: "u1", email: "a@x.test", role: "learner" as const, otp: true, token: "t", authAt: 0 };
const INST = "00000000-0000-4000-8000-000000000001";
const authz = (ok: boolean): Authz => ({ canIssue: async () => ok, isInstAdmin: async () => ok });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PUB = "http://127.0.0.1:54321/storage/v1/object/public/public-images/";

function db(current: string | null = null) {
  const calls: unknown[][] = [];
  const d: ImagesDb = {
    currentUrl: async () => current,
    put: async (p) => { calls.push(["put", p]); return PUB + p; },
    remove: async (p) => { calls.push(["remove", p]); },
    setUrl: async (_m, _u, url) => { calls.push(["set", url]); },
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  return { d, calls };
}

describe("images", () => {
  it("stores an avatar under the user's folder and removes the replaced one", async () => {
    const { d, calls } = db(PUB + "avatars/u1/old.png");
    const r = await uploadImage(user, { kind: "avatar" }, { bytes: PNG, fileName: "me.png", declaredType: "image/png" }, { db: d, authz: authz(false), uuid: () => "new" });
    expect(r.url).toBe(PUB + "avatars/u1/new.png");
    expect(calls).toEqual([["put", "avatars/u1/new.png"], ["set", PUB + "avatars/u1/new.png"], ["remove", "avatars/u1/old.png"], ["audit", "image.avatar"]]);
  });
  it("only institution admins may change a logo", async () => {
    await expect(uploadImage(user, { kind: "institution_logo", institution_id: INST }, { bytes: PNG, fileName: "l.png", declaredType: "image/png" }, { db: db().d, authz: authz(false) })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("rejects PDFs, disguised files and files over 2 MB", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.4 x");
    await expect(uploadImage(user, { kind: "avatar" }, { bytes: pdf, fileName: "a.pdf", declaredType: "application/pdf" }, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "image_invalid" });
    await expect(uploadImage(user, { kind: "avatar" }, { bytes: PNG, fileName: "a.jpg", declaredType: "image/jpeg" }, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "image_invalid" });
    await expect(uploadImage(user, { kind: "avatar" }, { bytes: new Uint8Array(2 * 1024 * 1024 + 1), fileName: "a.png", declaredType: "image/png" }, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "image_too_large" });
  });
  it("removes the image and clears the URL", async () => {
    const { d, calls } = db(PUB + "avatars/u1/old.png");
    await removeImage(user, { kind: "avatar" }, { db: d, authz: authz(false) });
    expect(calls.slice(0, 2)).toEqual([["set", null], ["remove", "avatars/u1/old.png"]]);
    expect(JSON.stringify(calls[2])).toContain("image.remove"); // D-083: every deletion is recorded
  });
  it("only removes paths from our own bucket URLs", () => {
    expect(pathFromUrl("https://evil.example/x.png")).toBeNull();
    expect(pathFromUrl(PUB + "avatars/u1/a%20b.png")).toBe("avatars/u1/a b.png");
    expect(imageMetaSchema.safeParse({ kind: "institution_logo" }).success).toBe(false);
  });
});

describe("cert_background (D-073)", () => {
  const meta = { kind: "cert_background" as const, institution_id: INST };
  const file = { bytes: PNG, fileName: "bg.png", declaredType: "image/png" };
  it("issuers may upload; stored under backgrounds/, never replaces or removes anything", async () => {
    const { d, calls } = db("http://x/old.png");
    const r = await uploadImage(user, meta, file, { db: d, authz: { canIssue: async () => true, isInstAdmin: async () => false }, uuid: () => "u" });
    expect(r.url).toBe(`${PUB}institutions/${INST}/backgrounds/u.png`);
    expect(calls).toEqual([["put", `institutions/${INST}/backgrounds/u.png`], ["audit", "image.cert_background"]]);
  });
  it("institution admins may upload too", async () => {
    const r = await uploadImage(user, meta, file, { db: db().d, authz: { canIssue: async () => false, isInstAdmin: async () => true }, uuid: () => "u" });
    expect(r.url).toContain("/backgrounds/u.png");
  });
  it("403 for someone who can neither issue nor administer the institution", async () => {
    await expect(uploadImage(user, meta, file, { db: db().d, authz: authz(false) })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("413 background_too_large above 1 MB", async () => {
    const big = new Uint8Array(MAX_BACKGROUND + 1); big.set(PNG);
    await expect(uploadImage(user, meta, { ...file, bytes: big }, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ status: 413, code: "background_too_large" });
  });
  it("cannot be removed (issued certificates re-render from it)", async () => {
    await expect(removeImage(user, meta, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "invalid_input" });
  });
  it("schema needs the institution", () => {
    expect(imageMetaSchema.safeParse({ kind: "cert_background" }).success).toBe(false);
    expect(imageMetaSchema.safeParse(meta).success).toBe(true);
  });
});
