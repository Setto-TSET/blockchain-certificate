/**
 * Pixel comparison of a copy against the original certificate (D-035). Pure functions over grayscale arrays so
 * they run in tests and in a worker alike; the browser-only parts (decoding, warping) live in raster.ts.
 */
export type Gray = { w: number; h: number; px: Float32Array }
export type Point = { x: number; y: number }
export type Affine = [a: number, b: number, c: number, d: number, e: number, f: number] // canvas setTransform order
export type Box = { x0: number; y0: number; x1: number; y1: number } // fractions of the page, 0..1

export const WORK_WIDTH = 512
export const GRID = { cols: 16, rows: 12 }

/** Area-average downscale of RGBA pixels to `outW` wide grayscale (the downscale also smooths JPEG noise). */
export function toGray(img: { data: Uint8ClampedArray; width: number; height: number }, outW = WORK_WIDTH): Gray {
  const outH = Math.max(1, Math.round((img.height * outW) / img.width))
  const px = new Float32Array(outW * outH)
  const n = new Float32Array(outW * outH)
  const sx = outW / img.width
  const sy = outH / img.height
  for (let y = 0; y < img.height; y++) {
    const oy = Math.min(outH - 1, Math.floor(y * sy))
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4
      const a = img.data[i + 3]! / 255
      // Transparent pixels are paper, not black.
      const lum = (0.299 * img.data[i]! + 0.587 * img.data[i + 1]! + 0.114 * img.data[i + 2]!) * a + 255 * (1 - a)
      const o = oy * outW + Math.min(outW - 1, Math.floor(x * sx))
      px[o]! += lum
      n[o]! += 1
    }
  }
  for (let i = 0; i < px.length; i++) px[i] = n[i] ? px[i]! / n[i]! : 255
  return { w: outW, h: outH, px }
}

/** Map the 2nd..98th percentile to 0..255 so a photo's lighting and paper colour do not count as differences. */
export function stretch(g: Gray): Gray {
  const sorted = Float32Array.from(g.px).sort()
  const lo = sorted[Math.floor(sorted.length * 0.02)]!
  const hi = sorted[Math.floor(sorted.length * 0.98)]!
  const span = Math.max(1, hi - lo)
  return { ...g, px: g.px.map((v) => Math.min(255, Math.max(0, ((v - lo) * 255) / span))) }
}

/** Box blur (radius r, two passes ≈ gaussian) so a misalignment of a pixel or two does not dominate. */
export function blur(g: Gray, r = 1): Gray {
  const pass = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(src.length)
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        let s = 0
        let c = 0
        for (let k = -r; k <= r; k++) {
          const xx = horizontal ? x + k : x
          const yy = horizontal ? y : y + k
          if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) continue
          s += src[yy * g.w + xx]!
          c++
        }
        out[y * g.w + x] = s / c
      }
    return out
  }
  let px = g.px
  for (let i = 0; i < 2; i++) px = pass(pass(px, true), false)
  return { ...g, px }
}

const C1 = (0.01 * 255) ** 2
const C2 = (0.03 * 255) ** 2

type Stats = { ma: number; mb: number; va: number; vb: number; cov: number }

function stats(a: Gray, b: Gray, x0: number, y0: number, x1: number, y1: number, dx = 0, dy = 0): Stats {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const bx = x + dx
      const by = y + dy
      const va = a.px[y * a.w + x]!
      const vb = bx >= 0 && by >= 0 && bx < b.w && by < b.h ? b.px[by * b.w + bx]! : 255
      n++; sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb
    }
  if (!n) return { ma: 0, mb: 0, va: 0, vb: 0, cov: 0 }
  const ma = sa / n
  const mb = sb / n
  return { ma, mb, va: saa / n - ma * ma, vb: sbb / n - mb * mb, cov: sab / n - ma * mb }
}

const ssimOf = ({ ma, mb, va, vb, cov }: Stats) => ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2))

/** SSIM of a box (page fractions) of `a` against the same box of `b`. */
export function ssimBox(a: Gray, b: Gray, box: Box): number {
  return ssimOf(stats(a, b, Math.floor(box.x0 * a.w), Math.floor(box.y0 * a.h), Math.ceil(box.x1 * a.w), Math.ceil(box.y1 * a.h)))
}

/**
 * Integer shift of `b` that best lines it up with `a` (normalised cross-correlation of the whole page).
 * Fixes the leftover error of the QR-based warp.
 */
export function bestShift(a: Gray, b: Gray, max = 6): Point {
  let best = { x: 0, y: 0 }
  let bestScore = -Infinity
  const m = max
  for (let dy = -max; dy <= max; dy++)
    for (let dx = -max; dx <= max; dx++) {
      const s = stats(a, b, m, m, a.w - m, a.h - m, dx, dy)
      const ncc = s.cov / Math.sqrt(Math.max(1e-6, s.va * s.vb))
      if (ncc > bestScore) {
        bestScore = ncc
        best = { x: dx, y: dy }
      }
    }
  return best
}

/** Resample `g` scaled by `s` and rotated by `rad` about its centre (bilinear), white outside. */
export function scaleRotate(g: Gray, s: number, rad: number): Gray {
  if (s === 1 && rad === 0) return g
  const px = new Float32Array(g.px.length)
  const cx = g.w / 2
  const cy = g.h / 2
  const cos = Math.cos(-rad) / s
  const sin = Math.sin(-rad) / s
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const sx = (x - cx) * cos - (y - cy) * sin + cx
      const sy = (x - cx) * sin + (y - cy) * cos + cy
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      if (x0 < 0 || y0 < 0 || x0 + 1 >= g.w || y0 + 1 >= g.h) {
        px[y * g.w + x] = 255
        continue
      }
      const fx = sx - x0
      const fy = sy - y0
      const i = y0 * g.w + x0
      px[y * g.w + x] =
        g.px[i]! * (1 - fx) * (1 - fy) + g.px[i + 1]! * fx * (1 - fy) + g.px[i + g.w]! * (1 - fx) * fy + g.px[i + g.w + 1]! * fx * fy
    }
  return { ...g, px }
}

function ncc(a: Gray, b: Gray, m: number): number {
  const s = stats(a, b, m, m, a.w - m, a.h - m)
  return s.cov / Math.sqrt(Math.max(1e-6, s.va * s.vb))
}

/**
 * The QR code is small, so a warp from its corners can be off by a little scale or rotation across the page.
 * Coordinate descent over shift, scale (±3%) and rotation (±1.5°) on blurred copies, keeping whatever correlates best.
 */
export type Fit = { s: number; r: number; d: Point }

/** Apply a fit found at one resolution to an image `k` times as wide. */
export function applyFit(g: Gray, f: Fit, k = 1): Gray {
  return shift(scaleRotate(g, f.s, f.r), { x: Math.round(f.d.x * k), y: Math.round(f.d.y * k) })
}

export function refine(a: Gray, b: Gray): Fit {
  const A = blur(a)
  const B = blur(b)
  let p: Fit = { s: 1, r: 0, d: { x: 0, y: 0 } }
  const score = (q: typeof p) => ncc(A, shift(scaleRotate(B, q.s, q.r), q.d), 8)
  let best = score(p)
  const steps = [
    { scale: [0.97, 0.98, 0.99, 0.995, 1.005, 1.01, 1.02, 1.03], deg: [-1.5, -1, -0.5, -0.25, 0.25, 0.5, 1, 1.5] },
    { scale: [0.99, 0.995, 1.005, 1.01], deg: [-0.5, -0.25, 0.25, 0.5] },
    { scale: [0.998, 0.999, 1.001, 1.002], deg: [-0.1, -0.05, 0.05, 0.1] },
  ]
  for (const step of steps) {
    const d = bestShift(A, scaleRotate(B, p.s, p.r))
    if (score({ ...p, d }) > best) { p = { ...p, d }; best = score(p) }
    for (const s of step.scale.map((k) => p.s * k)) {
      const v = score({ ...p, s })
      if (v > best) { best = v; p = { ...p, s } }
    }
    for (const r of step.deg.map((deg) => p.r + (deg * Math.PI) / 180)) {
      const v = score({ ...p, r })
      if (v > best) { best = v; p = { ...p, r } }
    }
  }
  return p
}

export function shift(g: Gray, d: Point): Gray {
  if (!d.x && !d.y) return g
  const px = new Float32Array(g.px.length).fill(255)
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const sx = x + d.x
      const sy = y + d.y
      if (sx >= 0 && sy >= 0 && sx < g.w && sy < g.h) px[y * g.w + x] = g.px[sy * g.w + sx]!
    }
  return { ...g, px }
}

/**
 * Affine transform (canvas order) taking three points of the copy onto the matching points of the original:
 * x' = a·x + c·y + e, y' = b·x + d·y + f.
 */
export function affineFrom3(src: [Point, Point, Point], dst: [Point, Point, Point]): Affine {
  const [p0, p1, p2] = src
  const det = (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y)
  if (Math.abs(det) < 1e-9) throw new Error('degenerate points')
  const solve = (v0: number, v1: number, v2: number): [number, number, number] => {
    const m = ((v1 - v0) * (p2.y - p0.y) - (v2 - v0) * (p1.y - p0.y)) / det
    const n = ((p1.x - p0.x) * (v2 - v0) - (p2.x - p0.x) * (v1 - v0)) / det
    return [m, n, v0 - m * p0.x - n * p0.y]
  }
  const [a, c, e] = solve(dst[0].x, dst[1].x, dst[2].x)
  const [b, d, f] = solve(dst[0].y, dst[1].y, dst[2].y)
  return [a, b, c, d, e, f]
}

export type Tile = { col: number; row: number; ssim: number; content: boolean; differs: boolean }
export type Region = { name: string; box: Box }
export type ImageCompare = {
  /** Share of the original's printed tiles that match (0..1). */
  score: number
  tiles: Tile[]
  /** `diff`: how far the worst spot of the field is from the original, in units of the field's own contrast. */
  regions: { name: string; diff: number; ok: boolean }[]
}

export const TILE_OK = 0.6
/**
 * Measured on all four templates (D-094): pictures of real certificates down to 40% size, blurred or turned, stay
 * below 0.7; changing one letter or digit gives 1.2 or more. Only a stroke as small as ื against ี goes unseen.
 */
export const FIELD_MAX_DIFF = 0.9
const CONTENT_VAR = 40 // variance above this = something is printed in the tile
const FIELD_MARGIN = 12 // px of the copy kept around a field, so it can be moved into place
const FIELD_WIN = 8 // px; 4 pt of the template, about one stroke of a small letter
const MIN_CONTRAST = 20 // a field with less ink than this is blank: noise on the paper is not a difference

/** The page around a box, white outside the page. */
function crop(g: Gray, x0: number, y0: number, w: number, h: number): Gray {
  const px = new Float32Array(w * h).fill(255)
  for (let y = Math.max(0, -y0); y < h && y0 + y < g.h; y++)
    for (let x = Math.max(0, -x0); x < w && x0 + x < g.w; x++) px[y * w + x] = g.px[(y0 + y) * g.w + x0 + x]!
  return { w, h, px }
}

function gauss(g: Gray, sigma: number): Gray {
  const r = Math.ceil(sigma * 2.5)
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)))
  const total = k.reduce((a, b) => a + b)
  const pass = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(src.length)
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        let v = 0
        for (let i = -r; i <= r; i++) {
          const xx = horizontal ? Math.min(g.w - 1, Math.max(0, x + i)) : x
          const yy = horizontal ? y : Math.min(g.h - 1, Math.max(0, y + i))
          v += k[i + r]! * src[yy * g.w + xx]!
        }
        out[y * g.w + x] = v / total
      }
    return out
  }
  return { ...g, px: pass(pass(g.px, true), false) }
}

/** Where a field sits in the copy: moved by (x, y), and by (±sx, ±sy) more at its right and left ends. */
type Place = [x: number, y: number, sx: number, sy: number]

/** The field out of a crop that has FIELD_MARGIN around it (bilinear), white outside. */
function placed(b: Gray, [px, py, sx, sy]: Place, w: number, h: number): Gray {
  const out = new Float32Array(w * h).fill(255)
  for (let x = 0; x < w; x++) {
    const u = (2 * x) / w - 1
    const bx = x + FIELD_MARGIN + px + sx * u
    const x0 = Math.floor(bx)
    const fx = bx - x0
    if (x0 < 0 || x0 + 1 >= b.w) continue
    for (let y = 0; y < h; y++) {
      const by = y + FIELD_MARGIN + py + sy * u
      const y0 = Math.floor(by)
      const fy = by - y0
      if (y0 < 0 || y0 + 1 >= b.h) continue
      const i = y0 * b.w + x0
      out[y * w + x] = b.px[i]! * (1 - fx) * (1 - fy) + b.px[i + 1]! * fx * (1 - fy) + b.px[i + b.w]! * (1 - fx) * fy + b.px[i + b.w + 1]! * fx * fy
    }
  }
  return { w, h, px: out }
}

/**
 * How different the worst spot of a field is. The field is lined up as a whole, never letter by letter, and the
 * original is softened until it is as soft as the copy: otherwise every edge of a small or unfocused picture
 * counts as a difference and hides a changed digit.
 */
export function fieldDiff(original: Gray, copy: Gray, box: Box): number {
  const x0 = Math.floor(box.x0 * original.w)
  const y0 = Math.floor(box.y0 * original.h)
  const w = Math.ceil(box.x1 * original.w) - x0
  const h = Math.ceil(box.y1 * original.h) - y0
  const sharp = crop(original, x0, y0, w, h)
  const b = gauss(crop(copy, x0 - FIELD_MARGIN, y0 - FIELD_MARGIN, w + 2 * FIELD_MARGIN, h + 2 * FIELD_MARGIN), 1)
  let a = gauss(sharp, 1.5)
  const match = (g: Gray, c: Gray) => ncc(g, c, 0)

  let place: Place = [0, 0, 0, 0]
  let best = -Infinity
  const consider = (p: Place) => {
    const v = match(a, placed(b, p, w, h))
    if (v <= best + 1e-5) return false
    best = v
    place = p
    return true
  }
  const settle = (steps: number[]) => {
    for (const step of steps)
      for (let moved = true, n = 0; moved && n < 12; n++) {
        moved = false
        for (let i = 0; i < 4; i++)
          for (const d of [-step, step]) {
            const p: Place = [...place]
            p[i]! += d
            if (Math.abs(p[2]) <= 5 && Math.abs(p[3]) <= 5 && consider(p)) moved = true
          }
      }
  }
  const contrast = Math.sqrt(stats(a, a, 0, 0, w, h).va)
  // Nothing to line up on a blank field: moving it would only dodge whatever was added there.
  if (contrast >= MIN_CONTRAST) {
    for (let y = -8; y <= 8; y += 2) for (let x = -8; x <= 8; x += 2) consider([x, y, 0, 0])
    settle([1, 0.5])
    const there = placed(b, place, w, h)
    for (const sigma of [1, 1.25, 1.8, 2.2, 2.7, 3.3, 4]) {
      const softer = gauss(sharp, sigma)
      const v = match(softer, there)
      if (v > best) { best = v; a = softer }
    }
    settle([0.5, 0.25, 0.125])
  }

  const c = placed(b, place, w, h)
  const s = stats(a, c, 0, 0, w, h)
  // Ink may be paler or darker in the copy, but never so pale that added ink disappears.
  const gain = Math.min(2, Math.max(0.5, s.cov / Math.max(1e-6, s.vb)))
  let worst = 0
  for (let y = 0; y + FIELD_WIN <= h; y += 2)
    for (let x = 0; x + FIELD_WIN <= w; x += 2) {
      let sum = 0
      for (let j = y; j < y + FIELD_WIN; j++)
        for (let i = x; i < x + FIELD_WIN; i++) sum += (a.px[j * w + i]! - s.ma - gain * (c.px[j * w + i]! - s.mb)) ** 2
      worst = Math.max(worst, sum)
    }
  return Math.sqrt(worst) / FIELD_WIN / Math.max(MIN_CONTRAST, contrast)
}

/**
 * Both pairs must already be the same size and lined up (warped onto the original's frame): `original`/`copy`
 * at WORK_WIDTH for the page grid, `fine` at the original's full size for the fields.
 */
export function compareImages(original: Gray, copy: Gray, regions: Region[], fine: { original: Gray; copy: Gray } = { original, copy }): ImageCompare {
  const a = blur(stretch(original))
  const b = blur(stretch(copy))
  const tw = a.w / GRID.cols
  const th = a.h / GRID.rows
  const tiles: Tile[] = []
  for (let row = 0; row < GRID.rows; row++)
    for (let col = 0; col < GRID.cols; col++) {
      const s = stats(a, b, Math.floor(col * tw), Math.floor(row * th), Math.floor((col + 1) * tw), Math.floor((row + 1) * th))
      const content = s.va > CONTENT_VAR
      const ssim = ssimOf(s)
      // A blank tile of the original that now has ink (a signature, a stamp) is a difference to show, not a mismatch.
      tiles.push({ col, row, ssim, content, differs: content ? ssim < TILE_OK : s.vb > CONTENT_VAR })
    }
  const printed = tiles.filter((t) => t.content)
  const score = printed.length ? printed.filter((t) => t.ssim >= TILE_OK).length / printed.length : 0
  const fa = stretch(fine.original)
  const fb = stretch(fine.copy)
  return {
    score,
    tiles,
    regions: regions.map((r) => {
      const diff = fieldDiff(fa, fb, r.box)
      return { name: r.name, diff, ok: diff <= FIELD_MAX_DIFF }
    }),
  }
}

type Pixels = { data: Uint8ClampedArray; width: number; height: number }

/** The whole comparison of two pages of the same size: a second or two of sums, so the page runs it in a worker (compare.ts). */
export function comparePages(original: Pixels, lined: Pixels, regions: Region[]): ImageCompare {
  const a = toGray(original)
  const b = toGray(lined)
  const fit = refine(a, b)
  const { width } = original
  return compareImages(a, applyFit(b, fit), regions, {
    original: toGray(original, width),
    copy: applyFit(toGray(lined, width), fit, width / WORK_WIDTH),
  })
}
