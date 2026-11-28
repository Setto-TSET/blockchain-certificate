import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { need } from "./env";

export type RenderMeta = { recipient_name: string; activity_name: string; institution_name: string; issue_date: string };

const W = 842;
const H = 595;
const MAX = 120;
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
// DESIGN_SYSTEM.md tokens: --ink #16283F, --ink-soft #4A5C72 (no separate primary; primary = ink)
type Rgb = [number, number, number];
const INK: Rgb = [22, 40, 63];
const MUTED: Rgb = [74, 92, 114];
const ACCENT = INK;

let fonts: { regular: Buffer; bold: Buffer } | undefined;
// Read once per cold start. cwd = apps/api locally (pnpm -C / vitest) and the function root on Vercel,
// where vercel.json includeFiles ships assets/ with every function.
function fontBytes() {
  const dir = [join(process.cwd(), "assets"), join(process.cwd(), "apps", "api", "assets")].find((p) => existsSync(p));
  if (!dir) throw new Error("font assets not found");
  const f = (name: string) => readFileSync(join(dir, name));
  fonts ??= { regular: f("Sarabun-Regular.ttf"), bold: f("Sarabun-Bold.ttf") };
  return fonts;
}

export function bangkokDate(d: Date): string {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

export function thaiDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) throw new Error("bad date");
  return `${d} ${MONTHS[m - 1]} ${y + 543}`;
}

/** Fixed template (D-018). Deterministic: same input → same bytes → same sha256 on-chain (§15.5). Thai marks placed via GPOS (pdfkit/fontkit). */
export async function renderCertificate(meta: RenderMeta, certId: string, appUrl = need("APP_URL")): Promise<Uint8Array> {
  for (const v of Object.values(meta)) if (v.length > MAX) throw new Error("field too long");
  const epoch = new Date(0);
  const doc = new PDFDocument({
    size: [W, H],
    margin: 0,
    info: { CreationDate: epoch, ModDate: epoch, Producer: "CertChain", Creator: "CertChain", Title: "เกียรติบัตร" },
  });
  const chunks: Uint8Array[] = [];
  // Output bytes depend on the pdfkit and Node zlib versions; issue stores the file and retry re-uses it, so a re-render is only a fallback.
  doc.on("data", (c: Uint8Array) => chunks.push(c));
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });

  const { regular, bold } = fontBytes();
  doc.registerFont("th", regular);
  doc.registerFont("thb", bold);
  // y is the PDF baseline (origin bottom-left), converted to pdfkit's top-left origin.
  const text = (s: string, x: number, y: number, size: number, font: "th" | "thb", color: Rgb) =>
    doc.font(font).fontSize(size).fillColor(color).text(s, x, H - y, { baseline: "alphabetic", lineBreak: false });
  const center = (s: string, y: number, size: number, font: "th" | "thb", color: Rgb = INK) => {
    doc.font(font).fontSize(size);
    text(s, (W - doc.widthOfString(s)) / 2, y, size, font, color);
  };

  doc.rect(24, 24, W - 48, H - 48).lineWidth(2).stroke(ACCENT);
  center(meta.institution_name, 500, 20, "thb", ACCENT);
  center("เกียรติบัตร", 440, 40, "thb");
  center("ขอมอบเกียรติบัตรฉบับนี้ให้ไว้เพื่อแสดงว่า", 395, 18, "th", MUTED);
  center(meta.recipient_name, 340, 32, "thb");
  center("ได้เข้าร่วม", 300, 18, "th", MUTED);
  center(meta.activity_name, 262, 22, "thb");
  center(`ให้ไว้ ณ วันที่ ${thaiDate(meta.issue_date)}`, 215, 16, "th", MUTED);

  const url = `${appUrl.replace(/\/$/, "")}/verify/${certId}`;
  // Level H + a 4-module quiet zone so the code still reads from a photo, a scan, or with a signature across it (D-035).
  const qr = await QRCode.toBuffer(url, { type: "png", margin: 4, width: 240, errorCorrectionLevel: "H" });
  doc.image(qr, W - 40 - 120, H - 40 - 120, { width: 120, height: 120 });
  text("ตรวจสอบเกียรติบัตรนี้ได้ที่", 48, 92, 12, "th", MUTED);
  text(url, 48, 72, 11, "th", MUTED);
  text(`รหัสเกียรติบัตร ${certId}`, 48, 52, 11, "th", MUTED);

  doc.end();
  return done;
}
