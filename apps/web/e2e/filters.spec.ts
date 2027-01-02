import { expect, test } from '@playwright/test'

// The router changes the address in a transition. A text box that waited for it would lose letters while the person types.
test('a search kept in the address keeps every letter', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('certchain-demo-role', 'institution_admin'))
  await page.goto('/institution/00000000-0000-4000-8000-0000000000d1/members?tab=requests')
  const box = page.getByLabel('ค้นหาคำขอ')
  const q = () => new URL(page.url()).searchParams.get('q')
  const text = 'ค่ายพัฒนาทักษะ รุ่นที่ 5'
  await box.click()
  await page.keyboard.type(text) // as fast as the page takes the keys
  await expect(box).toHaveValue(text)
  await expect.poll(q).toBe(text)
  await page.keyboard.press('Home')
  await page.keyboard.type('XYZ')
  await expect(box).toHaveValue(`XYZ${text}`)

  await box.fill('')
  const keys = await page.context().newCDPSession(page) // a phone keyboard composes a word before it hands it over
  for (const word of ['ค', 'ค่', 'ค่า', 'ค่าย']) await keys.send('Input.imeSetComposition', { text: word, selectionStart: word.length, selectionEnd: word.length })
  await keys.send('Input.insertText', { text: 'ค่าย' })
  await expect(box).toHaveValue('ค่าย')
  await expect.poll(q).toBe('ค่าย')
})
