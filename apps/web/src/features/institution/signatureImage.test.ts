import { describe, expect, it } from 'vitest'
import { cleanSignature, SIGNATURE_INK, type Pixels } from './signatureImage'

/** width×height image filled with `bg`, with `ink` pixels at the given [x, y]. */
function img(width: number, height: number, bg: number[], dots: [number, number, number[]][] = []): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set(bg, i * 4)
  for (const [x, y, c] of dots) data.set(c, (y * width + x) * 4)
  return { data, width, height }
}
const at = (p: Uint8ClampedArray, w: number, x: number, y: number) => Array.from(p.slice((y * w + x) * 4, (y * w + x) * 4 + 4))
const PAPER = [245, 242, 235, 255]
const PEN = [20, 30, 120, 255]

describe('cleanSignature', () => {
  it('paper becomes transparent, pen strokes become solid ink', () => {
    const r = cleanSignature(img(40, 30, PAPER, [[20, 15, PEN]]), 170)!
    expect(at(r.pixels, 40, 0, 0)[3]).toBe(0)
    expect(at(r.pixels, 40, 20, 15)).toEqual([...SIGNATURE_INK, 255])
  })
  it('crops to the strokes with padding, clamped to the image', () => {
    expect(cleanSignature(img(40, 30, PAPER, [[20, 15, PEN], [22, 16, PEN]]), 170)!.box).toEqual({ x: 12, y: 7, w: 19, h: 18 })
    expect(cleanSignature(img(40, 30, PAPER, [[1, 1, PEN]]), 170)!.box).toEqual({ x: 0, y: 0, w: 10, h: 10 })
  })
  it('keeps edges smooth: alpha fades in just below the threshold', () => {
    const grey = (v: number) => [v, v, v, 255]
    const r = cleanSignature(img(4, 1, PAPER, [[0, 0, grey(160)], [1, 0, grey(150)], [2, 0, grey(171)], [3, 0, PEN]]), 170)!
    const a = [0, 1, 2].map((x) => at(r.pixels, 4, x, 0)[3]!)
    expect(a[0]).toBeGreaterThan(0)
    expect(a[0]).toBeLessThan(a[1]!)
    expect(a[1]).toBeLessThan(255)
    expect(a[2]).toBe(0)
  })
  it('faint speckles do not widen the crop', () => {
    const r = cleanSignature(img(40, 30, PAPER, [[20, 15, PEN], [0, 0, [160, 160, 160, 255]]]), 170)!
    expect(r.box).toEqual({ x: 12, y: 7, w: 17, h: 17 })
  })
  it('a higher threshold keeps lighter (pencil) strokes', () => {
    const pencil = img(10, 10, PAPER, [[5, 5, [120, 120, 120, 255]]])
    expect(cleanSignature(pencil, 140)).toBeNull()
    expect(cleanSignature(pencil, 220)).not.toBeNull()
  })
  it('null when nothing is left (blank paper, or a transparent image)', () => {
    expect(cleanSignature(img(10, 10, PAPER), 170)).toBeNull()
    expect(cleanSignature(img(10, 10, [0, 0, 0, 0]), 170)).toBeNull()
  })
})
