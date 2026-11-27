import type { Region } from './image'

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
