import { expect, test, type Page } from '@playwright/test'

// D-085: messages (Toaster) over an open dialog. jsdom has neither the top layer nor inert, so this is seen only in a browser.
const open = async (page: Page, path: string, role = 'learner') => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.addInitScript((r) => sessionStorage.setItem('certchain-demo-role', r), role)
  await page.goto(path)
}
/** Raises a message as a page does, through the module that the page itself has loaded. */
const raise = (page: Page, ok: boolean) => page.evaluate(async (yes) => {
  const { notifyResult } = await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/src/lib/notify.ts'))!.name)
  notifyResult(yes ? { ok: true, data: undefined } : { ok: false, code: 'network_error' }, 'บันทึกแล้ว')
}, ok)
/** What a press in the middle of each message on the screen would hit: how many messages, and how many of them get it. */
const messages = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[popover] > div')]
  .filter((t) => t.checkVisibility({ visibilityProperty: true }))
  .map((t) => { const b = t.getBoundingClientRect(); return t.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) }))
const focused = (page: Page) => page.evaluate(() => document.activeElement?.textContent || document.activeElement?.tagName)
const close = (page: Page) => page.getByRole('button', { name: 'ปิดข้อความ' })

test('a message raised in a dialog takes the press itself and can be closed', async ({ page }) => {
  await open(page, '/me/documents?doc=item-p1')
  await page.getByRole('dialog').getByRole('button', { name: 'ลบ', exact: true }).click() // a dialog inside the panel
  await expect(page.locator('dialog[open]')).toHaveCount(2)
  await raise(page, false)
  await expect.poll(() => messages(page)).toEqual([true])
  await close(page).click()
  await expect.poll(() => messages(page)).toEqual([])
  await expect(page.locator('dialog[open]')).toHaveCount(2)
  expect(await focused(page)).not.toContain('CertChain') // body
})

test('a message from before the dialog is there in it, and stays on the page after it', async ({ page }) => {
  await open(page, '/me/documents')
  await expect(page.getByRole('button', { name: 'แชร์แฟ้ม' })).toBeVisible()
  await raise(page, false)
  await page.getByRole('button', { name: 'แชร์แฟ้ม' }).click()
  await expect.poll(() => messages(page)).toEqual([true])
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect.poll(() => messages(page)).toEqual([true])
  await close(page).click()
  await expect.poll(() => messages(page)).toEqual([])
  expect(await focused(page)).toBe('แชร์แฟ้ม') // where the person was
})
