import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { CertCode } from '../../components/CertCode'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertThumb } from '../../components/CertThumb'
import { CertTimeline } from '../../components/CertTimeline'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { retryCertificate, type IssuedCert } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { CertShareDialog } from '../me/ShareDialogs'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

/** One certificate beside the table. For the institution that issued it only: code and file never go on a public page (D-080, D-081). */
export function CertPanel({ cert, instId, onClose }: { cert: IssuedCert | null; instId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  const [sharing, setSharing] = useState<IssuedCert | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const [busy, setBusy] = useState(false)
  // The panel on screen when the answer arrives may be another certificate's.
  const showing = useRef(cert?.id)
  useEffect(() => { showing.current = cert?.id }, [cert?.id])

  const retry = async (c: IssuedCert) => {
    setBusy(true) // before the identity check, so a second press finds the button locked
    try {
      if (!(await ensure())) return setResult({ ok: false, code: 'reauth_required' })
      const r = await retryCertificate(c.id)
      if (showing.current === c.id) onClose()
      setResult(r.ok ? { ok: true, title: 'ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว', detail: `สถานะ: ${CERT_STATUS_LABEL[r.data.status]}` } : r)
    } catch {
      setResult({ ok: false, code: 'network_error' })
    } finally {
      setBusy(false)
    }
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
  }

  return (
    <>
      <Dialog side open={cert !== null} title={cert?.recipient_name || 'เกียรติบัตร'} onClose={onClose}>
        {cert && (
          <div className="flex flex-col gap-5">
            <CertThumb cid={cert.ipfs_cid} mime={cert.mime_type} status={cert.status} />
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[8rem_1fr]">
              {cert.student_email && <><dt className="font-medium">อีเมลผู้รับ</dt><dd className="wrap-anywhere">{cert.student_email}</dd></>}
              <dt className="font-medium">กิจกรรม</dt><dd>{cert.activity_name}</dd>
              <dt className="font-medium">สถาบัน</dt><dd>{inst.data?.name ?? '—'}</dd>
              <dt className="font-medium">สถานะ</dt><dd><CertStatusBadge status={cert.status} /></dd>
              <dt className="font-medium">รหัสเกียรติบัตร</dt><dd><CertCode id={cert.id} label={false} /><span className="mt-1 block text-ink-soft">ใช้ตรวจสอบได้ที่หน้าตรวจสอบเกียรติบัตร</span></dd>
            </dl>
            {cert.status === 'pending' && <p className="rounded-md bg-surface-sunk px-4 py-3">ระบบกำลังบันทึกให้ ไม่ต้องออกซ้ำ</p>}
            <CertTimeline cert={cert} />
            <div className="flex flex-wrap gap-2">
              {(cert.status === 'verified' || cert.status === 'unclaimed') && <Button onClick={() => { setSharing(cert); onClose() }}>แชร์</Button>}
              {cert.ipfs_cid && (
                <a href={`${gateway}/${cert.ipfs_cid}`} target="_blank" rel="noreferrer"
                  className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">เปิดไฟล์</a>
              )}
              {cert.status === 'failed' && <Button loading={busy} onClick={() => void retry(cert)}>ลองอีกครั้ง</Button>}
            </div>
          </div>
        )}
      </Dialog>
      <CertShareDialog cert={sharing ? { id: sharing.id, activity_name: sharing.activity_name } : null} onClose={() => setSharing(null)} />
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </>
  )
}
