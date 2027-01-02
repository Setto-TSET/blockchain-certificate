import { expect, it, vi } from 'vitest'
import { supabase } from '../lib/supabase'
import { getPublicInstitution } from './public'

vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
const answer = (code: string) => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error: { code } }) }
  vi.mocked(supabase.from).mockReturnValue(query as unknown as ReturnType<typeof supabase.from>)
}

it('an address that is not an id is no institution; another error is an error', async () => {
  answer('22P02')
  expect(await getPublicInstitution('x')).toBeNull()
  answer('57014')
  await expect(getPublicInstitution('x')).rejects.toMatchObject({ code: '57014' })
})
