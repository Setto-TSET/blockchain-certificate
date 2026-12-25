import { expect, it, vi } from 'vitest'
import { stillWaiting } from './admin'

const row = vi.hoisted(() => ({ data: null as Record<string, unknown> | null, cols: '' }))
vi.mock('../lib/supabase', () => {
  const q = { select: (cols: string) => { row.cols = cols; return q }, eq: () => q, is: () => q, maybeSingle: async () => ({ data: row.data, error: null }) }
  return { supabase: { from: () => q } }
})

it('a member who was suspended meanwhile is not waiting any more', async () => {
  row.data = { is_active: true, verified_at: null, verification_rejected_at: null }
  expect(await stillWaiting('member', 'm1')).toBe(true)
  expect(row.cols).toContain('is_active')
  row.data = { ...row.data, is_active: false }
  expect(await stillWaiting('member', 'm1')).toBe(false)
})
