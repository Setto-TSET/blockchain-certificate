import { describe, expect, it, vi } from "vitest";
import type { Caller } from "./auth";
import { uploadPortfolioFile, type UploadDeps } from "./upload";

const me: Caller = { id: "u1", email: "a@x.th", role: "learner", otp: false, token: "t", authAt: null };
const pdf = new TextEncoder().encode("%PDF-1.7\nhello");

function deps(over: Partial<UploadDeps> = {}) {
  const d: UploadDeps = {
    usedBytes: vi.fn(async () => 0),
    quotaBytes: vi.fn(async () => 50 * 1024 * 1024),
    put: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    insertItem: vi.fn(async () => "item1"),
    audit: vi.fn(async () => undefined),
    uuid: () => "f1",
    ...over,
  };
  return d;
}
const input = { bytes: pdf, fileName: "งานของฉัน.pdf", declaredType: "application/pdf", title: "งานของฉัน" };

describe("uploadPortfolioFile", () => {
  it("stores under <uid>/<uuid>.<ext> and records hash and size", async () => {
    const d = deps();
    expect(await uploadPortfolioFile(me, input, d)).toEqual({ id: "item1", path: "u1/f1.pdf" });
    expect(d.put).toHaveBeenCalledWith("u1/f1.pdf", pdf, "application/pdf");
    expect(d.insertItem).toHaveBeenCalledWith(expect.objectContaining({ student_id: "u1", file_url: "u1/f1.pdf", size_bytes: pdf.length, doc_hash: expect.stringMatching(/^[0-9a-f]{64}$/) }));
  });
  it("rejected file: 422 per reason, audit with first 16 bytes only, nothing stored", async () => {
    const d = deps();
    const exe = new TextEncoder().encode("MZ-this-is-not-a-pdf-at-all");
    await expect(uploadPortfolioFile(me, { ...input, bytes: exe }, d)).rejects.toMatchObject({ status: 422, code: "file_magic_mismatch" });
    expect(d.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "upload_rejected", meta: { reason: "magic_mismatch", head: Buffer.from(exe.subarray(0, 16)).toString("hex") } }));
    expect(d.put).not.toHaveBeenCalled();
    expect(d.insertItem).not.toHaveBeenCalled();
  });
  it("over quota → 409 before writing", async () => {
    const d = deps({ usedBytes: vi.fn(async () => 50 * 1024 * 1024 - 5) });
    await expect(uploadPortfolioFile(me, input, d)).rejects.toMatchObject({ status: 409, code: "quota_exceeded" });
    expect(d.put).not.toHaveBeenCalled();
  });
  it("DB insert fails → the stored object is removed", async () => {
    const d = deps({ insertItem: vi.fn(async () => { throw new Error("db down"); }) });
    await expect(uploadPortfolioFile(me, input, d)).rejects.toThrow("db down");
    expect(d.remove).toHaveBeenCalledWith("u1/f1.pdf");
  });
});
