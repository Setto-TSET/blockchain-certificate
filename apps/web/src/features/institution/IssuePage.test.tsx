import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { thaiDate } from '../../lib/format'
import { msgOf } from '../../lib/messages'
import { subscribeToasts, type Toast } from '../../lib/notify'
import { issueCertificate, listAllIssued, previewCertificate, retryCertificate } from '../../services/certificates'
import { listRecipients } from '../../services/members'
import { uploadImage } from '../../services/images'
import { getInstitution } from '../../services/institutions'
import { IssuePage } from './IssuePage'
import { INSTITUTION_NAV } from '../../app/nav'
import { ZoneTabs } from '../../app/ZoneTabs'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { MemberRole } from '../auth/session'

vi.mock('../../services/certificates', () => ({
  issueCertificate: vi.fn(),
  retryCertificate: vi.fn(),
  previewCertificate: vi.fn(),
  listAllIssued: vi.fn().mockResolvedValue([]),
  CERT_TEMPLATES: ['classic', 'modern', 'minimal', 'award'],
}))
vi.mock('../../services/members', () => ({ listRecipients: vi.fn() }))
vi.mock('../../services/images', () => ({ uploadImage: vi.fn() }))
vi.mock('../../services/institutions', () => ({
  getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'สถาบัน', address: 'x', contact_email: null, website: null, status: 'approved' }),
}))
const ensure = vi.fn()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

function renderPage(search = '', menu = false, role: MemberRole = 'owner') {
  const auth = { memberships: [{ institution_id: 'i1', member_role: role, institution_name: 'สถาบัน' }] } as unknown as AuthState
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  router = createMemoryRouter(
    [{ path: '/institution/:instId/certificates/issue', element: <>{menu && <ZoneTabs items={INSTITUTION_NAV} hrefOf={(i) => `/institution/i1/${i.path}`} place="top" />}<IssuePage /></> }, { path: '*', element: <p>หน้าอื่น</p> }],
    { initialEntries: ['/before', `/institution/i1/certificates/issue${search}`], initialIndex: 1 },
  )
  render(<QueryClientProvider client={qc}><AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider></QueryClientProvider>)
  return qc
}
let router: ReturnType<typeof createMemoryRouter>

const csvFile = (text: string) => new File([`\uFEFF${text}`], 'รายชื่อ.csv', { type: 'text/csv' })
const ok = (id: string) => ({ ok: true as const, data: { id, cert_uid: '0x', status: 'verified' as const, tx_hash: '0x1', cid: 'bafy' } })
type User = ReturnType<typeof userEvent.setup>
const next = (user: User, name = 'ถัดไป') => user.click(screen.getByRole('button', { name }))

const PEOPLE = [
  { user_id: 'p1', name: 'สมหญิง ใจดี', email: 'S@X.th', avatar_url: null, member_role: 'member' as const, verified: true },
  { user_id: 'p2', name: 'สมชาย ดีมาก', email: 'b@x.th', avatar_url: null, member_role: 'member' as const, verified: false },
  { user_id: 'p3', name: 'อ.มานะ', email: 'mana@x.th', avatar_url: null, member_role: 'issuer' as const, verified: true },
]

/** ① activity + template → ② tick p1, p2 → ③ review with the first person's preview → confirm → ④ run. */
async function pickAndReachRun(user: User) {
  await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
  await user.selectOptions(screen.getByLabelText('ประเภท'), 'award')
  await user.click(screen.getByRole('radio', { name: /ทันสมัย/ }))
  await user.type(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)'), 'ดร.สมศักดิ์')
  await next(user)
  await screen.findByRole('heading', { name: 'เลือกผู้รับ' })
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await user.click(screen.getByLabelText('เลือก สมชาย ดีมาก'))
  expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('2/50')
  await next(user)
  await screen.findByRole('heading', { name: 'ตรวจทานและออก' })
  expect(screen.getByText('2 ใบ (1 คน 1 ใบ)')).toBeInTheDocument()
  expect(await screen.findByTitle('ตัวอย่างเกียรติบัตรใบแรก')).toBeInTheDocument()
  expect(previewCertificate).toHaveBeenCalledWith(expect.objectContaining({ recipient_name: 'สมหญิง ใจดี', activity_name: 'ค่ายวิทย์', template: 'modern' }))
  await next(user, 'ออกเกียรติบัตร')
  await screen.findByRole('heading', { name: 'ความคืบหน้า' })
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(listRecipients).mockResolvedValue(PEOPLE)
  vi.mocked(previewCertificate).mockResolvedValue({ ok: true, data: new Blob(['%PDF'], { type: 'application/pdf' }) })
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  vi.mocked(listAllIssued).mockResolvedValue([])
})

describe('IssuePage, many people', () => {
  it('happy path + one failed row retried with the same idempotency key', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: false, code: 'issue_failed' })
      .mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await pickAndReachRun(user)

    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    const rows = within(screen.getByRole('list', { name: 'สถานะรายแถว' })).getAllByRole('listitem')
    expect(within(rows[0]!).getByText('สำเร็จ')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('ไม่สำเร็จ')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('ออกเกียรติบัตรไม่สำเร็จ')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(ensure).toHaveBeenCalledTimes(1) // the confirm step only; the run reuses that confirmation

    const calls = vi.mocked(issueCertificate).mock.calls.map((c) => c[0])
    expect(calls[0]).toMatchObject({
      institution_id: 'i1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', category: 'award',
      template: 'modern', signer_name: 'ดร.สมศักดิ์',
    })
    expect(calls[1]).toMatchObject({ student_email: 'b@x.th', recipient_name: 'สมชาย ดีมาก', category: 'award', activity_name: 'ค่ายวิทย์' })
    expect(calls[0]!.idempotency_key).not.toBe(calls[1]!.idempotency_key)
    expect(vi.mocked(issueCertificate).mock.calls[0]?.[1]).toBeUndefined() // system-generated file, no upload

    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้งเฉพาะที่ไม่สำเร็จ (1)' }))
    await vi.waitFor(() => expect(within(rows[1]!).getByText('สำเร็จ')).toBeInTheDocument())
    expect(issueCertificate).toHaveBeenCalledTimes(3)
    expect(vi.mocked(issueCertificate).mock.calls[2]![0].idempotency_key).toBe(calls[1]!.idempotency_key)
    expect(screen.queryByRole('button', { name: /ลองอีกครั้งเฉพาะที่ไม่สำเร็จ/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'ดูเกียรติบัตรของกิจกรรมนี้' })).toHaveAttribute('href', `/institution/i1/certificates?activity=${encodeURIComponent('ค่ายวิทย์')}`)
  })

  it('a replayed key whose certificate failed on chain goes to retry-chain-tx', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: true, data: { id: 'c2', cert_uid: '0x', status: 'failed', tx_hash: null, cid: 'bafy' } })
    vi.mocked(retryCertificate).mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await pickAndReachRun(user)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(retryCertificate).toHaveBeenCalledWith('c2')
    expect(screen.queryByText('ไม่สำเร็จ')).toBeNull()
  })

  it('reauth expiring mid-run asks again and resends the same row', async () => {
    vi.mocked(issueCertificate)
      .mockResolvedValueOnce(ok('c1'))
      .mockResolvedValueOnce({ ok: false, code: 'reauth_required' })
      .mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await pickAndReachRun(user)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(2)
    const keys = vi.mocked(issueCertificate).mock.calls.map((c) => c[0].idempotency_key)
    expect(keys[2]).toBe(keys[1])
  })

  it('needs an activity name, then at least one recipient', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByLabelText('ชื่อกิจกรรม')
    await next(user)
    expect(await screen.findByText('ข้อมูลกิจกรรมยังไม่ถูกต้อง')).toBeInTheDocument()
    await user.type(screen.getByLabelText('ชื่อกิจกรรม'), 'ค่าย')
    await next(user)
    await screen.findByRole('heading', { name: 'เลือกผู้รับ' })
    await next(user)
    expect(await screen.findByText('ยังไม่ได้เลือกผู้รับ')).toBeInTheDocument()
  })

  it('search filters the members and "เลือกทั้งหมดที่แสดง" ticks only what is shown', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่าย')
    await next(user)
    await user.type(await screen.findByLabelText('ค้นหาผู้รับ'), 'มานะ')
    expect(screen.queryByLabelText('เลือก สมหญิง ใจดี')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'เลือกทั้งหมดที่แสดง' }))
    expect(screen.getByLabelText('เลือก อ.มานะ')).toBeChecked()
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
  })

  it('people outside the institution can be added from a CSV (name + email only)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่าย')
    await next(user)
    await screen.findByRole('heading', { name: 'เลือกผู้รับ' })
    await user.upload(screen.getByLabelText('เลือกไฟล์ CSV'), csvFile('recipient_name,student_email\nแขกรับเชิญ,guest@x.th\n'))
    expect(await screen.findByText('แขกรับเชิญ')).toBeInTheDocument()
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
  })

  it('แบบเกียรติบัตรของสถาบัน: needs an uploaded design before step ② (D-073)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('radio', { name: 'แบบเกียรติบัตรของสถาบัน' }))
    expect(screen.queryByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)')).not.toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('ยังไม่มีแบบเกียรติบัตร')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'เลือกผู้รับ' })).not.toBeInTheDocument()
  })

  it('แบบเกียรติบัตรของสถาบัน: the uploaded design and name position go to the preview and to every certificate (D-073)', async () => {
    const url = 'http://127.0.0.1:54321/storage/v1/object/public/public-images/institutions/i1/backgrounds/a.png'
    vi.mocked(uploadImage).mockResolvedValue({ ok: true, data: { url } })
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const custom = { background_url: url, name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์')
    await user.click(screen.getByRole('radio', { name: 'แบบเกียรติบัตรของสถาบัน' }))
    await user.upload(screen.getByLabelText('อัปโหลดแบบเกียรติบัตร'), new File(['x'], 'bg.png', { type: 'image/png' }))
    expect(uploadImage).toHaveBeenCalledWith({ kind: 'cert_background', institution_id: 'i1' }, expect.any(File))
    await screen.findByRole('group', { name: 'ตำแหน่งชื่อผู้รับ' })
    await next(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    await next(user)
    await screen.findByRole('heading', { name: 'ตรวจทานและออก' })
    expect(screen.getByText('แบบเกียรติบัตรของสถาบัน')).toBeInTheDocument()
    expect(screen.queryByText('ผู้ลงนาม')).not.toBeInTheDocument()
    await screen.findByTitle('ตัวอย่างเกียรติบัตรใบแรก')
    expect(previewCertificate).toHaveBeenCalledWith(expect.objectContaining({ recipient_name: 'สมหญิง ใจดี', custom }))
    await next(user, 'ออกเกียรติบัตร')
    await screen.findByRole('heading', { name: 'ความคืบหน้า' })
    await vi.waitFor(() => expect(issueCertificate).toHaveBeenCalledWith(expect.objectContaining({ student_email: 's@x.th', custom }), undefined))
  })
})

describe('one person', () => {
  const fillActivity = async (user: User) => { await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์') }
  const addPerson = async (user: User, name: string, email: string) => {
    await user.type(await screen.findByLabelText('ชื่อ-นามสกุลผู้รับ'), name)
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), `${email}{Enter}`)
  }

  it('typed by hand: Enter adds the person and stays on the step', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await fillActivity(user)
    await next(user)
    await addPerson(user, 'แขก รับเชิญ', 'not-an-email')
    expect(await screen.findByText('รูปแบบอีเมลไม่ถูกต้อง')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('อีเมลผู้รับ'))
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), 'Guest@x.th{Enter}')
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
    expect(screen.getByRole('heading', { name: 'เลือกผู้รับ' })).toBeInTheDocument()
    await addPerson(user, 'แขก รับเชิญ', 'guest@x.th')
    expect(await screen.findByText('รายการซ้ำ')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('ชื่อ-นามสกุลผู้รับ'))
    await user.clear(screen.getByLabelText('อีเมลผู้รับ'))
    await next(user)
    await user.click(await screen.findByRole('button', { name: 'ออกเกียรติบัตร' }))
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(vi.mocked(issueCertificate).mock.calls[0]![0]).toMatchObject({ recipient_name: 'แขก รับเชิญ', student_email: 'guest@x.th', template: 'classic' })
  })

  it('own file: says one person before the file is chosen, needs the file, sends it without a template', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await fillActivity(user)
    await user.click(screen.getByRole('radio', { name: 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว' }))
    expect(screen.getByText(/ออกได้ครั้งละ 1 คน/)).toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('ยังไม่ได้เลือกไฟล์เกียรติบัตร')).toBeInTheDocument()
    const pdf = new File(['%PDF-1.4'], 'cert.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('เลือกไฟล์เกียรติบัตร'), pdf)
    await next(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/1')
    expect(screen.getByLabelText('เลือก สมชาย ดีมาก')).toBeDisabled()
    await next(user)
    expect(await screen.findByTitle('ตัวอย่าง cert.pdf')).toBeInTheDocument()
    expect(previewCertificate).not.toHaveBeenCalled()
    await next(user, 'ออกเกียรติบัตร')
    await screen.findByText('สรุปผล')
    const [input, file] = vi.mocked(issueCertificate).mock.calls[0]!
    expect(file).toBe(pdf)
    expect(input).not.toHaveProperty('template')
  })

  it('a file over 4 MB is refused', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว' }))
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('เลือกไฟล์เกียรติบัตร'), big)
    expect(await screen.findByText('ไฟล์ใหญ่เกินไป')).toBeInTheDocument()
  })
})

it('fills in the activity from the link and suggests earlier ones', async () => {
  vi.mocked(listAllIssued).mockResolvedValue([{ activity_name: 'ค่ายเดิม' }, { activity_name: ' ค่ายเดิม ' }] as never)
  renderPage('?activity=%E0%B8%81%20%E0%B8%82')
  expect(await screen.findByLabelText('ชื่อกิจกรรม')).toHaveValue('ก ข')
  await vi.waitFor(() => expect([...document.querySelectorAll('datalist option')].map((o) => o.getAttribute('value'))).toEqual(['ค่ายเดิม']))
})

it('refusing to confirm identity keeps the review on screen and issues nothing', async () => {
  ensure.mockResolvedValue(false)
  const user = userEvent.setup()
  renderPage('?activity=x')
  await screen.findByLabelText('ชื่อกิจกรรม')
  await next(user)
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await next(user)
  await next(user, 'ออกเกียรติบัตร')
  expect(await screen.findByRole('heading', { name: 'ตรวจทานและออก' })).toBeInTheDocument()
  expect(issueCertificate).not.toHaveBeenCalled()
})

it('a new run starts empty', async () => {
  vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
  const user = userEvent.setup()
  renderPage()
  await pickAndReachRun(user)
  await user.click(await screen.findByRole('button', { name: 'ออกชุดใหม่' }))
  expect(await screen.findByLabelText('ชื่อกิจกรรม')).toHaveValue('')
})

it('an institution that is not approved cannot start', async () => {
  vi.mocked(getInstitution).mockResolvedValueOnce({ id: 'i1', name: 'ส', status: 'pending' } as never)
  renderPage()
  expect(await screen.findByText('สถาบันยังออกเกียรติบัตรไม่ได้')).toBeInTheDocument()
})

it('starts from the institution defaults (แม่แบบเกียรติบัตร page)', async () => {
  vi.mocked(getInstitution).mockResolvedValueOnce({ id: 'i1', name: 'สถาบัน', address: 'x', contact_email: null, website: null, status: 'approved', approved_at: null, default_template: 'minimal', default_signer_name: 'ผอ.', default_signer_title: 'ผู้อำนวยการ' })
  renderPage()
  expect(await screen.findByRole('radio', { name: /มินิมอล/ })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByLabelText('ชื่อผู้ลงนาม (ไม่บังคับ)')).toHaveValue('ผอ.')
  expect(screen.getByLabelText('ตำแหน่งผู้ลงนาม (ไม่บังคับ)')).toHaveValue('ผู้อำนวยการ')
})

const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r }); return { promise, resolve } }
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
const toReview = async (user: User) => {
  await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่าย')
  await next(user)
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await user.click(screen.getByLabelText('เลือก สมชาย ดีมาก'))
  await next(user)
  await screen.findByRole('heading', { name: 'ตรวจทานและออก' })
}
const send = async (user: User) => { await toReview(user); await next(user, 'ออกเกียรติบัตร') }
const rowsNow = () => within(screen.getByRole('list', { name: 'สถานะรายแถว' })).getAllByRole('listitem')

describe('unknown outcomes', () => {
  it.each(['internal_error'])('%s is not reported as a failure and is sent again with the same key', async (code) => {
    vi.mocked(issueCertificate).mockResolvedValueOnce(ok('c1')).mockResolvedValueOnce({ ok: false, code }).mockResolvedValueOnce(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    await send(user)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(within(rowsNow()[1]!).getByText('ยังไม่ทราบผล')).toBeInTheDocument()
    expect(within(rowsNow()[1]!).queryByText('ไม่สำเร็จ')).toBeNull()
    expect(screen.getByText(/อาจออกแล้ว/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้งเฉพาะที่ยังไม่สำเร็จ (1)' }))
    await vi.waitFor(() => expect(within(rowsNow()[1]!).getByText('สำเร็จ')).toBeInTheDocument())
    const keys = vi.mocked(issueCertificate).mock.calls.map((c) => c[0].idempotency_key)
    expect(keys[2]).toBe(keys[1])
    expect(screen.queryByText(/อาจออกแล้ว/)).toBeNull()
  })

  it('stays unknown, and is sent again, when the next try pauses before reaching it', async () => {
    vi.mocked(issueCertificate).mockResolvedValueOnce({ ok: false, code: 'internal_error' }).mockResolvedValueOnce(ok('c2'))
      .mockResolvedValueOnce({ ok: false, code: 'forbidden' }).mockResolvedValueOnce(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await user.click(await screen.findByRole('button', { name: /ลองอีกครั้งเฉพาะ/ }))
    const resume = await screen.findByRole('button', { name: 'ดำเนินการต่อ (เหลือ 1 ใบ)' })
    expect(within(rowsNow()[0]!).getByText('ยังไม่ทราบผล')).toBeInTheDocument()
    expect(within(rowsNow()[0]!).getByText(msgOf('internal_error').title)).toBeInTheDocument() // the reason is kept
    expect(screen.queryByText(/ยังไม่ได้ออก/)).toBeNull()
    await user.click(resume)
    await vi.waitFor(() => expect(within(rowsNow()[0]!).getByText('สำเร็จ')).toBeInTheDocument())
  })
})

describe('while sending', () => {
  it('warns before the page is closed, keeps focus, and a stop leaves the rest to continue', async () => {
    const first = deferred<ReturnType<typeof ok>>()
    vi.mocked(issueCertificate).mockReturnValueOnce(first.promise).mockResolvedValue(ok('c2'))
    const user = userEvent.setup()
    renderPage()
    expect(leaving()).toBe(false)
    await send(user)
    expect(await screen.findByRole('heading', { name: 'ความคืบหน้า' })).toHaveFocus()
    expect(leaving()).toBe(true)
    expect(screen.queryByRole('link')).toBeNull()
    const stop = screen.getByRole('button', { name: 'หยุดหลังใบนี้' })
    await user.click(stop)
    expect(stop).toHaveFocus()
    expect(stop).toBeEnabled()
    await act(async () => { first.resolve(ok('c1')) })
    expect(await screen.findByRole('button', { name: 'ดำเนินการต่อ (เหลือ 1 ใบ)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'ความคืบหน้า' })).toHaveFocus()
    expect(leaving()).toBe(true) // stopped with a row left: still guarded
    expect(issueCertificate).toHaveBeenCalledTimes(1)
  })

  it('a double press on confirm starts one run, and going back is ignored meanwhile', async () => {
    const identity = deferred<boolean>()
    ensure.mockReturnValue(identity.promise)
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await toReview(user)
    await user.dblClick(screen.getByRole('button', { name: /ออกเกียรติบัตร/ }))
    await user.click(screen.getByRole('button', { name: 'ย้อนกลับ' }))
    await user.click(screen.getByRole('button', { name: /^ขั้นที่ 1/ }))
    expect(screen.getByRole('heading', { name: 'ตรวจทานและออก' })).toBeInTheDocument()
    await act(async () => { identity.resolve(true) })
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(issueCertificate).toHaveBeenCalledTimes(2)
  })

  it('a refused confirmation gives the focus back to the button', async () => {
    // A real browser drops focus from the button while it is disabled and the code dialog is open.
    ensure.mockImplementation(async () => { (document.activeElement as HTMLElement).blur(); return false })
    const user = userEvent.setup()
    renderPage()
    await send(user)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ออกเกียรติบัตร' })).toHaveFocus()
  })
})

it('a failed refetch of the institution does not throw away what was typed', async () => {
  const user = userEvent.setup()
  const qc = renderPage()
  await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่าย')
  vi.mocked(getInstitution).mockRejectedValueOnce(new Error('down'))
  await act(() => qc.refetchQueries({ queryKey: ['institution', 'i1'] }))
  await act(() => new Promise((done) => setTimeout(done, 20))) // react-query tells its observers in a later task
  expect(qc.getQueryState(['institution', 'i1'])?.status).toBe('error')
  expect(screen.getByLabelText('ชื่อกิจกรรม')).toHaveValue('ค่าย')
})

it('a new run after a link with an activity starts empty', async () => {
  vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
  const user = userEvent.setup()
  renderPage('?activity=x')
  await screen.findByLabelText('ชื่อกิจกรรม')
  await next(user)
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await next(user)
  await next(user, 'ออกเกียรติบัตร')
  await user.click(await screen.findByRole('button', { name: 'ออกชุดใหม่' }))
  expect(await screen.findByLabelText('ชื่อกิจกรรม')).toHaveValue('')
})

it('buttons that vanish or switch off hand the focus to the number chosen', async () => {
  const user = userEvent.setup()
  renderPage('?activity=x')
  await screen.findByLabelText('ชื่อกิจกรรม')
  await next(user)
  await user.type(await screen.findByLabelText('ชื่อ-นามสกุลผู้รับ'), 'แขก')
  await user.type(screen.getByLabelText('อีเมลผู้รับ'), 'g@x.th{Enter}')
  await user.click(screen.getByRole('button', { name: 'นำออก' }))
  expect(screen.getByText(/เลือกแล้ว/)).toHaveFocus()
  await user.click(screen.getByLabelText('เลือก สมหญิง ใจดี'))
  await user.click(screen.getByRole('button', { name: 'ล้างที่เลือก' }))
  expect(screen.getByText(/เลือกแล้ว/)).toHaveFocus()
})

describe('a lost connection', () => {
  it('pauses on the first one and sends the rest only when asked, with the same keys', async () => {
    vi.mocked(issueCertificate).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await send(user)
    const resume = await screen.findByRole('button', { name: 'ดำเนินการต่อ (เหลือ 2 ใบ)' })
    expect(issueCertificate).toHaveBeenCalledTimes(1)
    expect(within(rowsNow()[0]!).getByText('ยังไม่ทราบผล')).toBeInTheDocument()
    expect(within(rowsNow()[1]!).getByText('รอ')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(msgOf('network_error').title)
    await user.click(resume)
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    const keys = vi.mocked(issueCertificate).mock.calls.map((c) => c[0].idempotency_key)
    expect(keys[1]).toBe(keys[0])
  })

  it('a stop with only unknown ones left counts the same as the button', async () => {
    const held = deferred<ReturnType<typeof ok>>()
    vi.mocked(issueCertificate).mockResolvedValueOnce({ ok: false, code: 'internal_error' }).mockResolvedValueOnce({ ok: false, code: 'internal_error' })
      .mockReturnValueOnce(held.promise)
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await user.click(await screen.findByRole('button', { name: /ลองอีกครั้งเฉพาะ/ }))
    await user.click(screen.getByRole('button', { name: 'หยุดหลังใบนี้' }))
    await act(async () => { held.resolve(ok('c1')) })
    expect(await screen.findByRole('button', { name: 'ดำเนินการต่อ (เหลือ 1 ใบ)' })).toBeInTheDocument()
    expect(screen.getByText(/หยุดแล้ว/)).toHaveTextContent('เหลืออีก 1 ใบ')
  })
})

describe('leaving while sending', () => {
  let toasts: Toast[] = []
  subscribeToasts((t) => { toasts = t })
  const path = () => router.state.location.pathname
  /** useBlocker registers in a second effect pass: let it run before navigating, as it has long before a person could click. */
  const go = async (to: string) => { await act(async () => {}); await act(() => router.navigate(to)) }

  it('asks first: staying keeps the run, leaving stops it after the current one and reports the numbers', async () => {
    const first = deferred<ReturnType<typeof ok>>()
    vi.mocked(issueCertificate).mockReturnValue(first.promise)
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await go('/institution/i1/members')
    expect(path()).toBe('/institution/i1/certificates/issue')
    const box = screen.getByRole('dialog', { name: 'กำลังออกเกียรติบัตรอยู่' })
    const stay = within(box).getByRole('button', { name: 'อยู่หน้านี้ต่อ' })
    expect(stay).toHaveFocus()
    await user.click(stay)
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(() => router.navigate(-1)) // Back
    expect(path()).toBe('/institution/i1/certificates/issue')
    await user.click(screen.getByRole('button', { name: 'ออกจากหน้านี้' }))
    await vi.waitFor(() => expect(path()).toBe('/before'))
    await act(async () => { first.resolve(ok('c1')) })
    expect(toasts.at(-1)).toMatchObject({ kind: 'error', title: msgOf('issue_left').title, detail: 'ออกแล้ว 1 ใบ · ยังไม่ทราบผล 0 ใบ · ยังไม่ได้ส่ง 1 ใบ' })
    expect(issueCertificate).toHaveBeenCalledTimes(1)
  })

  it('a click on the menu is held too', async () => {
    vi.mocked(issueCertificate).mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    renderPage('', true)
    await send(user)
    await act(async () => {})
    await user.click(screen.getByRole('link', { name: 'เกียรติบัตร' }))
    expect(path()).toBe('/institution/i1/certificates/issue')
    expect(screen.getByRole('dialog', { name: 'กำลังออกเกียรติบัตรอยู่' })).toBeInTheDocument()
  })

  it('also reports when the page is left while identity is being confirmed', async () => {
    vi.mocked(issueCertificate).mockResolvedValue({ ok: false, code: 'reauth_required' })
    ensure.mockResolvedValueOnce(true).mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await vi.waitFor(() => expect(ensure).toHaveBeenCalledTimes(2))
    await go('/before')
    await user.click(screen.getByRole('button', { name: 'ออกจากหน้านี้' }))
    await vi.waitFor(() => expect(toasts.at(-1)?.detail).toBe('ออกแล้ว 0 ใบ · ยังไม่ทราบผล 0 ใบ · ยังไม่ได้ส่ง 2 ใบ'))
  })

  it('leaving during the last certificate, with nothing left over, is reported as a normal end', async () => {
    const last = deferred<ReturnType<typeof ok>>()
    vi.mocked(issueCertificate).mockResolvedValueOnce(ok('c1')).mockReturnValueOnce(last.promise)
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await vi.waitFor(() => expect(issueCertificate).toHaveBeenCalledTimes(2))
    await go('/before')
    await user.click(screen.getByRole('button', { name: 'ออกจากหน้านี้' }))
    await act(async () => { last.resolve(ok('c2')) })
    await vi.waitFor(() => expect(toasts.at(-1)).toMatchObject({ kind: 'success', title: 'ออกเกียรติบัตรแล้ว 2 ใบ' }))
  })

  it('a paused run with rows left also asks, and lets go once nothing remains', async () => {
    vi.mocked(issueCertificate).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await send(user)
    const resume = await screen.findByRole('button', { name: /^ดำเนินการต่อ/ })
    expect(leaving()).toBe(true)
    await go('/before')
    expect(path()).toBe('/institution/i1/certificates/issue')
    const box = screen.getByRole('dialog', { name: 'ยังออกเกียรติบัตรไม่ครบ' })
    expect(box).toHaveTextContent('ตอนนี้ไม่ได้ส่งอะไรอยู่')
    expect(box).toHaveTextContent('ให้ตรวจที่หน้าเกียรติบัตรก่อน')
    await user.click(within(box).getByRole('button', { name: 'อยู่หน้านี้ต่อ' }))
    await user.click(resume)
    await screen.findByText('สรุปผล')
    expect(leaving()).toBe(false)
    await act(() => router.navigate('/before'))
    expect(path()).toBe('/before')
  })

  it('a paused run can still be left', async () => {
    vi.mocked(issueCertificate).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await screen.findByRole('button', { name: /^ดำเนินการต่อ/ })
    await go('/before')
    await user.click(screen.getByRole('button', { name: 'ออกจากหน้านี้' }))
    await vi.waitFor(() => expect(path()).toBe('/before'))
  })

  it('a finished run with an unknown outcome asks before the keys are lost', async () => {
    vi.mocked(issueCertificate).mockResolvedValueOnce({ ok: false, code: 'internal_error' }).mockResolvedValue(ok('c2'))
    const user = userEvent.setup()
    renderPage('?activity=x')
    await send(user)
    await screen.findByText('สรุปผล')
    expect(leaving()).toBe(true)
    await go('/before')
    expect(path()).toBe('/institution/i1/certificates/issue')
    const box = screen.getByRole('dialog', { name: 'ยังไม่ทราบผลบางใบ' })
    expect(box).toHaveTextContent('ให้ตรวจที่หน้าเกียรติบัตรก่อน')
    await user.click(within(box).getByRole('button', { name: 'อยู่หน้านี้ต่อ' }))
    // Starting over throws the keys away too.
    await user.click(screen.getByRole('button', { name: 'ออกชุดใหม่' }))
    const again = screen.getByRole('dialog', { name: 'ยังไม่ทราบผลบางใบ' })
    await user.click(within(again).getByRole('button', { name: 'อยู่หน้านี้ต่อ' }))
    expect(screen.getByText('สรุปผล')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ออกชุดใหม่' }))
    await user.click(screen.getByRole('button', { name: 'ออกจากหน้านี้' }))
    expect(await screen.findByLabelText('ชื่อกิจกรรม')).toHaveValue('')
    expect(router.state.location.search).toBe('')
  })

  it('moves freely once the run is over, also with a known failure', async () => {
    vi.mocked(issueCertificate).mockResolvedValueOnce({ ok: false, code: 'issue_failed' }).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await send(user)
    await screen.findByText('สรุปผล')
    await vi.waitFor(() => expect(leaving()).toBe(false))
    await act(() => router.navigate('/before'))
    expect(path()).toBe('/before')
  })
})

describe('the review names who gets it', () => {
  const review = async (user: User, ...names: string[]) => {
    await next(user)
    for (const n of names) await user.click(await screen.findByLabelText(`เลือก ${n}`))
    await next(user)
    await screen.findByRole('heading', { name: 'ตรวจทานและออก' })
  }
  const summary = (term: string) => screen.getByText(term, { selector: 'dt' }).nextElementSibling

  it('the institution, for a made certificate', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await screen.findByLabelText('ชื่อกิจกรรม')
    await review(user, 'สมหญิง ใจดี')
    expect(summary('สถาบัน')).toHaveTextContent('สถาบัน')
  })

  it('one person, also with an own file, and the expiry date when set', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await user.click(await screen.findByRole('radio', { name: 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว' }))
    await user.upload(screen.getByLabelText('เลือกไฟล์เกียรติบัตร'), new File(['%PDF'], 'c.pdf', { type: 'application/pdf' }))
    fireEvent.change(screen.getByLabelText('วันหมดอายุ (ไม่บังคับ)'), { target: { value: '2027-03-31' } })
    fireEvent.change(screen.getByLabelText('รายละเอียด (ไม่บังคับ)'), { target: { value: ' เข้าร่วมครบ 3 วัน ' } })
    await review(user, 'สมหญิง ใจดี')
    expect(summary('สถาบัน')).toHaveTextContent('สถาบัน')
    expect(summary('ผู้รับ')).toHaveTextContent('สมหญิง ใจดี · S@X.th')
    expect(summary('วันหมดอายุ')).toHaveTextContent(thaiDate('2027-03-31T23:59:59+07:00'))
    expect(summary('รายละเอียด')).toHaveTextContent(/^เข้าร่วมครบ 3 วัน$/)
  })

  it('one number for the time when both ends round to the same minute, a range otherwise', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await screen.findByLabelText('ชื่อกิจกรรม')
    await review(user, 'สมหญิง ใจดี')
    expect(summary('เวลาโดยประมาณ')).toHaveTextContent(/^1 นาที$/)
  })

  it('several: the list is open, and no expiry line without a date', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await screen.findByLabelText('ชื่อกิจกรรม')
    await review(user, 'สมหญิง ใจดี', 'สมชาย ดีมาก')
    const list = screen.getByText('รายชื่อผู้รับ (2 คน)').closest('details')!
    expect(list).toHaveAttribute('open')
    expect(list).toHaveTextContent('สมชาย ดีมาก b@x.th')
    expect(summary('เวลาโดยประมาณ')).toHaveTextContent(/^1–2 นาที$/)
    expect(screen.queryByText('วันหมดอายุ', { selector: 'dt' })).toBeNull()
    expect(screen.queryByText('รายละเอียด', { selector: 'dt' })).toBeNull()
  })
})

describe('what was typed or dropped is not lost in silence', () => {
  const toRecipients = async (user: User) => { await screen.findByLabelText('ชื่อกิจกรรม'); await next(user); await screen.findByRole('heading', { name: 'เลือกผู้รับ' }) }

  it.each([['ชื่อ-นามสกุลผู้รับ', 'แขก'], ['อีเมลผู้รับ', 'g@x.th']])('text left in %s holds the step and takes the focus', async (label, text) => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await toRecipients(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    await user.type(screen.getByLabelText(label), text)
    await next(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(msgOf('recipient_not_added').title)
    expect(screen.getByLabelText(label)).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'เลือกผู้รับ' })).toBeInTheDocument()
    await user.clear(screen.getByLabelText(label))
    await next(user)
    expect(await screen.findByRole('heading', { name: 'ตรวจทานและออก' })).toBeInTheDocument()
  })

  it('a CSV with a bad row names it, adds nobody, and holds the step until it is fixed or dropped', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await toRecipients(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    const bad = 'recipient_name,student_email\nแขกหนึ่ง,one@x.th\nแขกสอง,ไม่ใช่อีเมล\n,three@x.th\n'
    await user.upload(screen.getByLabelText('เลือกไฟล์ CSV'), csvFile(bad))
    const list = within(await screen.findByRole('list', { name: 'รายชื่อที่ต้องแก้ในไฟล์' }))
    expect(list.getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      `ลำดับที่ 2: แขกสอง · ไม่ใช่อีเมล (${msgOf('invalid_email').title})`,
      `ลำดับที่ 3: three@x.th (${msgOf('recipient_name_required').title})`,
    ])
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
    await next(user)
    expect(await screen.findByText(msgOf('csv_not_added').title)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'เลือกผู้รับ' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ไม่ใช้ไฟล์นี้' }))
    expect(document.getElementById('recipient-count')).toHaveFocus()
    await next(user)
    expect(await screen.findByRole('heading', { name: 'ตรวจทานและออก' })).toBeInTheDocument()
  })

  it('the corrected file takes the place of the refused one', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await toRecipients(user)
    const input = screen.getByLabelText('เลือกไฟล์ CSV')
    await user.upload(input, csvFile('recipient_name\nแขก\n'))
    expect(await screen.findByText(msgOf('batch_missing_columns').title)).toBeInTheDocument()
    await user.upload(input, csvFile('recipient_name,student_email\nแขก,guest@x.th\n'))
    expect(await screen.findByText('guest@x.th')).toBeInTheDocument()
    expect(screen.queryByText(msgOf('batch_missing_columns').title)).toBeNull()
    await next(user)
    expect(await screen.findByRole('heading', { name: 'ตรวจทานและออก' })).toBeInTheDocument()
  })

  it('a dropped file of another type is refused', async () => {
    const user = userEvent.setup()
    renderPage('?activity=x')
    await user.click(await screen.findByRole('radio', { name: 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว' }))
    const zone = screen.getByText(/ลากไฟล์มาวาง/).parentElement!
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent(msgOf('file_type_not_allowed').title)
    expect(screen.queryByText('a.txt')).toBeNull()
  })
})

describe('a recipient who already has this activity', () => {
  const had = (student_email: string, status: string, activity_name = ' ค่าย   วิทย์ ') =>
    ({ id: `${student_email}-${status}`, recipient_name: 'x', student_email, activity_name, status, issued_at: null, created_at: null })
  const toReviewWith = async (user: User, ...names: string[]) => {
    await screen.findByLabelText('ชื่อกิจกรรม')
    await next(user)
    for (const n of names) await user.click(await screen.findByLabelText(`เลือก ${n}`))
    await next(user)
    await screen.findByRole('heading', { name: 'ตรวจทานและออก' })
  }
  const open = (role: MemberRole = 'owner') => renderPage(`?activity=${encodeURIComponent('ค่าย วิทย์')}`, false, role)
  const remove = () => screen.getByRole('button', { name: 'นำคนที่ได้แล้วออกจากรายชื่อ' })
  const warning = () => screen.getByRole('group', { name: 'มีคนได้เกียรติบัตรของกิจกรรมนี้แล้ว' })

  it('is named at the review, issuing stays possible, and removing keeps the focus in the step', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([
      had('s@x.TH ', 'unclaimed'), had('b@x.th', 'revoked'), had('b@x.th', 'failed'), had('mana@x.th', 'verified', 'อบรม'),
    ] as never)
    const user = userEvent.setup()
    open()
    await toReviewWith(user, 'สมหญิง ใจดี', 'สมชาย ดีมาก', 'อ.มานะ')
    expect(warning()).toHaveTextContent('สมหญิง ใจดี')
    expect(warning()).not.toHaveTextContent('สมชาย')
    expect(warning()).not.toHaveTextContent('มานะ')
    expect(warning()).toHaveTextContent('ใบที่ 2')
    expect(screen.getByRole('button', { name: 'ออกเกียรติบัตร' })).toBeEnabled()
    await user.click(remove())
    expect(screen.queryByRole('button', { name: 'นำคนที่ได้แล้วออกจากรายชื่อ' })).toBeNull()
    expect(screen.getByText('2 ใบ (1 คน 1 ใบ)')).toHaveFocus()
    expect(screen.getByText('รายชื่อผู้รับ (2 คน)').closest('details')).not.toHaveTextContent('สมหญิง')
  })

  it.each(['verified', 'pending'])('removing everyone (%s) goes back to the recipients', async (status) => {
    vi.mocked(listAllIssued).mockResolvedValue([had('s@x.th', status)] as never)
    const user = userEvent.setup()
    open()
    await toReviewWith(user, 'สมหญิง ใจดี')
    await user.click(remove())
    expect(screen.getByRole('heading', { name: 'เลือกผู้รับ' })).toHaveFocus()
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('0/50')
  })

  it('says so when the check could not be done, and does not block', async () => {
    vi.mocked(listAllIssued).mockRejectedValue(new Error('down'))
    const user = userEvent.setup()
    open()
    await toReviewWith(user, 'สมหญิง ใจดี')
    expect(await screen.findByText(/ตรวจการออกซ้ำไม่สำเร็จ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ออกเกียรติบัตร' })).toBeEnabled()
  })

  it('says so while the list is still loading', async () => {
    vi.mocked(listAllIssued).mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    open()
    await toReviewWith(user, 'สมหญิง ใจดี')
    expect(screen.getByText(/ยังตรวจการออกซ้ำไม่เสร็จ/)).toBeInTheDocument()
  })

  it('does not promise an issuer a complete check', async () => {
    const user = userEvent.setup()
    open('issuer')
    await toReviewWith(user, 'สมหญิง ใจดี')
    expect(screen.getByText(/ตรวจการออกซ้ำได้เฉพาะใบที่คุณออก/)).toBeInTheDocument()
  })
})

describe('a member with no name', () => {
  const NAMELESS = { user_id: 'p9', name: ' ', email: 'noname@x.th', avatar_url: null, member_role: 'member' as const, verified: false }
  const toRecipients = async (user: User) => {
    vi.mocked(listRecipients).mockResolvedValue([...PEOPLE, NAMELESS])
    renderPage('?activity=x')
    await screen.findByLabelText('ชื่อกิจกรรม')
    await next(user)
    await screen.findByLabelText('เลือก noname@x.th')
  }

  it('is refused with a message that names the email', async () => {
    const user = userEvent.setup()
    await toRecipients(user)
    await user.click(screen.getByLabelText('เลือก noname@x.th'))
    expect(screen.getByLabelText('เลือก noname@x.th')).not.toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent('noname@x.th')
    expect(screen.getByRole('alert')).toHaveTextContent('เพิ่มผู้รับ')
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('0/50')
  })

  it('is left out by "select all shown", which says who', async () => {
    const user = userEvent.setup()
    await toRecipients(user)
    await user.click(screen.getByRole('button', { name: 'เลือกทั้งหมดที่แสดง' }))
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('3/50')
    expect(screen.getByRole('alert')).toHaveTextContent('noname@x.th')
  })
})

it('Enter in the member search does not move to the next step', async () => {
  const user = userEvent.setup()
  renderPage('?activity=x')
  await screen.findByLabelText('ชื่อกิจกรรม')
  await next(user)
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await user.type(screen.getByLabelText('ค้นหาผู้รับ'), 'สม{Enter}')
  expect(screen.getByRole('heading', { name: 'เลือกผู้รับ' })).toBeInTheDocument()
})

describe('the review after a change under it', () => {
  it('makes a new sample when the first person is removed and the next has the same name', async () => {
    vi.mocked(listRecipients).mockResolvedValue([PEOPLE[0]!, { ...PEOPLE[1]!, name: PEOPLE[0]!.name }])
    vi.mocked(listAllIssued).mockResolvedValue([{ id: 'x', student_email: 's@x.th', activity_name: 'x', status: 'verified' }] as never)
    const user = userEvent.setup()
    renderPage('?activity=x')
    await screen.findByLabelText('ชื่อกิจกรรม')
    await next(user)
    for (const box of await screen.findAllByLabelText('เลือก สมหญิง ใจดี')) await user.click(box)
    await next(user)
    await screen.findByTitle('ตัวอย่างเกียรติบัตรใบแรก')
    await user.click(screen.getByRole('button', { name: 'นำคนที่ได้แล้วออกจากรายชื่อ' }))
    expect(await screen.findByTitle('ตัวอย่างเกียรติบัตรใบแรก')).toBeInTheDocument()
  })

  it('says the check is not finished while the list waits for a connection', async () => {
    const user = userEvent.setup()
    const qc = renderPage('?activity=x')
    await screen.findByLabelText('ชื่อกิจกรรม')
    await next(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    onlineManager.setOnline(false)
    try {
      qc.removeQueries({ queryKey: ['issued'] })
      await next(user)
      await screen.findByRole('heading', { name: 'ตรวจทานและออก' })
      expect(screen.getByText(/ยังตรวจการออกซ้ำไม่เสร็จ/)).toBeInTheDocument()
    } finally {
      onlineManager.setOnline(true)
    }
  })
})
