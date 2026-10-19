import { describe, expect, it } from "vitest";
import { sha256Hex } from "./crypto";
import { bangkokDate, renderCertificate, thaiDate } from "./render";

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

describe("dates", () => {
  it("bangkokDate uses UTC+7", () => {
    expect(bangkokDate(new Date("2026-10-18T17:30:00Z"))).toBe("2026-10-19");
  });
  it("thaiDate uses Thai month names and the Buddhist year", () => {
    expect(thaiDate("2026-10-19")).toBe("19 ตุลาคม 2569");
  });
});
