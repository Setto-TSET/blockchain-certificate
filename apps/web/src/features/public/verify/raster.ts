import type { Affine, Box } from './image'
import type { Kind } from './intake'

/**
 * Browser-only decoding (D-035): images through createImageBitmap, PDFs through pdf.js (loaded on demand, so
 * pages other than /verify never download it). Everything stays on the device.
 */
export type Raster = { data: Uint8ClampedArray; width: number; height: number }
/** A run of text of a PDF and where it is printed (fractions of the page). */
export type TextLine = { text: string; box: Box }
export type Page = { image: Raster; text: string | null; lines: TextLine[] }

const MAX_SIDE = 2400 // enough for a QR code on a phone photo; bigger only costs time
export const PDF_WIDTH = 1684 // 2× the template's 842 pt width

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas unavailable')
  ctx.fillStyle = '#fff' // paper, also under transparent PNG pixels
  ctx.fillRect(0, 0, w, h)
  return { c, ctx }
}

async function decodeImage(bytes: Uint8Array, kind: Exclude<Kind, 'pdf'>): Promise<Page> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: `image/${kind}` }), { imageOrientation: 'from-image' })
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * k)
  const h = Math.round(bmp.height * k)
  const { ctx } = canvas(w, h)
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return { image: ctx.getImageData(0, 0, w, h), text: null, lines: [] }
}

// The legacy build carries polyfills: the modern one needs JS features (e.g. Map#getOrInsertComputed) that
// many phones and older desktop browsers do not have yet.
let pdfjs: Promise<typeof import('pdfjs-dist')> | null = null
function loadPdfjs() {
  pdfjs ??= Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default
    return lib
  })
  return pdfjs
}

/** First page only: every CertChain certificate is one page. */
async function decodePdf(bytes: Uint8Array): Promise<Page> {
  const lib = await loadPdfjs()
  // A copy keeps the caller's bytes intact (pdf.js transfers the buffer to its worker). No XFA, no wasm decoders.
  // Letters are drawn as shapes, not by the font engine of the device: that one moves and thickens them differently on
  // Windows, Linux and phones, enough for a picture of a real certificate to look altered.
  const task = lib.getDocument({ data: bytes.slice(), enableXfa: false, useWasm: false, disableFontFace: true, stopAtErrors: false })
  try {
    const doc = await task.promise
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: PDF_WIDTH / base.width })
    const { c, ctx } = canvas(Math.round(viewport.width), Math.round(viewport.height))
    await page.render({ canvas: c, canvasContext: ctx, viewport }).promise
    const content = await page.getTextContent()
    const text = content.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join('')
    const lines = content.items.flatMap((i): TextLine[] => {
      if (!('str' in i) || !i.str.trim()) return []
      const [, , cx, cy, x, y] = lib.Util.transform(viewport.transform, i.transform) as number[]
      const size = Math.hypot(cx!, cy!)
      // Room above the baseline for a vowel with a tone mark on it, and below it for ุ and ู.
      return [{ text: i.str, box: { x0: (x! - 6) / c.width, y0: (y! - size * 1.05) / c.height, x1: (x! + i.width * viewport.scale + 6) / c.width, y1: (y! + size * 0.35) / c.height } }]
    })
    return { image: ctx.getImageData(0, 0, c.width, c.height), text, lines }
  } finally {
    await task.destroy()
  }
}

export function decode(bytes: Uint8Array, kind: Kind): Promise<Page> {
  return kind === 'pdf' ? decodePdf(bytes) : decodeImage(bytes, kind)
}

/** Scale to `w` wide, keeping the aspect ratio. */
export function resize(img: Raster, w: number): Raster {
  const h = Math.max(1, Math.round((img.height * w) / img.width))
  const src = canvas(img.width, img.height)
  src.ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
  const out = canvas(w, h)
  out.ctx.imageSmoothingQuality = 'high'
  out.ctx.drawImage(src.c, 0, 0, w, h)
  return out.ctx.getImageData(0, 0, w, h)
}

/** Draw `img` through `m` (copy pixels → original pixels) onto a w×h white page. */
export function warp(img: Raster, m: Affine, w: number, h: number): Raster {
  const src = canvas(img.width, img.height)
  src.ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
  const out = canvas(w, h)
  out.ctx.imageSmoothingQuality = 'high'
  out.ctx.setTransform(...m)
  out.ctx.drawImage(src.c, 0, 0)
  out.ctx.setTransform(1, 0, 0, 1, 0, 0)
  return out.ctx.getImageData(0, 0, w, h)
}

/** Replace each box by a few averaged cells drawn back smoothly: the detail is gone from the pixels, not just covered. */
export function pixelate(img: Raster, boxes: Box[]): Raster {
  const out = canvas(img.width, img.height)
  out.ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
  const cell = img.width / 40
  for (const b of boxes) {
    const [x, y] = [Math.floor(b.x0 * img.width), Math.floor(b.y0 * img.height)]
    const [w, h] = [Math.ceil(b.x1 * img.width) - x, Math.ceil(b.y1 * img.height) - y]
    const [cols, rows] = [Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(h / cell))]
    const px = out.ctx.getImageData(x, y, w, h).data
    const sum = new Float64Array(cols * rows * 4)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = (Math.floor((j * rows) / h) * cols + Math.floor((i * cols) / w)) * 4
      const p = (j * w + i) * 4
      sum[c] += px[p]!; sum[c + 1] += px[p + 1]!; sum[c + 2] += px[p + 2]!; sum[c + 3] += 1
    }
    const small = canvas(cols, rows)
    small.ctx.putImageData(new ImageData(Uint8ClampedArray.from(sum, (v, k) => (k % 4 === 3 ? 255 : v / sum[k - (k % 4) + 3]!)), cols, rows), 0, 0)
    out.ctx.imageSmoothingQuality = 'high'
    out.ctx.drawImage(small.c, x, y, w, h)
  }
  return { data: out.ctx.getImageData(0, 0, img.width, img.height).data, width: img.width, height: img.height }
}
