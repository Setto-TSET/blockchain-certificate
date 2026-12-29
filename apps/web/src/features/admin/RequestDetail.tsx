import type { ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Chain } from '../../components/ui/Chain'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { formatBytes } from '../me/skills'
import { Face, Facts, Outside } from './parts'
import { Question, useAsk } from './Question'
import { nameOf, siteOf, type Kind, type Req } from './requests'
import { DocFile } from './RequestThumb'

/** What each answer does. Also asked from the member list and the institution list. */
export const TEXT: Record<Kind, Record<'approve' | 'reject', { title: string; note?: string; reason?: string; doing: string }>> = {
  doc: {
    approve: { title: 'ยืนยันเอกสารนี้หรือไม่', note: 'ระบบจะเก็บไฟล์บน IPFS และบันทึกลงบล็อกเชน บันทึกแล้วย้อนกลับไม่ได้ ใช้เวลาไม่เกินประมาณ 1 นาที', doing: 'กำลังเก็บไฟล์และบันทึกลงบล็อกเชน…' },
    reject: { title: 'ปฏิเสธเอกสารนี้หรือไม่', reason: 'เหตุผล (เจ้าของจะเห็นข้อความนี้)', doing: 'กำลังบันทึก…' },
  },
  inst: {
    approve: { title: 'ยืนยันสถานะสถาบันนี้หรือไม่', note: 'สถาบันจะออกเกียรติบัตรได้ทันที ระบบจะบันทึกสิทธิ์ลงบล็อกเชน ใช้เวลาประมาณ 15–40 วินาที', doing: 'กำลังบันทึกสิทธิ์ลงบล็อกเชน…' },
    reject: { title: 'ปฏิเสธสถาบันนี้หรือไม่', reason: 'เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)', doing: 'กำลังบันทึก…' },
  },
  member: {
    approve: { title: 'ยืนยันสถานะสมาชิกนี้หรือไม่', note: 'สมาชิกจะมีเครื่องหมายผ่านการยืนยัน', doing: 'กำลังบันทึก…' },
    reject: { title: 'ปฏิเสธสมาชิกนี้หรือไม่', note: 'ยืนยันภายหลังได้จากรายชื่อสมาชิก', doing: 'กำลังบันทึก…' },
  },
}

function facts(r: Req): [string, ReactNode][] {
  if (r.kind === 'doc') return [['เจ้าของ', r.doc.owner_name], ['อัปโหลดเมื่อ', thaiDate(r.doc.created_at)], ['ไฟล์', `${r.doc.mime_type?.split('/')[1]?.toUpperCase() ?? 'ไม่ทราบชนิด'} · ${formatBytes(r.doc.size_bytes)}`]]
  if (r.kind === 'member') return [['อีเมล', r.user.email], ['บทบาท', USER_ROLE_LABEL[r.user.role]], ['สถานศึกษา', r.user.university || '—'], ['สมัครเมื่อ', thaiDate(r.user.created_at)]]
  const site = siteOf(r.inst.website)
  return [
    ['ที่อยู่', r.inst.address], ['เว็บไซต์', site ? <Outside href={site.href}>{site.host}</Outside> : r.inst.website || 'ไม่มีเว็บไซต์'],
    ['อีเมล', r.inst.contact_email ?? '—'], ['ส่งคำขอเมื่อ', thaiDate(r.inst.request?.created_at ?? r.inst.created_at)],
  ]
}

/** One request with everything there is to judge it by, and the answer below it. Mount it with a `key` for each request. */
export function RequestDetail({ req, own, reason, onReason, sending, onSend }: {
  req: Req; own: boolean; reason: string; onReason: (v: string) => void; sending: boolean; onSend: (approve: boolean) => Promise<string | null>
}) {
  const { ask, close, opener } = useAsk<'approve' | 'reject'>()
  const name = nameOf(req)
  const text = ask && TEXT[req.kind][ask]
  return (
    <>
      {req.kind === 'doc' && (
        <DocFile doc={req.doc} className="rounded-t-lg border-b border-rule lg:max-h-[26rem]" failed={<span className="max-w-[24ch] rounded-md bg-paper p-4 text-center">เปิดไฟล์ไม่ได้ ไฟล์อาจถูกลบไปแล้ว</span>} />
      )}
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          {req.kind === 'inst' && <Face inst={req.inst} className="size-16" />}
          {req.kind === 'member' && <Face user={req.user} className="size-16" />}
          <h2 id="request-name" tabIndex={-1} className="min-w-0 wrap-anywhere text-xl">{name}</h2>
        </div>
        <Facts rows={facts(req)} />
        {req.kind === 'doc' && req.doc.url && <p><Outside href={req.doc.url}>เปิดในแท็บใหม่</Outside></p>}
        {req.kind === 'inst' && <p className="text-ink-soft">เปิดเว็บไซต์และตรวจที่อยู่ก่อนยืนยันว่าสถาบันมีอยู่จริง</p>}

        {own ? <p className="rounded-md bg-surface-sunk p-4">คุณอัปโหลดเอกสารนี้เอง ต้องให้เจ้าหน้าที่คนอื่นตรวจ</p>
          : text ? (
            <Question key={ask} title={text.title} yes={ask === 'approve' ? 'ยืนยัน' : 'ปฏิเสธ'} doing={sending ? text.doing : undefined} onNo={close} onYes={() => onSend(ask === 'approve')}
              reason={text.reason ? { label: text.reason, value: reason, onChange: onReason, required: true } : undefined}>
              {text.note && <p>{text.note}</p>}
            </Question>
          ) : sending ? <p role="status" className="flex items-center gap-3 font-medium"><Chain /><span>กำลังบันทึก…</span></p> : ( // its question was closed on the way, and the request opened again
            <div className="flex flex-wrap gap-3">
              <Button {...opener('approve')} aria-label={`ยืนยัน ${name}`}>ยืนยัน</Button>
              <Button variant="secondary" {...opener('reject')} aria-label={`ปฏิเสธ ${name}`}>ปฏิเสธ</Button>
            </div>
          )}
      </div>
    </>
  )
}
