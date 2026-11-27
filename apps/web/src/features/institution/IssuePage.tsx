import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { Wizard, type WizardStep } from '../../components/wizard/Wizard'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { issueCertificate, retryCertificate, type IssueResult } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { checkIssueDetails, checkRecipient, expiresIso, type IssueForm } from './validation'

const CATEGORY_LABEL: Record<IssueForm['category'], string> = {
  activity: 'กิจกรรม', academic: 'วิชาการ', training: 'การอบรม', skill: 'ทักษะ', award: 'รางวัล', other: 'อื่น ๆ',
}
const fieldClass = 'min-h-12 rounded-md border border-ink bg-paper px-4 text-base'

export function IssuePage() {
  const { instId = '' } = useParams()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (inst.isPending) return <p>กำลังโหลด…</p>
  if (inst.isError || !inst.data) return <FormError code={inst.isError ? 'network_error' : 'not_found'} />
  if (inst.data.status !== 'approved') return <FormError code="institution_not_ready" />
  return <IssueWizard instId={instId} />
}

function IssueWizard({ instId }: { instId: string }) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [result, setResult] = useState<IssueResult | null>(null)
  // One key per wizard: a retry after a network error returns the same certificate instead of issuing twice.
  const [initial] = useState<IssueForm>(() => ({
    activity_name: '', category: 'activity', description: '', expires_at: '',
    recipient_name: '', student_email: '', idempotency_key: crypto.randomUUID(),
  }))

  const steps: WizardStep<IssueForm>[] = [
    {
      id: 'details',
      title: 'ข้อมูลเกียรติบัตร',
      description: 'ข้อมูลนี้จะพิมพ์บนเกียรติบัตรและแก้ไขภายหลังไม่ได้',
      validate: checkIssueDetails,
      render: ({ data, setData }) => (
        <div className="flex flex-col gap-4">
          <TextField label="ชื่อกิจกรรม/หลักสูตร" value={data.activity_name} onChange={(e) => setData({ activity_name: e.target.value })} required maxLength={120} />
          <label className="flex flex-col gap-1">
            <span className="font-medium">ประเภท</span>
            <select className={fieldClass} value={data.category} onChange={(e) => setData({ category: e.target.value as IssueForm['category'] })}>
              {Object.entries(CATEGORY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">รายละเอียด (ไม่บังคับ)</span>
            <textarea className={`${fieldClass} py-2`} rows={3} maxLength={1000} value={data.description} onChange={(e) => setData({ description: e.target.value })} />
          </label>
          <TextField label="วันหมดอายุ (ไม่บังคับ)" type="date" value={data.expires_at} onChange={(e) => setData({ expires_at: e.target.value })} />
        </div>
      ),
    },
    {
      id: 'recipient',
      title: 'ผู้รับ',
      description: 'ถ้าอีเมลนี้มีบัญชีอยู่แล้ว เกียรติบัตรจะเข้าแฟ้มสะสมผลงานของผู้รับทันที ถ้ายังไม่มี จะรอผู้รับเข้าใช้งาน',
      validate: checkRecipient,
      render: ({ data, setData }) => (
        <div className="flex flex-col gap-4">
          <TextField label="ชื่อ-นามสกุลผู้รับ" value={data.recipient_name} onChange={(e) => setData({ recipient_name: e.target.value })} required maxLength={120} />
          <TextField label="อีเมลผู้รับ" type="email" inputMode="email" value={data.student_email} onChange={(e) => setData({ student_email: e.target.value })} required />
        </div>
      ),
    },
    {
      id: 'review',
      title: 'ตรวจทานและออกเกียรติบัตร',
      description: 'ระบบจะขอให้ยืนยันตัวตนอีกครั้ง แล้วบันทึกเกียรติบัตรลงบล็อกเชน ปกติใช้เวลา 15–40 วินาที กรุณาอย่าปิดหน้านี้',
      nextLabel: 'ออกเกียรติบัตร',
      validate: async (d) => {
        if (!(await ensure())) return 'reauth_required'
        const r = await issueCertificate({
          institution_id: instId, recipient_name: d.recipient_name.trim(), activity_name: d.activity_name.trim(),
          description: d.description.trim() || undefined, student_email: d.student_email.trim().toLowerCase(),
          category: d.category, expires_at: expiresIso(d.expires_at), idempotency_key: d.idempotency_key,
        })
        if (!r.ok) return r.code
        setResult(r.data)
        await qc.invalidateQueries({ queryKey: ['issued', instId] })
        return true
      },
      render: ({ data }) => (
        <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <dt className="font-medium">ชื่อกิจกรรม/หลักสูตร</dt><dd>{data.activity_name}</dd>
          <dt className="font-medium">ประเภท</dt><dd>{CATEGORY_LABEL[data.category]}</dd>
          <dt className="font-medium">รายละเอียด</dt><dd>{data.description || '—'}</dd>
          <dt className="font-medium">วันหมดอายุ</dt><dd>{data.expires_at || 'ไม่มี'}</dd>
          <dt className="font-medium">ผู้รับ</dt><dd>{data.recipient_name} ({data.student_email})</dd>
        </dl>
      ),
    },
    {
      id: 'done',
      title: 'ผลการออกเกียรติบัตร',
      description: '',
      final: true,
      render: () => result && <IssueOutcome instId={instId} result={result} onRetried={setResult} />,
    },
  ]

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <h1 className="font-display text-3xl">อัปโหลดเกียรติบัตร</h1>
      <Wizard steps={steps} initial={initial} />
      {dialog}
    </section>
  )
}

/** §8.1: issue always reports its outcome in full; failed → retry (retry-chain-tx asks the chain first, so no double issue). */
function IssueOutcome({ instId, result, onRetried }: { instId: string; result: IssueResult; onRetried: (r: IssueResult) => void }) {
  const { ensure, dialog } = useReauth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ok = result.status === 'verified' || result.status === 'unclaimed'

  const retry = async () => {
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await retryCertificate(result.id)
    setBusy(false)
    if (r.ok) onRetried(r.data)
    else setError(r.code)
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="inline-flex items-center gap-3 font-display text-2xl">
        {ok ? <CheckIcon size={28} className="text-seal" /> : result.status === 'failed' ? <CrossIcon size={28} className="text-void" /> : <ClockIcon size={28} className="text-amber" />}
        {ok ? 'ออกเกียรติบัตรแล้ว' : result.status === 'failed' ? 'บันทึกลงบล็อกเชนไม่สำเร็จ' : 'กำลังบันทึกลงบล็อกเชน'}
      </p>
      <p className="inline-flex items-center gap-2">สถานะ: <CertStatusBadge status={result.status} /></p>
      {result.status === 'pending' && <p>ตรวจสถานะได้ที่หน้าเกียรติบัตรที่ออกแล้ว ไม่ต้องออกเกียรติบัตรซ้ำ</p>}
      <FormError code={error} />
      <div className="flex flex-wrap gap-3">
        {result.status === 'failed' && <Button loading={busy} onClick={() => void retry()}>ลองอีกครั้ง</Button>}
        <Link to={`/institution/${instId}/issued`} className="inline-flex min-h-11 items-center underline">ดูเกียรติบัตรที่ออกแล้ว</Link>
        <Link to={`/institution/${instId}/issue`} reloadDocument className="inline-flex min-h-11 items-center underline">ออกเกียรติบัตรใบใหม่</Link>
      </div>
      {dialog}
    </div>
  )
}
