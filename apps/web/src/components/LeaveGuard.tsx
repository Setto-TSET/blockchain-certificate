import { useEffect, useId } from 'react'
import { useBlocker } from 'react-router-dom'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'

/** Navigation state that no guard may hold: the idle sign-out has to reach the home page and its notice (PROJECT_PLAN §10). */
export const IDLE_SIGN_OUT = { idleSignOut: true }

/**
 * Mount only while leaving would lose something; `why` says what. Reload and tab
 * close get the browser's warning; links, the menu and Back are held. With `canLeave` the person is asked and may leave; without
 * it they stay (the run's own dialog explains why). Needs a data router, and only one can be mounted at a time.
 */
export function LeaveGuard({ canLeave = false, why = 'sending' }: { canLeave?: boolean; why?: keyof typeof WHY }) {
  const inPage = why === 'unrecorded' // nothing runs: only the page itself holds something, so its own filters and items stay free
  // The sign-out state stays on its history entry: only the replace that carries it is let through, not a later Back or Forward to it.
  const blocker = useBlocker(({ currentLocation: a, nextLocation: b, historyAction }) =>
    !(historyAction === 'REPLACE' && (b.state as Partial<typeof IDLE_SIGN_OUT> | null)?.idleSignOut)
    && (a.pathname !== b.pathname || (!inPage && a.search !== b.search)))
  const blocked = blocker.state === 'blocked'
  const stayId = useId()
  const stay = () => { if (blocker.state === 'blocked') blocker.reset() }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  // Runs after the dialog has opened: staying is the default.
  useEffect(() => {
    if (!blocked) return
    if (canLeave) document.getElementById(stayId)?.focus()
    else stay()
  }, [blocked]) // eslint-disable-line react-hooks/exhaustive-deps -- answers each new attempt once

  if (!canLeave) return null
  return (
    <LeaveDialog open={blocked} why={why} stayId={stayId} onStay={stay}
      onLeave={() => { if (blocker.state === 'blocked') blocker.proceed() }} />
  )
}

const WHY = {
  // Issuing certificates. paused: some are still to be sent. unknown: outcomes whose idempotency keys would be lost.
  sending: ['กำลังออกเกียรติบัตรอยู่', 'ถ้าออกจากหน้านี้ ระบบจะหยุดส่งหลังจากใบที่กำลังบันทึกเสร็จ ใบที่เหลือจะยังไม่ได้ออก'],
  paused: ['ยังออกเกียรติบัตรไม่ครบ', 'ตอนนี้ไม่ได้ส่งอะไรอยู่ ถ้าออกจากหน้านี้ ใบที่เหลือจะไม่ถูกออก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'],
  unknown: ['ยังไม่ทราบผลบางใบ', 'ถ้าออกจากหน้านี้ จะลองส่งใบที่ยังไม่ทราบผลอีกครั้งโดยไม่ออกซ้ำไม่ได้อีก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'],
  uploading: ['กำลังอัปโหลดไฟล์อยู่', 'ถ้าออกจากหน้านี้ ไฟล์ที่กำลังส่งจะทำต่อจนจบ ไฟล์ที่เหลือจะไม่ถูกอัปโหลด'],
  // Staff answering requests. unrecorded: documents that passed but are not on the blockchain; only this page can try them again.
  reviewing: ['กำลังส่งคำตอบอยู่', 'ถ้าออกจากหน้านี้ รายการที่กำลังส่งจะทำต่อจนจบ รายการที่เหลือยังรออยู่ แต่ถ้าบันทึกเอกสารลงบล็อกเชนไม่สำเร็จ จะลองอีกครั้งไม่ได้'],
  unrecorded: ['มีเอกสารที่ยังบันทึกลงบล็อกเชนไม่สำเร็จ', 'เอกสารผ่านการตรวจสอบแล้ว แต่ลองบันทึกอีกครั้งได้จากหน้านี้เท่านั้น'],
} as const

/** The question itself, also for leaving a run by a button that does not navigate. */
export function LeaveDialog({ open, why, stayId, onStay, onLeave }: {
  open: boolean; why: keyof typeof WHY; stayId?: string; onStay: () => void; onLeave: () => void
}) {
  const [title, text] = WHY[why]
  return (
    <Dialog open={open} title={title} onClose={onStay}>
      <p>{text}</p>
      <div className="flex flex-wrap gap-3">
        <Button id={stayId} onClick={onStay}>อยู่หน้านี้ต่อ</Button>
        <Button variant="secondary" onClick={onLeave}>ออกจากหน้านี้</Button>
      </div>
    </Dialog>
  )
}
