import { usePageTitle } from '../../lib/usePageTitle'
import { Img } from '../../components/ui/Img'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { thaiDate } from '../../lib/format'
import { CertThumb } from '../../components/CertThumb'
import { openSharedFile, type SharedBundle } from '../../services/shares'
import { CertCodesPanel } from './CertCodesPanel'
import { PublicShell } from './PublicShell'
import { SkeletonPage } from '../../components/ui/Skeleton'

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

/** /s/:token (D-041): one shared portfolio file, no account needed. The file URL is short-lived and re-issued per visit. */
export function SharedFilePage() {
  const { token = '' } = useParams()
  usePageTitle('เอกสารที่แชร์')
  const q = useQuery({ queryKey: ['shared', token], queryFn: () => openSharedFile(token), retry: false, staleTime: 5 * 60_000 })

  if (q.isPending) return <PublicShell><SkeletonPage label="กำลังเปิดไฟล์ที่แชร์" /></PublicShell>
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
  if (q.data.data.kind === 'bundle') return <BundleView b={q.data.data} />
  const f = q.data.data
  const image = f.mime_type?.startsWith('image/')

  return (
    <PublicShell>
      <header className="flex flex-col gap-3">
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">{f.title}</SectionLabel>
        <p className="text-lg text-ink-soft">แชร์โดย {f.owner_name} · {thaiDate(f.created_at)} · {size(f.size_bytes)}{f.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(f.expires_at)}` : ''}</p>
      </header>
      {image ? (
        <figure className="overflow-hidden rounded-lg bg-paper shadow-card">
          <img src={f.url} alt={f.title} className="mx-auto max-h-[75dvh] w-auto object-contain" />
        </figure>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-lg bg-paper p-6 shadow-card md:p-10">
          <p className="text-lg">ไฟล์นี้เป็นเอกสาร PDF เปิดดูหรือดาวน์โหลดได้จากปุ่มด้านล่าง</p>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">เปิดไฟล์</a>
        <a href={f.url} download className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">ดาวน์โหลด</a>
      </div>
      <p className="text-ink-soft">ผลงานนี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน ถ้าต้องการตรวจสอบเกียรติบัตร ไปที่ <Link to="/verify" className="underline">ตรวจสอบเกียรติบัตร</Link></p>
    </PublicShell>
  )
}

/** Book fig 32: what the recipient of a multi-document link sees — certificates (checked on chain via /verify) and files. */
function BundleView({ b }: { b: SharedBundle }) {
  return (
    <PublicShell>
      <header className="flex flex-col gap-3">
        <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">เอกสารที่แชร์</SectionLabel>
        <p className="text-lg text-ink-soft">แชร์โดย {b.owner_name} · {b.certificates.length + b.files.length} รายการ{b.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(b.expires_at)}` : ''}</p>
      </header>
      {b.certificates.length > 0 && (
        <section aria-labelledby="b-certs" className="flex flex-col gap-3">
          <h2 id="b-certs" className="font-display text-2xl">เกียรติบัตร</h2>
          <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] items-start gap-4">
            {b.certificates.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 rounded-lg bg-paper p-3 shadow-card">
                <CertThumb src={c.url} mime={c.mime_type} status={c.status} />
                <span className="font-medium leading-snug">{c.activity_name}</span>
                <span className="text-ink-soft">{c.institution_name}</span>
                {c.url && <a href={c.url} className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-center font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">ดาวน์โหลดต้นฉบับ</a>}
                <Link to={`/verify/${c.id}`} className="inline-flex min-h-11 items-center font-medium underline">ตรวจสอบเกียรติบัตร</Link>
                {c.codes && <CertCodesPanel id={c.id} codes={c.codes} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {b.files.length > 0 && (
        <section aria-labelledby="b-files" className="flex flex-col gap-3">
          <h2 id="b-files" className="font-display text-2xl">ผลงานและ CV</h2>
          <ul className="stagger grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">
            {b.files.map((f) => (
              <li key={f.id} className="flex flex-col gap-2 rounded-lg bg-paper p-3 shadow-card">
                {f.mime_type?.startsWith('image/')
                  ? <Img src={f.url} alt={f.title} width={400} height={300} className="aspect-[4/3] w-full rounded-md border border-field bg-surface-sunk object-cover" />
                  : <CertThumb mime={f.mime_type} status={null} />}
                <span className="font-medium leading-snug">{f.title}</span>
                <span className="text-ink-soft">{size(f.size_bytes)}</span>
                <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium underline">เปิดไฟล์</a>
              </li>
            ))}
          </ul>
          <p className="text-ink-soft">ผลงานเหล่านี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน (เครื่องหมาย ?)</p>
        </section>
      )}
    </PublicShell>
  )
}
