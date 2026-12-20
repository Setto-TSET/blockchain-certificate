import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Authz } from "./auth";
import { fetchSignature, removeSignature, signatureMetaSchema, uploadSignature, type SignatureDb } from "./signature";

const user = { id: "u1", email: "a@x.test", role: "educator" as const, otp: true, token: "t", authAt: 0 };
const INST = "00000000-0000-4000-8000-000000000071";
const NEW = "11111111-1111-4111-8111-111111111111";
const OLD = `${INST}/22222222-2222-4222-8222-222222222222.png`;
const meta = { kind: "institution_signature" as const, institution_id: INST };
const authz = (ok: boolean): Authz => ({ canIssue: async () => true, isInstAdmin: async () => ok });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const file = (bytes = PNG, fileName = "s.png", declaredType = "image/png") => ({ bytes, fileName, declaredType });

function db(cur: { signer_name: string | null; signature_path: string | null } | null = { signer_name: "ดร.สมศักดิ์", signature_path: null }, failSet = false) {
  const calls: unknown[][] = [];
  const d: SignatureDb = {
    current: async () => cur,
    put: async (p) => { calls.push(["put", p]); },
    remove: async (p) => { calls.push(["remove", p]); },
    setPath: async (_i, p) => { calls.push(["set", p]); if (failSet) throw new Error("db down"); },
    audit: async (e) => { calls.push(["audit", e.action]); },
  };
  return { d, calls };
}

describe("uploadSignature", () => {
  it("stores <inst>/<uuid>.png, then removes the replaced file", async () => {
    const { d, calls } = db({ signer_name: "ดร.สมศักดิ์", signature_path: OLD });
    const r = await uploadSignature(user, meta, file(), { db: d, authz: authz(true), uuid: () => NEW });
    expect(r.signature_path).toBe(`${INST}/${NEW}.png`);
    expect(calls).toEqual([["put", `${INST}/${NEW}.png`], ["set", `${INST}/${NEW}.png`], ["remove", OLD], ["audit", "institution.signature"]]);
  });
  it("only institution admins, nothing written otherwise", async () => {
    const { d, calls } = db();
    await expect(uploadSignature(user, meta, file(), { db: d, authz: authz(false) })).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(calls).toEqual([]);
  });
  it("PNG only, ≤ 512 KB", async () => {
    await expect(uploadSignature(user, meta, file(JPG, "s.jpg", "image/jpeg"), { db: db().d, authz: authz(true) })).rejects.toMatchObject({ status: 422, code: "image_invalid" });
    await expect(uploadSignature(user, meta, file(PNG, "s.jpg", "image/jpeg"), { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "image_invalid" });
    const big = new Uint8Array(512 * 1024 + 1); big.set(PNG);
    await expect(uploadSignature(user, meta, file(big), { db: db().d, authz: authz(true) })).rejects.toMatchObject({ status: 413, code: "image_too_large" });
  });
  it("needs a saved default signer, and an existing institution", async () => {
    const none = db({ signer_name: null, signature_path: null });
    await expect(uploadSignature(user, meta, file(), { db: none.d, authz: authz(true) })).rejects.toMatchObject({ status: 409, code: "signer_required" });
    expect(none.calls).toEqual([]);
    await expect(uploadSignature(user, meta, file(), { db: db(null).d, authz: authz(true) })).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
  it("rolls the new file back when the path cannot be saved, keeping the old one", async () => {
    const { d, calls } = db({ signer_name: "x", signature_path: OLD }, true);
    await expect(uploadSignature(user, meta, file(), { db: d, authz: authz(true), uuid: () => NEW })).rejects.toThrow("db down");
    expect(calls).toEqual([["put", `${INST}/${NEW}.png`], ["set", `${INST}/${NEW}.png`], ["remove", `${INST}/${NEW}.png`]]);
  });
});

describe("removeSignature", () => {
  it("clears the path and removes the file (admin only)", async () => {
    const { d, calls } = db({ signer_name: "x", signature_path: OLD });
    await expect(removeSignature(user, meta, { db: d, authz: authz(false) })).rejects.toMatchObject({ code: "forbidden" });
    expect(await removeSignature(user, meta, { db: d, authz: authz(true) })).toEqual({ signature_path: null });
    expect(calls).toEqual([["set", null], ["remove", OLD], ["audit", "institution.signature"]]);
  });
  it("schema needs the institution id and nothing else", () => {
    expect(signatureMetaSchema.safeParse({ kind: "institution_signature" }).success).toBe(false);
    expect(signatureMetaSchema.safeParse({ ...meta, path: "x" }).success).toBe(false);
  });
});

describe("fetchSignature", () => {
  const client = (bytes: Uint8Array | null, calls: string[] = []) => ({
    storage: { from: (b: string) => ({ download: async (p: string) => { calls.push(`${b}:${p}`); return bytes ? { data: new Blob([new Uint8Array(bytes)]), error: null } : { data: null, error: new Error("x") }; } }) },
  }) as unknown as SupabaseClient;
  it("downloads our own path shape from the private bucket, PNG only", async () => {
    const calls: string[] = [];
    expect(await fetchSignature(OLD, client(PNG, calls))).toEqual(PNG);
    expect(calls).toEqual([`signatures:${OLD}`]);
    expect(await fetchSignature(OLD, client(JPG))).toBeNull();
    expect(await fetchSignature(OLD, client(null))).toBeNull();
  });
  it("never asks storage for another path", async () => {
    const calls: string[] = [];
    expect(await fetchSignature("../public-images/x.png", client(PNG, calls))).toBeNull();
    expect(await fetchSignature("https://evil.example/s.png", client(PNG, calls))).toBeNull();
    expect(calls).toEqual([]);
  });
});
