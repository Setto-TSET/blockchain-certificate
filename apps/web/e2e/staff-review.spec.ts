import { expect, test, type Page } from '@playwright/test'

// The review page as staff use it, on sample data: answer, reject, answer several, and a document the blockchain did not take.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const queue = (page: Page) => page.getByRole('list', { name: 'คำขอที่รอตรวจ' })

async function signIn(page: Page, url: string) {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: /เจ้าหน้าที่ระบบ/ }).click()
  await page.waitForURL('**/admin/dashboard')
  await page.goto(url)
}

test('documents: pass one, reject one, and the count follows', async ({ page }) => {
  await signIn(page, '/admin/requests?tab=doc')
  await expect(page.getByRole('button', { name: /^เอกสาร\s*6$/ })).toBeVisible()
  await page.getByRole('button', { name: 'ยืนยัน เกียรติบัตรอบรมปฐมพยาบาล' }).click()
  await page.getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  await expect(page.getByText('ยืนยัน "เกียรติบัตรอบรมปฐมพยาบาล" แล้ว และบันทึกลงบล็อกเชนแล้ว')).toBeVisible()
  // The next one opens by itself, with the focus on its name.
  await expect(page.getByRole('heading', { name: 'ผลสอบ TOEIC' })).toBeFocused()

  await page.getByRole('button', { name: 'ปฏิเสธ ผลสอบ TOEIC' }).click()
  await page.getByRole('button', { name: 'ปฏิเสธ', exact: true }).click()
  await expect(page.getByText('ยังไม่ได้กรอกเหตุผล')).toBeVisible()
  await page.getByRole('textbox', { name: /เหตุผล/ }).fill('ภาพไม่ชัด กรุณาอัปโหลดใหม่')
  await page.getByRole('button', { name: 'ปฏิเสธ', exact: true }).click()
  await expect(page.getByRole('button', { name: /^เอกสาร\s*4$/ })).toBeVisible()
})

test('several at once on a phone; a document the blockchain did not take stays until it is recorded', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await signIn(page, '/admin/requests?tab=doc')
  await page.getByRole('button', { name: 'เลือกหลายรายการ' }).click()
  // Their own upload can not be picked.
  await expect(page.getByRole('checkbox', { name: /เกียรติบัตรวิทยากร/ })).toBeDisabled()
  await page.getByRole('checkbox', { name: /ผลสอบ TOEIC/ }).check()
  await page.getByRole('checkbox', { name: /รางวัลชนะเลิศแข่งขันหุ่นยนต์/ }).check()
  await page.getByRole('button', { name: 'ตรวจรายการที่เลือก' }).click()
  await page.getByRole('button', { name: 'ยืนยันทั้งหมด' }).click()
  await page.getByRole('button', { name: 'ยืนยันทั้งหมด' }).click()
  await expect(page.getByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ' })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'เรียบร้อย' }).click()

  // Leaving now would lose the only place where it can be tried again.
  const strip = page.getByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })
  await expect(strip).toContainText('รางวัลชนะเลิศแข่งขันหุ่นยนต์')
  await page.getByRole('link', { name: 'ระบบเจ้าหน้าที่' }).click()
  const ask = page.getByRole('dialog', { name: 'มีเอกสารที่ยังบันทึกลงบล็อกเชนไม่สำเร็จ' })
  await expect(ask).toBeVisible()
  await page.keyboard.press('Escape')
  await strip.getByRole('button', { name: /ลองอีกครั้ง/ }).click()
  await expect(strip).toBeHidden({ timeout: 15_000 })
  await expect(queue(page)).toBeVisible()
})

test('on a low screen the answers of a document are in view at once, and so is the question they open', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await signIn(page, '/admin/requests?tab=doc')
  const name = 'เกียรติบัตรอบรมปฐมพยาบาล'
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await expect(page.getByRole('button', { name: `ยืนยัน ${name}` })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: `ปฏิเสธ ${name}` })).toBeInViewport({ ratio: 1 })

  // The bar does not cover what the keyboard reaches behind it.
  const link = page.getByRole('link', { name: /เปิดในแท็บใหม่/ })
  await link.focus()
  const [a, b] = [await link.boundingBox(), await page.getByRole('button', { name: `ยืนยัน ${name}` }).boundingBox()]
  expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y)

  await page.getByRole('button', { name: `ปฏิเสธ ${name}` }).click()
  await expect(page.getByRole('textbox', { name: /เหตุผล/ })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'ปฏิเสธ', exact: true })).toBeInViewport({ ratio: 1 })
})
