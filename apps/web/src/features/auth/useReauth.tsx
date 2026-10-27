import { useCallback, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { CaptchaWidget } from '../../components/Turnstile'
import { DEMO } from '../../lib/demo'
import { sendLoginOtp, verifyLoginOtp } from './authService'
import { OtpForm } from './OtpForm'
import { isTestAccount, otpAgeSec } from './session'
import { useAuth } from './useAuth'

// The API accepts a code proof up to 300 s old (D-021); ask again a minute early so the request does not land late.
const FRESH_SEC = 240

/** D-021 reauth before issue/revoke: `await ensure()` → true once the user has just entered a fresh emailed code. */
export function useReauth() {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const settle = useRef<((ok: boolean) => void) | null>(null)
  const email = session?.user.email ?? ''

  const finish = (ok: boolean) => {
    settle.current?.(ok)
    settle.current = null
    setOpen(false)
    setSent(false)
    setError(null)
  }

  const ensure = useCallback((): Promise<boolean> => {
    if (DEMO) return Promise.resolve(true) // D-028: no email codes in demo mode
    if (isTestAccount(email)) return sendLoginOtp(email).then((r) => r.ok) // fresh code session, no dialog
    const age = otpAgeSec(session)
    if (age !== null && age >= 0 && age < FRESH_SEC) return Promise.resolve(true)
    setOpen(true)
    return new Promise((resolve) => { settle.current = resolve })
  }, [session, email])

  const send = async () => {
    setBusy(true)
    setError(null)
    const r = await sendLoginOtp(email)
    setBusy(false)
    if (r.ok) setSent(true)
    else setError(r.code)
  }

  const dialog = (
    <Dialog open={open} title="ยืนยันตัวตนอีกครั้ง" onClose={() => finish(false)}>
      {sent ? (
        <OtpForm email={email} submitLabel="ยืนยันตัวตน" verify={(t) => verifyLoginOtp(email, t)} resend={() => sendLoginOtp(email)} onVerified={() => finish(true)} />
      ) : (
        <>
          <p>รายการนี้สำคัญ ระบบจะส่งรหัสยืนยัน 6 หลักไปที่ <strong>{email}</strong> เพื่อยืนยันว่าเป็นคุณ</p>
          <FormError code={error} />
          <Button loading={busy} onClick={() => void send()}>ส่งรหัสยืนยันไปที่อีเมล</Button>
        </>
      )}
      <Button variant="secondary" onClick={() => finish(false)}>ยกเลิก</Button>
      <CaptchaWidget />
    </Dialog>
  )
  return { ensure, dialog }
}
