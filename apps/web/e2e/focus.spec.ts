import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

// D-085: some bars stay on the screen, so what the keyboard reaches must not end up behind them.
const open = async (page: Page, path: string, size: [number, number], role = 'learner') => {
  await page.setViewportSize({ width: size[0], height: size[1] })
  await page.addInitScript((r) => sessionStorage.setItem('certchain-demo-role', r), role)
  await page.goto(path)
}

/** Presses the key again and again. Each control of the page that gets the focus, and those a bar covers. */
async function walk(page: Page, key: 'Tab' | 'Shift+Tab', times: number) {
  const reached: string[] = []
  const covered: string[] = []
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key)
    const at = await page.evaluate(() => {
      const on = document.activeElement!
      const bars = [...document.querySelectorAll('header, main *')].filter((b) => getComputedStyle(b).position === 'sticky')
      if (!on.closest('main') || on.matches('[role=tabpanel]') || bars.some((b) => b.contains(on))) return null
      const box = on.getBoundingClientRect()
      const over = bars.map((b) => b.getBoundingClientRect()).find((b) => box.top < b.bottom && box.bottom > b.top)
      return { what: `${on.tagName} ${on.id || on.textContent}: ${box.top} to ${box.bottom}`, over: over && `bar ${over.top} to ${over.bottom}` }
    })
    if (at) reached.push(at.what)
    if (at?.over) covered.push(`${at.what}, ${at.over}`)
  }
  return { reached, covered }
}

for (const [key, size] of [['Tab', [375, 812]], ['Shift+Tab', [1280, 800]]] as const) {
  test(`${key} through the profile form keeps the control in focus clear of both bars`, async ({ page }) => {
    await open(page, '/me/profile', [...size])
    const save = page.getByRole('button', { name: 'บันทึก' })
    await expect(save).toBeVisible()
    if (key === 'Shift+Tab') await save.focus()
    const { reached, covered } = await walk(page, key, 24)
    expect(covered).toEqual([])
    expect(reached.length).toBeGreaterThan(10) // only the open tab of the form is in the Tab order
  })
}

for (const size of [[375, 667], [1280, 500]] as const) {
  test(`Shift+Tab while selecting keeps clear of the bar with the count at ${size[0]}px`, async ({ page }) => {
    await open(page, '/me/documents', [...size])
    await page.getByRole('button', { name: 'เลือกหลายรายการ' }).click()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.getByRole('checkbox').last().focus()
    const { reached, covered } = await walk(page, 'Shift+Tab', 6)
    expect(covered).toEqual([])
    expect(reached.length).toBe(6) // two tick boxes, four filters
    // The room for the bar is only for what comes after it: a button in the bar must not move the page.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const before = await page.evaluate(() => scrollY)
    await page.getByRole('button', { name: 'ยกเลิก' }).focus()
    expect(await page.evaluate(() => scrollY)).toBe(before)
  })
}

for (const [path, role] of [['/institution/register', 'learner'], ['/institution/00000000-0000-4000-8000-0000000000d1/issue', 'institution_admin']] as const) {
  test(`Tab through ${path.split('/').pop()} keeps the field in focus clear of the step buttons`, async ({ page }) => {
    await open(page, path, [375, 667], role)
    await expect(page.getByRole('button', { name: 'ถัดไป' })).toBeVisible()
    const { reached, covered } = await walk(page, 'Tab', 24)
    expect(covered).toEqual([])
    expect(reached.length).toBeGreaterThan(4)
  })
}

test('after a partial upload the refused file is still on the screen', async ({ page }) => {
  await open(page, '/me/documents?add=1', [375, 667])
  const file = (name: string) => fileURLToPath(new URL(name, import.meta.url))
  const panel = page.getByRole('dialog')
  await panel.getByLabel('เลือกไฟล์ผลงาน').setInputFiles([file('fixtures/verify/original.pdf'), ...['core-flow', 'focus', 'screenshots', 'verify-files'].map((n) => file(`${n}.spec.ts`))])
  await panel.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' }).click()
  await expect(panel.getByText('อัปโหลดแล้ว')).toBeAttached()
  await expect(panel.getByRole('button', { name: 'ปิด' })).toBeEnabled() // the run has ended
  await expect(panel.getByRole('button', { name: 'นำ verify-files.spec ออก' })).toBeInViewport()
})

test('the letter in an empty profile picture is in the middle', async ({ page }) => {
  await open(page, '/me/profile', [375, 812])
  const off = await page.locator('main .aspect-\\[4\\/5\\] span').first().evaluate((letter) => {
    const [a, b] = [letter, letter.closest('.aspect-\\[4\\/5\\]')!].map((e) => e.getBoundingClientRect())
    return [a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2].map(Math.abs)
  })
  expect(Math.max(...off)).toBeLessThan(2)
})
