import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { OtpInput } from '../../components/ui/OtpInput'
import type { Result } from './session'

type Props<T> = {
  email: string
  submitLabel: string
  verify: (token: string) => Promise<Result<T>>
  resend: () => Promise<Result>
  onVerified: (data: T) => void
  initialCooldown?: number
}

export function OtpForm<T>({ email, submitLabel, verify, resend, onVerified, initialCooldown = 60 }: Props<T>) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(initialCooldown)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) {
      setError('otp_incomplete')
      return
    }
    setBusy(true)
    setError(null)
    const result = await verify(code)
    setBusy(false)
    if (result.ok) onVerified(result.data)
    else {
      setError(result.code)
      setCode('')
    }
  }

  const doResend = async () => {
    setError(null)
    const result = await resend()
    if (result.ok) setCooldown(60)
    else setError(result.code)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
      <p>ระบบส่งรหัสยืนยัน 6 หลักไปที่ <strong>{email}</strong> รหัสมีอายุ 10 นาที</p>
      <OtpInput value={code} onChange={(v) => { setCode(v); setError(null) }} disabled={busy} autoFocus />
      <FormError code={error} />
      <Button type="submit" loading={busy}>{submitLabel}</Button>
      <Button type="button" variant="secondary" disabled={cooldown > 0} onClick={() => void doResend()}>
        {cooldown > 0 ? `ส่งรหัสอีกครั้งได้ใน ${cooldown} วินาที` : 'ส่งรหัสอีกครั้ง'}
      </Button>
    </form>
  )
}
