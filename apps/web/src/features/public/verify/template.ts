import type { VerifyCertificate } from '../../../services/verify'
import type { Box, Point, Region } from './image'
import type { TextLine } from './raster'
import { idFromText, normalizeThai } from './text'

/**
 * Usual places of the fields, as fractions of the page, for an original whose text is part of a picture (a design
 * of the institution, a scan). Everything else is checked where its own text is: see printedFields.
 */
export const FIELDS: Region[] = [
  { name: 'สถาบันผู้ออก', box: { x0: 0.15, y0: 0.125, x1: 0.85, y1: 0.175 } },
  { name: 'ผู้รับ', box: { x0: 0.12, y0: 0.375, x1: 0.88, y1: 0.45 } },
  { name: 'ชื่อกิจกรรม/หลักสูตร', box: { x0: 0.08, y0: 0.52, x1: 0.92, y1: 0.578 } },
  { name: 'วันที่ออก', box: { x0: 0.25, y0: 0.61, x1: 0.75, y1: 0.65 } },
  { name: 'รหัสเกียรติบัตร', box: { x0: 0.05, y0: 0.892, x1: 0.6, y1: 0.922 } },
]

type Known = Pick<VerifyCertificate, 'recipient_name' | 'activity_name'> & { institution: { name: string } }

/**
 * What to compare on a copy, taken from the text of the original itself: the templates (render.ts) print the same
 * fields in different places, and a logo moves them. Every line down to the date counts, then the certificate code.
 * The signer under the date does not: people sign across that name.
 */
export function printedFields(lines: readonly TextLine[], c: Known | null): Region[] {
  const known = [['ผู้รับ', c?.recipient_name], ['ชื่อกิจกรรม/หลักสูตร', c?.activity_name], ['สถาบันผู้ออก', c?.institution.name]] as const
  const isDate = (t: string) => t.startsWith(normalizeThai('ให้ไว้ ณ วันที่'))
  const nameOf = (text: string): string => {
    const t = normalizeThai(text)
    if (isDate(t)) return 'วันที่ออก'
    if (idFromText(text)) return 'รหัสเกียรติบัตร'
    // The line can hold more than the value (the verb before it), or a part of it (a long one that wraps).
    return known.find(([, v]) => v && (t.includes(normalizeThai(v)) || normalizeThai(v).includes(t)))?.[0] ?? 'ข้อความบนเกียรติบัตร'
  }
  const date = lines.findIndex((l) => isDate(normalizeThai(l.text)))
  const used = lines.filter((l, i) => !/^https?:/.test(l.text) && (date < 0 || i <= date || idFromText(l.text)))
  return [...used.map((l) => ({ name: nameOf(l.text), box: l.box })), ...(date < 0 ? FIELDS : [])]
}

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
