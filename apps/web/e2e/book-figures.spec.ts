import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The pictures of the thesis book, section 2.2 (figures 2–48), from sample data, with the numbered red marks the text refers to.
 * Not part of CI; run it on purpose:
 *   RUN_BOOK=1 pnpm -C apps/web exec playwright test e2e/book-figures.spec.ts
 * Writes docs/screenshots/book/fig-NN.jpg (index: docs/screenshots/README.md). All pictures are 16:9, the shape they have in the book.
 */
test.skip(!process.env.RUN_BOOK, 'set RUN_BOOK=1 to run')
test.setTimeout(5 * 60_000)
test.describe.configure({ mode: 'parallel' })
test.use({ actionTimeout: 10_000, viewport: { width: 1024, height: 576 }, deviceScaleFactor: 2, contextOptions: { reducedMotion: 'reduce' } })

const OUT = join(import.meta.dirname, '../../../docs/screenshots/book')
const FIX = join(import.meta.dirname, 'fixtures', 'verify')
const INST = '00000000-0000-4000-8000-0000000000d1'
const CAMP = 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5'
const SITE = 'https://blockchain-certificate-2lxu.vercel.app'
const REAL = 'http://localhost:5176' // the same web app without demo mode: the sign-in and sign-up forms (playwright.config.ts)

test.beforeEach(async ({ context }) => {
  mkdirSync(OUT, { recursive: true })
  // The demo notice belongs to demo mode, not to the page in the picture. The book says that the data are samples.
  await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style')
    style.textContent = '[data-demo-banner],.top-progress{display:none!important}:root:has([data-demo-banner]){--demo-h:0px!important}'
    document.head.append(style)
  }))
})

type Mark = [number: number, at: Locator, side?: 'left' | 'right' | 'top' | 'bottom']

/** Red box around each element, a line, and its number in a circle; drawn above open dialogs. */
async function draw(page: Page, marks: Mark[]) {
  const boxes = []
  for (const [n, at, side = 'left'] of marks) {
    const b = await at.first().boundingBox()
    if (!b || b.y + b.height / 2 > page.viewportSize()!.height || b.y + b.height < 0) throw new Error(`mark ${n}: not on screen`)
    boxes.push({ n, side, ...b })
  }
  await page.evaluate((list) => {
    const W = innerWidth, H = innerHeight, P = 5, R = 15, GAP = 22
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
    const parts = list.map(({ n, side, x, y, width, height }) => {
      const l = clamp(x - P, 2, W - 2), t = clamp(y - P, 2, H - 2), r = clamp(x + width + P, 2, W - 2), b = clamp(y + height + P, 2, H - 2)
      const mx = (l + r) / 2, my = (t + b) / 2
      const [ex, ey, dx, dy] = side === 'left' ? [l, my, -1, 0] : side === 'right' ? [r, my, 1, 0] : side === 'top' ? [mx, t, 0, -1] : [mx, b, 0, 1]
      const cx = clamp(ex + dx * (GAP + R), R + 3, W - R - 3), cy = clamp(ey + dy * (GAP + R), R + 3, H - R - 3)
      return `<rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" rx="4" fill="none" stroke="#e01020" stroke-width="2.5"/>
        <line x1="${ex}" y1="${ey}" x2="${cx}" y2="${cy}" stroke="#e01020" stroke-width="2.5"/>
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff" stroke="#e01020" stroke-width="2.5"/>
        <text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="17" font-weight="600" fill="#e01020" font-family="sans-serif">${n}</text>`
    })
    const el = document.createElement('div')
    el.id = 'book-marks'
    el.popover = 'manual'
    el.style.cssText = 'position:fixed;inset:0;margin:0;padding:0;border:0;width:100vw;height:100vh;max-width:none;max-height:none;background:none;pointer-events:none;overflow:hidden'
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>`
    document.body.append(el)
    el.showPopover()
  }, boxes)
}

async function fig(page: Page, n: number, marks: Mark[] = []) {
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.skeleton:visible')).toHaveCount(0, { timeout: 20_000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  if (marks.length > 0) await draw(page, marks)
  await page.screenshot({ path: join(OUT, `fig-${String(n).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 82 })
  await page.evaluate(() => document.getElementById('book-marks')?.remove())
}

/** 16:9 always; a wider window shows more of a long page. */
const wide = (page: Page, width: number) => page.setViewportSize({ width, height: Math.round((width * 9) / 16) })
/** Scrolls so that the element stands just below the page header. */
async function under(at: Locator, gap = 80) {
  await at.first().evaluate((el, top) => scrollBy(0, el.getBoundingClientRect().top - top), gap)
}

async function pick(page: Page, label: string, login = '/login') {
  if (login) await page.goto(login)
  await page.getByRole('button', { name: new RegExp(label) }).click()
  await page.waitForURL(/\/(me|institution|admin)\//)
}
async function logout(page: Page) {
  await page.getByRole('button', { name: /^บัญชีของฉัน/ }).click()
  await page.getByRole('region', { name: 'โปรไฟล์โดยย่อ' }).getByRole('button', { name: 'ออกจากระบบ' }).click()
  await page.waitForURL(/\/login/)
}

test('รูปที่ 2–4: หน้าหลักและหน้าสาธารณะ', async ({ page }) => {
  await page.goto('/')
  const head = page.getByRole('banner')
  await fig(page, 2, [
    [1, head.getByRole('link', { name: 'เข้าสู่ระบบ' }), 'bottom'],
    [2, head.getByRole('link', { name: 'ค้นหา' }), 'bottom'],
    [3, page.locator('label, button').filter({ hasText: 'ลากมาวาง' }), 'left'],
  ])
  await page.goto('/p/demo0slug2')
  const name = page.getByRole('heading', { level: 1 })
  await fig(page, 3, [[1, page.getByRole('main').getByRole('list').first(), 'right'], [2, name.locator('xpath=following-sibling::*[1]'), 'right']])
  await page.goto(`/org/${INST}`)
  await fig(page, 4, [[1, page.locator('dl').first(), 'right'], [2, page.getByText('ผ่านการยืนยัน'), 'right']])
})

test('รูปที่ 5–14: ลงทะเบียนและเข้าสู่ระบบ', async ({ page }) => {
  // No backend here: the answers of the sign-up service are samples, so the last step can be shown.
  const user = { id: '00000000-0000-4000-8000-0000000000aa', aud: 'authenticated', role: 'authenticated', email: 'nattida@example.com', identities: [{ id: '1' }], app_metadata: {}, user_metadata: {}, created_at: '2026-12-28T00:00:00Z' }
  const claims = Buffer.from(JSON.stringify({ sub: user.id, session_id: 's1', amr: [{ method: 'otp', timestamp: 1 }], exp: 4_102_444_800 })).toString('base64url')
  await page.route('**/auth/v1/signup*', (r) => r.fulfill({ json: user }))
  await page.route('**/auth/v1/verify*', (r) => r.fulfill({ json: { access_token: `e30.${claims}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4_102_444_800, user } }))
  await page.route('**/auth/v1/user*', (r) => r.fulfill({ json: user }))
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }))
  await page.route('**/api/**', (r) => r.fulfill({ json: { ok: true, institution_id: INST } }))

  const signUp = async (path: string, fields: Record<string, string>, form: number, done: number) => {
    await wide(page, 1360)
    await page.goto(REAL + path)
    for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value)
    await page.getByRole('checkbox').check()
    await under(page.getByRole('main').getByText(Object.keys(fields)[0]!, { exact: true }), 22)
    await fig(page, form)
    await page.getByRole('main').getByRole('button', { name: 'ลงทะเบียน', exact: true }).click()
    await page.getByRole('heading', { name: 'ยืนยันอีเมล' }).waitFor()
    await page.getByRole('textbox').first().click()
    await page.keyboard.type('246810')
    const send = page.getByRole('button', { name: 'ยืนยันอีเมล' })
    if (await send.isVisible().catch(() => false)) await send.click().catch(() => undefined)
    await page.getByText('ลงทะเบียนสำเร็จ').first().waitFor()
    await wide(page, 1440)
    await page.evaluate(() => scrollTo(0, 0))
    await fig(page, done)
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  }

  await page.goto(`${REAL}/register`)
  await fig(page, 5, [
    [1, page.getByRole('main').getByRole('heading', { level: 1 }), 'left'],
    [2, page.getByRole('link', { name: 'ลงทะเบียนสถาบัน' }), 'right'],
  ])
  await signUp('/register', { 'ชื่อ-นามสกุล': 'ณัฐธิดา พรหมมา', 'มหาวิทยาลัย (ไม่บังคับ)': 'โรงเรียนมัธยมสาธิตตัวอย่าง', 'อีเมล': 'nattida@example.com', 'รหัสผ่าน': 'Sample-2569', 'ยืนยันรหัสผ่าน': 'Sample-2569' }, 7, 8)
  await signUp('/register?as=institution', { 'ชื่อสถาบัน': 'วิทยาลัยเทคโนโลยีตัวอย่าง', 'อีเมล': 'registrar@example.ac.th', 'ที่อยู่': '99 ถนนพหลโยธิน แขวงสามเสนใน เขตพญาไท กรุงเทพฯ 10400', 'รหัสผ่าน': 'Sample-2569', 'ยืนยันรหัสผ่าน': 'Sample-2569' }, 9, 10)

  await wide(page, 1024)
  await page.goto(`${REAL}/login`)
  const roles = page.getByRole('navigation', { name: 'บทบาท' }).getByRole('link')
  await fig(page, 11, [[1, roles.nth(0), 'left'], [2, roles.nth(1), 'top'], [3, roles.nth(2), 'right']])
  await wide(page, 1280)
  await fig(page, 12)
  await page.goto(`${REAL}/login?as=institution`)
  await fig(page, 13)
  await page.goto(`${REAL}/admin/login`)
  await fig(page, 14)
})

test('รูปที่ 15–22: สถาบัน', async ({ page }) => {
  await pick(page, 'ผู้ดูแลสถาบัน')
  await page.goto(`/institution/${INST}/dashboard`)
  const person = page.getByRole('region', { name: 'นักเรียน' }).getByRole('listitem').first()
  await wide(page, 1280)
  await fig(page, 15, [[1, person, 'right']])
  await person.getByRole('button').first().click()
  await page.getByRole('dialog').waitFor()
  await wide(page, 1152)
  await fig(page, 16)
  await page.goto(`/institution/${INST}/info`)
  await wide(page, 1280)
  await fig(page, 17)

  await page.goto(`/institution/${INST}/certificates/issue`)
  await page.getByLabel('ชื่อกิจกรรม', { exact: true }).fill(CAMP)
  await wide(page, 1280)
  await under(page.getByRole('heading', { name: 'กิจกรรมและแบบเกียรติบัตร' }), 90)
  await fig(page, 18, [
    [1, page.getByLabel('ชื่อกิจกรรม', { exact: true }), 'right'],
    [2, page.getByText('อัปโหลดไฟล์ที่ทำเสร็จแล้ว'), 'right'],
  ])

  await wide(page, 1280)
  await page.goto(`/institution/${INST}/certificates`)
  const album = page.getByRole('link', { name: new RegExp(CAMP) })
  await fig(page, 19, [[1, album, 'right']])
  await album.click()
  await page.getByRole('button', { name: 'ธนกร ใจดี' }).first().click()
  const badge = page.getByRole('dialog').getByText('ตรวจสอบแล้ว')
  await badge.waitFor()
  await fig(page, 20, [
    [1, page.getByRole('dialog').getByRole('img', { name: 'ผ่านการยืนยัน' }), 'left'],
    [2, page.getByRole('dialog').locator('dd').filter({ hasText: 'ตรวจสอบแล้ว' }), 'left'],
  ])
  await page.keyboard.press('Escape')
  await page.getByRole('checkbox', { name: 'เลือก ปวีณา สุขสม' }).check()
  await page.getByRole('checkbox', { name: 'เลือก ภูมิพัฒน์ แก้วใส' }).check()
  const go = page.getByRole('button', { name: /^เพิกถอน \(/ })
  await wide(page, 1152)
  await fig(page, 21, [[1, page.getByRole('checkbox', { name: 'เลือก ปวีณา สุขสม' }), 'left'], [2, go, 'bottom']])
  await go.click()
  const ask = page.getByRole('dialog', { name: /^เพิกถอนเกียรติบัตร/ })
  await ask.getByRole('radio', { name: 'อื่น ๆ' }).check()
  await ask.getByRole('textbox').fill('แก้ไขชื่อกิจกรรมแล้วออกใหม่')
  await wide(page, 1280)
  await fig(page, 22, [[1, ask.locator('fieldset'), 'left'], [2, ask.getByRole('textbox'), 'right'], [3, ask.getByRole('list'), 'left']])
})

test('รูปที่ 24–34: ผู้ใช้ทั่วไป/นักเรียน', async ({ page }) => {
  // A withdrawn certificate for the sample learner first, so the folder shows all three states. Demo data live in memory: no reload here.
  const old = 'อบรมปฐมพยาบาลเบื้องต้น'
  await pick(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await page.getByLabel('ชื่อกิจกรรม').fill(old)
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByLabel('ชื่อ-นามสกุลผู้รับ').fill('ธนกร ใจดี')
  await page.getByLabel('อีเมลผู้รับ').fill('learner@example.ac.th')
  await page.getByRole('button', { name: 'เพิ่มผู้รับ' }).click()
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByRole('main').getByRole('button', { name: 'ออกเกียรติบัตร', exact: true }).click()
  await page.getByText('ออกเกียรติบัตรแล้ว 1 ใบ').waitFor({ timeout: 15_000 })
  await page.getByRole('navigation', { name: 'เมนูสถาบัน', exact: true }).getByRole('link', { name: 'เกียรติบัตร' }).click()
  await page.getByRole('link', { name: new RegExp(old) }).click()
  await page.getByLabel('เลือก ธนกร ใจดี').check()
  await page.getByRole('button', { name: 'เพิกถอน (1)' }).click()
  await page.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 1 ใบ' }).getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }).click()
  await page.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' }).getByRole('button', { name: 'ปิด', exact: true }).click()
  await logout(page)
  await pick(page, 'ผู้ใช้ทั่วไป/นักเรียน', '')

  const cards = page.getByRole('list', { name: 'เอกสารในแฟ้ม' }).getByRole('listitem')
  const card = (text: string) => cards.filter({ hasText: text })
  await wide(page, 1152)
  await under(page.getByRole('main').getByRole('group', { name: 'กรองตามสถานะ' }), 150)
  const several = page.getByRole('button', { name: 'เลือกหลายรายการ' })
  await fig(page, 30, [
    [1, card(CAMP).getByText('ผ่านการยืนยัน'), 'bottom'], [2, card('เกียรติบัตรจากหน่วยงานภายนอก').getByText('รอตรวจสอบยืนยัน'), 'bottom'],
    [3, card(old).getByText('ถูกเพิกถอน'), 'bottom'], [4, several, 'left'],
  ])
  await several.click()
  await card(CAMP).getByRole('checkbox').check()
  await card('รายงานโครงงาน').getByRole('checkbox').check()
  await fig(page, 31, [[1, page.getByRole('button', { name: /^ดาวน์โหลด/ }), 'bottom'], [2, page.getByRole('button', { name: /^แชร์ที่เลือก/ }), 'bottom']])
  await page.getByRole('button', { name: 'ยกเลิก' }).click()
  await card(CAMP).getByRole('button').first().click()
  await fig(page, 33)
  await page.keyboard.press('Escape')
  await card('รายงานโครงงาน').getByRole('button').first().click()
  await fig(page, 34)

  await page.goto('/')
  await page.getByRole('button', { name: /เมนู/ }).first().click()
  await fig(page, 24)
  await page.goto('/me/profile')
  await wide(page, 1280)
  await fig(page, 25, [
    [1, page.getByRole('main').getByText('ความเป็นส่วนตัว', { exact: true }), 'right'],
    [2, page.getByRole('main').getByRole('button', { name: 'แชร์แฟ้ม' }), 'left'],
  ])
  await page.goto('/me/profile#privacy')
  await page.reload()
  await page.getByRole('button', { name: /^ใครเห็นแฟ้มได้/ }).click()
  await page.getByRole('dialog').waitFor()
  await fig(page, 26)
  await page.keyboard.press('Escape')
  await wide(page, 1024)
  // The link and its QR code show the address of the page: here the site's own, answered by the local server.
  await page.route(`${SITE}/**`, async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(SITE, 'http://localhost:5175') }) }))
  await page.goto('/me/documents')
  await page.evaluate(() => JSON.stringify(sessionStorage)).then((held) => page.addInitScript((v) => { for (const [k, x] of Object.entries(JSON.parse(v))) sessionStorage.setItem(k, x as string) }, held))
  await page.goto(`${SITE}/me/documents`)
  await page.getByRole('button', { name: 'แชร์แฟ้ม' }).click()
  const box = page.getByRole('dialog', { name: 'แชร์แฟ้ม' })
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await box.getByRole('button', { name: /คัดลอก/ }).click()
  await fig(page, 27, [[1, box.getByRole('button', { name: /คัดลอก/ }), 'left'], [2, page.getByText('คัดลอกลิงก์แล้ว'), 'top']])

  await wide(page, 1280)
  await page.goto('/me/documents?add=1')
  await fig(page, 28)
  const file = (name: string) => ({ name, mimeType: 'application/pdf', buffer: readFileSync(join(FIX, 'original.pdf')) })
  await page.getByRole('dialog').locator('input[type=file]').first().setInputFiles([file('เกียรติบัตรอบรมภาษาอังกฤษ.pdf'), file('รายงานสหกิจศึกษา.pdf')])
  await fig(page, 29)

  // What the owner shares with one link; the answer of the share service is a sample.
  const other = await page.context().newPage() // a tab of its own: not signed in, like the person who gets the link
  const pdf = 'http://localhost:5175/book/certificate.pdf'
  await other.route(pdf, (r) => r.fulfill({ path: join(import.meta.dirname, 'fixtures', 'book', 'certificate.pdf'), contentType: 'application/pdf' }))
  const codes = { cert_uid: '0x' + '7c'.repeat(32), tx_hash_issue: '0x' + '3f'.repeat(32), tx_hash_revoke: null, issuer_wallet: '0x' + 'a1'.repeat(20), contract_address: '0x' + 'b2'.repeat(20), ipfs_cid: 'bafybeig' + 'q'.repeat(51) }
  await other.route('**/api/shared-file', (r) => r.fulfill({ json: { kind: 'bundle', owner_name: 'ธนกร ใจดี', expires_at: '2027-01-27T00:00:00Z',
    certificates: [{ id: 'c1', activity_name: CAMP, institution_name: 'วิทยาลัยเทคโนโลยีตัวอย่าง', status: 'verified', url: pdf, mime_type: 'application/pdf', codes }],
    files: [{ id: 'p1', title: 'รายงานโครงงานระบบจองห้องประชุม', mime_type: 'application/pdf', size_bytes: 1_843_200, created_at: '2026-12-08T00:00:00Z', url: pdf }] } }))
  await wide(other, 1280)
  await other.goto(`/s/${'A'.repeat(22)}`)
  await other.getByRole('main').locator('img').first().waitFor()
  await fig(other, 32)
})

test('รูปที่ 36–48: ผู้ดูแลระบบ', async ({ page }) => {
  await pick(page, 'เจ้าหน้าที่ระบบ', '/admin/login')
  await wide(page, 1366)
  await fig(page, 36)

  await page.goto('/admin/institutions')
  await wide(page, 1280)
  await fig(page, 37)
  await page.getByRole('main').getByText('วิทยาลัยเทคโนโลยีตัวอย่าง').first().click()
  const panel = page.getByRole('dialog')
  await fig(page, 38)
  await panel.getByRole('button', { name: 'ยกเลิกสถานะ' }).click()
  await panel.getByRole('textbox').fill('สถาบันแจ้งยุติการใช้งาน')
  await wide(page, 1152)
  await panel.getByRole('button', { name: 'ยกเลิกสถานะ' }).last().scrollIntoViewIfNeeded()
  await fig(page, 39)
  await panel.getByRole('button', { name: 'ยกเลิกสถานะ' }).last().click()
  await page.getByText(/ยกเลิกสถานะสถาบันแล้ว/).first().waitFor()
  await fig(page, 40)

  await page.goto('/admin/users')
  await wide(page, 1152)
  await fig(page, 41)
  await wide(page, 1024)
  await page.getByRole('main').getByText('กานต์ แก้วมณี').first().click()
  await fig(page, 42)
  await panel.getByRole('button', { name: 'ลบบัญชี' }).click()
  await panel.getByRole('button', { name: 'ลบบัญชี' }).last().scrollIntoViewIfNeeded()
  await fig(page, 43)
  await panel.getByRole('button', { name: 'ลบบัญชี' }).last().click()
  await page.getByText(/ลบบัญชีแล้ว/).first().waitFor()
  await fig(page, 44)

  await page.goto('/admin/requests')
  await wide(page, 1152)
  const several = page.getByRole('button', { name: 'เลือกหลายรายการ' })
  await fig(page, 45, [[1, several, 'left']])
  await several.click()
  for (const i of [0, 1, 2]) await page.getByRole('list', { name: 'คำขอที่รอตรวจ' }).getByRole('checkbox').nth(i).check()
  await fig(page, 46, [[1, page.getByRole('button', { name: 'ยืนยันทั้งหมด' }), 'bottom']])
  await page.getByRole('button', { name: 'ยืนยันทั้งหมด' }).click()
  await fig(page, 47)
  await page.getByRole('button', { name: 'ยืนยันทั้งหมด' }).last().click()
  await page.getByRole('heading', { name: /ยืนยันแล้ว 3 รายการ/ }).waitFor({ timeout: 20_000 })
  await fig(page, 48)
})
