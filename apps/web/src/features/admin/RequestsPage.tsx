import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useSearchParams, type NavigateOptions } from 'react-router-dom'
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
import { useWide } from '../../lib/useWide'
import { anchorFile } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { answer, answerAll, countText, idOf, inOrder, KIND_LABEL, nameOf, siteOf, TABS, useRequests, waited, type BatchEnd, type Req, type Tab } from './requests'
import { RequestBatch } from './RequestBatch'
import { RequestDetail } from './RequestDetail'
import { RequestThumb } from './RequestThumb'

const ROWS = 50
const PANE = 'min-w-0 rounded-lg bg-paper shadow-card'
const NO_REASON = { text: '', ids: [] as string[] }
/** Answers that say the request no longer waits: somebody else answered it, or its owner deleted it. */
const GONE = new Set(['already_reviewed', 'not_found'])

/** The message of the code alone knows neither which document it is about nor that it passed. */
const tellUnrecorded = (list: BatchEnd['unrecorded']) =>
  notifyResult({ ok: false, code: list[0].code }, '', `${list.map((u) => `“${nameOf(u.req)}”`).join(', ')} ผ่านการตรวจสอบแล้ว แต่บันทึกลงบล็อกเชนไม่สำเร็จ`)

/** What came of several answers, when the panel with the summary is not on the screen. `rest`: some stay ticked, to be tried again. */
const tellBatch = (approve: boolean, { done, failed, waiting, unrecorded }: BatchEnd, rest: boolean) => {
  const text = `${approve ? 'ยืนยัน' : 'ปฏิเสธ'}แล้ว ${done} รายการ${failed.length > 0 ? ` ไม่สำเร็จ ${failed.length} รายการ` : ''}${waiting.length > 0 ? ` ยังไม่ได้ทำ ${waiting.length} รายการ` : ''}`
  notifyResult(failed.length + waiting.length === 0 ? { ok: true, data: null } : { ok: false, code: rest ? 'batch_partial' : failed[0].code }, text, text)
  if (unrecorded.length > 0) tellUnrecorded(unrecorded)
}

/** /admin/requests — book figs 45–48: what waits for staff on the left, longest first, and the open request on the right (its own screen on a phone). */
export function RequestsPage() {
  const [params, setParams] = useSearchParams()
  const wanted = params.get('id')
  /** The request that was answered from here last. While its answer is on its way it stays in the list; after a failure only as long as it is open. */
  const [sent, setSent] = useState<{ req: Req; busy: boolean } | null>(null)
  /** Several answers on their way, and what came of them. The page has both, because the panel that shows them can go away in between. */
  const [run, setRun] = useState<{ list: Req[]; n: number } | null>(null)
  const [end, setEnd] = useState<{ approve: boolean; end: BatchEnd } | null>(null)
  const sending = run !== null || sent?.busy === true
  const q = useRequests(sent && (sent.busy || idOf(sent.req) === wanted) ? sent.req : undefined)
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const wide = useWide()
  const navigate = useNavigate()
  const location = useLocation()
  const [rows, setRows] = useState(ROWS)
  /** Typed reasons stay with their request until it is answered. */
  const [reasons, setReasons] = useState<Record<string, string>>({})
  /** The one reason for the ticked requests, and which were ticked when it was typed. With none of them ticked any more it is not shown. */
  const [forAll, setForAll] = useState(NO_REASON)
  const [unrecorded, setUnrecorded] = useState<Req[]>([])
  const [recording, setRecording] = useState<string | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)

  const tab = TABS.find((t) => t === params.get('tab')) ?? 'all'
  const shown = q.reqs.filter((r) => tab === 'all' || r.kind === tab)
  const open = q.loading ? null : q.reqs.find((r) => idOf(r) === wanted) ?? null
  const isOwn = (r: Req) => r.kind === 'doc' && r.doc.owner_id === profile?.id
  const chosen = run?.list ?? q.reqs.filter((r) => picked?.has(idOf(r)))
  const doing = run ? `กำลังดำเนินการ ${run.n}/${run.list.length}` : undefined
  const reasonForAll = chosen.some((r) => forAll.ids.includes(idOf(r))) ? forAll.text : ''
  const empty = shown.length === 0 && !picked && !open
  /** Read to the end. The API gives at most 100 documents: all answered, more may wait, and it is not known until the list is read again. */
  const nothing = empty && q.missing.length === 0 && q.count(tab) !== null
  /** On a phone: the list is out of view, because one request (or the ticked ones) has the screen. */
  const over = !wide && !empty && (picked ? params.get('view') === 'picked' : wanted !== null)

  type Where = { id?: string | null; tab?: Tab; view?: 'picked' | null }
  const go = (to: Where, how: NavigateOptions = {}) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(to)) if (v && v !== 'all') next.set(k, v); else next.delete(k)
    return next
  }, { replace: true, state: location.state, ...how })

  // An answer can take a minute, and the page changes in that time: what comes after it goes by the page as it is then. Null once the page is left.
  const page = { open, shown, wanted, address: location.pathname + location.search, panel: wide || over, go, ensure }
  const now = useRef<typeof page | null>(null)
  useLayoutEffect(() => { now.current = page; return () => { now.current = null } })

  // The first request opens by itself where there is room beside the list. Its id goes in the address, so a list that is read again does not change it.
  // It leaves the address with the last request, or what arrives next would not open.
  const first = shown[0]
  useEffect(() => {
    if (q.loading || picked || sending) return
    if (nothing && wanted) go({ id: null })
    else if (wide && first && !wanted) go({ id: idOf(first) })
  })

  // Where the focus goes after the page has changed: the opened request or the summary, or on a phone back to its row.
  const toDetail = useRef(false)
  const list = useRef({ top: 0, row: '' })
  const pane = useRef<HTMLDivElement>(null)
  const wasOver = useRef(false)
  useLayoutEffect(() => {
    const name = document.getElementById('request-name')
    // A request can also take the screen by itself, when the ticking ends in a window that got narrow. What had the focus is then out of view.
    const outOfView = over && !wasOver.current && document.activeElement?.closest('.hidden')
    if (name && (toDetail.current || outOfView)) {
      toDetail.current = false
      name.focus({ preventScroll: true })
      if (!wide) pane.current?.scrollIntoView?.({ block: 'start' })
    }
    if (wasOver.current && !over) {
      window.scrollTo?.(0, list.current.top)
      document.getElementById(`row-${list.current.row}`)?.focus({ preventScroll: true })
      focusHeading() // the row is gone, or cannot be pressed while an answer is on its way
    }
    wasOver.current = over
  }, [over, open, end, wide])

  const show = (r: Req) => {
    if (!wide) list.current = { top: window.scrollY, row: idOf(r) }
    if (r === open) return document.getElementById('request-name')?.focus()
    toDetail.current = true
    go({ id: idOf(r) }, wide ? {} : { replace: false, state: { list: true } })
  }
  const showPicked = () => {
    list.current = { top: window.scrollY, row: '' }
    toDetail.current = true
    setEnd(null)
    go({ view: 'picked' }, { replace: false, state: { list: true } })
  }
  const back = () => ((location.state as { list?: boolean } | null)?.list ? navigate(-1) : go({ id: null, view: null }))
  const turnTo = (next: Tab) => { setRows(ROWS); go({ tab: next, id: null }) }

  const send = async (r: Req, approve: boolean): Promise<string | null> => {
    const id = idOf(r)
    const what = `${approve ? 'ยืนยัน' : 'ปฏิเสธ'} “${nameOf(r)}”`
    const isOpen = () => now.current?.open != null && idOf(now.current.open) === id
    const sure = r.kind === 'doc' || await ensure()
    if (!isOpen()) return null // closed while the code was asked for
    if (!sure) return 'reauth_required'
    const at = shown.findIndex((x) => idOf(x) === id)
    setSent({ req: r, busy: true })
    const res = await answer(r, approve, (reasons[id] ?? '').trim())
    const answered = res.ok || GONE.has(res.code)
    if (answered) await q.settle([id]) // also when the page was left: it can be opened again before the list is old
    const still = isOpen()
    // The guard has to be gone before the address changes.
    flushSync(() => setSent(answered ? null : { req: r, busy: false }))
    if (!answered && still) return res.code // shown in the question
    if (!res.ok) notifyResult(res, '', still && res.code === 'already_reviewed' ? undefined : `${what} ไม่สำเร็จ`)
    else if (res.data.unrecorded) {
      setUnrecorded((u) => [...u, r])
      tellUnrecorded([{ req: r, code: res.data.unrecorded }])
    } else notifyResult(res, `${what} แล้ว${approve && r.kind === 'doc' ? ' และบันทึกลงบล็อกเชนแล้ว' : ''}`)
    if (answered) setReasons((all) => { const others = { ...all }; delete others[id]; return others })
    if (!still || !now.current) return null
    const next = now.current.shown[at] ?? now.current.shown[0]
    toDetail.current = next !== undefined
    if (next) list.current.row = idOf(next)
    // At once: until the address has changed, the answered request is the one that is asked for.
    now.current.go({ id: next ? idOf(next) : null }, { flushSync: true })
    if (!next) focusHeading()
    return null
  }

  const sendAll = async (approve: boolean): Promise<string | null> => {
    // The guard lets the address change only for a person who chose to leave. A panel that goes away by itself (a narrower window) stops nothing.
    const left = () => now.current?.address !== page.address
    const order = inOrder(chosen)
    const sure = await ensure()
    if (left()) return null
    if (!sure) return 'reauth_required'
    const got = await answerAll(order, approve, reasonForAll.trim(), {
      ensure: async () => (left() ? false : await now.current?.ensure() ?? false),
      stopped: left,
      onStep: (n) => setRun({ list: order, n }),
    })
    const still = new Set([...got.waiting, ...got.failed.filter((f) => !GONE.has(f.code)).map((f) => f.req)].map(idOf))
    const answered = order.map(idOf).filter((id) => !still.has(id))
    await q.settle(answered)
    const panel = now.current?.panel === true
    toDetail.current = panel
    if (now.current && !panel) focusHeading()
    flushSync(() => {
      setRun(null)
      setSent((s) => (s && answered.includes(idOf(s.req)) ? null : s))
      setEnd(panel ? { approve, end: got } : null)
      setPicked(panel || still.size > 0 ? still : null) // without a summary nobody closes it
      if (still.size === 0) setForAll(NO_REASON)
      setUnrecorded((u) => [...u, ...got.unrecorded.map((x) => x.req)])
    })
    if (!panel) tellBatch(approve, got, still.size > 0)
    if (now.current?.wanted && answered.includes(now.current.wanted)) now.current.go({ id: null }, { flushSync: true })
    return null
  }
  const closeBatch = () => {
    setEnd(null)
    if (chosen.length === 0) setPicked(null)
    if (over) back()
    else focusHeading(document.activeElement)
  }

  const record = async (r: Req, button: HTMLElement) => {
    setRecording(idOf(r))
    const res = await anchorFile(idOf(r)).catch(() => ({ ok: false as const, code: 'network_error' }))
    notifyResult(res, `บันทึก “${nameOf(r)}” ลงบล็อกเชนแล้ว`)
    if (!now.current) return
    setRecording(null)
    // These two say there is nothing left to record.
    if (res.ok || res.code === 'not_found' || res.code === 'not_verified') { setUnrecorded((all) => all.filter((x) => x !== r)); focusHeading(button) }
  }

  const hide = over ? 'hidden' : ''
  return (
    <section className="flex flex-col gap-5">
      <div className={`flex flex-col gap-5 ${hide}`}>
        <PageHeader title="คำขอยืนยันสถานะ" actions={(picked || q.reqs.length > 0) && (
          <Button variant="secondary" disabled={sending} onClick={() => { setPicked(picked ? null : new Set()); setEnd(null); setForAll(NO_REASON) }}>{picked ? 'ยกเลิกการเลือก' : 'เลือกหลายรายการ'}</Button>
        )} />
        <FilterChips label="ประเภทคำขอ" value={tab} onChange={turnTo} disabled={sending} chips={TABS.map((t) => ({ id: t, label: t === 'all' ? 'ทั้งหมด' : KIND_LABEL[t], count: countText(q.count(t)) }))} />
        {q.missing.length > 0 && (
          <div className="flex flex-col gap-2">
            {!q.forbidden && <p className="font-medium">โหลดคำขอประเภท{q.missing.map((k) => KIND_LABEL[k]).join('และ')}ไม่ได้ {q.reqs.length > 0 && 'รายการด้านล่างจึงยังไม่ครบ'}</p>}
            <LoadError code={q.forbidden ? 'forbidden' : 'network_error'} onRetry={q.retry} />
          </div>
        )}
        {unrecorded.length > 0 && (
          <section aria-labelledby="unrecorded" className="rounded-lg border-2 border-amber bg-paper p-4">
            <h2 id="unrecorded" className="text-lg">บันทึกลงบล็อกเชนไม่สำเร็จ</h2>
            <p className="text-ink-soft">เอกสารผ่านการตรวจสอบแล้ว ลองบันทึกอีกครั้งก่อนออกจากหน้านี้</p>
            <ul>
              {unrecorded.map((u) => (
                <li key={idOf(u)} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
                  <span className="min-w-0 wrap-anywhere font-medium">{nameOf(u)}</span>
                  <Button variant="secondary" loading={recording === idOf(u)} disabled={sending || recording !== null} onClick={(e) => void record(u, e.currentTarget)} aria-label={`ลองอีกครั้ง ${nameOf(u)}`}>ลองอีกครั้ง</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {q.loading ? <SkeletonRows /> : empty ? (
        nothing ? <EmptyState title={tab === 'all' ? 'ไม่มีคำขอที่รอการยืนยัน' : `ไม่มีคำขอประเภท${KIND_LABEL[tab]}ที่รอการยืนยัน`} /> : q.missing.length === 0 && <SkeletonRows />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
          <div className={`flex min-w-0 flex-col gap-4 ${hide}`}>
            <ul aria-label="คำขอที่รอตรวจ" className={`stagger ${PANE} overflow-hidden`}>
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
                <p aria-live="polite" className="w-full">{doing ?? `เลือกแล้ว ${chosen.length} รายการ`}</p>
                <Button className="w-full" disabled={sending || chosen.length === 0} onClick={showPicked}>ตรวจรายการที่เลือก</Button>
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
              <div key={picked ? 'picked' : open ? idOf(open) : 'none'} className={`${PANE} lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto`}>
                {picked ? <RequestBatch chosen={chosen} doing={doing} end={end} reason={reasonForAll} onReason={(text) => setForAll({ text, ids: chosen.map(idOf) })} onSend={sendAll} onClose={closeBatch} />
                  : open ? <RequestDetail req={open} own={isOwn(open)} reason={reasons[idOf(open)] ?? ''} onReason={(v) => setReasons((all) => ({ ...all, [idOf(open)]: v }))} sending={sending} onSend={(approve) => send(open, approve)} />
                    : (
                      <div role="status" className="flex flex-col items-start gap-3 p-6">
                        <p className="font-display text-xl">ไม่พบคำขอนี้ในรายการที่รอ</p>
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
