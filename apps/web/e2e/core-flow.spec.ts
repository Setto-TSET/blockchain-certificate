import { expect, test, type Page } from '@playwright/test'

// Spec W5 E1: institution issues → learner sees it → anyone verifies ✅ → revoke → verify ❌.
// Demo data lives in memory, so the flow uses SPA navigation only (a reload would wipe it) and switches roles via logout.
// Screens follow the thesis book (D-042): อัปโหลดเกียรติบัตร form, ตรวจสอบเอกสาร grid, เพิกถอนเกียรติบัตร page.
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
  await expect(page.getByRole('heading', { level: 1, name: 'ตรวจสอบเอกสาร' })).toBeVisible()
  await page.getByRole('button', { name: new RegExp(ACTIVITY) }).first().click()
  await page.getByRole('dialog').getByRole('link', { name: 'ตรวจสอบบนบล็อกเชน' }).click()
  await expect(page).toHaveURL(/\/verify\/[0-9a-f-]{36}/)
}

test('issue → learner sees it → verify ✅ → revoke → verify ❌', async ({ page }) => {
  await page.goto('/login')

  // 1. issuer issues a certificate (system-generated PDF) to the sample learner
  await pickRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await expect(page.getByRole('heading', { level: 1, name: 'อัปโหลดเกียรติบัตร' })).toBeVisible()
  await page.getByLabel('ชื่อกิจกรรม').fill(ACTIVITY)
  await page.getByRole('radio', { name: 'ให้ระบบสร้างเกียรติบัตร' }).click()
  await page.getByLabel('ชื่อ-นามสกุลผู้รับ').fill('สมหญิง ใจดี')
  await page.getByLabel('อีเมลผู้รับ').fill(LEARNER_EMAIL)
  await page.getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByText('ออกเกียรติบัตรแล้ว')).toBeVisible({ timeout: 15_000 })
  await logout(page)

  // 2–3. learner sees it in ตรวจสอบเอกสาร, and its public verify page says verified
  await openOwnCertificate(page)
  await expect(page.getByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(ACTIVITY).first()).toBeVisible()
  await page.goBack()
  await logout(page)

  // 4. issuer revokes it from เพิกถอนเกียรติบัตร
  await pickRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await page.getByRole('button', { name: 'เปิดเมนู' }).click() // the menu is a drawer (D-062)
  await page.getByRole('complementary', { name: 'แถบเมนู' }).getByRole('link', { name: 'เพิกถอนเกียรติบัตร' }).click()
  await page.getByLabel(`เลือก ${ACTIVITY} ของ สมหญิง ใจดี`).check()
  await page.getByRole('button', { name: 'เพิกถอน (1)' }).click()
  await page.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 1 ใบ' }).getByRole('button', { name: 'ยืนยันการเพิกถอน' }).click()
  const done = page.getByRole('dialog', { name: 'เพิกถอนเกียรติบัตรแล้ว' })
  await expect(done).toBeVisible({ timeout: 15_000 })
  await done.getByRole('button', { name: 'ปิด' }).click()
  await logout(page)

  // 5. the same certificate now verifies as revoked
  await openOwnCertificate(page)
  await expect(page.getByRole('heading', { name: 'ถูกเพิกถอน' })).toBeVisible({ timeout: 15_000 })
})
