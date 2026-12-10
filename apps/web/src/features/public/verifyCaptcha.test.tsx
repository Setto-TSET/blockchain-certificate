import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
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
vi.mock('../../components/Turnstile', () => ({ CaptchaWidget: () => null }))

it('asks the visitor to tick the CAPTCHA, then explains when it was never ticked', async () => {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><VerifyPage /></MemoryRouter>
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
  await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), '3f0c2b1a-1111-4222-8333-444455556666')
  await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
  expect(screen.getByRole('status')).toHaveTextContent('ยืนยันว่าคุณเป็นมนุษย์')
  release(undefined)
  expect(await screen.findByText('ยังไม่ได้ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติ')).toBeInTheDocument()
  expect(verifyCertificate).not.toHaveBeenCalled()
})

