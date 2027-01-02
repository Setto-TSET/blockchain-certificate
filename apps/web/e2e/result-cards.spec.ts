import { expect, test } from '@playwright/test'

// In a real browser: the animation library does not run in jsdom.
test('the four cards end on the plain seals, and the lens that searched is gone', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('section[aria-labelledby=legend] li')
  await cards.last().scrollIntoViewIfNeeded()
  const opacity = (part: string) => cards.last().locator(`[data-${part}]`).evaluate((el) => getComputedStyle(el).opacity)
  await expect.poll(() => opacity('dot')).toBe('1')
  expect(await opacity('lens')).toBe('0')
  await expect.poll(() => cards.nth(2).locator('[data-minute]').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).isIdentity)).toBe(true)
  await expect(cards.first().locator('[data-wave]').last()).toHaveCSS('opacity', '0')
})

test('with reduced motion the cards are still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const card = page.locator('section[aria-labelledby=legend] li').last()
  await expect(card.locator('[data-dot]')).toHaveCSS('opacity', '1')
  await expect(card.locator('[data-lens]')).toHaveCount(0)
})
