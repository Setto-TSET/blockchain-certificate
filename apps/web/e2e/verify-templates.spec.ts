/// <reference lib="dom" />
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Every template prints its fields somewhere else (render.ts), and a picture has no text to compare: a half-size
// picture of the real certificate must pass, and one of a forgery that keeps the real QR code must not.
// The PDFs come from scripts/make-verify-fixtures.sh.
const DIR = join(import.meta.dirname, 'fixtures', 'verify', 'templates')
const pdf = (name: string) => readFileSync(join(DIR, `${name}.pdf`)).toString('base64')

for (const template of ['classic', 'modern', 'minimal', 'award']) {
  test(`${template}: a picture passes, a forged name, activity or date does not`, async ({ page }) => {
    await page.goto('/verify')
    const found = await page.evaluate(async (files) => {
      const { compareCopy } = await import('/src/features/public/verify/pipeline.ts' as string)
      const { decode, resize } = await import('/src/features/public/verify/raster.ts' as string)
      const { readQr } = await import('/src/features/public/verify/qr.ts' as string)
      const read = async (b64: string, kind: string) => {
        const page = await decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), kind)
        return { page, qr: readQr(page.image) }
      }
      const picture = async (b64: string) => {
        const r = resize((await read(b64, 'pdf')).page.image, 877)
        const c = document.createElement('canvas')
        c.width = r.width
        c.height = r.height
        c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0)
        return read(c.toDataURL('image/jpeg', 0.7).split(',')[1]!, 'jpeg')
      }
      const original = await read(files.real!, 'pdf')
      const certificate = { recipient_name: 'ธนกร ใจดี', activity_name: 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', institution: { name: 'วิทยาลัยเทคโนโลยีตัวอย่าง' } }
      const out: Record<string, string[]> = {}
      for (const [name, file] of Object.entries(files)) {
        const image = (await compareCopy(original, await picture(file), 'jpeg', certificate))!.image
        out[name] = image.regions.filter((r: { ok: boolean }) => !r.ok).map((r: { name: string }) => r.name)
      }
      return out
    }, { real: pdf(`${template}-real`), name: pdf(`${template}-name`), activity: pdf(`${template}-activity`), date: pdf(`${template}-date`) })
    expect(found).toEqual({ real: [], name: ['ผู้รับ'], activity: ['ชื่อกิจกรรม/หลักสูตร'], date: ['วันที่ออก'] })
  })
}
