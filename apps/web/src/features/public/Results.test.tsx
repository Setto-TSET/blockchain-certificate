import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { VerifyResult } from '../../services/verify'
import { Results } from './Results'
import type { Skip } from './verify/intake'
import type { Outcome } from './verify/pipeline'
import { previewOf } from './verify/preview'
import type { View } from './verify/results'

vi.mock('./verify/preview', () => ({ previewOf: vi.fn(async () => 'data:image/jpeg;base64,b3JpZ2luYWw=') }))
beforeEach(() => vi.clearAllMocks())

const expired: VerifyResult = {
  status: 'expired',
  chain: { issued_at: '2025-01-01T00:00:00Z', revoked: false, doc_hash: 'ab'.repeat(32) },
  certificate: {
    activity_name: 'ค่าย', recipient_name: 'ธนกร ใจดี', institution: { name: 'วิทยาลัยตัวอย่าง', logo_url: null },
    issued_by_name: null, issued_at: '2025-01-01T00:00:00Z', expires_at: '2026-01-01T00:00:00Z', original_ticket: null,
  },
}
const copy: Outcome = { name: 'forged.pdf', kind: 'pdf', level: 'mismatch', chain: expired, image: null, text: null, reason: null, preview: null }
const forged: View = { name: 'forged.pdf', result: expired, copy }
const original: View = { name: 'good.pdf', result: { ...expired, status: 'verified' }, copy: null }

const show = (views: View[], skipped: Skip[] = []) =>
  render(<QueryClientProvider client={new QueryClient()}><Results shown={{ views, skipped }} onAgain={() => {}} /></QueryClientProvider>)

/** The level of a changed copy is red and carries the "!" sign, whatever the seal says. */
function expectWarning(within_: HTMLElement) {
  const label = within(within_).getByText('ไม่ตรงกับต้นฉบับ', { exact: false, selector: '.text-void' })
  expect(label).toHaveTextContent('! ไม่ตรงกับต้นฉบับ')
}

describe('a changed copy of an expired certificate', () => {
  it('alone: is never called correct, and the mismatch carries the warning', () => {
    show([forged])
    expect(screen.getByRole('heading', { level: 1, name: 'หมดอายุ' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('เอกสารถูกต้อง')
    expectWarning(document.body)
  })

  it('in a list: the same in its row', () => {
    show([forged, original])
    expect(document.body).not.toHaveTextContent('เอกสารถูกต้อง')
    const row = screen.getByRole('button', { name: /forged\.pdf/ })
    expect(row).toHaveTextContent('หมดอายุ')
    expectWarning(row)
  })
})

describe('an answer from a code or a QR code, where no file was checked', () => {
  const COMPARE = 'โปรดเทียบข้อมูลนี้กับใบที่คุณถืออยู่'

  it('asks to compare the facts with the certificate in hand', () => {
    show([{ ...original, name: null }])
    expect(screen.getByRole('heading', { level: 1, name: 'ตรวจสอบแล้ว' })).toHaveAccessibleDescription(expect.stringContaining(COMPARE))
  })

  it('does not ask when the file itself was checked, or when there are no facts to compare', () => {
    show([original])
    show([{ name: null, result: { status: 'unverified', chain: null, certificate: null }, copy: null }])
    expect(document.body).not.toHaveTextContent(COMPARE)
  })
})

describe('one checked file next to files that were not checked', () => {
  const skipped: Skip[] = [
    { name: 'note.txt', reason: 'unsupported' }, { name: 'big.pdf', reason: 'too_large' },
    { name: 'inner.zip', reason: 'nested_zip' }, { name: 'eleventh.pdf', reason: 'too_many' },
  ]

  it('names the checked file and says how many were not checked, before the list with the reasons', () => {
    show([original], skipped)
    const h1 = screen.getByRole('heading', { level: 1, name: 'ตรวจสอบแล้ว' })
    const list = screen.getByRole('region', { name: 'ไฟล์ที่ไม่ได้ตรวจสอบ' })
    for (const text of ['good.pdf', 'ไฟล์ที่ไม่ได้ตรวจสอบ 4 ไฟล์']) {
      const line = screen.getByText(text)
      expect(line.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(line.closest('[class*="print:hidden"]')).toBeNull()
      expect(h1).toHaveAccessibleDescription(expect.stringContaining(text))
    }
  })

  it('lists every skipped file with its reason', () => {
    show([original], skipped)
    const list = screen.getByRole('region', { name: 'ไฟล์ที่ไม่ได้ตรวจสอบ' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'note.txt: ไม่ใช่ไฟล์ PDF หรือรูปภาพ', 'big.pdf: ใหญ่เกิน 20 MB', 'inner.zip: เป็น ZIP ซ้อนใน ZIP', 'eleventh.pdf: เกิน 10 ไฟล์ต่อครั้ง',
    ])
  })

  it('says neither when nothing was skipped', () => {
    show([original])
    expect(screen.queryByText('good.pdf')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('ไฟล์ที่ไม่ได้ตรวจสอบ')
  })
})

describe('what a screen reader hears with the answer', () => {
  const described = () => screen.getByRole('heading', { level: 1 })

  it('the seal with its explanation', () => {
    show([original])
    expect(described()).toHaveAccessibleDescription('เอกสารนี้ออกโดยสถาบันจริงและยังมีผลอยู่')
  })

  it('a forged copy of an expired certificate: that it does not match, and what that means', () => {
    show([forged])
    expect(described()).toHaveAccessibleName('หมดอายุ')
    expect(described()).toHaveAccessibleDescription(expect.stringMatching(/^ไม่ตรงกับต้นฉบับ .*เนื้อหาต่างจากต้นฉบับ/))
  })

  it('a copy of a valid certificate: what its level means', () => {
    show([{ ...forged, result: { ...expired, status: 'verified' } }])
    expect(described()).toHaveAccessibleName('ไม่ตรงกับต้นฉบับ')
    expect(described()).toHaveAccessibleDescription(expect.stringContaining('เนื้อหาต่างจากต้นฉบับ'))
  })
})

describe('pictures', () => {
  const named = (original_ticket: string, recipient_name: string | null): VerifyResult =>
    ({ ...expired, certificate: { ...expired.certificate!, original_ticket, recipient_name } })

  it('never asks for the original when the owner hides the name', async () => {
    // Both rows are open and ask at the same moment, so the second call shows that the first had its chance.
    show([{ ...forged, result: named('ticket-hidden', null) }, { ...forged, result: named('ticket-shown', 'ธนกร ใจดี') }])
    expect(await screen.findByRole('img', { name: 'ภาพตัวอย่างเกียรติบัตร ค่าย' })).toBeInTheDocument()
    expect(vi.mocked(previewOf).mock.calls.map(([ticket]) => ticket)).toEqual(['ticket-shown'])
  })

  it('a closed row does not mount its content', async () => {
    const user = userEvent.setup()
    show([forged, { ...original, result: { ...named('ticket-closed', 'ธนกร ใจดี'), status: 'verified' } }])
    const row = screen.getByRole('button', { name: /good\.pdf/ })
    const content = document.getElementById(row.getAttribute('aria-controls')!)!
    expect(row).toHaveAttribute('aria-expanded', 'false')
    expect(content).toBeEmptyDOMElement()
    await user.click(row)
    expect(content).toHaveTextContent('ธนกร ใจดี')
    await waitFor(() => expect(previewOf).toHaveBeenCalledWith('ticket-closed', 'ab'.repeat(32)))
  })

  it('shows the checked copy with a mark on every part that differs', () => {
    const tile = (col: number, row: number, differs: boolean) => ({ col, row, ssim: differs ? 0.2 : 1, content: true, differs })
    show([{ ...forged, copy: { ...copy, preview: { copy: 'data:image/jpeg;base64,Y29weQ==' }, image: { score: 0.5, regions: [], tiles: [tile(0, 0, false), tile(4, 3, true), tile(8, 6, true)] } } }])
    const picture = screen.getByRole('img', { name: 'ไฟล์ที่ตรวจสอบ วางให้ตรงกับต้นฉบับ' })
    expect(picture).toHaveAttribute('src', 'data:image/jpeg;base64,Y29weQ==')
    const marks = Array.from(picture.parentElement!.querySelectorAll('span'))
    expect(marks.map((m) => [m.style.left, m.style.top])).toEqual([['25%', '25%'], ['50%', '50%']])
    expect(screen.getByText(/จุดที่ต่างจากต้นฉบับ 2 จุด/)).toBeInTheDocument()
  })
})
