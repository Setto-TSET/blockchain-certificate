import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OtpForm } from './OtpForm'

const ok = { ok: true as const, data: undefined }

describe('OtpForm', () => {
  it('fills six boxes from the keyboard and verifies', async () => {
    const user = userEvent.setup()
    const verify = vi.fn().mockResolvedValue(ok)
    const onVerified = vi.fn()
    render(<OtpForm email="a@b.co" submitLabel="ยืนยันอีเมล" verify={verify} resend={vi.fn()} onVerified={onVerified} />)
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('123456')
    await user.click(screen.getByRole('button', { name: 'ยืนยันอีเมล' }))
    expect(verify).toHaveBeenCalledWith('123456')
    expect(onVerified).toHaveBeenCalled()
  })

  it('accepts a pasted code', async () => {
    const user = userEvent.setup()
    const verify = vi.fn().mockResolvedValue(ok)
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={verify} resend={vi.fn()} onVerified={vi.fn()} />)
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.paste('654321')
    await user.click(screen.getByRole('button', { name: 'ยืนยัน' }))
    expect(verify).toHaveBeenCalledWith('654321')
  })

  it('rejects an incomplete code without calling verify', async () => {
    const user = userEvent.setup()
    const verify = vi.fn()
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={verify} resend={vi.fn()} onVerified={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'ยืนยัน' }))
    expect(verify).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('กรอกรหัสยังไม่ครบ')
  })

  it('shows the error message when verify fails', async () => {
    const user = userEvent.setup()
    const verify = vi.fn().mockResolvedValue({ ok: false, code: 'otp_invalid' })
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={verify} resend={vi.fn()} onVerified={vi.fn()} />)
    await user.click(screen.getByLabelText('รหัสหลักที่ 1'))
    await user.keyboard('111111')
    await user.click(screen.getByRole('button', { name: 'ยืนยัน' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('รหัสยืนยันไม่ถูกต้อง')
  })

  it('keeps resend disabled during the cooldown', () => {
    vi.useFakeTimers()
    const resend = vi.fn().mockResolvedValue(ok)
    render(<OtpForm email="a@b.co" submitLabel="ยืนยัน" verify={vi.fn()} resend={resend} onVerified={vi.fn()} initialCooldown={2} />)
    expect(screen.getByRole('button', { name: /ส่งรหัสอีกครั้งได้ใน 2 วินาที/ })).toBeDisabled()
    // one act per tick: each tick schedules the next timeout only after React re-renders
    act(() => { vi.advanceTimersByTime(1000) })
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByRole('button', { name: 'ส่งรหัสอีกครั้ง' })).toBeEnabled()
    vi.useRealTimers()
  })
})
