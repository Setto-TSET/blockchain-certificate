import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { admin } from "./auth";
import { need } from "./env";
import { SARABUN_BOLD, SARABUN_REGULAR } from "./fonts.generated";
import { orderedImages } from "./pdfImages";
import { fetchSignature } from "./signature";

/** Ready-made layouts the institution picks from (D-050). The choice is stored in certificates.metadata. */
export const TEMPLATES = ["classic", "modern", "minimal", "award"] as const;
export type TemplateId = (typeof TEMPLATES)[number];

export type RenderMeta = {
  recipient_name: string; activity_name: string; institution_name: string; issue_date: string;
  template?: TemplateId; signer_name?: string; signer_title?: string;
  /** Institution logo in the public-images bucket; drawn when it can be fetched. */
  logo_url?: string;
  /** D-071: signer signature in the private signatures bucket; set only when signer_name is the saved default signer. */
  signature_path?: string;
  source?: string;
};
export type RenderOptions = {
  /** Adds a "ตัวอย่าง" watermark: preview only, never anchored. */
  preview?: boolean;
  fetchLogo?: (url: string) => Promise<Uint8Array | null>;
  fetchSignature?: (path: string) => Promise<Uint8Array | null>;
};

const W = 842;
const H = 595;
const MAX = 120;
const MAX_SIGNER = 80;
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
type Rgb = [number, number, number];
// PDF colours (print, not UI tokens). Classic/minimal keep the original ink palette; modern uses the Positivus brand.
const INK: Rgb = [22, 40, 63];
const MUTED: Rgb = [74, 92, 114];
const BRAND_INK: Rgb = [25, 26, 35];
const LIME: Rgb = [185, 255, 102];
const GOLD: Rgb = [166, 124, 46];
const FAINT: Rgb = [200, 205, 212];

let fonts: { regular: Buffer; bold: Buffer } | undefined;
// Embedded (scripts/embed-fonts.mjs): no file reads at runtime, so the serverless bundle cannot miss them.
function fontBytes() {
  fonts ??= { regular: Buffer.from(SARABUN_REGULAR, "base64"), bold: Buffer.from(SARABUN_BOLD, "base64") };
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

const LOGO_MAX = 2 * 1024 * 1024;
/** Only logos from our own public-images bucket (no SSRF), PNG/JPEG, ≤ 2 MB, 5 s timeout. Failure = no logo. */
export async function fetchPublicLogo(url: string): Promise<Uint8Array | null> {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  if (!base || !url.startsWith(`${base}/storage/v1/object/public/public-images/`)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "error" });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > LOGO_MAX) return null;
    const png = bytes[0] === 0x89 && bytes[1] === 0x50;
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8;
    return png || jpg ? bytes : null;
  } catch {
    return null;
  }
}

const PREVIEW_ID = "00000000-0000-4000-8000-000000000000";
export const previewCertId = () => PREVIEW_ID;

/**
 * Template-based certificate (D-018, D-050). Deterministic for the same input and logo bytes: same bytes → same sha256 on-chain (§15.5).
 * Issue stores the file and retry re-uses it, so a re-render is only a fallback. Thai marks placed via GPOS (pdfkit/fontkit).
 */
export async function renderCertificate(meta: RenderMeta, certId: string, appUrl = need("APP_URL"), opts: RenderOptions = {}): Promise<Uint8Array> {
  for (const k of ["recipient_name", "activity_name", "institution_name", "issue_date"] as const) if (meta[k].length > MAX) throw new Error("field too long");
  if ((meta.signer_name?.length ?? 0) > MAX_SIGNER || (meta.signer_title?.length ?? 0) > MAX_SIGNER) throw new Error("field too long");
  const template: TemplateId = meta.template && TEMPLATES.includes(meta.template) ? meta.template : "classic";
  const logo = meta.logo_url ? await (opts.fetchLogo ?? fetchPublicLogo)(meta.logo_url) : null;
  const signature = meta.signature_path && meta.signer_name
    ? await (opts.fetchSignature ?? ((p: string) => fetchSignature(p, admin())))(meta.signature_path)
    : null;

  const { regular, bold } = fontBytes();
  const epoch = new Date(0);
  const doc = new PDFDocument({
    size: [W, H],
    margin: 0,
    // No default font: pdfkit would otherwise load Helvetica's AFM file from disk, which serverless bundles can miss.
    // Every draw call below picks "th"/"thb" (embedded Sarabun) first.
    font: "",
    info: { CreationDate: epoch, ModDate: epoch, Producer: "CertChain", Creator: "CertChain", Title: "เกียรติบัตร" },
  });
  const chunks: Uint8Array[] = [];
  doc.on("data", (c: Uint8Array) => chunks.push(c));
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });

  doc.registerFont("th", regular);
  doc.registerFont("thb", bold);
  type Font = "th" | "thb";
  const images = orderedImages(doc);
  // y is the PDF baseline (origin bottom-left), converted to pdfkit's top-left origin.
  const text = (s: string, x: number, y: number, size: number, font: Font, color: Rgb) =>
    doc.font(font).fontSize(size).fillColor(color).text(s, x, H - y, { baseline: "alphabetic", lineBreak: false });
  /** Largest size ≤ size (down to 12) at which s fits in maxW: long names shrink instead of running off the page. */
  const fit = (s: string, size: number, font: Font, maxW: number) => {
    let z = size;
    doc.font(font);
    while (z > 12 && doc.fontSize(z).widthOfString(s) > maxW) z -= 1;
    return z;
  };
  const center = (s: string, y: number, size: number, font: Font, color: Rgb, cx = W / 2, maxW = W - 140) => {
    const z = fit(s, size, font, maxW);
    doc.font(font).fontSize(z);
    text(s, cx - doc.widthOfString(s) / 2, y, z, font, color);
  };
  const left = (s: string, x: number, y: number, size: number, font: Font, color: Rgb, maxW: number) =>
    text(s, x, y, fit(s, size, font, maxW), font, color);
  const drawLogo = (x: number, yTop: number, size: number) => {
    if (!logo) return false;
    images.draw(logo, x, H - yTop, { fit: [size, size], align: "center", valign: "center" });
    return true;
  };
  const signer = (cx: number, color: Rgb, muted: Rgb, align: "center" | "left" = "center") => {
    if (!meta.signer_name) return;
    const x0 = align === "center" ? cx - 110 : cx;
    // Signature sits on the line: fitted into 200×54, bottom edge just above it, centred (or left) like the name.
    if (signature) {
      const box = { fit: [200, 54] as [number, number], valign: "bottom" as const };
      if (align === "center") images.draw(signature, x0 + 10, H - 168 - 56, { ...box, align: "center" });
      else images.draw(signature, x0, H - 168 - 56, box);
    }
    doc.moveTo(x0, H - 168).lineTo(x0 + 220, H - 168).lineWidth(0.75).stroke(muted);
    const put = (s: string, y: number, size: number, font: Font, c: Rgb) =>
      align === "center" ? center(s, y, size, font, c, cx + 0, 300) : left(s, x0, y, size, font, c, 300);
    put(`(${meta.signer_name})`, 148, 15, "thb", color);
    if (meta.signer_title) put(meta.signer_title, 128, 13, "th", muted);
  };

  const date = `ให้ไว้ ณ วันที่ ${thaiDate(meta.issue_date)}`;
  const verb = template === "award" ? "ได้รับรางวัล" : "ได้เข้าร่วม";

  if (template === "classic") {
    doc.rect(24, 24, W - 48, H - 48).lineWidth(2).stroke(INK);
    doc.rect(32, 32, W - 64, H - 64).lineWidth(0.5).stroke(INK);
    const top = drawLogo(W / 2 - 26, 560, 52) ? 488 : 500;
    center(meta.institution_name, top, 20, "thb", INK);
    center("เกียรติบัตร", top - 58, 40, "thb", INK);
    center("ขอมอบเกียรติบัตรฉบับนี้ให้ไว้เพื่อแสดงว่า", top - 102, 18, "th", MUTED);
    center(meta.recipient_name, top - 154, 32, "thb", INK);
    center(verb, top - 192, 18, "th", MUTED);
    center(meta.activity_name, top - 228, 22, "thb", INK);
    center(date, top - 266, 16, "th", MUTED);
    signer(W / 2, INK, MUTED);
  } else if (template === "modern") {
    doc.rect(0, 0, 230, H).fill(LIME);
    doc.rect(230, 0, 6, H).fill(BRAND_INK);
    const hasLogo = drawLogo(40, 545, 64);
    doc.font("thb").fontSize(18).fillColor(BRAND_INK)
      .text(meta.institution_name, 40, H - (hasLogo ? 455 : 540), { width: 160, lineGap: 4 });
    const x = 276;
    const maxW = W - x - 60;
    left("เกียรติบัตร", x, 495, 20, "thb", MUTED, maxW);
    left("ขอมอบให้แก่", x, 445, 18, "th", MUTED, maxW);
    left(meta.recipient_name, x, 395, 38, "thb", BRAND_INK, maxW);
    doc.rect(x, H - 372, 64, 6).fill(LIME);
    left(verb, x, 330, 18, "th", MUTED, maxW);
    left(meta.activity_name, x, 296, 24, "thb", BRAND_INK, maxW);
    left(date, x, 258, 16, "th", MUTED, maxW);
    signer(x, BRAND_INK, MUTED, "left");
  } else if (template === "minimal") {
    drawLogo(60, 545, 44);
    center(meta.institution_name, 470, 16, "th", MUTED);
    center("เกียรติบัตร", 425, 30, "th", INK);
    doc.moveTo(W / 2 - 40, H - 405).lineTo(W / 2 + 40, H - 405).lineWidth(1).stroke(INK);
    center(meta.recipient_name, 345, 34, "thb", INK);
    center(`${verb} ${meta.activity_name}`, 300, 18, "th", MUTED);
    center(date, 268, 15, "th", MUTED);
    signer(W / 2, INK, MUTED);
  } else {
    doc.rect(20, 20, W - 40, H - 40).lineWidth(6).stroke(GOLD);
    doc.rect(34, 34, W - 68, H - 68).lineWidth(1).stroke(GOLD);
    const top = drawLogo(W / 2 - 24, 555, 48) ? 488 : 500;
    center(meta.institution_name, top, 19, "thb", INK);
    center("เกียรติบัตร", top - 56, 42, "thb", GOLD);
    const hw = doc.font("thb").fontSize(42).widthOfString("เกียรติบัตร") / 2;
    for (const s of [-1, 1]) {
      const x = W / 2 + s * (hw + 20);
      doc.moveTo(x, H - (top - 70)).lineTo(x + s * 90, H - (top - 70)).lineWidth(1.5).stroke(GOLD);
    }
    center("ขอแสดงความยินดีแก่", top - 100, 18, "th", MUTED);
    center(meta.recipient_name, top - 150, 32, "thb", INK);
    center(verb, top - 186, 18, "th", MUTED);
    center(meta.activity_name, top - 222, 22, "thb", INK);
    center(date, top - 258, 16, "th", MUTED);
    signer(W / 2, INK, MUTED);
  }

  const url = `${appUrl.replace(/\/$/, "")}/verify/${certId}`;
  // Level H + a 4-module quiet zone so the code still reads from a photo, a scan, or with a signature across it (D-035).
  const qr = await QRCode.toBuffer(url, { type: "png", margin: 4, width: 240, errorCorrectionLevel: "H" });
  await images.ready();
  doc.image(qr, W - 40 - 110, H - 40 - 110, { width: 110, height: 110 });
  const fx = template === "modern" ? 276 : 48;
  text("ตรวจสอบเกียรติบัตรนี้ได้ที่", fx, 92, 11, "th", MUTED);
  const footW = W - fx - 170; // stays clear of the QR code
  left(url, fx, 74, 10, "th", MUTED, footW);
  left(`รหัสเกียรติบัตร ${certId}`, fx, 56, 10, "th", MUTED, footW);

  if (opts.preview) {
    doc.save().rotate(-24, { origin: [W / 2, H / 2] }).font("thb").fontSize(120).fillColor(FAINT).fillOpacity(0.45);
    const s = "ตัวอย่าง";
    doc.text(s, W / 2 - doc.widthOfString(s) / 2, H / 2 - 80, { lineBreak: false });
    doc.restore();
  }

  doc.end();
  return done;
}
