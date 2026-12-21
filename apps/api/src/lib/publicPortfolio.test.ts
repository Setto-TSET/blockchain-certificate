import { describe, expect, it, vi } from "vitest";
import { loadPublicPortfolio, type PublicPortfolioDeps, type PublicProfileRow } from "./publicPortfolio";

const profile = (over: Partial<PublicProfileRow> = {}): PublicProfileRow => ({
  id: "u1", role: "learner", first_name: "ธนกร", last_name: "ศรีวัฒน์", bio: "ชอบเขียนโปรแกรม", skills: ["TypeScript"],
  university: "มหาวิทยาลัยตัวอย่าง", education_level: "higher", position: null, visibility: "link_only", is_active: true, deleted_at: null,
  ...over,
});

function deps(over: Partial<PublicPortfolioDeps> = {}) {
  const d: PublicPortfolioDeps = {
    profileBySlug: vi.fn(async () => profile()),
    certificates: vi.fn(async () => [
      { id: "c1", activity_name: "ค่ายอบรม", institution_name: "มหาวิทยาลัยตัวอย่าง", issued_at: "2026-10-01T00:00:00Z", expires_at: null },
    ]),
    sharedItems: vi.fn(async () => [
      { id: "i1", title: "รายงาน", mime_type: "application/pdf", size_bytes: 1234, created_at: "2026-10-02T00:00:00Z", file_url: "u1/f1.pdf" },
    ]),
    signUrl: vi.fn(async (path: string) => `https://storage.example/signed/${path}`),
    ...over,
  };
  return d;
}

describe("loadPublicPortfolio", () => {
  it("returns the allow-listed profile, its certificates and shared items with signed URLs", async () => {
    const d = deps();
    const r = await loadPublicPortfolio("abc123xyz0", d);
    expect(r).toEqual({
      profile: {
        first_name: "ธนกร", last_name: "ศรีวัฒน์", role: "learner", bio: "ชอบเขียนโปรแกรม", skills: ["TypeScript"],
        university: "มหาวิทยาลัยตัวอย่าง", education_level: "higher", position: null, avatar_url: null, address: null, phone: null, email: null, verified: false, verified_by_label: null,
      },
      certificates: [{ id: "c1", activity_name: "ค่ายอบรม", institution_name: "มหาวิทยาลัยตัวอย่าง", issued_at: "2026-10-01T00:00:00Z", expires_at: null }],
      items: [{ id: "i1", title: "รายงาน", mime_type: "application/pdf", size_bytes: 1234, created_at: "2026-10-02T00:00:00Z", url: "https://storage.example/signed/u1/f1.pdf" }],
    });
    expect(d.certificates).toHaveBeenCalledWith("u1");
    expect(d.sharedItems).toHaveBeenCalledWith("u1");
    expect(d.signUrl).toHaveBeenCalledWith("u1/f1.pdf", 600);
  });

  it("privacy (book fig 26): address/phone only on opt-in; name and education can be hidden", async () => {
    const withContact = { address: "ตาก", phone: "0812345678", email: "thanakorn@example.test" };
    const dflt = await loadPublicPortfolio("abc123xyz0", deps({ profileBySlug: vi.fn(async () => profile(withContact)) }));
    expect(dflt.profile).toMatchObject({ first_name: "ธนกร", address: null, phone: null, email: null, university: "มหาวิทยาลัยตัวอย่าง" });
    const custom = await loadPublicPortfolio("abc123xyz0", deps({
      profileBySlug: vi.fn(async () => profile({ ...withContact, privacy: { name: false, address: true, phone: true, email: true, education: false } })),
    }));
    expect(custom.profile).toMatchObject({ first_name: null, last_name: null, address: "ตาก", phone: "0812345678", email: "thanakorn@example.test", university: null, education_level: null });
  });
  it("never leaks the profile id, storage path or visibility", async () => {
    const r = await loadPublicPortfolio("abc123xyz0", deps());
    const text = JSON.stringify(r);
    expect(text).not.toContain("\"id\":\"u1\"");
    expect(text).not.toContain("visibility");
    expect(text).not.toContain("file_url");
  });

  it("public and link_only both open", async () => {
    await expect(loadPublicPortfolio("abc123xyz0", deps({ profileBySlug: vi.fn(async () => profile({ visibility: "public" })) }))).resolves.toBeTruthy();
  });

  it.each([
    ["private", profile({ visibility: "private" })],
    ["deleted", profile({ deleted_at: "2026-10-01T00:00:00Z" })],
    ["suspended", profile({ is_active: false })],
    ["unknown slug", null],
  ])("%s → 404 not_found without reading anything else", async (_label, row) => {
    const d = deps({ profileBySlug: vi.fn(async () => row) });
    await expect(loadPublicPortfolio("abc123xyz0", d)).rejects.toMatchObject({ status: 404, code: "not_found" });
    expect(d.certificates).not.toHaveBeenCalled();
    expect(d.sharedItems).not.toHaveBeenCalled();
  });

  it("refuses a slug that is not in the generated format before touching the DB", async () => {
    const d = deps();
    for (const slug of ["admin", "ABC123XYZ0", "abc123xyz", "abc123xyz0!", ""]) {
      await expect(loadPublicPortfolio(slug, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
    }
    expect(d.profileBySlug).not.toHaveBeenCalled();
  });

  it("drops an item whose file can no longer be signed instead of failing the page", async () => {
    const d = deps({ signUrl: vi.fn(async () => null) });
    expect((await loadPublicPortfolio("abc123xyz0", d)).items).toEqual([]);
  });
});
