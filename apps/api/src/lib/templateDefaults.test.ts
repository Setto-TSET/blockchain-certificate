import { describe, expect, it } from "vitest";
import type { Authz } from "./auth";
import { TEMPLATES } from "./render";
import type { AuditEntry } from "./store";
import { setTemplateDefaults, TEMPLATE_IDS, templateDefaultsSchema, type TemplateDefaults, type TemplateDefaultsDb } from "./templateDefaults";

const owner = { id: "u-owner", email: "o@x.test", role: "educator" as const, otp: true, token: "t", authAt: 0 };
const INST = "00000000-0000-4000-8000-000000000024";
const authz = (isAdmin: boolean): Authz => ({ canIssue: async () => true, isInstAdmin: async () => isAdmin });

function fakeDb(exists = true) {
  const writes: [string, TemplateDefaults][] = [];
  const audits: AuditEntry[] = [];
  const db: TemplateDefaultsDb = {
    updateDefaults: async (id, d) => { writes.push([id, d]); return exists; },
    audit: async (e) => { audits.push(e); },
  };
  return { db, writes, audits };
}
const input = (p: Record<string, unknown> = {}) =>
  templateDefaultsSchema.parse({ institution_id: INST, default_template: "award", default_signer_name: " ดร.สมศักดิ์ ", default_signer_title: "อธิการบดี", ...p });

describe("templateDefaultsSchema", () => {
  it("uses the renderer's template ids", () => {
    expect([...TEMPLATE_IDS]).toEqual([...TEMPLATES]);
  });
  it("rejects unknown templates, long signer text and extra fields", () => {
    const base = { institution_id: INST, default_template: "classic", default_signer_name: null, default_signer_title: null };
    expect(templateDefaultsSchema.safeParse(base).success).toBe(true);
    expect(templateDefaultsSchema.safeParse({ ...base, default_template: "neon" }).success).toBe(false);
    expect(templateDefaultsSchema.safeParse({ ...base, default_signer_name: "ก".repeat(81) }).success).toBe(false);
    expect(templateDefaultsSchema.safeParse({ ...base, default_signer_title: "ก".repeat(81) }).success).toBe(false);
    expect(templateDefaultsSchema.safeParse({ ...base, logo_url: "https://evil" }).success).toBe(false);
    expect(templateDefaultsSchema.safeParse({ ...base, institution_id: "nope" }).success).toBe(false);
  });
  it("trims and turns blanks into null", () => {
    const v = templateDefaultsSchema.parse({ institution_id: INST, default_template: null, default_signer_name: "  ", default_signer_title: "" });
    expect(v).toEqual({ institution_id: INST, default_template: null, default_signer_name: null, default_signer_title: null });
  });
});

describe("setTemplateDefaults", () => {
  it("refuses anyone who is not owner/admin of the institution, without writing", async () => {
    const { db, writes, audits } = fakeDb();
    await expect(setTemplateDefaults(owner, authz(false), input(), db)).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(writes).toEqual([]);
    expect(audits).toEqual([]);
  });
  it("saves trimmed defaults and writes an audit entry", async () => {
    const { db, writes, audits } = fakeDb();
    const r = await setTemplateDefaults(owner, authz(true), input(), db);
    const expected = { default_template: "award", default_signer_name: "ดร.สมศักดิ์", default_signer_title: "อธิการบดี" };
    expect(r).toEqual(expected);
    expect(writes).toEqual([[INST, expected]]);
    expect(audits).toEqual([{ actor_id: "u-owner", action: "institution.template_defaults", target_type: "institution", target_id: INST, meta: expected }]);
  });
  it("drops a signer title that has no signer name", async () => {
    const { db, writes } = fakeDb();
    await setTemplateDefaults(owner, authz(true), input({ default_signer_name: "" }), db);
    expect(writes[0]?.[1]).toEqual({ default_template: "award", default_signer_name: null, default_signer_title: null });
  });
  it("404 when the institution row is gone; nothing audited", async () => {
    const { db, audits } = fakeDb(false);
    await expect(setTemplateDefaults(owner, authz(true), input(), db)).rejects.toMatchObject({ status: 404, code: "not_found" });
    expect(audits).toEqual([]);
  });
});
