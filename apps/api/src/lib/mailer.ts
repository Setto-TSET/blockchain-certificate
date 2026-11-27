import { scrub } from "./chain";

export type Mail = { to: string; subject: string; html: string; text: string };
export type SendMail = (m: Mail) => Promise<boolean>;

const TIMEOUT_MS = 5000;

/**
 * Resend HTTP API (DECISIONS #2). Best-effort: returns false instead of throwing so a mail outage never fails the
 * request that triggered it. Without RESEND_API_KEY (local dev, tests) nothing is sent.
 */
export const sendMail: SendMail = async (m) => {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // The body can echo the recipient address: log the status only.
    if (!res.ok) console.error(`mail send failed: ${res.status}`);
    return res.ok;
  } catch (e) {
    console.error(`mail send failed: ${scrub(e instanceof Error ? e.name : String(e))}`);
    return false;
  }
};
