import { describe, expect, it } from 'vitest'
import { checkActivity, checkRecipients, rowsOf, withKeys, type IssueData } from './issueData'

const extra = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, recipient_name: `คน ${i}`, student_email: `p${i}@x.th` }))
const data = (over: Partial<IssueData> = {}): IssueData => ({
  activity: { activity_name: 'ค่าย', category: 'activity', description: '', expires_at: '' },
  tpl: { template: 'classic', signer_name: '', signer_title: '' }, design: 'template', custom: null, file: null, picked: [], extra: extra(1), keys: {}, ...over,
})

describe('issue flow data', () => {
  it('needs the activity, then whatever the chosen design needs', () => {
    expect(checkActivity(data())).toBe(true)
    expect(checkActivity(data({ activity: { ...data().activity, activity_name: ' ' } }))).toBe('batch_activity_invalid')
    expect(checkActivity(data({ design: 'custom' }))).toBe('batch_background_missing')
    expect(checkActivity(data({ design: 'file' }))).toBe('certificate_file_required')
    expect(checkActivity(data({ design: 'file', file: new File(['x'], 'a.pdf') }))).toBe(true)
  })
  it('takes 1 to 50 different people, or one for an own file', () => {
    expect(checkRecipients(data({ extra: [] }))).toBe('batch_no_recipients')
    expect(checkRecipients(data({ extra: extra(50) }))).toBe(true)
    expect(checkRecipients(data({ extra: extra(51) }))).toBe('batch_too_many_rows')
    expect(checkRecipients(data({ design: 'file' }))).toBe(true)
    expect(checkRecipients(data({ design: 'file', extra: extra(2) }))).toBe('file_one_recipient')
    const member = { user_id: 'u', name: 'ก', email: 'P0@x.th', avatar_url: null, member_role: 'member' as const, verified: true }
    expect(checkRecipients(data({ picked: [member] }))).toBe('batch_duplicate')
  })
  it('a person keeps one idempotency key however often they are added', () => {
    const first = withKeys({}, ['A@x.th'])
    expect(withKeys(first, ['a@x.th ', 'b@x.th'])['a@x.th']).toBe(first['a@x.th'])
    expect(rowsOf(data({ keys: { 'p0@x.th': 'key-0' } }))[0]).toMatchObject({ id: 'key-0', row: 1, recipient_name: 'คน 0', activity_name: 'ค่าย' })
  })
})

it('a picked member with no name is refused, never issued under the email (D-085)', () => {
  const nameless = { user_id: 'u', name: ' ', email: 'n@x.th', avatar_url: null, member_role: 'member' as const, verified: false }
  const d = data({ extra: [], picked: [nameless] })
  expect(checkRecipients(d)).toBe('recipient_name_required')
  expect(rowsOf(d)[0]!.recipient_name).not.toBe('n@x.th')
})
