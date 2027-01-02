import { beforeEach, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { verifyCertificate } from '../../services/verify'
import { VerifyPage } from './VerifyPage'

vi.mock('../../services/verify', async (orig) => ({
  ...(await orig<typeof import('../../services/verify')>()),
  verifyCertificate: vi.fn(),
}))
// CAPTCHA on, widget showing, but the visitor never ticks it: the wait must not read as a blockchain check.
let release: (t: string | undefined) => void = () => {}
vi.mock('../../lib/captcha', () => ({
  captchaSiteKey: 'site-key',
  captchaReady: () => false,
  takeCaptchaWhenReady: () => new Promise<string | undefined>((r) => { release = r }),
}))
vi.mock('../../components/Turnstile', () => ({ CaptchaWidget: () => <div data-testid="captcha" /> }))

beforeEach(() => vi.clearAllMocks())

it('asks the visitor to tick the CAPTCHA, then explains when it was never ticked', async () => {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><VerifyPage /></MemoryRouter>
    </QueryClientProvider>,
  )
  // Nobody has started a check yet, so Cloudflare's script is not loaded.
  expect(screen.queryByTestId('captcha')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
  expect(screen.getByTestId('captcha')).toBeInTheDocument()
  await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), '3f0c2b1a-1111-4222-8333-444455556666')
  await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
  expect(screen.getByRole('status')).toHaveTextContent('ยืนยันว่าคุณเป็นมนุษย์')
  release(undefined)
  expect(await screen.findByText('ยังไม่ได้ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติ')).toBeInTheDocument()
  expect(verifyCertificate).not.toHaveBeenCalled()
})


const openLink = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/verify/3f0c2b1a-1111-4222-8333-444455556666']}>
      <Routes><Route path="/verify/:id" element={<VerifyPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)

it('a /verify/:id link says that it waits for the CAPTCHA, and sends nothing without a token', async () => {
  openLink()
  expect(screen.getByRole('status')).toHaveTextContent('ยืนยันว่าคุณเป็นมนุษย์')
  await act(async () => release(undefined))
  expect(await screen.findByText('ยังไม่ได้ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติ')).toBeInTheDocument()
  expect(verifyCertificate).not.toHaveBeenCalled()
})

it('a /verify/:id link stops asking once the token is there', async () => {
  vi.mocked(verifyCertificate).mockReturnValueOnce(new Promise(() => {}))
  openLink()
  await act(async () => release('tok'))
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  expect(verifyCertificate).toHaveBeenCalledWith({ id: '3f0c2b1a-1111-4222-8333-444455556666' }, 'tok')
})

it('leaving a /verify/:id link before the CAPTCHA is solved sends nothing', async () => {
  const { unmount } = openLink()
  unmount()
  await act(async () => release(undefined))
  expect(verifyCertificate).not.toHaveBeenCalled()
})
