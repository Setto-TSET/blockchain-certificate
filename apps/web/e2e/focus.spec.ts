import { expect, test } from '@playwright/test'

// D-085: the header and the save bar stay on the screen, so what the keyboard reaches must not end up behind them.
for (const [key, width, height] of [['Tab', 375, 812], ['Shift+Tab', 1280, 800]] as const) {
  test(`${key} through the profile form keeps the control in focus clear of both bars`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => sessionStorage.setItem('certchain-demo-role', 'learner'))
    await page.goto('/me/profile')
    const save = page.getByRole('button', { name: 'บันทึก' })
    await expect(save).toBeVisible()
    if (key === 'Shift+Tab') await save.focus()
    const hidden: string[] = []
    let reached = 0
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press(key)
      const at = await page.evaluate(() => {
        const on = document.activeElement!
        if (!on.closest('main') || on.closest('[data-sticky-actions]')) return null
        const { top, bottom } = on.getBoundingClientRect()
        const header = document.querySelector('header')!.getBoundingClientRect().bottom
        const bar = document.querySelector('[data-sticky-actions]')!.getBoundingClientRect().top
        return { hidden: top < header || bottom > bar, what: `${on.tagName} ${on.id}: ${top} to ${bottom}, free ${header} to ${bar}` }
      })
      if (at) reached++
      if (at?.hidden) hidden.push(at.what)
    }
    expect(hidden).toEqual([])
    expect(reached).toBeGreaterThan(12)
  })
}
