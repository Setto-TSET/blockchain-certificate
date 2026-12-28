import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { LoadError } from '../../components/ui/LoadError'
import { StatCard } from '../../components/ui/StatCard'
import { thaiDate } from '../../lib/format'
import { notifyResult, notifySuccess } from '../../lib/notify'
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
  // The API saves the address before it gives the right, so after a failure an address says nothing: remembered here until one succeeds.
  const [rightFailed, setRightFailed] = useState(false)
  /** Confirmed in the database, but without the right on the blockchain: confirming again gives it there. */
  const noRight = inst.status === 'approved' && (inst.wallet_address === null || rightFailed)
  const can = { approve: inst.status !== 'approved' || noRight, suspend: inst.status === 'approved' }
  // A question holds for the status it was asked about.
  const [askedAt, setAskedAt] = useState(inst.status)
  const openerNow = (k: 'approve' | 'suspend') => {
    const o = opener(k)
    return { ...o, onClick: () => { setAskedAt(inst.status); o.onClick() } }
  }
  const about = { subject: inst.name, moot: ask !== null && (inst.status !== askedAt || !can[ask]), onNo: close }
  /** After any answer of the API, also a failure: the reply may be all that was lost. */
  const reread = () => {
    void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    return qc.invalidateQueries({ queryKey: ['admin-institutions'] })
  }

  const send = async (approve: boolean, still: () => boolean) => {
    if (!(await ensure())) return 'reauth_required'
    if (!still()) return null // the panel was closed while the identity was checked: that was the answer
    setSending(true)
    // A request is answered as on its own page, so an answer somebody gave in the meantime is not written over.
    const r = inst.status === 'pending' ? await answer({ kind: 'inst', inst }, approve, '') : await setInstitutionApproval(inst.id, approve, approve ? undefined : reason.trim())
    setSending(false)
    if (approve && (r.ok || noRight)) setRightFailed(!r.ok)
    if (!r.ok && r.code !== 'already_reviewed') { void reread(); return r.code }
    if (r.ok) {
      notifySuccess(approve ? 'ยืนยันสถานะสถาบันแล้ว' : 'ยกเลิกสถานะสถาบันแล้ว', inst.name)
      // What is now so goes in first: it stays on the screen if reading again fails. The address of the wallet is not in the reply;
      // '' only says that there is one.
      const now = approve
        ? { status: 'approved' as const, approved_at: inst.approved_at ?? new Date().toISOString(), wallet_address: inst.wallet_address ?? '', request: null }
        : { status: 'suspended' as const }
      qc.setQueryData<AdminInstitution[]>(['admin-institutions'], (all) => all?.map((i) => (i.id === inst.id ? { ...i, ...now } : i)))
    } else notifyResult(r, '', `"${inst.name}"`)
    // Awaited, so the question does not give way to buttons of the old state.
    await reread()
    setReason('')
    close()
    return null
  }

  return (
    <>
      <div className="flex items-center gap-3"><Face inst={inst} className="size-16" /><InstitutionPill inst={inst} /></div>
      {counts.isLoadingError ? <LoadError onRetry={counts.refetch} /> : (
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="เกียรติบัตร" value={counts.data?.certificates ?? '…'} />
          <StatCard label="สมาชิก" value={counts.data?.members ?? '…'} />
        </div>
      )}
      <Facts rows={[
        ['ที่อยู่', inst.address], ['เว็บไซต์', site ? <Outside key="site" href={site.href}>{site.host}</Outside> : inst.website || 'ไม่มีเว็บไซต์'],
        ['อีเมล', inst.contact_email ?? '—'], ['ลงทะเบียนเมื่อ', thaiDate(inst.created_at)], ['ID', shortId(inst.id)],
      ]} />
      {noRight && <p role="status" className="rounded-md border border-field p-4">สถาบันนี้ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน จึงออกเกียรติบัตรไม่ได้ กด "ยืนยันสถานะ" เพื่อให้สิทธิ์</p>}
      {ask === 'approve' ? (
        <Question key={ask} {...about} title={TEXT.inst.approve.title} yes="ยืนยัน" doing={sending ? TEXT.inst.approve.doing : undefined} onYes={(still) => send(true, still)}><p>{TEXT.inst.approve.note}</p></Question>
      ) : ask === 'suspend' ? (
        <Question key={ask} {...about} title="ต้องการยกเลิกสถานะหรือไม่" yes="ยกเลิกสถานะ" danger doing={sending ? 'กำลังยกเลิกสิทธิ์บนบล็อกเชน…' : undefined} onYes={(still) => send(false, still)}
          reason={{ label: 'เหตุผล', value: reason, onChange: setReason, required: true }}>
          <p>ระบบจะยกเลิกสิทธิ์ของสถาบันบนบล็อกเชน เกียรติบัตรที่ออกไปแล้วจะแสดงเป็น "ถูกเพิกถอน" จนกว่าจะยืนยันสถานะอีกครั้ง</p>
        </Question>
      ) : (
        <div className="flex flex-col gap-3">
          {(inst.status !== 'approved' || noRight) && <Button {...openerNow('approve')}>ยืนยันสถานะ</Button>}
          {inst.status === 'pending' && <p>ถ้าต้องการปฏิเสธ <Link to={`/admin/requests?tab=inst&id=${inst.id}`} className="inline-flex min-h-11 items-center font-medium underline">เปิดคำขอของสถาบันนี้</Link></p>}
          {noRight && <hr className="my-1 border-rule" />}
          {inst.status === 'approved' && <Button variant="secondary" className="border-void text-void" {...openerNow('suspend')}>ยกเลิกสถานะ</Button>}
        </div>
      )}
    </>
  )
}
