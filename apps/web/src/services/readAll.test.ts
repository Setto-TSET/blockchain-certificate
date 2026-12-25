import { expect, it } from 'vitest'
import { readAll } from './readAll'

const server = (total: number, cap = 1000, count: number | null = total) => async (from: number, to: number) =>
  ({ data: Array.from({ length: Math.max(0, Math.min(to + 1, from + cap, total) - from) }, (_, i) => from + i), error: null, count })

it('reads past 1,000 rows, each once and in order', async () => {
  expect(await readAll(server(2345))).toEqual(Array.from({ length: 2345 }, (_, i) => i))
  expect(await readAll(server(900, 400))).toHaveLength(900) // a server that sends smaller rounds
  expect(await readAll(server(0))).toEqual([])
})

it('throws rather than return part of a list', async () => {
  await expect(readAll(server(1, 1000, 5))).rejects.toThrow('incomplete')
  await expect(readAll(server(1, 1000, null))).rejects.toThrow('incomplete')
  await expect(readAll(async () => ({ data: null, error: new Error('down'), count: null }))).rejects.toThrow('down')
})
