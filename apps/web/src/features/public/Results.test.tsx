import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { VerifyResult } from '../../services/verify'
import { Results } from './Results'
import type { Outcome } from './verify/pipeline'
import type { View } from './verify/results'

const expired: VerifyResult = {
  status: 'expired',
  chain: { issued_at: '2025-01-01T00:00:00Z', revoked: false, doc_hash: 'ab'.repeat(32) },
  certificate: {
    activity_name: 'ค่าย', recipient_name: 'ธนกร ใจดี', institution: { name: 'วิทยาลัยตัวอย่าง', logo_url: null },
    issued_by_name: null, issued_at: '2025-01-01T00:00:00Z', expires_at: '2026-01-01T00:00:00Z', ipfs_cid: null,
  },
}
const copy: Outcome = { name: 'forged.pdf', kind: 'pdf', level: 'mismatch', chain: expired, image: null, text: null, reason: null, preview: null }
const forged: View = { name: 'forged.pdf', result: expired, copy }
const original: View = { name: 'good.pdf', result: { ...expired, status: 'verified' }, copy: null }

const show = (views: View[]) =>
  render(<QueryClientProvider client={new QueryClient()}><Results shown={{ views, skipped: [] }} onAgain={() => {}} /></QueryClientProvider>)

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
