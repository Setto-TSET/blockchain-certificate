import { describe, expect, it } from 'vitest'
import { looksLikeEmail } from './email'

describe('looksLikeEmail', () => {
  it('accepts ordinary addresses', () => {
    for (const v of ['a@b.co', ' s.t+x@mail.example.ac.th ']) expect(looksLikeEmail(v)).toBe(true)
  })
  it('rejects missing parts, spaces and double @', () => {
    for (const v of ['', 'a', '@b.co', 'a@', 'a@b', 'a@.co', 'a@b.', 'a b@c.co', 'a@b@c.co']) expect(looksLikeEmail(v)).toBe(false)
  })
  it('stays fast on adversarial input', () => {
    const t = performance.now()
    looksLikeEmail(`${'a'.repeat(50_000)}@${'b.'.repeat(50_000)}`)
    expect(performance.now() - t).toBeLessThan(200)
  })
})
