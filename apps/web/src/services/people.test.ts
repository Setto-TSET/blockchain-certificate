import { expect, it, vi } from 'vitest'

vi.mock('../lib/demo', async (original) => ({ ...(await original<typeof import('../lib/demo')>()), DEMO: true }))
const { listInstitutionPeople } = await import('./people')

it('demo mode: a student has the certificates the sample institution issued to them', async () => {
  const [student] = await listInstitutionPeople('any')
  expect(student!.name).toBe('ธนกร ใจดี')
  expect(student!.docs.map((d) => [d.activity_name, d.status])).toEqual([['ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'verified']])
})
