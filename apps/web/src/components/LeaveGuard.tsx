import { useEffect, useId } from 'react'
import { useBlocker } from 'react-router-dom'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'

/** Navigation state that no guard may hold: the idle sign-out has to reach the home page and its notice (PROJECT_PLAN §10). */
export const IDLE_SIGN_OUT = { idleSignOut: true }

/**
 * Mount only while a run that writes to the blockchain is sending, or is `paused` with certificates still to send. Reload and tab
 * close get the browser's warning; links, the menu and Back are held. With `canLeave` the person is asked and may leave; without
 * it they stay (the run's own dialog explains why). Needs a data router.
 */
export function LeaveGuard({ canLeave = false, paused = false }: { canLeave?: boolean; paused?: boolean }) {
  const blocker = useBlocker(({ currentLocation: a, nextLocation: b }) =>
    !(b.state as Partial<typeof IDLE_SIGN_OUT> | null)?.idleSignOut && (a.pathname !== b.pathname || a.search !== b.search))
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
    <Dialog open={blocked} title={paused ? 'ยังออกเกียรติบัตรไม่ครบ' : 'กำลังออกเกียรติบัตรอยู่'} onClose={stay}>
      <p>{paused
        ? 'ตอนนี้ไม่ได้ส่งอะไรอยู่ ถ้าออกจากหน้านี้ ใบที่เหลือจะไม่ถูกออก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'
        : 'ถ้าออกจากหน้านี้ ระบบจะหยุดส่งหลังจากใบที่กำลังบันทึกเสร็จ ใบที่เหลือจะยังไม่ได้ออก'}</p>
      <div className="flex flex-wrap gap-3">
        <Button id={stayId} onClick={stay}>อยู่หน้านี้ต่อ</Button>
        <Button variant="secondary" onClick={() => { if (blocker.state === 'blocked') blocker.proceed() }}>ออกจากหน้านี้</Button>
      </div>
    </Dialog>
  )
}
