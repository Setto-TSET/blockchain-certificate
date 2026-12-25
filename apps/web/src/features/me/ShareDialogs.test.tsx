import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import { msgOf } from '../../lib/messages'
import { createBundleShare, listCertShareLinks, revokeShareLink, type ShareLink } from '../../services/shares'
import { CertShareDialog } from './ShareDialogs'

vi.mock('../../services/shares', () => ({
  createBundleShare: vi.fn(), createShareLink: vi.fn(), listCertShareLinks: vi.fn(), listShareLinks: vi.fn(), revokeShareLink: vi.fn(),
}))

const cert = { id: 'c1', activity_name: 'ค่ายวิทย์' }
const show = (owner: boolean) => render(
  <QueryClientProvider client={new QueryClient()}><CertShareDialog cert={cert} owner={owner} onClose={() => undefined} /><Toaster /></QueryClientProvider>,
)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listCertShareLinks).mockResolvedValue([])
})

describe('CertShareDialog (D-080)', () => {
  it('the owner makes a download link that expires, or shares the result only', async () => {
    vi.mocked(createBundleShare).mockResolvedValue({ ok: true, data: { id: 'l1', url: 'https://app/s/tok', expires_at: null } })
    const user = userEvent.setup()
    show(true)
    await user.click(screen.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(createBundleShare).toHaveBeenCalledWith([], ['c1'], 7)
    expect(await screen.findByDisplayValue('https://app/s/tok')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'ดูผลตรวจสอบอย่างเดียว' }))
    expect(screen.getByDisplayValue(/\/verify\/c1$/)).toBeInTheDocument()
  })
  it('a link that cannot be revoked says so in the dialog, where it can be read and lies over no button', async () => {
    vi.mocked(listCertShareLinks).mockResolvedValue([{ id: 'l1', url: 'https://app/s/tok', expires_at: null, revoked_at: null, view_count: 0, created_at: '2026-12-01T00:00:00Z', last_viewed_at: null } as ShareLink])
    vi.mocked(revokeShareLink).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    show(true)
    await user.click(await screen.findByRole('button', { name: 'ยกเลิกลิงก์' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(msgOf('network_error').title)
    expect(screen.getAllByRole('alert')).toHaveLength(1) // no toast as well
  })
  it('institution staff only get the verify link', () => {
    show(false)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue(/\/verify\/c1$/)).toBeInTheDocument()
    expect(listCertShareLinks).not.toHaveBeenCalled()
  })
})
