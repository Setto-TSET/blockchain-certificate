import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { LeaveGuard } from '../../components/LeaveGuard'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterChips } from '../../components/ui/FilterChips'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { StickyActions } from '../../components/ui/StickyActions'
import { focusHeading } from '../../lib/focus'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { useRoomBelow } from '../../lib/useRoomBelow'
import { useWide } from '../../lib/useWide'
import { anchorFile } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { answer, countText, idOf, KIND_LABEL, nameOf, notRecorded, siteOf, TABS, takeSaved, useRequests, waited, type BatchEnd, type Req, type Tab } from './requests'
import { RequestBatch } from './RequestBatch'
import { RequestDetail } from './RequestDetail'
import { RequestThumb } from './RequestThumb'

const ROWS = 50
type Unrecorded = { id: string; name: string }
const PANE = 'min-w-0 rounded-lg bg-paper shadow-card'

/** /admin/requests — book figs 45–48: what waits for staff on the left, longest first, and the open request on the right (its own screen on a phone). */
export function RequestsPage() {
  const q = useRequests()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const wide = useWide()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState(ROWS)
  /** Typed reasons stay with their request until it is answered. */
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false)
  /** The request that was sent last. It stays open while the lists change under it, until its answer is handled. */
  const [held, setHeld] = useState<Req | null>(null)
  const [unrecorded, setUnrecorded] = useState<Unrecorded[]>([])
  const [recording, setRecording] = useState<string | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const tab = TABS.find((t) => t === params.get('tab')) ?? 'all'
  const wanted = params.get('id')
  const shown = q.reqs.filter((r) => tab === 'all' || r.kind === tab)
  const open = q.loading ? null : q.reqs.find((r) => idOf(r) === wanted) ?? (held && idOf(held) === wanted ? held : null)
  // What was not sent, or failed, stays open only as long as nobody leaves it.
  if (held && !sending && idOf(held) !== wanted) setHeld(null)
  const isOwn = (r: Req) => r.kind === 'doc' && r.doc.owner_id === profile?.id
  const chosen = q.reqs.filter((r) => picked?.has(idOf(r)))
  const empty = shown.length === 0 && !picked && !open
  /** On a phone: the list is out of view, because one request (or the ticked ones) has the screen. */
  const over = !wide && !empty && (picked ? params.get('view') === 'picked' : wanted !== null)

  type Where = { id?: string | null; tab?: Tab; view?: 'picked' | null }
  const go = (to: Where, how: { replace: boolean; state?: unknown; flushSync?: boolean }) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(to)) if (v && v !== 'all') next.set(k, v); else next.delete(k)
    return next
  }, how)

  // The first request opens by itself where there is room beside the list. Its id goes in the address, so a list that is read again does not change it.
  const first = shown[0]
  useEffect(() => {
    if (wide && !wanted && !picked && !q.loading && first) go({ id: idOf(first) }, { replace: true, state: location.state })
  }) // `go` changes nothing once an id is there

  // What is in the list now, for an answer that comes back after it changed.
  const latest = useRef(shown)
  useEffect(() => { latest.current = shown })

  // Where the focus goes after the page has changed: the opened request, or on a phone back to its row.
  const toDetail = useRef<boolean | 'if free'>(false)
  const list = useRef({ top: 0, row: '' })
  const pane = useRef<HTMLDivElement>(null)
  useRoomBelow(pane)
  const wasOver = useRef(false)
  /** Nobody has the focus, or it is in the pane: it may be moved within it. */
  const free = () => { const at = document.activeElement; return !at || at === document.body || Boolean(pane.current?.contains(at)) }
  const [, setRetried] = useState(0)
  useLayoutEffect(() => {
    if (toDetail.current && document.getElementById('request-name')) {
      const move = toDetail.current === true || free()
      toDetail.current = false
      if (move) document.getElementById('request-name')?.focus({ preventScroll: true })
      if (move && !wide) pane.current?.scrollIntoView?.({ block: 'start' })
    } else if (toDetail.current && empty) {
      toDetail.current = false
      focusHeading()
    }
    if (wasOver.current && !over) {
      window.scrollTo?.(0, list.current.top)
      const row = document.getElementById(`row-${list.current.row}`)
      if (row) row.focus({ preventScroll: true }); else focusHeading()
    }
    wasOver.current = over
  }, [over, open, wide, empty, q.missing.length])

  const addUnrecorded = (more: Unrecorded[]) => setUnrecorded((all) => [...all.filter((x) => !more.some((m) => m.id === x.id)), ...more])
  // A document passed without a reply that has left the queue since: the answer was saved after all.
  useEffect(() => {
    if (sending || !q.docs) return
    const saved = takeSaved(q.docs)
    if (saved.length === 0) return
    addUnrecorded(saved)
    notifyResult({ ok: false, code: 'anchor_failed' }, '')
    if (picked || !saved.some((s) => s.id === wanted)) return
    toDetail.current = wide && free()
    go({ id: wide && first ? idOf(first) : null }, { replace: true, state: location.state })
  }) // takeSaved gives each document out once

  const show = (r: Req) => {
    if (!wide) list.current = { top: window.scrollY, row: idOf(r) }
    toDetail.current = true
    if (r === open) document.getElementById('request-name')?.focus()
    else go({ id: idOf(r) }, { replace: wide, state: wide ? location.state : { list: true } })
  }
  const showPicked = () => {
    list.current = { top: window.scrollY, row: '' }
    toDetail.current = true
    go({ view: 'picked' }, { replace: false, state: { list: true } })
  }
  const back = () => ((location.state as { list?: boolean } | null)?.list ? navigate(-1) : go({ id: null, view: null }, { replace: true }))
  const turnTo = (next: Tab) => { setRows(ROWS); go({ tab: next, id: null }, { replace: true, state: location.state }) }

  const send = async (r: Req, approve: boolean): Promise<string | null> => {
    const id = idOf(r)
    const name = nameOf(r)
    setHeld(r)
    if (r.kind !== 'doc' && !(await ensure())) { setHeld(null); return 'reauth_required' }
    setSending(true)
    const res = await answer(r, approve, (reasons[id] ?? '').trim())
    if (!live.current) return null
    if (!res.ok && res.code !== 'already_reviewed') { setSending(false); return res.code }
    if (!res.ok) notifyResult(res, '')
    else if (res.data.unrecorded) {
      addUnrecorded([{ id, name }])
      notifyResult({ ok: false, code: res.data.unrecorded }, '')
    } else notifyResult(res, approve ? `ยืนยัน "${name}" แล้ว${r.kind === 'doc' ? ' และบันทึกลงบล็อกเชนแล้ว' : ''}` : `ปฏิเสธ "${name}" แล้ว`)
    // Out of the lists first: while it is the first of them, an address without an id would open it again.
    await q.settle([id])
    if (!live.current) return null
    // The guard has to be gone before the address changes.
    flushSync(() => setSending(false))
    const at = shown.findIndex((x) => idOf(x) === id)
    const next = [...shown.slice(at + 1), ...shown.slice(0, Math.max(0, at))].map((x) => latest.current.find((l) => idOf(l) === idOf(x))).find((x) => x && idOf(x) !== id)
    toDetail.current = next !== undefined
    go({ id: next ? idOf(next) : null }, { replace: true, state: location.state, flushSync: true })
    if (next) list.current.row = idOf(next)
    setReasons(({ [id]: _, ...others }) => others)
    if (!next) focusHeading()
    return null
  }

  const endBatch = (end: BatchEnd) => {
    const still = [...end.waiting, ...end.failed.filter((f) => f.code !== 'already_reviewed').map((f) => f.req)].map(idOf)
    setPicked(new Set(still))
    addUnrecorded(end.unrecorded.map(({ req }) => ({ id: idOf(req), name: nameOf(req) })))
    if (still.length === 0) setReasons(({ batch: _, ...others }) => others)
    void q.settle(chosen.map(idOf).filter((id) => !still.includes(id)))
  }
  const closeBatch = () => {
    if (chosen.length === 0) setPicked(null)
    if (over) back()
    else focusHeading(document.activeElement)
  }

  const record = async (u: Unrecorded) => {
    setRecording(u.id)
    const r = await anchorFile(u.id).catch(() => ({ ok: false as const, code: 'network_error' }))
    if (!live.current) return
    const code = r.ok ? notRecorded(r.data) : r.code
    // The last two say there is nothing left to record.
    const gone = code === null || code === 'not_found' || code === 'not_verified'
    // At once, so that the focus is lost by now if the button had it. A person who moved on keeps their place.
    flushSync(() => { setRecording(null); if (gone) setUnrecorded((all) => all.filter((x) => x.id !== u.id)) })
    notifyResult(code === null ? { ok: true, data: null } : { ok: false, code }, `บันทึก "${u.name}" ลงบล็อกเชนแล้ว`)
    if (gone) focusHeading()
  }

  const notLoaded = !q.forbidden && `โหลดคำขอประเภท${q.missing.map((k) => KIND_LABEL[k]).join('และ')}ไม่ได้`
  /** From the pane: what comes of it takes the focus once, unless the person has moved on. */
  const retryOpen = async () => {
    toDetail.current = 'if free'
    await q.retry()
    flushSync(() => setRetried((n) => n + 1)) // shows what was read, which uses the wish up if there is anything to focus
    if (toDetail.current === 'if free') toDetail.current = false
  }

  const hide = over ? 'hidden' : ''
  return (
    <section className="flex flex-col gap-5">
      <div className={`flex flex-col gap-5 ${hide}`}>
        <PageHeader title="คำขอยืนยันสถานะ" actions={(picked || q.reqs.length > 0) && (
          <Button variant="secondary" disabled={sending} onClick={() => setPicked(picked ? null : new Set())}>{picked ? 'ยกเลิกการเลือก' : 'เลือกหลายรายการ'}</Button>
        )} />
        <FilterChips label="ประเภทคำขอ" value={tab} onChange={turnTo} disabled={sending} chips={TABS.map((t) => ({ id: t, label: t === 'all' ? 'ทั้งหมด' : KIND_LABEL[t], count: countText(q.count(t)) }))} />
        {q.missing.length > 0 && (
          <div className="flex flex-col gap-2">
            {notLoaded && <p className="font-medium">{notLoaded} {q.reqs.length > 0 && 'รายการด้านล่างจึงยังไม่ครบ'}</p>}
            <LoadError code={q.forbidden ? 'forbidden' : 'network_error'} onRetry={q.retry} />
          </div>
        )}
        {unrecorded.length > 0 && (
          <section aria-labelledby="unrecorded" className="rounded-lg border-2 border-amber bg-paper p-4">
            <h2 id="unrecorded" className="text-lg">บันทึกลงบล็อกเชนไม่สำเร็จ</h2>
            <p className="text-ink-soft">เอกสารผ่านการตรวจสอบแล้ว ลองบันทึกอีกครั้งก่อนออกจากหน้านี้</p>
            <ul>
              {unrecorded.map((u) => (
                <li key={u.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
                  <span className="min-w-0 wrap-anywhere font-medium">{u.name}</span>
                  <Button variant="secondary" loading={recording === u.id} disabled={sending || recording !== null} onClick={() => void record(u)} aria-label={`ลองอีกครั้ง ${u.name}`}>ลองอีกครั้ง</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {q.loading || (empty && q.count(tab)?.more) ? <SkeletonRows /> : empty ? (
        q.missing.length === 0 && <EmptyState title={tab === 'all' ? 'ไม่มีคำขอที่รอการยืนยัน' : `ไม่มีคำขอประเภท${KIND_LABEL[tab]}ที่รอการยืนยัน`} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
          <div className={`flex min-w-0 flex-col gap-4 ${hide}`}>
            <ul aria-label="คำขอที่รอตรวจ" className={`${PANE} overflow-hidden`}>
              {shown.slice(0, rows).map((r) => <li key={idOf(r)} className="border-t border-rule first:border-t-0">{picked
                ? <PickRow req={r} own={isOwn(r)} checked={picked.has(idOf(r))} disabled={sending} onToggle={() => setPicked((was) => { const next = new Set(was); if (!next.delete(idOf(r))) next.add(idOf(r)); return next })} />
                : (
                  <button id={`row-${idOf(r)}`} type="button" aria-current={r === open || undefined} disabled={sending} onClick={() => show(r)}
                    className="flex w-full items-center gap-3 p-4 text-left transition-colors duration-150 enabled:hover:bg-surface aria-current:bg-picked aria-current:enabled:hover:bg-picked focus-visible:-outline-offset-3">
                    <RowBody req={r} />
                  </button>
                )}</li>)}
            </ul>
            {shown.length > rows && <Button variant="secondary" className="self-center" onClick={() => setRows(rows + ROWS)}>แสดงเพิ่ม</Button>}
            {picked && (
              <StickyActions always className="-mx-4 px-4 lg:hidden">
                <p aria-live="polite" className="w-full">เลือกแล้ว {chosen.length} รายการ</p>
                <Button className="w-full" disabled={chosen.length === 0} onClick={showPicked}>ตรวจรายการที่เลือก</Button>
              </StickyActions>
            )}
          </div>

          {(wide || over) && (
            <div ref={pane} className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24">
              {!wide && (
                <div className="flex items-center justify-between gap-3">
                  <button type="button" disabled={sending} onClick={back} className="inline-flex min-h-11 items-center font-medium underline">รายการทั้งหมด</button>
                  {!picked && open && shown.includes(open) && <span className="tabular text-ink-soft">{shown.indexOf(open) + 1} จาก {countText(q.count(tab)) ?? shown.length}</span>}
                </div>
              )}
              <div key={picked ? 'picked' : open ? idOf(open) : 'none'} className={`${PANE} lg:max-h-[max(20rem,var(--room,calc(100dvh-8rem)))] lg:scroll-pb-24 lg:overflow-y-auto`}>
                {picked ? <RequestBatch chosen={chosen} reason={reasons.batch ?? ''} onReason={(v) => setReasons((all) => ({ ...all, batch: v }))} ensure={ensure} onBusy={(b) => flushSync(() => setSending(b))} onEnd={endBatch} onClose={closeBatch} />
                  : open ? <RequestDetail req={open} own={isOwn(open)} reason={reasons[idOf(open)] ?? ''} onReason={(v) => setReasons((all) => ({ ...all, [idOf(open)]: v }))} sending={sending} onSend={(approve) => send(open, approve)} />
                    : !wanted ? null : q.missing.length > 0 ? (
                      <div className="flex flex-col gap-2 p-6">
                        {notLoaded && <p className="font-medium">{notLoaded}</p>}
                        <LoadError code={q.forbidden ? 'forbidden' : 'network_error'} onRetry={retryOpen} />
                      </div>
                    ) : (
                      <div role="status" className="flex flex-col items-start gap-3 p-6">
                        <p id="request-name" tabIndex={-1} className="font-display text-xl">ไม่พบคำขอนี้ในรายการที่รอ</p>
                        <p className="text-ink-soft">อาจมีเจ้าหน้าที่ตอบไปแล้ว หรือลิงก์ไม่ครบ</p>
                        {first && <Button variant="secondary" onClick={() => show(first)}>เปิดรายการแรก</Button>}
                      </div>
                    )}
              </div>
            </div>
          )}
        </div>
      )}
      {(sending || unrecorded.length > 0) && <LeaveGuard canLeave why={sending ? 'reviewing' : 'unrecorded'} />}
      {dialog}
    </section>
  )
}

function RowBody({ req, note }: { req: Req; note?: string }) {
  const about = req.kind === 'doc' ? req.doc.owner_name : req.kind === 'inst' ? siteOf(req.inst.website)?.host ?? req.inst.website ?? 'ไม่มีเว็บไซต์' : USER_ROLE_LABEL[req.user.role]
  return (
    <>
      <RequestThumb req={req} />
      <span className="min-w-0 flex-1 leading-relaxed">
        <span className="block wrap-anywhere font-medium">{nameOf(req)}</span>
        <span className="block wrap-anywhere">{KIND_LABEL[req.kind]} · {about}</span>
        <span className="block">{note ?? waited(req)}</span>
      </span>
    </>
  )
}

function PickRow({ req, own, checked, disabled, onToggle }: { req: Req; own: boolean; checked: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <label className={`flex items-center gap-3 p-4 has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-focus ${own ? '' : 'cursor-pointer hover:bg-surface'} ${checked ? 'bg-picked hover:bg-picked' : ''}`}>
      <input type="checkbox" checked={checked} disabled={own || disabled} onChange={onToggle} className="size-6 shrink-0 accent-primary outline-none" />
      <RowBody req={req} note={own ? 'คุณอัปโหลดเอง ต้องให้เจ้าหน้าที่คนอื่นตรวจ' : undefined} />
    </label>
  )
}
