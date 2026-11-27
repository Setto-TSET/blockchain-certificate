import { describe, expect, it } from "vitest";
import { reviewFiles, reviewSchema, type ReviewDb } from "./review";

const staff = { id: "u-staff", email: "s@x.test", role: "platform_admin" as const, otp: true, token: "t", authAt: 0 };
const ID = "00000000-0000-4000-8000-0000000000f1";
const row = { id: ID, student_id: "u-learner", title: "ผลงาน", mime_type: "image/png", size_bytes: 10, created_at: "2026-11-28T00:00:00Z", file_url: "u-learner/a.png", review_status: "pending", deleted_at: null as string | null };
function db(over: Partial<ReviewDb> = {}) {
  const calls: unknown[][] = [];
  const d: ReviewDb = {
    pending: async () => [{ ...row, owner_name: "ธนกร ใจดี", owner_avatar: null }],
    item: async () => row,
    setReview: async (...a) => { calls.push(["review", ...a]); return true; },
    nameOf: async () => "ปกรณ์ ศรีสุข",
    signUrl: async (p) => `https://signed/${p}`,
    audit: async (e) => { calls.push(["audit", e.action]); },
    ...over,
  };
  return { d, calls };
}
const now = new Date("2026-11-28T03:00:00Z");

describe("reviewFiles (D-046)", () => {
  it("lists the pending queue with preview URLs and owner names", async () => {
    const r = await reviewFiles(staff, { action: "list" }, { db: db().d });
    expect(r).toEqual({ items: [expect.objectContaining({ id: ID, owner_name: "ธนกร ใจดี", url: "https://signed/u-learner/a.png", size_bytes: 10 })] });
  });
  it("verifies with the staff name as the label", async () => {
    const x = db();
    await reviewFiles(staff, reviewSchema.parse({ action: "decide", id: ID, approve: true }), { db: x.d, now });
    expect(x.calls).toEqual([
      ["review", ID, { review_status: "verified", reviewed_at: now.toISOString(), reviewed_by: "u-staff", reviewed_by_label: "เจ้าหน้าที่ระบบ · ปกรณ์ ศรีสุข", review_note: null }],
      ["audit", "file.verify"],
    ]);
  });
  it("rejection needs a note; own files, missing files and races are refused", async () => {
    await expect(reviewFiles(staff, reviewSchema.parse({ action: "decide", id: ID, approve: false }), { db: db().d })).rejects.toMatchObject({ code: "reject_reason_required" });
    await expect(reviewFiles({ ...staff, id: "u-learner" }, reviewSchema.parse({ action: "decide", id: ID, approve: true }), { db: db().d })).rejects.toMatchObject({ code: "review_own_file" });
    await expect(reviewFiles(staff, reviewSchema.parse({ action: "decide", id: ID, approve: true }), { db: db({ item: async () => ({ ...row, deleted_at: "x" }) }).d })).rejects.toMatchObject({ code: "not_found" });
    await expect(reviewFiles(staff, reviewSchema.parse({ action: "decide", id: ID, approve: true }), { db: db({ setReview: async () => false }).d })).rejects.toMatchObject({ code: "already_reviewed" });
  });
});
