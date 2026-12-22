import type { Box, Point, Region } from './image'

/**
 * Where the fixed template (D-018, apps/api/src/lib/render.ts) prints each field, as fractions of the page
 * (842×595 pt, origin top-left). A copy whose field differs here is a different certificate, whatever its QR says.
 * Keep in sync with render.ts if the template moves.
 */
export const FIELDS: Region[] = [
  { name: 'สถาบันผู้ออก', box: { x0: 0.15, y0: 0.125, x1: 0.85, y1: 0.175 } },
  { name: 'ผู้รับ', box: { x0: 0.12, y0: 0.375, x1: 0.88, y1: 0.45 } },
  { name: 'ชื่อกิจกรรม/หลักสูตร', box: { x0: 0.08, y0: 0.52, x1: 0.92, y1: 0.578 } },
  { name: 'วันที่ออก', box: { x0: 0.25, y0: 0.61, x1: 0.75, y1: 0.65 } },
  { name: 'รหัสเกียรติบัตร', box: { x0: 0.05, y0: 0.892, x1: 0.6, y1: 0.922 } },
]

/** The two footer lines that print the verify link and the certificate code (render.ts `left(url…)`, `left(รหัสเกียรติบัตร…)`). */
const CODE_LINES: Box = { x0: 0.04, y0: 0.853, x1: 0.805, y1: 0.93 }

/** What to blur on a public preview (D-081): the QR code with a margin, and the printed code when the page has one. */
export function codeAreas(corners: readonly Point[], page: { width: number; height: number }, printed: boolean): Box[] {
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const pad = (Math.max(...xs) - Math.min(...xs)) * 0.12
  const qr: Box = {
    x0: Math.max(0, (Math.min(...xs) - pad) / page.width), y0: Math.max(0, (Math.min(...ys) - pad) / page.height),
    x1: Math.min(1, (Math.max(...xs) + pad) / page.width), y1: Math.min(1, (Math.max(...ys) + pad) / page.height),
  }
  return printed ? [qr, CODE_LINES] : [qr]
}
