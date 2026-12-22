import { describe, expect, it } from "vitest";
import { sha256Hex } from "./crypto";
import { backgroundOwned, customSchema, renderAny, renderCustomCertificate } from "./customCert";
import { renderCertificate, TEMPLATES } from "./render";
import { makePng } from "./testPng";

const BG = makePng(4, 3, () => [250, 245, 230]);
const layout = { background_url: "https://x/bg.png", name_x: 0.5, name_y: 0.45, name_size: 36, name_color: "#16283f" };
const id = "8d3b0c1e-0000-4000-8000-000000000001";
const APP = "https://certchain.test";
const opts = { fetchBackground: async () => BG };
const hash = async (name = "สมหญิง ใจดี", l = layout) => sha256Hex(await renderCustomCertificate(name, l, id, APP, opts));

describe("renderCustomCertificate (D-073 prototype)", () => {
  it("is byte-for-byte deterministic (hash goes on chain)", async () => {
    expect(await hash()).toBe(await hash());
  });
  it("gives the same bytes when many are rendered at once on a transparent background", async () => {
    const clear = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const files = await Promise.all(Array.from({ length: 40 }, () => renderCustomCertificate("สมหญิง ใจดี", layout, id, APP, { fetchBackground: async () => clear })));
    expect(new Set(files.map(sha256Hex)).size).toBe(1);
  });
  it("changes with the name, position, size, colour and background", async () => {
    const a = await hash();
    expect(await hash("สมชาย ใจดี")).not.toBe(a);
    for (const p of [{ name_x: 0.3 }, { name_y: 0.6 }, { name_size: 48 }, { name_color: "#ffffff" }]) {
      expect(await hash(undefined, { ...layout, ...p })).not.toBe(a);
    }
    const other = makePng(4, 3, () => [250, 245, 231]);
    expect(sha256Hex(await renderCustomCertificate("สมหญิง ใจดี", layout, id, APP, { fetchBackground: async () => other }))).not.toBe(a);
  });
  it("differs from every ready-made template", async () => {
    const a = await hash();
    const meta = { recipient_name: "สมหญิง ใจดี", activity_name: "ค่าย", institution_name: "โรงเรียน", issue_date: "2026-12-15" };
    for (const template of TEMPLATES) expect(sha256Hex(await renderCertificate({ ...meta, template }, id, APP))).not.toBe(a);
  });
  it("fails closed without the background (never a blank page)", async () => {
    await expect(renderCustomCertificate("x", layout, id, APP, { fetchBackground: async () => null })).rejects.toThrow("background unavailable");
  });
  it("rejects a bad colour and an over-long name", async () => {
    await expect(renderCustomCertificate("x", { ...layout, name_color: "red" }, id, APP, opts)).rejects.toThrow("bad colour");
    await expect(renderCustomCertificate("ก".repeat(121), layout, id, APP, opts)).rejects.toThrow("field too long");
  });
  it("one A4 landscape page; preview watermark changes the bytes", async () => {
    const pdf = await renderCustomCertificate("สมหญิง ใจดี", layout, id, APP, opts);
    const raw = Buffer.from(pdf).toString("latin1");
    expect(raw.match(/\/Type \/Page(?!s)/g)).toHaveLength(1);
    expect(raw).toContain("/MediaBox [0 0 842 595]");
    expect(sha256Hex(await renderCustomCertificate("สมหญิง ใจดี", layout, id, APP, { ...opts, preview: true }))).not.toBe(sha256Hex(pdf));
  });
});

describe("customSchema", () => {
  const ok = (v: unknown) => customSchema.safeParse(v).success;
  it("accepts a valid layout and enforces the bounds", () => {
    expect(ok(layout)).toBe(true);
    expect(ok({ ...layout, name_size: 100 })).toBe(false);
    expect(ok({ ...layout, name_size: 36.5 })).toBe(false);
    expect(ok({ ...layout, name_x: 1 })).toBe(false);
    expect(ok({ ...layout, name_y: 0 })).toBe(false);
    expect(ok({ ...layout, name_color: "red" })).toBe(false);
    expect(ok({ ...layout, extra: 1 })).toBe(false);
  });
});

describe("backgroundOwned", () => {
  const base = "http://127.0.0.1:54321";
  const INST = "00000000-0000-4000-8000-000000000001";
  const good = `${base}/storage/v1/object/public/public-images/institutions/${INST}/backgrounds/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`;
  it("accepts only this institution's backgrounds folder", () => {
    expect(backgroundOwned(good, INST, base)).toBe(true);
    expect(backgroundOwned(good, "00000000-0000-4000-8000-000000000002", base)).toBe(false);
    expect(backgroundOwned(good.replace("/backgrounds/", "/"), INST, base)).toBe(false);
    expect(backgroundOwned(good.replace("aaaaaaaa-aaaa", "../../x"), INST, base)).toBe(false);
    expect(backgroundOwned(good.replace(base, "https://evil.test"), INST, base)).toBe(false);
    expect(backgroundOwned(good, INST, undefined)).toBe(false);
  });
});

describe("renderAny", () => {
  const meta = { recipient_name: "สมหญิง ใจดี", activity_name: "ค่าย", institution_name: "โรงเรียน", issue_date: "2026-12-16" };
  it("no custom layout = exactly the ready-made template renderer", async () => {
    expect(sha256Hex(await renderAny({ ...meta, template: "award" }, id, APP))).toBe(sha256Hex(await renderCertificate({ ...meta, template: "award" }, id, APP)));
  });
  it("custom layout = the background renderer with the recipient name", async () => {
    expect(sha256Hex(await renderAny({ ...meta, custom: layout }, id, APP, opts))).toBe(await hash());
  });
});
