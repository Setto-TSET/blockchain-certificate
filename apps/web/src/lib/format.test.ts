import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { csvTime, todayIso } from './format'

describe('dates of downloaded files', () => {
  const zone = process.env.TZ
  beforeEach(() => { process.env.TZ = 'Asia/Bangkok'; vi.useFakeTimers({ now: new Date('2027-01-01T23:30:00Z') }) }) // 06:30 on 2 January in Thailand
  afterEach(() => { vi.useRealTimers(); if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

  it('carry the day on the clock of the person, not the one in UTC', () => {
    expect(todayIso()).toBe('2027-01-02')
  })
  it('a time reads as on the page, and still sorts', () => {
    expect(csvTime('2027-01-01T23:30:05.123+00:00')).toBe('2027-01-02 06:30:05')
    expect(csvTime(null)).toBe('')
  })
})
