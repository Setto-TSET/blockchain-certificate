import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StatusSeal } from '../../components/StatusSeal'
import { Button } from '../../components/ui/Button'
import { KeepWords } from '../../components/ui/KeepWords'
import { Placeholder } from '../../components/ui/Skeleton'
import { thaiDate } from '../../lib/format'
import { COPY_LEVEL, SEAL_STATUS, type CopyLevel, type SealStatus } from '../../lib/labels'
import type { VerifyResult } from '../../services/verify'
import { H1, PAGE } from './PublicChrome'
import { GRID } from './verify/image'
import type { Skip } from './verify/intake'
import type { Outcome } from './verify/pipeline'
import { headline, levelLabel, sealOf, startsOpen, type View } from './verify/results'

export type Shown = { views: View[]; skipped: Skip[] }

const SEAL_TONE: Record<SealStatus, string> = { verified: 'text-seal', revoked: 'text-void', expired: 'text-amber', unverified: 'text-ink-soft' }
const COPY_MARK: Record<CopyLevel, { sign: string; tone: string }> = {
  content_match: { sign: '=', tone: 'text-ink' },
  similar: { sign: '≈', tone: 'text-ink' },
  mismatch: { sign: '!', tone: 'text-void' },
  no_compare: { sign: '–', tone: 'text-ink-soft' },
}
const REASON: Record<NonNullable<Outcome['reason']>, string> = {
  original_unavailable: 'ดึงไฟล์ต้นฉบับจากที่จัดเก็บไฟล์แบบกระจาย (IPFS) ไม่ได้ในขณะนี้ ลองใหม่อีกครั้งภายหลัง',
  original_mismatch: 'ไฟล์ต้นฉบับที่ได้รับไม่ตรงกับบันทึกบนบล็อกเชน ระบบจึงไม่ใช้เทียบ',
  not_aligned: 'ระบบหาตำแหน่ง QR บนรูปไม่เจอ จึงวางรูปให้ตรงกับต้นฉบับไม่ได้ ลองถ่ายรูปใหม่ให้ตรงและเห็นทั้งใบ',
}
const SKIP_REASON: Record<Skip['reason'], string> = {
  unsupported: 'ไม่ใช่ไฟล์ PDF หรือรูปภาพ',
  too_large: 'ใหญ่เกิน 20 MB',
  nested_zip: 'เป็น ZIP ซ้อนใน ZIP',
  too_many: 'เกิน 10 ไฟล์ต่อครั้ง',
}
const pct = (x: number) => `${Math.round(x * 100)}%`
const toneOf = (v: View) => { const s = sealOf(v); return s ? SEAL_TONE[s] : COPY_MARK[v.copy!.level as CopyLevel].tone }

/** A round seal for what the chain says; a square sign for a copy, so the two are never confused. */
function Mark({ v, large = false }: { v: View; large?: boolean }) {
  const seal = sealOf(v)
  // Hidden from screen readers: the text beside the mark already says the status.
  if (seal) return <span aria-hidden="true" className="flex shrink-0"><StatusSeal status={seal} size={large ? 104 : 44} stamp={large} /></span>
  const m = COPY_MARK[v.copy!.level as CopyLevel]
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center border-current font-semibold ${m.tone} ${large ? 'size-24 rounded-lg border-4 text-5xl' : 'size-11 rounded-sm border-2 text-xl'}`}>{m.sign}</span>
  )
}

/** How a copy compares, next to a revoked or expired seal. A changed copy stays red with "!" whatever the seal says. */
function CopyLabel({ copy }: { copy: Outcome }) {
  if (copy.level !== 'mismatch') return levelLabel(copy)
  return <span className="text-void"><span aria-hidden="true">! </span>{levelLabel(copy)}</span>
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return <div className="min-w-0"><dt className="text-ink-soft">{label}</dt><dd className="text-lg font-semibold wrap-anywhere">{value}</dd></div>
}

function Facts({ result }: { result: VerifyResult }) {
  const c = result.certificate
  if (!c) {
    return result.chain && <p className="text-ink-soft">พบบันทึกบนบล็อกเชน วันที่ {thaiDate(result.chain.issued_at)} แต่ไม่พบรายละเอียดเกียรติบัตรที่ตรงกันในระบบ</p>
  }
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
      <Fact label="ชื่อกิจกรรม/หลักสูตร" value={c.activity_name} />
      <Fact label="ผู้รับ" value={c.recipient_name} />
      <Fact label="สถาบันผู้ออก" value={c.institution.name} />
      <Fact label="ผู้ออกเกียรติบัตร" value={c.issued_by_name} />
      <Fact label="วันที่ออก" value={thaiDate(c.issued_at ?? result.chain?.issued_at)} />
      <Fact label="มีผลถึง" value={c.expires_at ? thaiDate(c.expires_at) : null} />
    </dl>
  )
}

/** The checked copy lined up on the original, with the parts that differ outlined (shape and text, not colour alone). */
function CopyPicture({ copy }: { copy: Outcome }) {
  if (!copy.preview || !copy.image) return null
  const differs = copy.image.tiles.filter((t) => t.differs)
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative">
        <img src={copy.preview.copy} alt="ไฟล์ที่ตรวจสอบ วางให้ตรงกับต้นฉบับ" className="w-full rounded-md border border-rule" />
        {differs.map((t) => (
          <span key={`${t.col}-${t.row}`} aria-hidden="true" data-theme="light" className="absolute border-2 border-dashed border-void"
            style={{ left: `${(t.col / GRID.cols) * 100}%`, top: `${(t.row / GRID.rows) * 100}%`, width: `${100 / GRID.cols}%`, height: `${100 / GRID.rows}%` }} />
        ))}
      </div>
      <figcaption className="text-ink-soft">ไฟล์ที่ตรวจสอบ (กรอบเส้นประ = จุดที่ต่างจากต้นฉบับ {differs.length} จุด)</figcaption>
    </figure>
  )
}

function CopyDetail({ copy, detailId }: { copy: Outcome; detailId?: string }) {
  const badFields = [...new Set(copy.image?.regions.filter((r) => !r.ok).map((r) => r.name))]
  return (
    <div className="flex flex-col gap-4">
      <p id={detailId}>{COPY_LEVEL[copy.level as CopyLevel].detail}</p>
      {copy.level === 'no_compare' && copy.reason && <p>{REASON[copy.reason]}</p>}
      {copy.image && (
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="ข้อมูลที่ต่างจากต้นฉบับ" value={badFields.join(', ')} />
          <Fact label="ส่วนที่พิมพ์ไว้ตรงกับต้นฉบับ" value={pct(copy.image.score)} />
          <Fact label="ข้อความในไฟล์" value={copy.text && (copy.text.equal ? 'ตรงกับต้นฉบับทุกตัวอักษร' : 'ไม่ตรงกับต้นฉบับ')} />
        </dl>
      )}
      {copy.text && copy.text.missing.length > 0 && <p>มีข้อความของต้นฉบับที่ไม่พบในไฟล์นี้ {copy.text.missing.length} บรรทัด</p>}
    </div>
  )
}

/** The original with its codes blurred (D-081). Hidden name or file in the trash: there is no picture to ask for. */
function useOriginalPicture({ certificate: c, chain }: VerifyResult) {
  const wanted = Boolean(c?.original_ticket && c.recipient_name && chain)
  const q = useQuery({
    queryKey: ['cert-preview', chain?.doc_hash],
    queryFn: async () => (await import('./verify/preview')).previewOf(c!.original_ticket!, chain!.doc_hash),
    enabled: wanted, retry: false, staleTime: Infinity,
  })
  return { wanted, pending: wanted && q.isPending, src: (wanted && q.data) || null }
}

/** What the heading of a single answer is described with: the lines under it, then what a copy's level means. */
const LINES_ID = 'answer-lines'
const COPY_DETAIL_ID = 'answer-copy-detail'

/** Everything about one answer. `title` is the page heading, or nothing inside a row that already shows the answer. */
function ResultBody({ v, title, actions }: { v: View; title?: ReactNode; actions?: ReactNode }) {
  const picture = useOriginalPicture(v.result)
  const seal = sealOf(v)
  const copyPicture = v.copy?.preview && v.copy.image
  const twoColumns = Boolean(copyPicture || picture.pending || picture.src)
  return (
    // The answer comes first for a screen reader and on a phone; on a wide screen the picture sits to its left.
    <div className={twoColumns ? 'grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12' : 'flex max-w-3xl flex-col gap-6'}>
      <div className="flex min-w-0 flex-col gap-6">
        {title}
        {seal && !title && !v.copy && <p>{SEAL_STATUS[seal].detail}</p>}
        {v.copy && <CopyDetail copy={v.copy} detailId={title ? COPY_DETAIL_ID : undefined} />}
        <Facts result={v.result} />
        {picture.wanted && !picture.pending && !picture.src && <p className="text-ink-soft">แสดงภาพตัวอย่างไม่ได้ในขณะนี้ ผลการตรวจสอบด้านบนยังใช้ได้ตามปกติ</p>}
        {actions}
        {/* D-080/D-081: the original file and its codes are only given out through the owner's share link (/s/:token). */}
        {v.result.certificate && <p className="text-ink-soft"><KeepWords>ถ้าต้องการไฟล์ต้นฉบับหรือรหัสบนบล็อกเชน ให้ขอลิงก์แชร์จากเจ้าของเกียรติบัตร</KeepWords></p>}
      </div>
      {twoColumns && (
        <div className="flex min-w-0 flex-col gap-6 lg:order-first">
          {v.copy && <CopyPicture copy={v.copy} />}
          {picture.pending && <Placeholder label="กำลังโหลดภาพตัวอย่าง" className="skel-block aspect-[842/595] w-full rounded-md" />}
          {picture.src && (
            <figure className="flex flex-col gap-2">
              <img src={picture.src} alt={`ภาพตัวอย่างเกียรติบัตร ${v.result.certificate!.activity_name}`} className="w-full rounded-md border border-rule" />
              <figcaption className="text-ink-soft"><KeepWords>ภาพตัวอย่าง ระบบเบลอรหัสและคิวอาร์โค้ดไว้ จะเห็นได้เมื่อเจ้าของแชร์ลิงก์ให้</KeepWords></figcaption>
            </figure>
          )}
        </div>
      )}
    </div>
  )
}

function Row({ v, open: initial, id }: { v: View; open: boolean; id: string }) {
  const [open, setOpen] = useState(initial)
  const seal = sealOf(v)
  return (
    <li className="overflow-hidden rounded-lg bg-paper shadow-card">
      <h2 className="text-base">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-4 p-4 text-left focus-visible:-outline-offset-4">
          <Mark v={v} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold wrap-anywhere">{v.name}</span>{' '}
            <span className={toneOf(v)}>{seal && v.copy ? <>{SEAL_STATUS[seal].label} · <CopyLabel copy={v.copy} /></> : headline(v)}</span>
          </span>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`shrink-0 transition-transform duration-200 print:hidden ${open ? 'rotate-180' : ''}`}><path d="M5 8l5 5 5-5" /></svg>
        </button>
      </h2>
      {/* Mounted only while open, so a picture of the original is fetched for the rows someone looks at. */}
      <div id={id}>{open && <div className="px-4 pt-2 pb-6 md:px-6"><ResultBody v={v} /></div>}</div>
    </li>
  )
}

export function Results({ shown: { views, skipped }, onAgain }: { shown: Shown; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // The answer replaces the form: start at the top and let a screen reader read it once.
  useEffect(() => {
    document.documentElement.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [])
  const again = <Button onClick={onAgain} className="print:hidden">ตรวจสอบใบอื่น</Button>
  const print = <Button variant="secondary" onClick={() => window.print()} className="print:hidden">พิมพ์ผลการตรวจสอบ</Button>
  const one = views.length === 1 ? views[0]! : null
  const seal = one && sealOf(one)
  return (
    <div className={`${PAGE} flex flex-col gap-10 pt-6 pb-16 md:pt-8`}>
      {one ? (
        <ResultBody v={one}
          title={
            <div className="flex items-center gap-5">
              <Mark v={one} large />
              <div className="flex min-w-0 flex-col gap-1">
                <h1 ref={heading} tabIndex={-1} aria-describedby={one.copy ? `${LINES_ID} ${COPY_DETAIL_ID}` : LINES_ID} className={`${H1} ${toneOf(one)}`}>{seal ? SEAL_STATUS[seal].label : levelLabel(one.copy!)}</h1>
                <div id={LINES_ID} className="flex flex-col gap-1 empty:hidden">
                  {seal && !one.copy && <p>{SEAL_STATUS[seal].detail}</p>}
                  {/* A code or QR says nothing about the paper it is printed on: a forgery can carry a real one. */}
                  {one.name === null && one.result.certificate && <p className="font-semibold"><KeepWords>โปรดเทียบข้อมูลนี้กับใบที่คุณถืออยู่</KeepWords></p>}
                  {seal && one.copy && <p className="font-semibold"><CopyLabel copy={one.copy} /></p>}
                  {/* Several files were given and one was checked: say which, and that the answer is not about the rest. */}
                  {skipped.length > 0 && (
                    <>
                      <p className="font-semibold wrap-anywhere">{one.name}</p>
                      <p className="text-ink-soft">ไฟล์ที่ไม่ได้ตรวจสอบ {skipped.length} ไฟล์</p>
                    </>
                  )}
                </div>
              </div>
            </div>
          }
          actions={<div className="flex flex-wrap gap-3">{again}{print}</div>} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 ref={heading} tabIndex={-1} className="text-[1.875rem] font-semibold">ผลการตรวจสอบ {views.length} ไฟล์</h1>
            <div className="flex flex-wrap gap-3">{again}{print}</div>
          </div>
          <ul className="flex flex-col gap-3">
            {views.map((v, i) => <Row key={`${v.name}-${i}`} v={v} open={startsOpen(v, i)} id={`result-${i}`} />)}
          </ul>
        </>
      )}
      {skipped.length > 0 && (
        <section aria-labelledby="skipped">
          <h2 id="skipped" className="text-2xl font-semibold">ไฟล์ที่ไม่ได้ตรวจสอบ</h2>
          <ul className="mt-2 list-disc pl-6">{skipped.map((k, i) => <li key={`${k.name}-${i}`} className="wrap-anywhere">{k.name}: {SKIP_REASON[k.reason]}</li>)}</ul>
        </section>
      )}
    </div>
  )
}

/** Same frame as the answer while a /verify/:id link is checked. */
export function ResultsLoading() {
  return (
    <Placeholder label="กำลังตรวจสอบ" className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
      <div aria-hidden="true" className="flex items-start gap-5 lg:order-last">
        <div className="skel-block size-26 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-3"><div className="skel-block h-11 w-56 max-w-full rounded-sm" /><div className="skel-block h-5 w-72 max-w-full rounded-sm" /></div>
      </div>
      <div aria-hidden="true" className="skel-block aspect-[842/595] w-full rounded-md" />
    </Placeholder>
  )
}
