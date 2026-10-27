import { expect, test, type Page } from '@playwright/test'

// Spec W5 E1: institution issues → learner sees it → anyone verifies ✅ → revoke → verify ❌.
// Demo data lives in memory, so the flow uses SPA navigation only (a reload would wipe it) and switches roles via logout.
const ACTIVITY = `ค่ายทดสอบ e2e ${Date.now()}`
const LEARNER_EMAIL = 'learner@example.ac.th' // demo rule: this address belongs to the sample learner

async function pickRole(page: Page, label: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click()
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await expect(page).toHaveURL(/\/login/)
}

async function openOwnCertificate(page: Page) {
  await pickRole(page, 'นักเรียน/นักศึกษา')
  await page.getByRole('link', { name: 'แฟ้มสะสมผลงาน' }).click()
  const row = page.getByRole('listitem').filter({ hasText: ACTIVITY })
  await expect(row).toBeVisible()
  await row.getByRole('link', { name: /ตรวจสอบ/ }).click()
  await expect(page).toHaveURL(/\/verify\/[0-9a-f-]{36}/)
}

test('issue → learner sees it → verify ✅ → revoke → verify ❌', async ({ page }) => {
  await page.goto('/login')

  // 1. issuer issues a certificate to the sample learner
  await pickRole(page, 'ผู้มีสิทธิ์ออกใบรับรอง')
  await expect(page.getByRole('heading', { name: 'ออกใบรับรอง' })).toBeVisible()
  await page.getByLabel('ชื่อกิจกรรม/หลักสูตร').fill(ACTIVITY)
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByLabel('ชื่อ-นามสกุลผู้รับ').fill('สมหญิง ใจดี')
  await page.getByLabel('อีเมลผู้รับ').fill(LEARNER_EMAIL)
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(page.getByText(ACTIVITY)).toBeVisible()
  await page.getByRole('button', { name: 'ออกใบรับรอง' }).click()
  await expect(page.getByText('✅ ออกใบรับรองแล้ว')).toBeVisible({ timeout: 15_000 })
  await logout(page)

  // 2–3. learner sees it in their portfolio, and its public verify page says verified
  await openOwnCertificate(page)
  await expect(page.getByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(ACTIVITY)).toBeVisible()
  await page.goBack()
  await logout(page)

  // 4. issuer revokes it
  await pickRole(page, 'ผู้มีสิทธิ์ออกใบรับรอง')
  await page.getByRole('link', { name: 'ใบรับรองที่ออกแล้ว' }).click()
  await page.getByRole('row').filter({ hasText: ACTIVITY }).getByRole('button', { name: 'เพิกถอน' }).click()
  await page.getByRole('dialog', { name: 'เพิกถอนใบรับรอง' }).getByRole('button', { name: 'เพิกถอนใบรับรอง' }).click()
  const done = page.getByRole('dialog', { name: '✅ เพิกถอนใบรับรองแล้ว' })
  await expect(done).toContainText(ACTIVITY, { timeout: 15_000 })
  await done.getByRole('button', { name: 'ปิด' }).click()
  await expect(page.getByRole('row').filter({ hasText: ACTIVITY })).toContainText('ถูกเพิกถอน')
  await logout(page)

  // 5. the same certificate now verifies as revoked
  await openOwnCertificate(page)
  await expect(page.getByRole('heading', { name: 'ถูกเพิกถอน' })).toBeVisible({ timeout: 15_000 })
})
