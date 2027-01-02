import { expect, test, type Page } from '@playwright/test'

// Spec W5 E1: institution issues → learner sees it → anyone verifies ✅ → revoke → verify ❌.
// Demo data lives in memory, so the flow uses SPA navigation only (a reload would wipe it) and switches roles via logout.
// Screens: the institution side follows D-085 (ออกเกียรติบัตร in three steps, revoking from the activity);
// the learner has one folder, แฟ้มสะสมผลงาน (D-085).
const ACTIVITY = `ค่ายทดสอบ e2e ${Date.now()}`
const LEARNER_EMAIL = 'learner@example.ac.th' // demo rule: this address belongs to the sample learner

async function pickRole(page: Page, label: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click()
}

async function logout(page: Page) {
  await page.getByRole('button', { name: /^บัญชีของฉัน/ }).click()
  await page.getByRole('region', { name: 'โปรไฟล์โดยย่อ' }).getByRole('button', { name: 'ออกจากระบบ' }).click()
  await expect(page).toHaveURL(/\/login/)
}

async function openOwnCertificate(page: Page) {
  await pickRole(page, 'ผู้ใช้ทั่วไป/นักเรียน')
  await expect(page.getByRole('heading', { level: 1, name: 'แฟ้มสะสมผลงาน' })).toBeVisible()
  await page.getByRole('button', { name: new RegExp(ACTIVITY) }).first().click()
  await page.getByRole('dialog').getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }).click()
  await expect(page).toHaveURL(/\/verify\/[0-9a-f-]{36}/)
}

test('issue → learner sees it → verify ✅ → revoke → verify ❌', async ({ page }) => {
  await page.goto('/login')

  // 1. issuer issues a certificate (system-generated PDF) to the sample learner
  await pickRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await expect(page.getByRole('heading', { level: 1, name: 'ออกเกียรติบัตร' })).toBeVisible()
  await page.getByLabel('ชื่อกิจกรรม').fill(ACTIVITY)
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByLabel('ชื่อ-นามสกุลผู้รับ').fill('สมหญิง ใจดี')
  await page.getByLabel('อีเมลผู้รับ').fill(LEARNER_EMAIL)
  await page.getByRole('button', { name: 'เพิ่มผู้รับ' }).click()
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByRole('main').getByRole('button', { name: 'ออกเกียรติบัตร', exact: true }).click()
  await expect(page.getByText('สรุปผล')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('ออกเกียรติบัตรแล้ว 1 ใบ')).toBeVisible()
  await logout(page)

  // 2–3. learner sees it in แฟ้มสะสมผลงาน, and its public verify page says verified
  await openOwnCertificate(page)
  await expect(page.getByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(ACTIVITY).first()).toBeVisible()
  await page.goBack() // to the open certificate (?doc=)
  const panel = page.getByRole('dialog', { name: ACTIVITY, exact: true })
  await panel.getByRole('button', { name: 'แชร์', exact: true }).click()
  const share = page.getByRole('dialog', { name: /^แชร์เกียรติบัตร/ })
  await share.getByRole('button', { name: 'ปิด', exact: true }).click()
  await expect(share).toBeHidden()
  await expect(panel).toBeVisible() // closing the share box leaves the document open
  await panel.getByRole('button', { name: 'ปิด', exact: true }).click()
  await expect(page).toHaveURL(/\/me\/documents$/)
  await logout(page)

  // 4. issuer revokes it from the activity
  await pickRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  // Desktop viewport: the top menu. The phone menu has its own name and is hidden here.
  await page.getByRole('navigation', { name: 'เมนูสถาบัน', exact: true }).getByRole('link', { name: 'เกียรติบัตร' }).click()
  await page.getByRole('link', { name: new RegExp(ACTIVITY) }).click()
  await page.getByLabel('เลือก สมหญิง ใจดี').check()
  await page.getByRole('button', { name: 'เพิกถอน (1)' }).click()
  await page.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 1 ใบ' }).getByRole('button', { name: 'เพิกถอนเกียรติบัตร' }).click()
  const done = page.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })
  await expect(done).toBeVisible({ timeout: 15_000 })
  await done.getByRole('button', { name: 'ปิด' }).click()
  await logout(page)

  // 5. the same certificate now verifies as revoked
  await openOwnCertificate(page)
  await expect(page.getByRole('heading', { name: 'ถูกเพิกถอน' })).toBeVisible({ timeout: 15_000 })
})
