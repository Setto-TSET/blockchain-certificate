// D-071 ลายเซ็นผู้ลงนาม: remove the paper background in the browser (canvas only, no library). The server stores the
// resulting transparent PNG as-is and prints it above the signer line.

export type Pixels = { data: Uint8ClampedArray; width: number; height: number }
export type Box = { x: number; y: number; w: number; h: number }

/** Print ink, same as the renderer's INK (apps/api render.ts) so the signature matches the certificate text. */
export const SIGNATURE_INK: [number, number, number] = [22, 40, 63]
export const DEFAULT_THRESHOLD = 170
export const THRESHOLD_MIN = 90
export const THRESHOLD_MAX = 230
/** Lightness band below the threshold where alpha fades in, so stroke edges stay smooth instead of jagged. */
const SOFT = 40
const PAD = 8
/** Only clearly inked pixels set the crop; faint paper speckles (shadows, grain) outside it are cut away. */
const SOLID = 160
const MAX_WIDTH = 1200
const MAX_SOURCE = 2400
export const MAX_SOURCE_BYTES = 10 * 1024 * 1024
export const MAX_SIGNATURE_BYTES = 512 * 1024

/**
 * Pixels lighter than `threshold` become transparent; darker ones become ink with alpha growing with darkness.
 * Returns the new pixels and the bounding box of the solid strokes (with padding), or null when no solid stroke is left.
 */
export function cleanSignature(src: Pixels, threshold: number, ink = SIGNATURE_INK): { pixels: Uint8ClampedArray; box: Box } | null {
  const { data, width, height } = src
  const out = new Uint8ClampedArray(data.length)
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const a = data[i + 3]! / 255
      // A transparent source pixel counts as white paper.
      const lum = (0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) * a + 255 * (1 - a)
      const alpha = Math.round(255 * Math.min(1, Math.max(0, (threshold - lum) / SOFT)))
      if (alpha === 0) continue
      out[i] = ink[0]; out[i + 1] = ink[1]; out[i + 2] = ink[2]; out[i + 3] = alpha
      if (alpha < SOLID) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  const bx = Math.max(0, x0 - PAD), by = Math.max(0, y0 - PAD)
  return { pixels: out, box: { x: bx, y: by, w: Math.min(width, x1 + 1 + PAD) - bx, h: Math.min(height, y1 + 1 + PAD) - by } }
}

/** Decode the chosen photo once, scaled so its longest side is ≤ MAX_SOURCE (keeps the per-pixel loop fast). */
export async function loadSource(file: File): Promise<Pixels> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, MAX_SOURCE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * k))
  canvas.height = Math.max(1, Math.round(bmp.height * k))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { data: img.data, width: img.width, height: img.height }
}

/** Clean, crop to the strokes, downscale to ≤ MAX_WIDTH and export a PNG. null = no strokes at this threshold. */
export async function toSignaturePng(src: Pixels, threshold: number): Promise<Blob | null> {
  const r = cleanSignature(src, threshold)
  if (!r) return null
  const full = document.createElement('canvas')
  full.width = src.width
  full.height = src.height
  const fctx = full.getContext('2d')
  if (!fctx) throw new Error('no canvas')
  fctx.putImageData(new ImageData(new Uint8ClampedArray(r.pixels), src.width, src.height), 0, 0)
  const k = Math.min(1, MAX_WIDTH / r.box.w)
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(r.box.w * k))
  out.height = Math.max(1, Math.round(r.box.h * k))
  const octx = out.getContext('2d')
  if (!octx) throw new Error('no canvas')
  octx.drawImage(full, r.box.x, r.box.y, r.box.w, r.box.h, 0, 0, out.width, out.height)
  return new Promise((resolve) => out.toBlob((b) => resolve(b), 'image/png'))
}
