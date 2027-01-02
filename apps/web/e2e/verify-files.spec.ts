import { expect, test, type Page } from '@playwright/test'
import { join } from 'node:path'

// D-035: /verify takes the original, a ZIP, re-saved/scanned PDFs and photos. Runs in demo mode, where certificate
// c1's original is public/demo/certificate.pdf; the files come from scripts/make-verify-fixtures.sh.
const FIX = join(import.meta.dirname, 'fixtures', 'verify')

/** Choosing the files starts the check. */
async function check(page: Page, ...files: string[]) {
  await page.goto('/verify')
  await page.getByLabel(/ไฟล์เกียรติบัตร/).setInputFiles(files.map((f) => join(FIX, f)))
}

// The answer replaces the form, so it is the page heading.
const result = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 }).filter({ hasNotText: 'เกียรติบัตรใบนี้จริงหรือไม่' })

test('the original PDF gets ✅', async ({ page }) => {
  await check(page, 'original.pdf')
  await expect(result(page)).toHaveText('ตรวจสอบแล้ว', { timeout: 30_000 })
})

for (const [file, level] of [
  ['resaved.pdf', /^เนื้อหาตรงกับต้นฉบับ$/],
  ['scanned.pdf', /^ใกล้เคียงต้นฉบับ \d+%$/],
  ['scan-q30.jpg', /^ใกล้เคียงต้นฉบับ \d+%$/],
  ['small.jpg', /^ใกล้เคียงต้นฉบับ \d+%$/],
  ['photo-rotated.jpg', /^ใกล้เคียงต้นฉบับ \d+%$/],
  ['signed.jpg', /^ใกล้เคียงต้นฉบับ \d+%$/],
  ['forged.jpg', /ไม่ตรงกับต้นฉบับ$/],
  ['forged.pdf', /ไม่ตรงกับต้นฉบับ$/],
  ['qr-covered.jpg', /^ไม่พบข้อมูล$/],
] as const) {
  test(`${file} → ${level.source}`, async ({ page }) => {
    await check(page, file)
    await expect(result(page)).toHaveText(level, { timeout: 30_000 })
    // A copy never carries the ✅ seal.
    await expect(page.getByRole('heading', { name: 'ตรวจสอบแล้ว' })).toHaveCount(0)
  })
}

test('a picture is compared in a worker, so the page does not freeze', async ({ page }) => {
  const worker = page.waitForEvent('worker', { predicate: (w) => w.url().includes('compare.worker'), timeout: 30_000 })
  await check(page, 'scan-q30.jpg')
  await worker
  await expect(result(page)).toHaveText(/^ใกล้เคียงต้นฉบับ \d+%$/, { timeout: 30_000 })
})

test('a ZIP is checked file by file, the most worrying first', async ({ page }) => {
  await check(page, 'bundle.zip')
  await expect(result(page)).toHaveText('ผลการตรวจสอบ 3 ไฟล์', { timeout: 30_000 })
  const rows = page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('button')
  await expect(rows.nth(0)).toHaveText(/ไม่ตรงกับต้นฉบับ$/)
  await expect(rows.nth(0)).toHaveAttribute('aria-expanded', 'true')
  await expect(rows.nth(1)).toHaveText(/ใกล้เคียงต้นฉบับ \d+%$/)
  await expect(rows.nth(2)).toHaveText(/ตรวจสอบแล้ว$/)
  await expect(rows.nth(2)).toHaveAttribute('aria-expanded', 'false')
})

test('the signature is outlined as a difference and the files never leave the browser', async ({ page }) => {
  const sent: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST') sent.push(r.postData() ?? '') })
  await check(page, 'signed.jpg')
  await expect(result(page)).toHaveText(/ใกล้เคียงต้นฉบับ/, { timeout: 30_000 })
  await expect(page.getByText(/กรอบเส้นประ = จุดที่ต่างจากต้นฉบับ [1-9]\d* จุด/)).toBeVisible()
  // D-081: the original appears only as a preview with its codes blurred.
  await expect(page.getByAltText('ไฟล์ที่ตรวจสอบ วางให้ตรงกับต้นฉบับ')).toBeVisible()
  await expect(page.getByAltText(/^ภาพตัวอย่างเกียรติบัตร/)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('รายละเอียดทางเทคนิค')).toHaveCount(0)
  expect(sent.every((b) => b.length < 10_000)).toBe(true) // demo mode posts nothing; a real run posts only hashes and ids
})
