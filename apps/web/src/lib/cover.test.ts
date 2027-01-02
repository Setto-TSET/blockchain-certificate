import { expect, it } from 'vitest'
import { coverOf } from './cover'

it('gives the same key the same colour and uses all four', () => {
  expect(coverOf('ค่ายวิทย์')).toBe(coverOf('ค่ายวิทย์'))
  expect(new Set(Array.from({ length: 40 }, (_, i) => coverOf(`กิจกรรม ${i}`)))).toEqual(new Set([1, 2, 3, 4]))
})
