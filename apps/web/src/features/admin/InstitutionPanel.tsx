import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { LoadError } from '../../components/ui/LoadError'
import { StatCard } from '../../components/ui/StatCard'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { institutionCounts, setInstitutionApproval, shortId, type AdminInstitution } from '../../services/admin'
import { InstitutionPill } from './InstitutionPill'
import { Face, Facts, Outside } from './parts'
import { Question, useAsk } from './Question'
import { TEXT } from './RequestDetail'
import { answer, siteOf } from './requests'

/** Everything about one institution, and its status. Mount it with a `key` for each institution. */
export function InstitutionPanel({ inst, ensure }: { inst: AdminInstitution; ensure: () => Promise<boolean> }) {
  const qc = useQueryClient()
  const { ask, close, opener } = useAsk<'approve' | 'suspend'>()
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const counts = useQuery({ queryKey: ['admin-institutions', 'counts', inst.id], queryFn: () => institutionCounts(inst.id) })
  const site = siteOf(inst.website)
  /** Confirmed in the database, but never on the blockchain: confirming again sets the address and gives the right there. */
  const noRight = inst.status === 'approved' && inst.wallet_address === null

  const send = async (approve: boolean, still: () => boolean) => {
    if (!(await ensure())) return 'reauth_required'
    if (!still()) return null // the panel was closed while the identity was checked: that was the answer
    setSending(true)
    // A request is answered as on its own page, so an answer somebody gave in the meantime is not written over.
    const r = inst.status === 'pending' ? await answer({ kind: 'inst', inst }, approve, '') : await setInstitutionApproval(inst.id, approve, approve ? undefined : reason.trim())
    setSending(false)
    if (r.ok) notifyResult({ ok: true, data: undefined }, approve ? 'ยืนยันสถานะสถาบันแล้ว' : 'ยกเลิกสถานะสถาบันแล้ว')
    else if (r.code !== 'already_reviewed') return r.code
    else notifyResult(r, '')
    void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    // Awaited, so the panel never shows the old state with its buttons again.
    await qc.invalidateQueries({ queryKey: ['admin-institutions'] })
    setReason('')
    close()
    return null
  }

  return (
    <>
      <div className="flex items-center gap-3"><Face inst={inst} className="size-16" /><InstitutionPill inst={inst} /></div>
      {counts.isError ? <LoadError onRetry={counts.refetch} /> : (
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="เกียรติบัตร" value={counts.data?.certificates ?? '…'} />
          <StatCard label="สมาชิก" value={counts.data?.members ?? '…'} />
        </div>
      )}
      <Facts rows={[
        ['ที่อยู่', inst.address], ['เว็บไซต์', site ? <Outside href={site.href}>{site.host}</Outside> : inst.website || 'ไม่มีเว็บไซต์'],
        ['อีเมล', inst.contact_email ?? '—'], ['ลงทะเบียนเมื่อ', thaiDate(inst.created_at)], ['ID', shortId(inst.id)],
      ]} />
      {noRight && <p role="status" className="rounded-md border border-field p-4">สถาบันนี้ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน จึงออกเกียรติบัตรไม่ได้ กด "ยืนยันสถานะ" เพื่อให้สิทธิ์</p>}
      {ask === 'approve' ? (
        <Question key={ask} title={TEXT.inst.approve.title} yes="ยืนยัน" doing={sending ? TEXT.inst.approve.doing : undefined} onNo={close} onYes={(still) => send(true, still)}><p>{TEXT.inst.approve.note}</p></Question>
      ) : ask === 'suspend' ? (
        <Question key={ask} title="ต้องการยกเลิกสถานะหรือไม่" yes="ยกเลิกสถานะ" danger doing={sending ? 'กำลังยกเลิกสิทธิ์บนบล็อกเชน…' : undefined} onNo={close} onYes={(still) => send(false, still)}
          reason={{ label: 'เหตุผล', value: reason, onChange: setReason, required: true }}>
          <p>ระบบจะยกเลิกสิทธิ์ของสถาบันบนบล็อกเชน เกียรติบัตรที่ออกไปแล้วจะแสดงเป็น "ถูกเพิกถอน" จนกว่าจะยืนยันสถานะอีกครั้ง</p>
        </Question>
      ) : (
        <div className="flex flex-col gap-3">
          {(inst.status !== 'approved' || noRight) && <Button {...opener('approve')}>ยืนยันสถานะ</Button>}
          {inst.status === 'pending' && <p>ถ้าต้องการปฏิเสธ <Link to={`/admin/requests?tab=inst&id=${inst.id}`} className="inline-flex min-h-11 items-center font-medium underline">เปิดคำขอของสถาบันนี้</Link></p>}
          {noRight && <hr className="my-1 border-rule" />}
          {inst.status === 'approved' && <Button variant="secondary" className="border-void text-void" {...opener('suspend')}>ยกเลิกสถานะ</Button>}
        </div>
      )}
    </>
  )
}
