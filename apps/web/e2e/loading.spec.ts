import { expect, test } from '@playwright/test'

// D-092: while a whole page is fetched the mark from index.html draws itself, and it is gone when the page is there.
test('the loading sign stands in for a page and leaves with it', async ({ page }) => {
  let send!: () => void
  const held = new Promise<void>((r) => { send = r })
  await page.route('**/features/public/LegalPage.tsx*', async (route) => { await held; await route.continue() })
  await page.goto('/terms', { waitUntil: 'commit' })
  await expect(page.locator('[data-page-loading]')).toBeAttached()
  const sign = page.locator('#boot svg')
  await expect(sign).toBeVisible()
  await expect(page.getByText('กำลังโหลด…')).toHaveRole('status')
  expect(await sign.locator('path').first().evaluate((e) => e.getAnimations().length)).toBe(1)
  send()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(sign).toBeHidden()
})

test('with less motion the sign stands still and only fades', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/features/public/LegalPage.tsx*', () => {})
  await page.goto('/terms', { waitUntil: 'commit' })
  const sign = page.locator('#boot svg')
  await expect(sign).toBeVisible()
  await expect(page.locator('[data-page-loading]')).toBeAttached()
  expect(await sign.locator('path').first().evaluate((e) => e.getAnimations().length)).toBe(0)
  expect(await sign.evaluate((e) => e.getAnimations().length)).toBe(1)
})
