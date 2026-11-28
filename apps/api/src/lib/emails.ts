// Thai email templates (PROJECT_PLAN §11.1). Wording follows GLOSSARY.md; every value from the database is escaped.
// Email clients ignore CSS variables and <style>, so colours are inline literals (DESIGN_SYSTEM tokens do not apply here).

export type EmailContent = { subject: string; html: string; text: string };
type Link = { label: string; url: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
// Subjects are plain text but must not carry line breaks (header injection guard on top of Resend's JSON API).
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

function layout(subject: string, lines: string[], links: Link[]): EmailContent {
  const html =
    `<!doctype html><html lang="th"><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Sarabun,Tahoma,sans-serif;color:#1f2933">` +
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">` +
    `<p style="margin:0 0 24px;font-weight:700;font-size:18px">CertChain</p>` +
    lines.map((l) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.7">${esc(l)}</p>`).join("") +
    links.map((k) =>
      `<p style="margin:24px 0 0"><a href="${esc(k.url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:16px">${esc(k.label)}</a></p>`,
    ).join("") +
    `<p style="margin:32px 0 0;font-size:14px;line-height:1.7;color:#52606d">อีเมลนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ</p>` +
    `</div></body></html>`;
  const text = [...lines, ...links.map((k) => `${k.label}: ${k.url}`), "", "อีเมลนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ"].join("\n");
  return { subject: oneLine(subject), html, text };
}

const url = (appUrl: string, path: string) => `${appUrl.replace(/\/$/, "")}${path}`;

export type CertMailData = { certId: string; activity: string; institution: string; hasAccount: boolean };

export function certIssuedEmail(appUrl: string, d: CertMailData): EmailContent {
  const lines = [`${d.institution} ออกเกียรติบัตร "${d.activity}" ให้คุณแล้ว`, "เกียรติบัตรนี้บันทึกบนบล็อกเชน ทุกคนตรวจสอบได้ว่าออกโดยสถาบันจริง"];
  const verify = { label: "ตรวจสอบเกียรติบัตร", url: url(appUrl, `/verify/${d.certId}`) };
  if (d.hasAccount) return layout(`คุณได้รับเกียรติบัตรจาก ${d.institution}`, [...lines, "ดูเกียรติบัตรได้ในแฟ้มสะสมผลงานของคุณ"], [{ label: "เปิดแฟ้มสะสมผลงาน", url: url(appUrl, "/me/documents") }, verify]);
  return layout(
    `คุณได้รับเกียรติบัตรจาก ${d.institution}`,
    [...lines, "สร้างบัญชีด้วยอีเมลนี้ แล้วเกียรติบัตรจะเข้าแฟ้มสะสมผลงานของคุณเองหลังยืนยันอีเมล"],
    [verify, { label: "สร้างบัญชี", url: url(appUrl, "/register") }],
  );
}

export function certRevokedEmail(appUrl: string, d: CertMailData & { reason: string | null }): EmailContent {
  const lines = [`${d.institution} เพิกถอนเกียรติบัตร "${d.activity}" แล้ว`];
  if (d.reason) lines.push(`เหตุผล: ${d.reason}`);
  lines.push("หากมีข้อสงสัย กรุณาติดต่อสถาบันที่ออกเกียรติบัตร");
  return layout(`เกียรติบัตร "${d.activity}" ถูกเพิกถอน`, lines, [{ label: "ตรวจสอบเกียรติบัตร", url: url(appUrl, `/verify/${d.certId}`) }]);
}

export type InstDecision = "approved" | "rejected" | "suspended";

export function institutionEmail(appUrl: string, d: { instId: string; name: string; decision: InstDecision; reason: string | null }): EmailContent {
  const link = { label: "เปิดหน้าสถาบัน", url: url(appUrl, `/institution/${d.instId}/dashboard`) };
  const why = d.reason ? [`เหตุผล: ${d.reason}`] : [];
  if (d.decision === "approved") return layout(`สถาบัน ${d.name} ได้รับอนุมัติแล้ว`, [`สถาบัน ${d.name} ได้รับอนุมัติแล้ว`, "ออกเกียรติบัตรได้ตั้งแต่ตอนนี้"], [link]);
  if (d.decision === "rejected") return layout(`คำขอลงทะเบียนสถาบัน ${d.name} ไม่ได้รับอนุมัติ`, [`คำขอลงทะเบียนสถาบัน ${d.name} ไม่ได้รับอนุมัติ`, ...why], []);
  return layout(`สถาบัน ${d.name} ถูกระงับ`, [`สถาบัน ${d.name} ถูกระงับ ออกเกียรติบัตรใหม่ไม่ได้จนกว่าจะได้รับอนุมัติอีกครั้ง`, ...why], [link]);
}
