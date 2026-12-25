import { expect, test, type Page } from '@playwright/test'

// Where the focus and the address end up after a panel or a dialog closes: jsdom has no modal dialog that gives the focus back.
const start = async (page: Page, to: string) => {
  await page.addInitScript(() => sessionStorage.setItem('certchain-demo-role', 'super_admin'))
  await page.goto('/admin/dashboard')
  await page.goto(to)
}
const dialog = (page: Page) => page.locator('dialog[open]')
const heading = (page: Page) => page.locator('#page-heading')

test('deleting an account ends on the page heading', async ({ page }) => {
  await start(page, '/admin/users?role=learner')
  const row = page.locator('tbody tr button').first()
  const name = (await row.textContent())!
  await row.click()
  await dialog(page).getByRole('button', { name: 'ลบบัญชี' }).click()
  await dialog(page).getByRole('button', { name: 'ลบบัญชี' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(heading(page)).toBeFocused()
})

test('a panel closed before its account is deleted leaves the page where it is', async ({ page }) => {
  await start(page, '/admin/users?role=learner')
  const row = page.locator('tbody tr button').first()
  const name = (await row.textContent())!
  await row.click()
  await dialog(page).getByRole('button', { name: 'ลบบัญชี' }).click()
  await dialog(page).getByRole('button', { name: 'ลบบัญชี' }).click()
  await dialog(page).getByRole('button', { name: 'ปิด' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(heading(page)).toBeFocused()
  await expect(page).toHaveURL(/\/admin\/users\?role=learner$/)
})

for (const to of ['/admin/users', '/admin/institutions']) {
  test(`a double click opens one panel, and one press closes it: ${to}`, async ({ page }) => {
    await start(page, to)
    await page.locator('tbody tr button').first().dblclick()
    await expect(dialog(page)).toHaveCount(1)
    await dialog(page).getByRole('button', { name: 'ปิด' }).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${to}$`))
  })
}

test('moving a file to the trash ends on the page heading', async ({ page }) => {
  await start(page, '/admin/files')
  const move = page.getByRole('button', { name: /^ย้าย .+ ไปถังขยะ$/ }).first()
  const name = (await move.getAttribute('aria-label'))!
  await move.click()
  await dialog(page).getByRole('button', { name: 'ย้ายไปถังขยะ' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(heading(page)).toBeFocused()
})

test('removing staff ends on the page heading', async ({ page }) => {
  await start(page, '/admin/admins')
  const remove = page.getByRole('button', { name: /^ถอด / }).first()
  const name = (await remove.getAttribute('aria-label'))!
  await remove.click()
  await dialog(page).getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(heading(page)).toBeFocused()
})

for (const works of [true, false]) {
  test(`trying a list again by keyboard ends on ${works ? 'the page heading when it loads' : 'the same button when it fails'}`, async ({ page }) => {
    // Sample data never fails, so the one list that this page reads is made to.
    await page.route('**/src/lib/demoStaff.ts*', async (route) => {
      const r = await route.fetch()
      const body = (await r.text()).replace('async staff() {', 'async staff() { if (!globalThis.listWorks) throw new Error("down");')
      await route.fulfill({ response: r, body })
    })
    await start(page, '/admin/admins')
    const again = page.getByRole('button', { name: 'ลองอีกครั้ง' })
    await again.focus()
    await page.evaluate((v) => { (globalThis as { listWorks?: boolean }).listWorks = v }, works)
    await page.keyboard.press('Enter')
    await expect(again).toBeDisabled()
    if (works) {
      await expect(page.getByRole('button', { name: /^ถอด / }).first()).toBeVisible()
      await expect(again).toHaveCount(0)
      await expect(heading(page)).toBeFocused()
    } else {
      await expect(again).toBeEnabled()
      await expect(again).toBeFocused()
    }
  })
}

test('restoring a file by keyboard ends on the page heading', async ({ page }) => {
  await start(page, '/admin/files?view=trash')
  const restore = page.getByRole('button', { name: /^กู้คืน / }).first()
  const name = (await restore.getAttribute('aria-label'))!
  await restore.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(heading(page)).toBeFocused()
})
