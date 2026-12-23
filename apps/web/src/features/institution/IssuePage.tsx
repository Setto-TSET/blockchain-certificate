import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { Wizard, type WizardStep } from '../../components/wizard/Wizard'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { activityKey } from './albums'
import { checkActivity, checkRecipients, focusDraft, type IssueData } from './issueData'
import { IssueRun } from './IssueRun'
import { ActivityStep, RecipientStep, Review } from './IssueSteps'
import { initialChoice, type TemplateChoice } from './templateChoice'

/** /institution/:instId/certificates/issue: one flow for one person or many (D-085; replaces D-042's form and D-053's batch page). */
export function IssuePage() {
  const { instId = '' } = useParams()
  return <IssueInstitution key={instId} instId={instId} />
}

function IssueInstitution({ instId }: { instId: string }) {
  const [params, setParams] = useSearchParams()
  const [round, setRound] = useState(0)
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  // Taken once, when the institution may issue: a later refetch (failed, or a new status) must not throw away a half-filled flow
  // or the results of a run. The API checks the status on every certificate anyway.
  const [defaults, setDefaults] = useState<TemplateChoice | null>(null)
  if (!defaults) {
    if (inst.isPending) return <SkeletonPage />
    if (!inst.data) return <FormError code={inst.isError ? 'network_error' : 'not_found'} />
    if (inst.data.status !== 'approved') return <FormError code="institution_not_ready" />
    setDefaults(initialChoice(inst.data))
    return <SkeletonPage />
  }
  // A new key throws away the finished run and its idempotency keys. The link's activity is for the first run only.
  return <IssueFlow key={round} instId={instId} defaults={defaults} activity={round === 0 ? activityKey(params.get('activity') ?? '') : ''}
    onAgain={() => { setParams({}, { replace: true }); setDefaults(null); setRound((n) => n + 1) }} />
}

function IssueFlow({ instId, defaults, activity, onAgain }: { instId: string; defaults: TemplateChoice; activity: string; onAgain: () => void }) {
  const { ensure, dialog } = useReauth()
  const [running, setRunning] = useState<IssueData | null>(null)
  const initial = useMemo<IssueData>(() => ({
    activity: { activity_name: activity, category: 'activity', description: '', expires_at: '' },
    design: 'template', tpl: defaults, custom: null, file: null, picked: [], extra: [], keys: {},
  }), []) // eslint-disable-line react-hooks/exhaustive-deps -- starting values only
  const steps: WizardStep<IssueData>[] = [
    {
      id: 'activity', title: 'กิจกรรมและแบบเกียรติบัตร', description: 'ผู้รับทุกคนในครั้งนี้ใช้กิจกรรมและแบบเดียวกัน',
      render: ({ data, setData }) => <ActivityStep instId={instId} data={data} setData={setData} />, validate: checkActivity,
    },
    {
      id: 'recipients', title: 'เลือกผู้รับ', description: 'เลือกจากสมาชิก พิมพ์ชื่อกับอีเมล หรือนำเข้าจากไฟล์ CSV',
      render: ({ data, setData }) => <RecipientStep instId={instId} data={data} setData={setData} />,
      validate: (d) => {
        const ok = checkRecipients(d)
        if (ok === 'recipient_not_added') focusDraft(d)
        return ok
      },
    },
    {
      id: 'review', title: 'ตรวจทานและออก', description: 'ออกแล้วแก้ไขไม่ได้ ทำได้เพียงเพิกถอน',
      render: ({ data }) => <Review instId={instId} data={data} />, nextLabel: 'ออกเกียรติบัตร',
      validate: async (d) => {
        if (!(await ensure())) return 'reauth_required'
        setRunning(d)
        return true
      },
    },
  ]
  return (
    <section className="flex max-w-4xl flex-col gap-6">
      <PageHeader title="ออกเกียรติบัตร" lead="1 คนได้ 1 ใบ ระบบบันทึกลงบล็อกเชนทีละใบ ใบละประมาณ 15–40 วินาที" />
      {running ? <IssueRun instId={instId} data={running} ensure={ensure} onAgain={onAgain} /> : <Wizard steps={steps} initial={initial} />}
      {dialog}
    </section>
  )
}
