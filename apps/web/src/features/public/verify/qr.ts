import jsQR from 'jsqr'
import { parseCode } from '../../../services/verify'
import type { Point } from './image'
import { resize, type Raster } from './raster'

/**
 * Reads the CertChain QR code from a page image (D-035). Only a code that parses as one of our verify links or
 * codes counts, so any other QR code in a photo is ignored. Corners come back in the image's own pixels.
 */
export type QrHit = { id: string; corners: [tl: Point, tr: Point, bl: Point] }

function crop(img: Raster, x0: number, y0: number, w: number, h: number): Raster {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) data.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + w) * 4), y * w * 4)
  return { data, width: w, height: h }
}

// jsQR's binariser misses some blurred or noisy photos at full size that it reads once scaled down, and the
// modules of a small image (a thumbnail, a chat-app copy) need scaling up.
const scalesFor = (img: Raster) => (img.width < 700 ? [1, 2, 0.5] : [1, 0.5, 0.35])

function scan(img: Raster, x0: number, y0: number, scales = scalesFor(img)): QrHit | null {
  for (const k of scales) {
    const w = Math.round(img.width * k)
    if (w < 120 || w > 4000) continue
    const src = k === 1 ? img : resize(img, w)
    const r = jsQR(src.data, src.width, src.height, { inversionAttempts: 'attemptBoth' })
    if (!r) continue
    const code = parseCode(r.data)
    if (!code || !('id' in code)) continue
    const at = (p: Point): Point => ({ x: p.x / (src.width / img.width) + x0, y: p.y / (src.height / img.height) + y0 })
    return { id: code.id, corners: [at(r.location.topLeftCorner), at(r.location.topRightCorner), at(r.location.bottomLeftCorner)] }
  }
  return null
}

/** The template prints the code bottom-right, so that quarter is tried first (smaller = faster and fewer false finds). */
export function readQr(img: Raster): QrHit | null {
  const w = Math.floor(img.width / 2)
  const h = Math.floor(img.height / 2)
  return (
    scan(crop(img, img.width - w, img.height - h, w, h), img.width - w, img.height - h) ??
    scan(img, 0, 0) ??
    // A photo taken upside down or sideways puts the code elsewhere: the other quarters.
    scan(crop(img, 0, 0, w, h), 0, 0, [1]) ??
    scan(crop(img, img.width - w, 0, w, h), img.width - w, 0, [1]) ??
    scan(crop(img, 0, img.height - h, w, h), 0, img.height - h, [1])
  )
}
