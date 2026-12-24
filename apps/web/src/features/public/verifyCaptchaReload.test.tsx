import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The real widget and the real lib/captcha; only Cloudflare's script is played by the test.
const { verifyCertificate } = vi.hoisted(() => ({ verifyCertificate: vi.fn() }))
vi.mock('../../services/verify', async (orig) => ({
  ...(await orig<typeof import('../../services/verify')>()),
  verifyCertificate,
}))

const ID = '3f0c2b1a-1111-4222-8333-444455556666'
const MISSING = 'ยังไม่ได้ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติ'
const scripts = () => Array.from(document.head.querySelectorAll('script[src*="challenges.cloudflare.com"]'))
const drawWidget = vi.fn()

let VerifyPage: typeof import('./VerifyPage').VerifyPage
beforeEach(async () => {
  // Fresh modules: the widget remembers that its script was loaded.
  vi.resetModules()
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key')
  ;({ VerifyPage } = await import('./VerifyPage'))
  vi.useFakeTimers()
  verifyCertificate.mockReset().mockReturnValue(new Promise(() => {}))
  drawWidget.mockReset().mockReturnValue('w1')
  scripts().forEach((s) => s.remove())
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  delete window.turnstile
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const retry = () => fireEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))

function open(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/verify/:id" element={<VerifyPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Cloudflare's script arrives and draws the widget. Returns what solving it calls. */
async function loadScript() {
  window.turnstile = { render: drawWidget, reset: vi.fn(), remove: vi.fn() }
  fireEvent.load(scripts().at(-1)!)
  await wait(0)
  return drawWidget.mock.calls.at(-1)![1].callback as (token: string) => void
}

it.each([
  ['a /verify/:id link', () => open(`/verify/${ID}`)],
  ['the code form', () => {
    open('/verify')
    fireEvent.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
    fireEvent.change(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), { target: { value: ID } })
    fireEvent.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
  }],
])('%s: "ลองอีกครั้ง" loads the CAPTCHA script again when it failed to load', async (_name, start) => {
  start()
  expect(scripts()).toHaveLength(1)
  fireEvent.error(scripts()[0]!)
  await wait(61_000)
  expect(screen.getByText(MISSING)).toBeInTheDocument()
  expect(verifyCertificate).not.toHaveBeenCalled()
  retry()
  await wait(0)
  expect(scripts()).toHaveLength(2)
  const solve = await loadScript()
  solve('tok')
  await wait(0)
  expect(verifyCertificate).toHaveBeenCalledWith({ id: ID }, 'tok')
})

it('a CAPTCHA solved after the wait ran out is used by "ลองอีกครั้ง", not thrown away', async () => {
  open(`/verify/${ID}`)
  const solve = await loadScript()
  await wait(61_000)
  expect(screen.getByText(MISSING)).toBeInTheDocument()
  solve('late')
  retry()
  await wait(0)
  expect(drawWidget).toHaveBeenCalledTimes(1)
  expect(verifyCertificate).toHaveBeenCalledWith({ id: ID }, 'late')
})
