import { describe, expect, it } from "vitest";
import { sha256Hex } from "./crypto";
import { bangkokDate, fetchPublicLogo, renderCertificate, TEMPLATES, thaiDate } from "./render";

const meta = { recipient_name: "สมหญิง ใจดี", activity_name: "ค่ายพัฒนาทักษะดิจิทัล ครั้งที่ 1", institution_name: "โรงเรียนตัวอย่างวิทยา", issue_date: "2026-10-19" };
const id = "8d3b0c1e-0000-4000-8000-000000000001";
const APP = "https://certchain.test";

describe("renderCertificate", () => {
  it("is byte-for-byte deterministic for the same input (hash is stored on-chain)", async () => {
    expect(sha256Hex(await renderCertificate(meta, id, APP))).toBe(sha256Hex(await renderCertificate(meta, id, APP)));
  });
  it("changes when any field changes", async () => {
    const a = await renderCertificate(meta, id, APP);
    const b = await renderCertificate({ ...meta, recipient_name: "สมชาย ใจดี" }, id, APP);
    expect(sha256Hex(a)).not.toBe(sha256Hex(b));
  });
  it("produces a 1-page A4 landscape PDF with fixed metadata", async () => {
    const raw = Buffer.from(await renderCertificate(meta, id, APP)).toString("latin1");
    expect(raw.match(/\/Type \/Page(?!s)/g)).toHaveLength(1);
    expect(raw).toContain("/MediaBox [0 0 842 595]");
    const ref = /\/Producer (\d+) 0 R/.exec(raw);
    expect(ref).not.toBeNull();
    expect(raw).toContain(`
${ref?.[1]} 0 obj
(CertChain)
endobj`);
    expect(raw).toContain("D:19700101");
  });
  it("rejects text that is too long for the layout", async () => {
    await expect(renderCertificate({ ...meta, recipient_name: "ก".repeat(121) }, id, APP)).rejects.toThrow("field too long");
  });
});

describe("templates (D-050)", () => {
  const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  const signed = { ...meta, signer_name: "ดร.สมศักดิ์ ใจงาม", signer_title: "ผู้อำนวยการ", logo_url: "https://x/logo.png" };

  it("every template renders deterministically and differently", async () => {
    const hashes = new Set<string>();
    for (const template of TEMPLATES) {
      const a = await renderCertificate({ ...signed, template }, id, APP, { fetchLogo: async () => PNG });
      const b = await renderCertificate({ ...signed, template }, id, APP, { fetchLogo: async () => PNG });
      expect(sha256Hex(a)).toBe(sha256Hex(b));
      hashes.add(sha256Hex(a));
    }
    expect(hashes.size).toBe(TEMPLATES.length);
  });
  it("gives the same bytes when many are rendered at once with a transparent logo and signature", async () => {
    const both = { ...signed, signature_path: "a/b.png" };
    const files = await Promise.all(Array.from({ length: 40 }, () => renderCertificate(both, id, APP, { fetchLogo: async () => PNG, fetchSignature: async () => PNG })));
    expect(new Set(files.map(sha256Hex)).size).toBe(1);
  });
  it("no template field = the classic layout (older certificates re-render the same)", async () => {
    expect(sha256Hex(await renderCertificate(meta, id, APP))).toBe(sha256Hex(await renderCertificate({ ...meta, template: "classic" }, id, APP)));
  });
  it("the preview watermark changes the file", async () => {
    const a = await renderCertificate(meta, id, APP);
    const b = await renderCertificate(meta, id, APP, { preview: true });
    expect(sha256Hex(a)).not.toBe(sha256Hex(b));
  });
  it("a missing logo still renders", async () => {
    const pdf = await renderCertificate(signed, id, APP, { fetchLogo: async () => null });
    expect(pdf.length).toBeGreaterThan(1000);
  });
  it("rejects a signer name that is too long", async () => {
    await expect(renderCertificate({ ...meta, signer_name: "ก".repeat(81) }, id, APP)).rejects.toThrow("field too long");
  });
  it("draws the signer signature (D-071): deterministic, changes the file, needs a signer name", async () => {
    const sig = { ...signed, signature_path: "a/b.png" };
    const paths: string[] = [];
    const fetchSignature = async (p: string) => { paths.push(p); return PNG; };
    for (const template of TEMPLATES) {
      const a = await renderCertificate({ ...sig, template }, id, APP, { fetchLogo: async () => PNG, fetchSignature });
      const b = await renderCertificate({ ...sig, template }, id, APP, { fetchLogo: async () => PNG, fetchSignature });
      const without = await renderCertificate({ ...signed, template }, id, APP, { fetchLogo: async () => PNG });
      expect(sha256Hex(a)).toBe(sha256Hex(b));
      expect(sha256Hex(a)).not.toBe(sha256Hex(without));
    }
    expect(paths.every((p) => p === "a/b.png")).toBe(true);
    paths.length = 0;
    await renderCertificate({ ...meta, signature_path: "a/b.png" }, id, APP, { fetchSignature });
    expect(paths).toEqual([]); // no signer name = no signature line, nothing fetched
    const missing = await renderCertificate(sig, id, APP, { fetchLogo: async () => PNG, fetchSignature: async () => null });
    expect(sha256Hex(missing)).toBe(sha256Hex(await renderCertificate(signed, id, APP, { fetchLogo: async () => PNG })));
  });
  it("only fetches logos from our public-images bucket", async () => {
    process.env.SUPABASE_URL = "https://proj.supabase.co";
    expect(await fetchPublicLogo("https://evil.example/logo.png")).toBeNull();
    expect(await fetchPublicLogo("https://proj.supabase.co/storage/v1/object/public/other/x.png")).toBeNull();
  });
});

describe("dates", () => {
  it("bangkokDate uses UTC+7", () => {
    expect(bangkokDate(new Date("2026-10-18T17:30:00Z"))).toBe("2026-10-19");
  });
  it("thaiDate uses Thai month names and the Buddhist year", () => {
    expect(thaiDate("2026-10-19")).toBe("19 ตุลาคม 2569");
  });
});
