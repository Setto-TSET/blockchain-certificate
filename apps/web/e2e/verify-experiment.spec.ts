/// <reference lib="dom" />
import { test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Robustness experiment for the thesis (D-035, THESIS_MAP ch. 4): how /verify grades copies of certificate c1
 * as they are compressed, shrunk, rotated, signed over, or forged. Not part of CI; run it on purpose:
 *   RUN_EXPERIMENT=1 pnpm -C apps/web exec playwright test e2e/verify-experiment.spec.ts
 * Writes docs/experiments/verify-robustness.md. Uses the real pipeline in demo mode (no network).
 */
test.skip(!process.env.RUN_EXPERIMENT, 'set RUN_EXPERIMENT=1 to run')
test.setTimeout(15 * 60_000)

const ROOT = join(import.meta.dirname, '../../..')
const ID = '00000000-0000-4000-8000-0000000000c1'
const ACTIVITY = 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5'
const INST = 'วิทยาลัยเทคโนโลยีตัวอย่าง'

function render(name: string, recipient: string, activity = ACTIVITY, date = '2026-10-16'): string {
  const dir = mkdtempSync(join(tmpdir(), 'verify-exp-'))
  const out = join(dir, `${name}.pdf`)
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/render-sample.ts', out, ID, recipient, activity, INST, date], { cwd: join(ROOT, 'apps/api') })
  return readFileSync(out).toString('base64')
}

type Row = { group: string; variant: string; expected: string; level: string; score: number | null; field: number | null; worst: string; ms: number }

test('verify robustness', async ({ page }) => {
  const original = readFileSync(join(ROOT, 'apps/web/public/demo/certificate.pdf')).toString('base64')
  const forgeries = {
    'ชื่อผู้รับคนละคน': render('f1', 'สมชาย ปลอมแปลง'),
    'แก้สระ 1 ตัวในชื่อ (ใจดี→ใจดิ)': render('f2', 'ธนกร ใจดิ'),
    'แก้ชื่อกิจกรรม (รุ่นที่ 5→6)': render('f3', 'ธนกร ใจดี', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 6'),
    'แก้วันที่ (16→18)': render('f4', 'ธนกร ใจดี', ACTIVITY, '2026-10-18'),
  }
  await page.goto('/verify')

  const rows: Row[] = await page.evaluate(async ({ original, forgeries }) => {
    const { checkFiles } = await import('/src/features/public/verify/pipeline.ts' as string)
    const { decode } = await import('/src/features/public/verify/raster.ts' as string)
    const { verifyBatch } = await import('/src/services/verify.ts' as string)
    const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
    const ask = (b: { doc_hashes: string[]; ids: string[] }) => verifyBatch(b, '')

    // Page bitmap of a PDF at 150 dpi (1754 px wide, like a scanner).
    const bitmap = async (pdf: Uint8Array) => {
      const p = await decode(pdf, 'pdf')
      const c = document.createElement('canvas')
      c.width = 1754
      c.height = Math.round((p.image.height * 1754) / p.image.width)
      const big = document.createElement('canvas')
      big.width = p.image.width
      big.height = p.image.height
      big.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.image.data), p.image.width, p.image.height), 0, 0)
      c.getContext('2d')!.drawImage(big, 0, 0, c.width, c.height)
      return c
    }
    const jpeg = (c: HTMLCanvasElement, q: number) => new Promise<Uint8Array>((r) => c.toBlob(async (b) => r(new Uint8Array(await b!.arrayBuffer())), 'image/jpeg', q))
    const transform = (src: HTMLCanvasElement, f: (ctx: CanvasRenderingContext2D, c: HTMLCanvasElement) => void, w = src.width, h = src.height) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#6b6157'
      ctx.fillRect(0, 0, w, h)
      f(ctx, c)
      return c
    }
    const signature = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, stroke: number) => {
      ctx.strokeStyle = '#1a2a7a'
      ctx.lineWidth = stroke
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let i = 1; i <= 8; i++) ctx.quadraticCurveTo(x + (w * (i - 0.5)) / 8, y + (i % 2 ? -1 : 1) * w * 0.12, x + (w * i) / 8, y)
      ctx.stroke()
    }

    const base = await bitmap(b64(original))
    const cases: { group: string; variant: string; expected: string; file: () => Promise<{ name: string; bytes: Uint8Array }> }[] = []
    const add = (group: string, variant: string, expected: string, file: () => Promise<Uint8Array>, ext = 'jpg') =>
      cases.push({ group, variant, expected, file: async () => ({ name: `${variant}.${ext}`, bytes: await file() }) })

    add('ต้นฉบับ', 'ไฟล์ต้นฉบับ', 'original', async () => b64(original), 'pdf')
    for (const q of [0.9, 0.6, 0.3, 0.15, 0.05]) add('บีบอัด JPEG', `คุณภาพ ${Math.round(q * 100)}`, 'similar', () => jpeg(base, q))
    for (const k of [0.75, 0.5, 0.35, 0.25, 0.15])
      add('ย่อขนาด', `${Math.round(k * 100)}% (${Math.round(1754 * k)} px)`, 'similar', () => jpeg(transform(base, (ctx, c) => ctx.drawImage(base, 0, 0, c.width, c.height), Math.round(base.width * k), Math.round(base.height * k)), 0.8))
    for (const deg of [1, 3, 5, 10, 90, 180])
      add('หมุนภาพ', `${deg}°`, 'similar', () => {
        const r = (deg * Math.PI) / 180
        const w = Math.round(Math.abs(base.width * Math.cos(r)) + Math.abs(base.height * Math.sin(r)))
        const h = Math.round(Math.abs(base.width * Math.sin(r)) + Math.abs(base.height * Math.cos(r)))
        return jpeg(transform(base, (ctx) => { ctx.translate(w / 2, h / 2); ctx.rotate(r); ctx.drawImage(base, -base.width / 2, -base.height / 2) }, w, h), 0.8)
      })
    for (const [label, x, y, w, s] of [
      ['เล็ก ใต้วันที่', 700, 840, 250, 4],
      ['ใหญ่ ใต้วันที่', 450, 860, 700, 8],
      ['ทับวันที่', 600, 790, 500, 6],
      ['ทับชื่อผู้รับ', 650, 515, 500, 6],
      ['ทับ QR บางส่วน', 1380, 1000, 260, 8],
    ] as const)
      // Ink across a key field hides whether that field was altered, so the safe answer there is "ไม่ตรงกับต้นฉบับ".
      add('ลายเซ็นทับ', label, label === 'ทับวันที่' || label === 'ทับชื่อผู้รับ' ? 'mismatch' : 'similar', () => jpeg(transform(base, (ctx) => { ctx.drawImage(base, 0, 0); signature(ctx, x, y, w, s) }), 0.8))
    for (const [label, pdf] of Object.entries(forgeries)) {
      add('ปลอมแปลง (QR ของจริง)', `${label} — PDF`, 'mismatch', async () => b64(pdf), 'pdf')
      add('ปลอมแปลง (QR ของจริง)', `${label} — รูป`, 'mismatch', async () => jpeg(await bitmap(b64(pdf)), 0.8))
    }

    const out = []
    for (const c of cases) {
      const f = await c.file()
      const t0 = performance.now()
      const r = await checkFiles([new File([f.bytes as BlobPart], f.name)], ask)
      const ms = Math.round(performance.now() - t0)
      const o = r.ok ? r.data.outcomes[0] : null
      const fields = o?.image?.regions ?? []
      const worstField = fields.reduce((m: { name: string; diff: number } | null, x: { name: string; diff: number }) => (!m || x.diff > m.diff ? x : m), null)
      out.push({
        group: c.group, variant: c.variant, expected: c.expected, level: o?.level ?? (r.ok ? 'none' : r.code), ms,
        score: o?.image?.score ?? null, field: worstField?.diff ?? null, worst: worstField?.name ?? '',
      })
    }
    return out
  }, { original, forgeries })

  const LABEL: Record<string, string> = {
    original: 'ตรวจสอบแล้ว (ไฟล์ต้นฉบับ)', content_match: 'เนื้อหาตรงกับต้นฉบับ', similar: 'ใกล้เคียงต้นฉบับ',
    mismatch: 'ไม่ตรงกับต้นฉบับ', no_compare: 'เทียบกับต้นฉบับไม่ได้', not_found: 'ไม่พบข้อมูล',
  }
  const pass = (r: Row) => r.level === r.expected || (r.expected === 'similar' && r.level === 'content_match')
  const n = (x: number | null) => (x === null ? '–' : x.toFixed(2))
  const forged = rows.filter((r) => r.expected === 'mismatch')
  const genuine = rows.filter((r) => r.expected !== 'mismatch')
  const md = [
    '# การทดลอง: ความทนทานของการตรวจสอบไฟล์ที่ถูกแก้ (D-035)',
    '',
    `สร้างโดย \`apps/web/e2e/verify-experiment.spec.ts\` เมื่อ ${new Date().toISOString().slice(0, 10)} · เกียรติบัตรตัวอย่าง c1 (โหมดเดโม) · Chromium headless`,
    '',
    '- **คะแนนภาพ** = สัดส่วนช่องตาราง 16×12 ที่มีตัวพิมพ์ในต้นฉบับ และ SSIM ≥ 0.6 หลังวางให้ตรงกับต้นฉบับ',
    '- **ค่าต่างสูงสุด** = จุดที่ต่างจากต้นฉบับมากที่สุดในบรรทัดที่พิมพ์ไว้ (หัวใบถึงวันที่ และรหัส) เทียบกับความเข้มของตัวอักษรในบรรทัดนั้น; เกิน 0.9 = ไม่ตรงกับต้นฉบับ (D-094)',
    '- เกณฑ์ "ใกล้เคียงต้นฉบับ" = ทุกฟิลด์ผ่าน และคะแนนภาพ ≥ 0.80',
    '',
    `**สรุป:** ไฟล์แท้ได้ผลตามคาด ${genuine.filter(pass).length}/${genuine.length} · ใบปลอมถูกจับได้ ${forged.filter(pass).length}/${forged.length} (ใบปลอมที่ได้ "ใกล้เคียง" หรือดีกว่า = ${forged.filter((r) => ['original', 'content_match', 'similar'].includes(r.level)).length})`,
    '',
    '| กลุ่ม | กรณี | คาดว่า | ผล | คะแนนภาพ | ค่าต่างสูงสุด | เวลา (ms) | ตรงตามคาด |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.group} | ${r.variant} | ${LABEL[r.expected]} | ${LABEL[r.level] ?? r.level} | ${n(r.score)} | ${n(r.field)}${r.worst ? ` (${r.worst})` : ''} | ${r.ms} | ${pass(r) ? '✅' : '❌'} |`),
    '',
  ].join('\n')
  writeFileSync(join(ROOT, 'docs/experiments/verify-robustness.md'), md)
  console.log(md)
})
