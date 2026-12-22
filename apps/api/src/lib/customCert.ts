// D-073 (prototype, not wired into issue/preview yet): แบบเกียรติบัตรของสถาบัน. The institution uploads a blank design;
// the system prints only the recipient name at the chosen point plus the verify QR code. Standalone on purpose so the
// existing renderer (render.ts) and issue flow stay untouched until this is approved.
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { z } from "zod";
import { need } from "./env";
import { fetchPublicLogo, renderCertificate, type RenderMeta, type RenderOptions } from "./render";
import { orderedImages } from "./pdfImages";
import { SARABUN_BOLD } from "./fonts.generated";

const W = 842;
const H = 595;
export { MAX_BACKGROUND } from "./images";

/** Positions are fractions of the page, so the stored layout does not depend on the image's pixel size. */
export const customSchema = z.object({
  background_url: z.url().max(500),
  name_x: z.number().min(0.05).max(0.95),
  name_y: z.number().min(0.05).max(0.95),
  name_size: z.number().int().min(16).max(72),
  name_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
}).strict();
export type CustomLayout = z.infer<typeof customSchema>;

/** Only a background this institution uploaded: its own backgrounds/ folder in our public-images bucket, uuid file name. */
export function backgroundOwned(url: string, instId: string, base = process.env.SUPABASE_URL): boolean {
  const root = base?.replace(/\/$/, "");
  if (!root) return false;
  const prefix = `${root}/storage/v1/object/public/public-images/institutions/${instId}/backgrounds/`;
  return url.startsWith(prefix) && /^[0-9a-f-]{36}\.(png|jpg)$/.test(url.slice(prefix.length));
}

type Rgb = [number, number, number];
function hexRgb(h: string): Rgb {
  if (!/^#[0-9a-f]{6}$/i.test(h)) throw new Error("bad colour");
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

export type CustomRenderOptions = {
  /** Adds a "ตัวอย่าง" watermark: preview only, never anchored. */
  preview?: boolean;
  /** Default: same rules as the logo fetch (our bucket only, PNG/JPEG, ≤ 2 MB, 5 s). */
  fetchBackground?: (url: string) => Promise<Uint8Array | null>;
};

/**
 * Deterministic for the same name, layout, id and background bytes (the hash goes on chain, §15.5).
 * Fails closed: no background = throw, never a blank page.
 */
export async function renderCustomCertificate(
  recipientName: string, layout: CustomLayout, certId: string, appUrl: string, opts: CustomRenderOptions = {},
): Promise<Uint8Array> {
  if (recipientName.length > 120) throw new Error("field too long");
  const color = hexRgb(layout.name_color);
  const bg = await (opts.fetchBackground ?? fetchPublicLogo)(layout.background_url);
  if (!bg) throw new Error("background unavailable");

  const epoch = new Date(0);
  const doc = new PDFDocument({
    size: [W, H], margin: 0, font: "",
    info: { CreationDate: epoch, ModDate: epoch, Producer: "CertChain", Creator: "CertChain", Title: "เกียรติบัตร" },
  });
  const chunks: Uint8Array[] = [];
  doc.on("data", (c: Uint8Array) => chunks.push(c));
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });
  doc.registerFont("thb", Buffer.from(SARABUN_BOLD, "base64"));

  const images = orderedImages(doc);
  images.draw(bg, 0, 0, { width: W, height: H });

  // Centred on the chosen point; shrinks instead of running past the nearer page edge.
  const cx = W * layout.name_x;
  const maxW = Math.max(120, 2 * Math.min(cx, W - cx) - 40);
  doc.font("thb");
  let size = layout.name_size;
  while (size > 12 && doc.fontSize(size).widthOfString(recipientName) > maxW) size -= 1;
  doc.fontSize(size).fillColor(color)
    .text(recipientName, cx - doc.widthOfString(recipientName) / 2, H * layout.name_y, { baseline: "alphabetic", lineBreak: false });

  // White tile so the QR code scans on any design.
  const url = `${appUrl.replace(/\/$/, "")}/verify/${certId}`;
  const qr = await QRCode.toBuffer(url, { type: "png", margin: 4, width: 240, errorCorrectionLevel: "H" });
  doc.rect(W - 154, H - 154, 118, 118).fill([255, 255, 255]);
  await images.ready();
  doc.image(qr, W - 150, H - 150, { width: 110, height: 110 });

  if (opts.preview) {
    doc.save().rotate(-24, { origin: [W / 2, H / 2] }).font("thb").fontSize(120).fillColor([200, 205, 212]).fillOpacity(0.45);
    const s = "ตัวอย่าง";
    doc.text(s, W / 2 - doc.widthOfString(s) / 2, H / 2 - 80, { lineBreak: false });
    doc.restore();
  }
  doc.end();
  return done;
}

export type AnyMeta = RenderMeta & { custom?: CustomLayout };

/**
 * The one renderer the issue flow calls: certificates.metadata.custom picks the institution's design,
 * otherwise the ready-made templates exactly as before (render.ts untouched, so old files keep their hash).
 */
export function renderAny(meta: AnyMeta, certId: string, appUrl?: string, opts: RenderOptions & CustomRenderOptions = {}): Promise<Uint8Array> {
  if (!meta.custom) return renderCertificate(meta, certId, appUrl, opts);
  return renderCustomCertificate(meta.recipient_name, meta.custom, certId, appUrl ?? need("APP_URL"), opts);
}
