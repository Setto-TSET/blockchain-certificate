import { BackButton } from '../../components/BackButton'
import { CheckIcon } from '../../components/ui/Icons'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { TextField } from '../../components/ui/TextField'
import { Wizard, type WizardStep } from '../../components/wizard/Wizard'
import { notifyResult } from '../../lib/notify'
import { registerInstitution } from '../../services/institutions'
import { checkInstitution, EMPTY_INSTITUTION, type InstitutionForm } from './validation'

// D-025: MVP drops the evidence step (§8 lists 4 steps).
export function RegisterInstitutionPage() {
  const qc = useQueryClient()
  const steps: WizardStep<InstitutionForm>[] = [
    {
      id: 'info',
      title: 'ข้อมูลสถาบัน',
      description: 'ข้อมูลนี้จะแสดงบนเกียรติบัตรและหน้าตรวจสอบเกียรติบัตร',
      validate: checkInstitution,
      render: ({ data, setData }) => (
        <div className="flex flex-col gap-4">
          <TextField label="ชื่อสถาบัน" autoComplete="organization" value={data.name} onChange={(e) => setData({ name: e.target.value })} required maxLength={200} />
          <TextField label="ที่อยู่" autoComplete="street-address" value={data.address} onChange={(e) => setData({ address: e.target.value })} required maxLength={500} />
          <TextField label="อีเมลติดต่อ" type="email" inputMode="email" value={data.contact_email} onChange={(e) => setData({ contact_email: e.target.value })} required />
          <TextField label="เว็บไซต์ (ไม่บังคับ)" type="url" inputMode="url" hint="เช่น https://www.example.ac.th" value={data.website} onChange={(e) => setData({ website: e.target.value })} />
        </div>
      ),
    },
    {
      id: 'review',
      title: 'ตรวจทานข้อมูล',
      description: 'หลังส่งคำขอ ชื่อและที่อยู่สถาบันจะแก้เองไม่ได้ เจ้าหน้าที่ระบบจะตรวจสอบก่อนอนุมัติ',
      nextLabel: 'ส่งคำขอ',
      validate: async (d) => {
        const r = await registerInstitution({ ...d, name: d.name.trim(), address: d.address.trim(), contact_email: d.contact_email.trim(), website: d.website.trim() })
        notifyResult(r, 'ส่งคำขอลงทะเบียนสถาบันแล้ว')
        if (!r.ok) return r.code
        await qc.invalidateQueries({ queryKey: ['auth-bundle'] })
        await qc.invalidateQueries({ queryKey: ['my-institutions'] })
        return true
      },
      render: ({ data }) => (
        <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <dt className="font-medium">ชื่อสถาบัน</dt><dd>{data.name}</dd>
          <dt className="font-medium">ที่อยู่</dt><dd>{data.address}</dd>
          <dt className="font-medium">อีเมลติดต่อ</dt><dd>{data.contact_email}</dd>
          <dt className="font-medium">เว็บไซต์</dt><dd>{data.website || '—'}</dd>
        </dl>
      ),
    },
    {
      id: 'done',
      title: 'ส่งคำขอแล้ว',
      description: 'สถานะ: รออนุมัติ',
      final: true,
      render: () => (
        <div className="flex flex-col gap-4">
          <p className="inline-flex items-center gap-3 font-display text-2xl"><CheckIcon size={28} className="text-seal" />ส่งคำขอลงทะเบียนสถาบันแล้ว</p>
          <p>เจ้าหน้าที่ระบบจะตรวจสอบข้อมูล เมื่ออนุมัติแล้วคุณจะออกเกียรติบัตรได้</p>
          <Link to="/me/institutions" className="underline">ไปที่สถาบันของฉัน</Link>
        </div>
      ),
    },
  ]
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-8">
      <BackButton fallback="/me/dashboard" className="-mx-2" />
      <h1 className="font-display text-3xl">ลงทะเบียนสถาบัน</h1>
      <Wizard steps={steps} initial={EMPTY_INSTITUTION} storageKey="institution-register-draft" />
    </main>
  )
}
