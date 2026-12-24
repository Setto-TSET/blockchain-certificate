import { describe, expect, it } from 'vitest'
import { newShareSlug } from '../../services/profile'
import { parseSkills, precheck } from './skills'

describe('helpers', () => {
  it('parseSkills trims, drops blanks and duplicates, caps at 20', () => {
    expect(parseSkills(' ภาษาอังกฤษ, ,ภาษาอังกฤษ,Python ')).toEqual(['ภาษาอังกฤษ', 'Python'])
    expect(parseSkills(Array.from({ length: 25 }, (_, i) => `s${i}`).join(','))).toHaveLength(20)
  })
  it('precheck mirrors the API limits', () => {
    expect(precheck({ size: 10, name: 'a.pdf' })).toBeNull()
    expect(precheck({ size: 0, name: 'a.pdf' })).toBe('file_empty')
    expect(precheck({ size: 5 * 1024 * 1024, name: 'a.pdf' })).toBe('file_too_large')
    expect(precheck({ size: 10, name: 'a.svg' })).toBe('file_type_not_allowed')
  })
  it('share slugs match the DB format', () => {
    for (let i = 0; i < 20; i++) expect(newShareSlug()).toMatch(/^[a-z0-9]{10}$/)
  })
})
