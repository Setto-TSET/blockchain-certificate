import { readFileSync } from "node:fs";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { need } from "./env";

export type RenderMeta = { recipient_name: string; activity_name: string; institution_name: string; issue_date: string };

const W = 842;
const H = 595;
const MAX = 120;
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
// DESIGN_SYSTEM.md tokens: --ink #16283F, --ink-soft #4A5C72 (no separate primary; primary = ink)
const INK = rgb(22 / 255, 40 / 255, 63 / 255);
const MUTED = rgb(74 / 255, 92 / 255, 114 / 255);
const ACCENT = INK;

// Read once per cold start. cwd = apps/api locally (pnpm -C / vitest) and the function root on Vercel,
// where vercel.json includeFiles ships assets/ with every function.
let fonts: { regular: Uint8Array; bold: Uint8Array } | undefined;
function fontBytes() {
  const f = (name: string) => readFileSync(join(process.cwd(), "assets", name));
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

function center(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color = INK) {
  page.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
}

/** Fixed template (D-018). Deterministic: same input → same bytes → same sha256 on-chain (§15.5). */
export async function renderCertificate(meta: RenderMeta, certId: string, appUrl = need("APP_URL")): Promise<Uint8Array> {
  for (const v of Object.values(meta)) if (v.length > MAX) throw new Error("field too long");
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const epoch = new Date(0);
  doc.setCreationDate(epoch);
  doc.setModificationDate(epoch);
  doc.setProducer("CertChain");
  doc.setCreator("CertChain");
  doc.setTitle("ใบรับรอง");

  const { regular, bold } = fontBytes();
  const th = await doc.embedFont(regular, { subset: false });
  const thb = await doc.embedFont(bold, { subset: false });
  const page = doc.addPage([W, H]);

  page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: ACCENT, borderWidth: 2 });
  center(page, meta.institution_name, 500, 20, thb, ACCENT);
  center(page, "ใบรับรอง", 440, 40, thb);
  center(page, "ขอมอบใบรับรองฉบับนี้ให้ไว้เพื่อแสดงว่า", 395, 18, th, MUTED);
  center(page, meta.recipient_name, 340, 32, thb);
  center(page, "ได้เข้าร่วม", 300, 18, th, MUTED);
  center(page, meta.activity_name, 262, 22, thb);
  center(page, `ให้ไว้ ณ วันที่ ${thaiDate(meta.issue_date)}`, 215, 16, th, MUTED);

  const url = `${appUrl.replace(/\/$/, "")}/verify/${certId}`;
  const qr = await doc.embedPng(await QRCode.toBuffer(url, { type: "png", margin: 0, width: 180, errorCorrectionLevel: "M" }));
  page.drawImage(qr, { x: W - 48 - 96, y: 48, width: 96, height: 96 });
  page.drawText("ตรวจสอบใบรับรองนี้ได้ที่", { x: 48, y: 92, size: 12, font: th, color: MUTED });
  page.drawText(url, { x: 48, y: 72, size: 11, font: th, color: MUTED });
  page.drawText(`รหัสใบรับรอง ${certId}`, { x: 48, y: 52, size: 11, font: th, color: MUTED });

  return doc.save({ useObjectStreams: false });
}
