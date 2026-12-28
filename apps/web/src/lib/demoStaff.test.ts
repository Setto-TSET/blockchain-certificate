import { expect, it } from 'vitest'
import { demoStaff } from './demoStaff'

it('a suspended member nobody had checked still waits for an answer, as with the real service', async () => {
  const [member] = await demoStaff.verifyQueue()
  await demoStaff.setSuspended(member!.id, true)
  expect(await demoStaff.stillWaiting('member', member!.id)).toBe(true)
})
