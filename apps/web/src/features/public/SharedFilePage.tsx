import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CertGlyph, DocMarkBadge } from '../../components/CertThumb'
import { FormError } from '../../components/ui/FormError'
import { Img } from '../../components/ui/Img'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { thaiDate } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { openSharedFile, type SharedBundle, type SharedFile } from '../../services/shares'
import { CertCodesPanel } from './CertCodesPanel'
import { H1 } from './PublicChrome'
import { PublicShell } from './PublicShell'

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const PRIMARY = 'inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-center font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover'
const SECONDARY = 'inline-flex min-h-12 items-center justify-center rounded-full border border-field px-6 text-center font-medium transition-colors duration-150 hover:bg-surface'

let drawing: Promise<unknown> = Promise.resolve()

/** One PDF at a time: a link can hold 20 of them, and each needs its own download, worker and large canvases. */
function firstPage(url: string, signal: AbortSignal): Promise<string | null> {
  const next = drawing.then(() => draw(url, signal))
  drawing = next.catch(() => undefined)
  return next
}

/** First page of a shared PDF, drawn in the browser from the page's own short-lived link. Null when it cannot be drawn. */
async function draw(url: string, signal: AbortSignal): Promise<string | null> {
  signal.throwIfAborted() // left the page while waiting in the queue
  try {
    const [res, { decode }, { toDataUrl }] = await Promise.all([fetch(url, { signal }), import('./verify/raster'), import('./verify/pipeline')])
    if (!res.ok) return null
    return toDataUrl((await decode(new Uint8Array(await res.arrayBuffer()), 'pdf')).image, 800)
  } catch {
    signal.throwIfAborted() // an aborted run must not be cached as "cannot be drawn"
    return null
  }
}

function Picture({ url, mime, name }: { url: string | null; mime: string | null; name: string }) {
  const pdf = mime === 'application/pdf'
  const page = useQuery({ queryKey: ['shared-page', url], queryFn: ({ signal }) => firstPage(url!, signal), enabled: Boolean(url) && pdf, retry: false, staleTime: Infinity })
  const src = pdf ? page.data : mime?.startsWith('image/') ? url : null
  return (
    <div className="grid aspect-[842/595] w-full place-items-center overflow-hidden rounded-md border border-rule bg-surface-sunk">
      {src ? <Img src={src} alt={`เกียรติบัตร ${name}`} className="size-full object-contain" /> : <CertGlyph />}
    </div>
  )
}

/** /s/:token (D-041): what the owner shared, no account needed. File URLs are short-lived and re-issued per visit. */
export function SharedFilePage() {
  const { token = '' } = useParams()
  usePageTitle('เอกสารที่แชร์')
  const q = useQuery({ queryKey: ['shared', token], queryFn: () => openSharedFile(token), retry: false, staleTime: 5 * 60_000 })

  if (q.isPending) return <PublicShell><SkeletonPage label="กำลังเปิดไฟล์ที่แชร์" /></PublicShell>
  if (q.isError) return <PublicShell><FormError code="network_error" /></PublicShell>
  if (!q.data.ok) {
    return (
      <PublicShell>
        <h1 className={H1}>เปิดไฟล์นี้ไม่ได้</h1>
        <FormError code={q.data.code} />
        <Link to="/" className="inline-flex min-h-11 items-center self-start font-medium underline">ไปหน้าแรก</Link>
      </PublicShell>
    )
  }
  return q.data.data.kind === 'bundle' ? <BundleView b={q.data.data} /> : <FileView f={q.data.data} />
}

function Head({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="flex flex-col gap-2">
      <h1 className={`${H1} wrap-anywhere`}>{title}</h1>
      <p className="text-lg text-ink-soft">{children}</p>
    </header>
  )
}

function FileView({ f }: { f: SharedFile }) {
  return (
    <PublicShell>
      <Head title={f.title}>แชร์โดย {f.owner_name} · {thaiDate(f.created_at)} · {size(f.size_bytes)}{f.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(f.expires_at)}` : ''}</Head>
      {f.mime_type?.startsWith('image/')
        ? <img src={f.url} alt={f.title} className="max-h-[75dvh] w-auto max-w-full self-start rounded-md border border-rule object-contain" />
        : <p className="text-lg">ไฟล์นี้เป็นเอกสาร PDF เปิดดูหรือดาวน์โหลดได้จากปุ่มด้านล่าง</p>}
      <div className="flex flex-wrap gap-3">
        <a href={f.url} target="_blank" rel="noreferrer" className={PRIMARY}>เปิดไฟล์</a>
        <a href={f.url} download className={SECONDARY}>ดาวน์โหลด</a>
      </div>
      <p className="text-ink-soft">ผลงานนี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน ถ้าต้องการตรวจสอบเกียรติบัตร ไปที่ <Link to="/verify" className="underline">ตรวจสอบเกียรติบัตร</Link></p>
    </PublicShell>
  )
}

/** Book fig 32: a link with several documents. */
function BundleView({ b }: { b: SharedBundle }) {
  return (
    <PublicShell>
      <Head title="เอกสารที่แชร์">แชร์โดย {b.owner_name} · {b.certificates.length + b.files.length} รายการ{b.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(b.expires_at)}` : ''}</Head>
      {b.certificates.length > 0 && (
        <section aria-labelledby="b-certs">
          <h2 id="b-certs" className="mb-4 text-2xl font-semibold">เกียรติบัตร</h2>
          <ul className="flex flex-col gap-4">
            {b.certificates.map((c) => (
              <li key={c.id} className="grid grid-cols-1 gap-6 rounded-lg bg-paper p-4 shadow-card md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:p-6">
                <Picture url={c.url} mime={c.mime_type} name={c.activity_name} />
                <div className="flex min-w-0 flex-col gap-3">
                  {/* The API answers from the database and sends no expiry date, so this is not the ✓ seal; /verify has the real answer. */}
                  <p className={`flex items-center gap-2 font-medium ${c.status === 'revoked' ? 'text-void' : 'text-ink-soft'}`}>
                    {c.status === 'revoked' && <span aria-hidden="true"><DocMarkBadge mark="revoked" size="sm" /></span>}
                    {c.status === 'revoked' ? 'ถูกเพิกถอน' : 'บันทึกลงบล็อกเชนแล้ว'}
                  </p>
                  <div>
                    <h3 className="text-xl font-semibold wrap-anywhere">{c.activity_name}</h3>
                    <p className="text-ink-soft">{c.institution_name}</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {c.url && <a href={c.url} className={PRIMARY}>ดาวน์โหลดต้นฉบับ</a>}
                    <Link to={`/verify/${c.id}`} className={SECONDARY}>ตรวจสอบเกียรติบัตร</Link>
                  </div>
                  {c.codes && <CertCodesPanel id={c.id} codes={c.codes} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {b.files.length > 0 && (
        <section aria-labelledby="b-files">
          <h2 id="b-files" className="text-2xl font-semibold">ผลงานและ CV</h2>
          <p className="text-ink-soft">ผลงานเหล่านี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน</p>
          <ul className="mt-2">
            {b.files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule py-3">
                {f.mime_type?.startsWith('image/') && <Img src={f.url} alt="" width={64} height={64} className="size-16 shrink-0 rounded-sm bg-surface-sunk object-cover" />}
                <span className="flex min-w-0 flex-1 basis-40 flex-col">
                  <span className="font-medium wrap-anywhere">{f.title}</span>
                  <span className="text-ink-soft">{size(f.size_bytes)}</span>
                </span>
                <a href={f.url} target="_blank" rel="noreferrer" aria-label={`เปิดไฟล์ ${f.title}`} className="inline-flex min-h-11 items-center font-medium underline">เปิดไฟล์</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PublicShell>
  )
}
