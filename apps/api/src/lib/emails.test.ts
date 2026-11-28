import { describe, expect, it } from "vitest";
import { certIssuedEmail, certRevokedEmail, institutionEmail } from "./emails";

const APP = "https://app.test/";
const data = { certId: "c1", activity: "ค่าย", institution: "สถาบันก", hasAccount: true };

describe("emails", () => {
  it("escapes database values in HTML", () => {
    const e = certIssuedEmail(APP, { ...data, activity: `<img src=x onerror="alert(1)">` });
    expect(e.html).not.toContain("<img");
    expect(e.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });
  it("subject is one line (no header injection)", () => {
    expect(certIssuedEmail(APP, { ...data, institution: "ก\r\nBcc: x@y" }).subject).not.toMatch(/[\r\n]/);
  });
  it("links use APP_URL without a double slash", () => {
    expect(certIssuedEmail(APP, data).text).toContain("https://app.test/verify/c1");
    expect(certIssuedEmail(APP, data).text).toContain("https://app.test/me/documents");
  });
  it("no account: invites to create one, no portfolio link", () => {
    const e = certIssuedEmail(APP, { ...data, hasAccount: false });
    expect(e.text).toContain("https://app.test/register");
    expect(e.text).not.toContain("/me/documents");
  });
  it("revoked: reason shown only when present", () => {
    expect(certRevokedEmail(APP, { ...data, reason: "ข้อมูลผิด" }).text).toContain("เหตุผล: ข้อมูลผิด");
    expect(certRevokedEmail(APP, { ...data, reason: null }).text).not.toContain("เหตุผล");
  });
  it("institution decisions use GLOSSARY wording", () => {
    const d = { instId: "i1", name: "สถาบันก", reason: null };
    expect(institutionEmail(APP, { ...d, decision: "approved" }).subject).toContain("ได้รับอนุมัติแล้ว");
    expect(institutionEmail(APP, { ...d, decision: "rejected" }).subject).toContain("ไม่ได้รับอนุมัติ");
    expect(institutionEmail(APP, { ...d, decision: "suspended" }).subject).toContain("ถูกระงับ");
  });
  it("uses เกียรติบัตร (D-042, as in the thesis book), never ใบรับรอง", () => {
    for (const e of [certIssuedEmail(APP, data), certRevokedEmail(APP, { ...data, reason: null })]) {
      expect(e.text).toContain("เกียรติบัตร")
      expect(e.text).not.toContain("ใบรับรอง")
    }
  });
});
