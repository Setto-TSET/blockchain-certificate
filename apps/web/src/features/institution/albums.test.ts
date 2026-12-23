import { describe, expect, it } from 'vitest'
import type { CertStatus, IssuedCert } from '../../services/certificates'
import { activityKey, albumsOf, coverOf, filterCerts } from './albums'

const cert = (id: string, activity_name: string, day: number, status: CertStatus = 'verified', recipient_name = 'สมหญิง ใจดี'): IssuedCert =>
  ({ id, activity_name, status, recipient_name, student_email: null, issued_at: null, created_at: `2026-10-${String(day).padStart(2, '0')}T00:00:00Z` })

describe('albumsOf', () => {
  it('joins names that differ only in spaces, keeps other spellings apart, newest activity first', () => {
    const albums = albumsOf([cert('a', 'ค่ายวิทย์', 1), cert('b', ' ค่ายวิทย์  ', 3), cert('c', 'ค่าย วิทย์', 5), cert('d', 'อบรม  AI', 2), cert('e', 'อบรม AI', 2)])
    expect(albums.map((a) => [a.name, a.certs.length])).toEqual([['ค่าย วิทย์', 1], ['ค่ายวิทย์', 2], ['อบรม AI', 2]])
    expect(albums[1]!.latest).toBe('2026-10-03T00:00:00Z')
  })
  it('notes only the most urgent matter', () => {
    const note = (...s: CertStatus[]) => albumsOf(s.map((x, i) => cert(String(i), 'ก', 1, x)))[0]!.note
    expect(note('revoked', 'unclaimed', 'pending', 'failed', 'failed')).toEqual({ status: 'failed', count: 2 })
    expect(note('revoked', 'unclaimed', 'pending')).toEqual({ status: 'pending', count: 1 })
    expect(note('revoked', 'unclaimed')).toEqual({ status: 'unclaimed', count: 1 })
    expect(note('verified', 'revoked')).toEqual({ status: 'revoked', count: 1 })
    expect(note('verified')).toBeNull()
  })
})

describe('filterCerts', () => {
  const all = [cert('a', 'Camp', 1), cert('b', 'อบรม', 1, 'failed', 'Somchai Dee')]
  it('finds an activity or a recipient, ignoring case, and combines with the status', () => {
    expect(filterCerts(all, { q: 'cAMP', status: '' }).map((c) => c.id)).toEqual(['a'])
    expect(filterCerts(all, { q: ' somchai ', status: '' }).map((c) => c.id)).toEqual(['b'])
    expect(filterCerts(all, { q: 'somchai', status: 'verified' })).toEqual([])
    expect(filterCerts(all, { q: '', status: 'failed' }).map((c) => c.id)).toEqual(['b'])
    expect(filterCerts(all, { q: '', status: '' })).toHaveLength(2)
  })
})

it('activityKey trims and joins spaces', () => expect(activityKey('  ค่าย \n วิทย์ ')).toBe('ค่าย วิทย์'))
it('coverOf gives the same name the same colour and uses all four', () => {
  expect(coverOf('ค่ายวิทย์')).toBe(coverOf('ค่ายวิทย์'))
  expect(new Set(Array.from({ length: 40 }, (_, i) => coverOf(`กิจกรรม ${i}`)))).toEqual(new Set([1, 2, 3, 4]))
})
