import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBundleShare, listCertShareLinks } from '../../services/shares'
import { CertShareDialog } from './ShareDialogs'

vi.mock('../../services/shares', () => ({
  createBundleShare: vi.fn(), createShareLink: vi.fn(), listCertShareLinks: vi.fn(), listShareLinks: vi.fn(), revokeShareLink: vi.fn(),
}))

const cert = { id: 'c1', activity_name: 'ค่ายวิทย์' }
const show = (owner: boolean) => render(
  <QueryClientProvider client={new QueryClient()}><CertShareDialog cert={cert} owner={owner} onClose={() => undefined} /></QueryClientProvider>,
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
  it('institution staff only get the verify link', () => {
    show(false)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue(/\/verify\/c1$/)).toBeInTheDocument()
    expect(listCertShareLinks).not.toHaveBeenCalled()
  })
})
