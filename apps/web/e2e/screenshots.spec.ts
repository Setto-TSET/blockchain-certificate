import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Screenshots of every built page for every role (W5 E5, THESIS_MAP ch. 4), from demo mode's realistic sample
 * data, desktop and phone. Not part of CI; run it on purpose:
 *   RUN_SCREENSHOTS=1 pnpm -C apps/web exec playwright test e2e/screenshots.spec.ts
 * Writes docs/screenshots/*.jpg (index: docs/screenshots/README.md).
 * Redesign before/after sets (D-061): SCREENSHOT_DIR=docs/redesign/before SCREENSHOT_ALL=1 shoots every page at both sizes.
 */
test.skip(!process.env.RUN_SCREENSHOTS, 'set RUN_SCREENSHOTS=1 to run')
test.setTimeout(10 * 60_000)
// One test for each role, side by side: every role has its own browser context.
test.describe.configure({ mode: 'parallel' })

const ROOT = join(import.meta.dirname, '../../..')
const OUT = join(ROOT, process.env.SCREENSHOT_DIR ?? 'docs/screenshots')
const ALL = !!process.env.SCREENSHOT_ALL
const FIX = join(import.meta.dirname, 'fixtures', 'verify')
const INST = '00000000-0000-4000-8000-0000000000d1'
const CERT = '00000000-0000-4000-8000-0000000000c1'
const REVOKED = '00000000-0000-4000-8000-0000000000c3'
const ALBUM = `/institution/${INST}/certificates?activity=${encodeURIComponent('ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5')}`
const DESKTOP = { width: 1366, height: 900 }
const PHONE = { width: 390, height: 844 }

async function shot(page: Page, name: string, phone = false) {
  // Let entrance motion and lazy chunks settle so the picture is the page at rest.
  await page.waitForLoadState('load')
  await page.locator('h1').first().waitFor()
  await expect(page.locator('.skeleton:visible')).toHaveCount(0, { timeout: 30_000 })
  await expect(page.getByLabel('กำลังโหลดภาพตัวอย่าง')).toHaveCount(0, { timeout: 30_000 })
  // `swap` shows the system's Thai letters until ours are here.
  await page.waitForFunction(() => document.fonts.check('16px "Noto Sans Thai"', 'ก') && document.fonts.status === 'loaded')
  await page.waitForTimeout(1200)
  // Headless fullPage capture leaves parts below the first screen unpainted, so grow the viewport to the page instead.
  const size = page.viewportSize()!
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) })
  await page.waitForTimeout(1000)
  await page.screenshot({ path: join(OUT, `${name}${phone ? '-mobile' : ''}.jpg`), type: 'jpeg', quality: 80, fullPage: true }) // the demo banner is on top of a page of 100vh, so a strip of the footer stays below
  await page.setViewportSize(size)
}

async function visit(page: Page, path: string, name: string, phoneToo = false) {
  await page.setViewportSize(DESKTOP)
  await page.goto(path)
  await shot(page, name)
  if (phoneToo || ALL) {
    await page.setViewportSize(PHONE)
    await page.goto(path)
    await shot(page, name, true)
  }
}

async function asRole(page: Page, label: string, login = '/login') {
  await page.setViewportSize(DESKTOP)
  await page.goto(login)
  await page.getByRole('button', { name: new RegExp(label) }).click()
  await page.waitForURL(/\/(me|institution|admin)\//)
}

async function verifyFile(page: Page, file: string, name: string) {
  for (const [size, phone] of [[DESKTOP, false], [PHONE, true]] as const) {
    await page.setViewportSize(size)
    await page.goto('/verify')
    await page.getByLabel(/ไฟล์เกียรติบัตร/).setInputFiles(join(FIX, file))
    await page.getByRole('main').getByRole('heading', { level: 1 }).filter({ hasNotText: 'เกียรติบัตรใบนี้จริงหรือไม่' }).waitFor({ timeout: 30_000 })
    await shot(page, name, phone)
  }
}

test.beforeEach(async ({ page }) => {
  mkdirSync(OUT, { recursive: true })
  // Scroll-triggered entrance motion would leave sections below the fold blank in a full-page shot.
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('บุคคลทั่วไป (ไม่ต้องเข้าสู่ระบบ)', async ({ page }) => {
  await visit(page, '/', '01-public-home', true)
  await visit(page, '/search?q=ณัฐธิดา', '02-public-search')
  await visit(page, `/org/${INST}`, '03-public-institution')
  await visit(page, '/p/demo0slug2', '04-public-portfolio', true)
  await visit(page, '/verify', '05-verify-form')
  await visit(page, `/verify/${CERT}`, '06-verify-verified', true)
  await visit(page, `/verify/${REVOKED}`, '07-verify-revoked')
})

test('ตรวจสอบไฟล์ และหน้าเข้าสู่ระบบ', async ({ page }) => {
  await verifyFile(page, 'signed.jpg', '08-verify-photo-signed')
  await verifyFile(page, 'forged.jpg', '09-verify-forged')
  await visit(page, '/register', '10-register')
  // The sign-in pages are in book-figures.spec.ts (figures 12-14): demo mode has a list of roles in their place.
  await visit(page, '/login/forgot', '13-forgot-password')
  await visit(page, '/privacy', '14-privacy')
  await visit(page, '/terms', '15-terms')
})

test('ผู้ใช้ทั่วไป/นักเรียน', async ({ page }) => {
  await asRole(page, 'ผู้ใช้ทั่วไป/นักเรียน')
  await visit(page, '/me/documents', '20-learner-documents', true)
  await visit(page, '/me/documents?add=1', '21-learner-upload')
  await visit(page, '/me/profile', '22-learner-profile')
  await visit(page, '/me/institutions', '23-learner-institutions')
  await visit(page, '/institution/register', '24-register-institution')
  await visit(page, '/me/dashboard', '25-learner-dashboard')
  await visit(page, '/me/settings', '26-learner-settings')
  await visit(page, '/notifications', '27-learner-notifications', true)
})

test('ผู้มีสิทธิ์ออกเกียรติบัตร', async ({ page }) => {
  await asRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await visit(page, `/institution/${INST}/certificates/issue`, '30-issuer-issue', true)
  // Three steps since D-085: fill them and shoot the review step, which shows everything that was filled in.
  await page.setViewportSize(DESKTOP)
  await page.getByLabel('ชื่อกิจกรรม', { exact: true }).fill('อบรมการพัฒนาเว็บแอปพลิเคชันด้วย React')
  // Demo mode cannot draw a template, so the certificate comes as a finished file, made with the real renderer.
  await page.getByText('อัปโหลดไฟล์ที่ทำเสร็จแล้ว').click()
  await page.getByLabel('เลือกไฟล์เกียรติบัตร').setInputFiles(join(import.meta.dirname, 'fixtures', 'book', 'new-certificate.pdf'))
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByLabel('ชื่อ-นามสกุลผู้รับ').fill('ณัฐธิดา พรหมมา')
  await page.getByLabel('อีเมลผู้รับ').fill('nattida@example.com')
  await page.getByRole('button', { name: 'เพิ่มผู้รับ' }).click()
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await shot(page, '31-issuer-issue-filled')
  await visit(page, ALBUM, '32-issuer-album')
  await visit(page, `/institution/${INST}/certificates`, '33-issuer-issued', true)
})

test('ผู้ดูแลสถาบัน', async ({ page }) => {
  await asRole(page, 'ผู้ดูแลสถาบัน')
  await visit(page, `/institution/${INST}/info`, '40-inst-admin-info')
  await visit(page, `/institution/${INST}/certificates`, '41-inst-admin-issued')
  await visit(page, `/institution/${INST}/dashboard`, '42-inst-admin-dashboard')
  await visit(page, ALBUM, '43-inst-admin-album')
  await visit(page, `/institution/${INST}/members?tab=requests`, '44-inst-admin-requests')
  await visit(page, `/institution/${INST}/members`, '45-inst-admin-members')
  await visit(page, `/institution/${INST}/audit`, '46-inst-admin-audit')
  await visit(page, `/institution/${INST}/certificates/issue`, '47-inst-admin-issue')
  await visit(page, `/institution/${INST}/info?tab=templates`, '48-inst-admin-templates')
})

test('เจ้าหน้าที่ระบบ', async ({ page }) => {
  await asRole(page, 'เจ้าหน้าที่ระบบ', '/admin/login')
  await visit(page, '/admin/requests', '50-staff-requests', true)
  await visit(page, '/admin/institutions', '51-staff-institutions')
  await visit(page, '/admin/dashboard', '52-staff-dashboard')
  await visit(page, '/admin/users', '53-staff-users')
  await visit(page, '/admin/logs', '54-staff-logs')
  await visit(page, '/admin/files', '55-staff-files')
})

test('ผู้ดูแลระบบสูงสุด', async ({ page }) => {
  await asRole(page, 'ผู้ดูแลระบบสูงสุด', '/admin/login')
  await visit(page, '/admin/admins', '56-super-admins')
  await visit(page, '/admin/system', '57-super-system')
})
