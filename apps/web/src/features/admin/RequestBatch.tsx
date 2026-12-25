import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { msgOf } from '../../lib/messages'
import { Question, useAsk } from './Question'
import { answerAll, idOf, inOrder, KIND_LABEL, nameOf, type BatchEnd, type Req } from './requests'
import { RequestThumb } from './RequestThumb'

const names = (list: Req[]) => list.map(nameOf).join(', ')

/** The ticked requests, one answer for all of them, and what came of it. It keeps the list it was started on; the page may change its own. */
export function RequestBatch({ chosen, reason, onReason, ensure, onBusy, onEnd, onClose }: {
  chosen: Req[]; reason: string; onReason: (v: string) => void; ensure: () => Promise<boolean>; onBusy: (busy: boolean) => void; onEnd: (end: BatchEnd) => void; onClose: () => void
}) {
  const { ask, close, opener } = useAsk<'approve' | 'reject'>()
  const [run, setRun] = useState<{ list: Req[]; n: number } | null>(null)
  const [end, setEnd] = useState<{ approve: boolean; end: BatchEnd } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Leaving the page stops after the request that is being sent.
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  useEffect(() => { if (end) heading.current?.focus() }, [end])
  // A run outlives the render it was started in, and a new code gives a new `ensure`.
  const latest = useRef(ensure)
  useEffect(() => { latest.current = ensure }, [ensure])

  const list = run?.list ?? chosen
  /** Documents and institutions: their owners are told why, and passing them is a blockchain transaction. */
  const heavy = list.some((r) => r.kind !== 'member')
  const start = async (approve: boolean) => {
    const order = inOrder(chosen)
    if (order.some((r) => r.kind !== 'doc') && !(await ensure())) return 'reauth_required'
    if (!live.current) return null
    setRun({ list: order, n: 1 })
    onBusy(true)
    const got = await answerAll(order, approve, reason.trim(), { ensure: () => latest.current(), stopped: () => !live.current, onStep: (n) => setRun({ list: order, n }) })
    if (!live.current) return null
    onBusy(false)
    setRun(null)
    close()
    setEnd({ approve, end: got })
    onEnd(got)
    return null
  }

  if (end) {
    const { done, failed, unrecorded, waiting } = end.end
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <h2 ref={heading} tabIndex={-1} className="text-xl">{end.approve ? 'ยืนยัน' : 'ปฏิเสธ'}แล้ว {done} รายการ{failed.length > 0 && ` ไม่สำเร็จ ${failed.length} รายการ`}</h2>
        {failed.length > 0 && (
          <div>
            <p className="font-medium">ไม่สำเร็จ</p>
            <ul className="list-disc pl-6">{failed.map(({ req, code }) => <li key={idOf(req)} className="wrap-anywhere">{nameOf(req)}: {msgOf(code).title}</li>)}</ul>
          </div>
        )}
        {unrecorded.length > 0 && <p className="wrap-anywhere"><strong className="font-medium">ผ่านแล้ว แต่บันทึกลงบล็อกเชนไม่สำเร็จ:</strong> {names(unrecorded.map((u) => u.req))} ลองอีกครั้งได้จากแถบเหนือรายการ</p>}
        {waiting.length > 0 && <p className="wrap-anywhere"><strong className="font-medium">ยังไม่ได้ทำ {waiting.length} รายการ:</strong> {names(waiting)} รายการเหล่านี้ยังรออยู่</p>}
        <Button className="self-start" onClick={() => { setEnd(null); onClose() }}>เรียบร้อย</Button>
      </div>
    )
  }
  if (list.length === 0) return <p className="p-4 text-ink-soft sm:p-6">ติ๊กรายการที่ต้องการตรวจ แล้วตอบพร้อมกันได้ที่นี่</p>
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <h2 id="request-name" tabIndex={-1} className="text-xl">เลือกแล้ว {list.length} รายการ</h2>
      <ul className="flex flex-col">
        {list.map((r) => (
          <li key={idOf(r)} className="flex items-center gap-3 border-b border-rule py-3">
            <RequestThumb req={r} />
            <span className="min-w-0"><span className="block wrap-anywhere font-medium">{nameOf(r)}</span><span className="block text-ink-soft">{KIND_LABEL[r.kind]}{r.kind === 'doc' && ` · ${r.doc.owner_name}`}</span></span>
          </li>
        ))}
      </ul>
      {heavy && <p className="text-ink-soft">ระบบทำทีละรายการ เอกสารและสถาบันใช้เวลารายการละไม่เกินประมาณ 1 นาที อย่าปิดหน้านี้จนกว่าจะเสร็จ</p>}
      {ask ? (
        <Question key={ask} title={`${ask === 'approve' ? 'ยืนยัน' : 'ปฏิเสธ'}ทั้ง ${list.length} รายการหรือไม่`} yes={ask === 'approve' ? 'ยืนยันทั้งหมด' : 'ปฏิเสธทั้งหมด'}
          doing={run ? `กำลังดำเนินการ ${run.n}/${run.list.length}` : undefined} onNo={close} onYes={() => start(ask === 'approve')}
          reason={ask === 'reject' && heavy ? { label: 'เหตุผล (เจ้าของเอกสารและผู้ดูแลสถาบันจะเห็นข้อความนี้)', value: reason, onChange: onReason, required: true } : undefined}>
          {ask === 'approve' && heavy && <p>เอกสารและสิทธิ์ของสถาบันจะบันทึกลงบล็อกเชน เอกสารที่บันทึกแล้วย้อนกลับไม่ได้</p>}
          {ask === 'reject' && heavy && <p>ใช้เหตุผลเดียวกันทุกรายการ</p>}
        </Question>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button {...opener('approve')}>ยืนยันทั้งหมด</Button>
          <Button variant="secondary" {...opener('reject')}>ปฏิเสธทั้งหมด</Button>
        </div>
      )}
    </div>
  )
}
