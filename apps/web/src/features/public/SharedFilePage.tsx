import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { thaiDate } from '../../lib/format'
import { openSharedFile } from '../../services/shares'
import { PublicShell } from './PublicShell'

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

/** /s/:token (D-038): one shared portfolio file, no account needed. The file URL is short-lived and re-issued per visit. */
export function SharedFilePage() {
  const { token = '' } = useParams()
  const q = useQuery({ queryKey: ['shared', token], queryFn: () => openSharedFile(token), retry: false, staleTime: 5 * 60_000 })

  if (q.isPending) return <PublicShell><p role="status" className="text-lg">กำลังเปิดไฟล์ที่แชร์…</p></PublicShell>
  if (q.isError) return <PublicShell><FormError code="network_error" /></PublicShell>
  if (!q.data.ok) {
    return (
      <PublicShell>
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">เปิดไฟล์นี้ไม่ได้</SectionLabel>
        <FormError code={q.data.code} />
        <Link to="/" className="self-start font-medium underline">ไปหน้าแรก</Link>
      </PublicShell>
    )
  }
  const f = q.data.data
  const image = f.mime_type?.startsWith('image/')

  return (
    <PublicShell>
      <header className="flex flex-col gap-3">
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">{f.title}</SectionLabel>
        <p className="text-lg text-ink-soft">แชร์โดย {f.owner_name} · {thaiDate(f.created_at)} · {size(f.size_bytes)}{f.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(f.expires_at)}` : ''}</p>
      </header>
      {image ? (
        <figure className="overflow-hidden rounded-lg bg-surface shadow-card">
          <img src={f.url} alt={f.title} className="mx-auto max-h-[75dvh] w-auto object-contain" />
        </figure>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-lg bg-surface p-6 shadow-card md:p-10">
          <p className="text-lg">ไฟล์นี้เป็นเอกสาร PDF เปิดดูหรือดาวน์โหลดได้จากปุ่มด้านล่าง</p>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-medium text-on-dark transition-colors duration-150 hover:bg-ink-soft">เปิดไฟล์</a>
        <a href={f.url} download className="inline-flex min-h-12 items-center rounded-md border border-ink px-6 font-medium transition-colors duration-150 hover:bg-surface">ดาวน์โหลด</a>
      </div>
      <p className="text-ink-soft">ผลงานนี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน ถ้าต้องการตรวจสอบเกียรติบัตร ไปที่ <Link to="/verify" className="underline">ตรวจสอบเกียรติบัตร</Link></p>
    </PublicShell>
  )
}
