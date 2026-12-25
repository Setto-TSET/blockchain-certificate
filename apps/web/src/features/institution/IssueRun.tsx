// The run of ออกเกียรติบัตร: sends one certificate at a time and shows every outcome.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import { LeaveDialog, LeaveGuard } from '../../components/LeaveGuard'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { downloadCsvText } from '../../lib/csv'
import { msgOf } from '../../lib/messages'
import { notifyResult } from '../../lib/notify'
import { activityKey } from './albums'
import { resultCsv, toIssueInput, type BatchRow, type RowOutcome, type RowStatus } from './batchCsv'
import { rowsOf, type IssueData } from './issueData'
import { FRESH_MS, issueOne, sendRows } from './sendRows'

const STATUS_LABEL: Record<RowStatus, string> = {
  waiting: 'รอ', running: 'กำลังบันทึก', success: 'สำเร็จ', pending: 'กำลังบันทึกลงบล็อกเชน', failed: 'ไม่สำเร็จ', unknown: 'ยังไม่ทราบผล',
}

function StatusIcon({ s }: { s: RowStatus }) {
  if (s === 'success') return <CheckIcon size={20} className="text-seal" />
  if (s === 'failed') return <CrossIcon size={20} className="text-void" />
  if (s === 'pending' || s === 'unknown') return <ClockIcon size={20} className="text-amber" />
  return <ClockIcon size={20} className={s === 'running' ? 'text-ink motion-safe:animate-pulse' : 'text-muted'} />
}

type Phase = 'running' | 'paused' | 'done'

export function IssueRun({ instId, data, ensure, onAgain }: { instId: string; data: IssueData; ensure: () => Promise<boolean>; onAgain: () => void }) {
  const [rows] = useState(() => rowsOf(data)) // fixed for the whole run: the ids are the idempotency keys
  const qc = useQueryClient()
  const [out, setOut] = useState<Record<string, RowOutcome>>(() => Object.fromEntries(rows.map((r) => [r.id, { status: 'waiting' as const }])))
  const outRef = useRef(out)
  const [phase, setPhase] = useState<Phase>('running')
  const [pauseCode, setPauseCode] = useState<string | null>(null)
  const [stopping, setStopping] = useState(false)
  const [countdown, setCountdown] = useState(0)
  /** ออกชุดใหม่ pressed while outcomes are unknown: ask first. `dropped` takes the guard away before the run is thrown away. */
  const [asking, setAsking] = useState(false)
  const [dropped, setDropped] = useState(false)
  const stopRef = useRef(false)
  const started = useRef(false)
  const ensureRef = useRef(ensure)
  const fresh = useRef({ until: 0 })
  /** Rows whose certificate may exist, with what made them so. Waiting for another try does not make that known. */
  const unsure = useRef(new Map<string, RowOutcome>())
  /** The page was left: report by toast, and do not wait for an identity check whose dialog is gone. */
  const left = useRef(false)
  const abandon = useRef(() => {})
  useEffect(() => { ensureRef.current = ensure }, [ensure])

  const set = (id: string, next: RowOutcome) => {
    if (next.status === 'unknown') unsure.current.set(id, next)
    else if (next.status !== 'waiting' && next.status !== 'running') unsure.current.delete(id)
    const o = (next.status === 'waiting' && unsure.current.get(id)) || next
    outRef.current = { ...outRef.current, [id]: o }
    setOut(outRef.current)
  }
  const reportLeft = () => {
    const all = Object.values(outRef.current)
    const n = (...s: RowStatus[]) => all.filter((o) => s.includes(o.status)).length.toLocaleString('th-TH')
    const failures = all.some((o) => o.status === 'failed') ? ` · ไม่สำเร็จ ${n('failed')} ใบ` : ''
    notifyResult({ ok: false, code: 'issue_left' }, '', `ออกแล้ว ${n('success', 'pending')} ใบ · ยังไม่ทราบผล ${n('unknown')} ใบ · ยังไม่ได้ส่ง ${n('waiting')} ใบ${failures}`)
  }

  const run = async (queue: BatchRow[]) => {
    stopRef.current = false
    setStopping(false)
    setPauseCode(null)
    setPhase('running')
    const tpl = data.design === 'file' ? null : data.tpl
    const custom = data.design === 'custom' ? data.custom : null
    const file = data.design === 'file' ? data.file ?? undefined : undefined
    const end = await sendRows(queue, (r) => issueOne(toIssueInput(r, instId, tpl, custom), file), {
      // A throw here would leave the run "sending" for ever: treat it as not confirmed.
      ensure: () => new Promise<boolean>((resolve) => {
        abandon.current = () => resolve(false)
        ensureRef.current().then(resolve, () => resolve(false))
      }),
      stopped: () => stopRef.current, onRow: set, onWait: setCountdown, fresh: fresh.current,
    })
    setStopping(false)
    setCountdown(0)
    // Also after a pause: some certificates may exist already.
    void qc.invalidateQueries({ queryKey: ['issued', instId] })
    void qc.invalidateQueries({ queryKey: ['inst-dashboard', instId] })
    // With nothing left over, leaving lost nothing: fall through to the normal end message.
    if (left.current && Object.values(outRef.current).some((o) => o.status === 'waiting' || o.status === 'unknown' || o.status === 'failed')) return reportLeft()
    if (end.kind === 'paused') {
      setPauseCode(end.code)
      return setPhase('paused')
    }
    setPhase('done')
    const all = Object.values(outRef.current)
    const ok = all.filter((o) => o.status === 'success' || o.status === 'pending').length
    const problem = all.some((o) => o.status === 'unknown') ? 'issue_unknown' : all.some((o) => o.status === 'failed') ? 'batch_issue_partial' : null
    notifyResult(problem ? { ok: false, code: problem } : { ok: true, data: null }, `ออกเกียรติบัตรแล้ว ${ok.toLocaleString('th-TH')} ใบ`)
  }

  const start = useEffectEvent(() => {
    stopRef.current = false
    if (started.current) return // StrictMode re-runs effects: start the run only once
    started.current = true
    fresh.current.until = Date.now() + FRESH_MS // the review step has just confirmed
    void run(rows)
  })
  useEffect(() => {
    left.current = false
    start()
    // Leaving the page in-app: finish the row in flight, send nothing more.
    return () => {
      left.current = true
      stopRef.current = true
      abandon.current()
    }
  }, [])

  // The wizard, and later the pressed button, are gone: hand the focus to the heading.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [phase])

  const busy = phase === 'running'
  const list = rows.map((r) => ({ r, o: out[r.id] ?? { status: 'waiting' as const } }))
  const count = (s: RowStatus) => list.filter((x) => x.o.status === s).length
  const finished = list.filter((x) => x.o.status === 'success' || x.o.status === 'pending' || x.o.status === 'failed' || x.o.status === 'unknown').length
  const unknown = count('unknown')
  // Not done for sure. Sending these again is safe: same key, so no second certificate.
  const again = list.filter((x) => x.o.status === 'failed' || x.o.status === 'unknown').map((x) => x.r)
  const resume = list.filter((x) => x.o.status === 'waiting' || x.o.status === 'unknown').map((x) => x.r)
  const pct = rows.length ? Math.round((finished / rows.length) * 100) : 0
  const download = () => downloadCsvText(`ผลการออกเกียรติบัตร-${new Date().toISOString().slice(0, 10)}.csv`, resultCsv(rows, out))

  return (
    <div className="flex flex-col gap-5 rounded-lg bg-paper p-6 shadow-card">
      {/* A paused run, or one with unknown outcomes, still holds the idempotency keys that make a resend safe: leaving loses them. */}
      {!dropped && (busy || (phase === 'paused' && resume.length > 0) || (phase === 'done' && unknown > 0))
        && <LeaveGuard canLeave why={phase === 'paused' ? 'paused' : phase === 'done' ? 'unknown' : 'sending'} />}
      <LeaveDialog open={asking} why="unknown" onStay={() => setAsking(false)}
        onLeave={() => { flushSync(() => { setAsking(false); setDropped(true) }); onAgain() }} />
      <h2 ref={heading} tabIndex={-1} className="text-2xl">ความคืบหน้า</h2>
      <p className="text-ink-soft">อย่าปิดหรือออกจากหน้านี้จนกว่าจะเสร็จ ใบที่ออกแล้วจะไม่ถูกออกซ้ำ</p>
      <div className="flex flex-col gap-2">
        <p aria-live="polite" className="font-medium">
          ดำเนินการแล้ว <span className="tabular">{finished.toLocaleString('th-TH')}/{rows.length.toLocaleString('th-TH')}</span> ใบ
          {phase === 'done' && ' · เสร็จสิ้น'}
        </p>
        <div role="progressbar" aria-label="ความคืบหน้าการออกเกียรติบัตร" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={finished}
          aria-valuetext={`${finished} จาก ${rows.length} ใบ`} className="h-4 overflow-hidden rounded-full border border-field bg-paper">
          <div className="h-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
        </div>
        {busy && countdown > 0 && (
          <p aria-live="polite">ระบบให้ออกเกียรติบัตรได้ไม่เกิน 20 ใบต่อนาที จะทำต่อใน <span className="tabular">{countdown}</span> วินาที</p>
        )}
      </div>

      {phase === 'done' && (
        <div className="flex flex-col gap-1 rounded-md bg-surface p-4">
          <p className="font-display text-xl">สรุปผล</p>
          <p>
            สำเร็จ <strong className="tabular">{count('success').toLocaleString('th-TH')}</strong> ใบ
            {count('pending') > 0 && <> · กำลังบันทึกลงบล็อกเชน <strong className="tabular">{count('pending').toLocaleString('th-TH')}</strong> ใบ</>}
            {' · '}ไม่สำเร็จ <strong className="tabular">{count('failed').toLocaleString('th-TH')}</strong> ใบ
            {unknown > 0 && <> · ยังไม่ทราบผล <strong className="tabular">{unknown.toLocaleString('th-TH')}</strong> ใบ</>}
          </p>
          {count('pending') > 0 && <p className="text-ink-soft">ใบที่กำลังบันทึกลงบล็อกเชน ระบบจะปิดงานให้เอง ตรวจสถานะได้ที่หน้าเกียรติบัตร ไม่ต้องออกซ้ำ</p>}
        </div>
      )}
      {phase === 'paused' && (
        <div className="flex flex-col gap-3">
          {pauseCode ? <FormError code={pauseCode} /> : (
            <p className="font-medium">หยุดแล้ว เหลืออีก {resume.length.toLocaleString('th-TH')} ใบ{unknown > 0 ? `ที่ยังต้องส่ง รวมใบที่ยังไม่ทราบผล ${unknown.toLocaleString('th-TH')} ใบ` : 'ที่ยังไม่ได้ออก'}</p>
          )}
        </div>
      )}

      {!busy && unknown > 0 && (
        <p className="rounded-md bg-surface-sunk px-4 py-3">ใบที่ยังไม่ทราบผลอาจออกแล้ว ลองอีกครั้งบนหน้านี้ได้โดยไม่ออกซ้ำ ถ้าออกจากหน้านี้ไปแล้ว ให้ตรวจที่หน้าเกียรติบัตรก่อนออกใหม่</p>
      )}

      <div className="flex flex-wrap gap-3">
        {busy && (
          <Button variant="secondary" aria-disabled={stopping || undefined} onClick={() => { stopRef.current = true; setStopping(true) }}>
            {stopping ? 'จะหยุดเมื่อใบนี้เสร็จ…' : 'หยุดหลังใบนี้'}
          </Button>
        )}
        {phase === 'paused' && resume.length > 0 && <Button onClick={() => void run(resume)}>ดำเนินการต่อ (เหลือ {resume.length.toLocaleString('th-TH')} ใบ)</Button>}
        {phase === 'done' && again.length > 0 && <Button onClick={() => void run(again)}>ลองอีกครั้งเฉพาะที่{unknown > 0 ? 'ยังไม่' : 'ไม่'}สำเร็จ ({again.length.toLocaleString('th-TH')})</Button>}
        {!busy && <Button variant="secondary" onClick={download}>ดาวน์โหลดไฟล์ผลการออกเกียรติบัตร</Button>}
        {!busy && <Link to={{ pathname: `/institution/${instId}/certificates`, search: `?activity=${encodeURIComponent(activityKey(data.activity.activity_name))}` }} className="inline-flex min-h-12 items-center underline">ดูเกียรติบัตรของกิจกรรมนี้</Link>}
        {phase === 'done' && <Button variant="secondary" onClick={() => (unknown > 0 ? setAsking(true) : onAgain())}>ออกชุดใหม่</Button>}
      </div>

      <ol aria-label="สถานะรายแถว" className="flex flex-col divide-y divide-ink/15 rounded-md border border-rule bg-paper">
        {list.map(({ r, o }) => (
          <li key={r.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="break-words"><span className="tabular text-ink-soft">แถวที่ {r.row}</span> · {r.recipient_name}</p>
              <p className="break-all text-ink-soft">{r.student_email}</p>
            </div>
            <div className="flex flex-col sm:items-end">
              <p className="inline-flex items-center gap-2 font-medium"><StatusIcon s={o.status} />{STATUS_LABEL[o.status]}</p>
              {(o.status === 'failed' || o.status === 'unknown') && o.code && <p className="text-ink-soft sm:text-right">{msgOf(o.code).title}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
