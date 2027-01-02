import { Button } from '../../components/ui/Button'
import { Chain } from '../../components/ui/Chain'
import { msgOf } from '../../lib/messages'
import { Question, useAsk } from './Question'
import { idOf, KIND_LABEL, nameOf, type BatchEnd, type Req } from './requests'
import { RequestThumb } from './RequestThumb'

const names = (list: Req[]) => list.map(nameOf).join(', ')

/** The ticked requests, one answer for all of them, and what came of it. It only shows them: the page does the sending, because this panel can go away on the way.
 *  `doing`: how far it is. */
export function RequestBatch({ chosen, doing, end, reason, onReason, onSend, onClose }: {
  chosen: Req[]; doing?: string; end: { approve: boolean; end: BatchEnd } | null
  reason: string; onReason: (v: string) => void; onSend: (approve: boolean) => Promise<string | null>; onClose: () => void
}) {
  const { ask, close, opener } = useAsk<'approve' | 'reject'>()
  /** Documents and institutions: their owners are told why, and passing them is a blockchain transaction. */
  const heavy = chosen.some((r) => r.kind !== 'member')
  const send = async (approve: boolean) => {
    const code = await onSend(approve)
    if (!code) close() // what failed stays ticked, and is asked about anew
    return code
  }

  if (end) {
    const { done, failed, unrecorded, waiting } = end.end
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <h2 id="request-name" tabIndex={-1} className="text-xl">{end.approve ? 'ยืนยัน' : 'ปฏิเสธ'}แล้ว {done} รายการ{failed.length > 0 && ` ไม่สำเร็จ ${failed.length} รายการ`}</h2>
        {failed.length > 0 && (
          <div>
            <p className="font-medium">ไม่สำเร็จ</p>
            <ul className="list-disc pl-6">{failed.map(({ req, code }) => <li key={idOf(req)} className="wrap-anywhere">{nameOf(req)}: {msgOf(code).title}</li>)}</ul>
          </div>
        )}
        {unrecorded.length > 0 && <p className="wrap-anywhere"><strong className="font-medium">ผ่านแล้ว แต่บันทึกลงบล็อกเชนไม่สำเร็จ:</strong> {names(unrecorded.map((u) => u.req))} ลองอีกครั้งได้จากแถบเหนือรายการ</p>}
        {waiting.length > 0 && <p className="wrap-anywhere"><strong className="font-medium">ยังไม่ได้ทำ {waiting.length} รายการ:</strong> {names(waiting)} รายการเหล่านี้ยังรออยู่</p>}
        <Button className="self-start" onClick={onClose}>เรียบร้อย</Button>
      </div>
    )
  }
  if (chosen.length === 0) return <p className="p-4 text-ink-soft sm:p-6">ติ๊กรายการที่ต้องการตรวจ แล้วตอบพร้อมกันได้ที่นี่</p>
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <h2 id="request-name" tabIndex={-1} className="text-xl">เลือกแล้ว {chosen.length} รายการ</h2>
      <ul className="flex flex-col">
        {chosen.map((r) => (
          <li key={idOf(r)} className="flex items-center gap-3 border-b border-rule py-3">
            <RequestThumb req={r} />
            <span className="min-w-0"><span className="block wrap-anywhere font-medium">{nameOf(r)}</span><span className="block text-ink-soft">{KIND_LABEL[r.kind]}{r.kind === 'doc' && ` · ${r.doc.owner_name}`}</span></span>
          </li>
        ))}
      </ul>
      {heavy && <p className="text-ink-soft">ระบบทำทีละรายการ เอกสารและสถาบันใช้เวลารายการละไม่เกินประมาณ 1 นาที อย่าปิดหน้านี้จนกว่าจะเสร็จ</p>}
      {ask ? (
        <Question key={ask} title={`${ask === 'approve' ? 'ยืนยัน' : 'ปฏิเสธ'}ทั้ง ${chosen.length} รายการหรือไม่`} yes={ask === 'approve' ? 'ยืนยันทั้งหมด' : 'ปฏิเสธทั้งหมด'}
          doing={doing} onNo={close} onYes={() => send(ask === 'approve')}
          reason={ask === 'reject' && heavy ? { label: 'เหตุผล (เจ้าของเอกสารและผู้ดูแลสถาบันจะเห็นข้อความนี้)', value: reason, onChange: onReason, required: true } : undefined}>
          {ask === 'approve' && heavy && <p>เอกสารและสิทธิ์ของสถาบันจะบันทึกลงบล็อกเชน เอกสารที่บันทึกแล้วย้อนกลับไม่ได้</p>}
          {ask === 'reject' && heavy && <p>ใช้เหตุผลเดียวกันทุกรายการ</p>}
        </Question>
      ) : doing ? <p role="status" className="flex items-center gap-3 font-medium"><Chain /><span>{doing}</span></p> : ( // the panel went away with its question, and came back
        <div className="flex flex-wrap gap-3">
          <Button {...opener('approve')}>ยืนยันทั้งหมด</Button>
          <Button variant="secondary" {...opener('reject')}>ปฏิเสธทั้งหมด</Button>
        </div>
      )}
    </div>
  )
}
