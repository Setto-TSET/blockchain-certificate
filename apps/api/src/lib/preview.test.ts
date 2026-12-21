import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Authz } from "./auth";
import { previewCertificate, previewSchema } from "./preview";

const inst = { id: "11111111-1111-4111-8111-111111111111", name: "มหาวิทยาลัยตัวอย่าง", status: "approved" as const, wallet_address: null, logo_url: null };
const authz = (ok: boolean, admin = false): Authz => ({ canIssue: vi.fn(async () => ok), isInstAdmin: vi.fn(async () => admin) });

describe("previewCertificate (D-050)", () => {
  it("renders a watermarked sample with the institution name and placeholders", async () => {
    const render = vi.fn(async () => new Uint8Array([1]));
    await previewCertificate(authz(true), { institution_id: inst.id, template: "modern", signer_name: "ผอ." }, { store: { institution: async () => inst }, render, now: () => new Date("2026-11-28T03:00:00Z") });
    expect(render).toHaveBeenCalledWith(
      expect.objectContaining({ institution_name: "มหาวิทยาลัยตัวอย่าง", recipient_name: "ชื่อ-นามสกุลผู้รับ", template: "modern", signer_name: "ผอ.", issue_date: "2026-11-28" }),
      "00000000-0000-4000-8000-000000000000", undefined, { preview: true },
    );
  });
  it("only people who can issue for the institution", async () => {
    await expect(previewCertificate(authz(false), { institution_id: inst.id, template: "classic" }, { store: { institution: async () => inst }, render: vi.fn() })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("owner/admin may preview before the institution can issue (แม่แบบเกียรติบัตร page)", async () => {
    const render = vi.fn(async () => new Uint8Array([1]));
    await previewCertificate(authz(false, true), { institution_id: inst.id, template: "minimal" }, { store: { institution: async () => inst }, render });
    expect(render).toHaveBeenCalledOnce();
  });
  it("rejects unknown templates", () => {
    expect(previewSchema.safeParse({ institution_id: inst.id, template: "neon" }).success).toBe(false);
  });
});

describe("custom background (D-073)", () => {
  const BASE = "http://127.0.0.1:54321";
  const custom = { background_url: `${BASE}/storage/v1/object/public/public-images/institutions/${inst.id}/backgrounds/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`, name_x: 0.5, name_y: 0.5, name_size: 40, name_color: "#000000" };
  beforeEach(() => { vi.stubEnv("SUPABASE_URL", BASE); });
  afterEach(() => { vi.unstubAllEnvs(); });
  it("passes the layout to the renderer", async () => {
    const render = vi.fn(async () => new Uint8Array([1]));
    await previewCertificate(authz(true), { institution_id: inst.id, template: "classic", recipient_name: "สมหญิง", custom }, { store: { institution: async () => inst }, render });
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ recipient_name: "สมหญิง", custom }), "00000000-0000-4000-8000-000000000000", undefined, { preview: true });
  });
  it("400 for someone else's background", async () => {
    const other = { ...custom, background_url: "https://evil.test/x.png" };
    await expect(previewCertificate(authz(true), { institution_id: inst.id, template: "classic", custom: other }, { store: { institution: async () => inst }, render: vi.fn() })).rejects.toMatchObject({ code: "invalid_input" });
  });
});
