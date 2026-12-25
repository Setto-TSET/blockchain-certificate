import { KeepWords } from '../ui/KeepWords'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../ui/Button'
import { FormError } from '../ui/FormError'
import { useWholeTextarea } from '../../lib/focus'

export type WizardCtx<T> = {
  data: T
  setData: (patch: Partial<T>) => void
  next: () => Promise<void>
  back: () => void
  submitting: boolean
}

export type WizardStep<T> = {
  id: string
  title: string
  description: string
  render: (ctx: WizardCtx<T>) => ReactNode
  /** true = ok; string = message code from lib/messages.ts. May perform the step's side effect (e.g. sign up). */
  validate?: (data: T) => Promise<true | string> | true | string
  nextLabel?: string
  /** Earlier steps cannot be revisited once this step is reached (e.g. the account was already created). */
  lockBack?: boolean
  /** The step renders its own buttons (e.g. the code form). */
  ownControls?: boolean
  /** Result step: no buttons, clears the saved draft. */
  final?: boolean
}

type Draft<T> = { index: number; data: Partial<T> }

/** `bare`: no card chrome, for a wizard that already sits inside a card (no nested cards). */
type Props<T> = { steps: WizardStep<T>[]; initial: T; storageKey?: string; draftOmit?: (keyof T)[]; bare?: boolean }

function readDraft<T>(key?: string): Draft<T> | null {
  if (!key) return null
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Draft<T>) : null
  } catch {
    return null
  }
}

function removeDraft(key?: string) {
  if (!key) return
  try {
    sessionStorage.removeItem(key)
  } catch {
    // storage unavailable (private mode) — nothing to clear
  }
}

export function Wizard<T extends object>({ steps, initial, storageKey, draftOmit = [], bare = false }: Props<T>) {
  const [data, setDataState] = useState<T>(initial)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pendingDraft, setPendingDraft] = useState<Draft<T> | null>(() => readDraft<T>(storageKey))
  const [saved, setSaved] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  useWholeTextarea()
  const step = steps[index]!
  const omitKey = draftOmit.join(',')

  useEffect(() => {
    headingRef.current?.focus()
    // pendingDraft: answering the draft question removes the pressed button, also when the step stays 0.
  }, [index, pendingDraft])

  // A button loses the focus while it is disabled (and a step may open a dialog): give it back when the step refuses.
  useEffect(() => {
    if (!submitting && error && document.activeElement === document.body) bodyRef.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus()
  }, [submitting, error])

  useEffect(() => {
    if (step.final) {
      removeDraft(storageKey)
      return
    }
    if (!storageKey || pendingDraft) return
    const timer = setTimeout(() => {
      const copy: Partial<T> = { ...data }
      for (const key of omitKey.split(',').filter(Boolean)) delete copy[key as keyof T]
      try {
        // Nothing typed yet = no draft worth announcing (or storing).
        if (index === 0 && JSON.stringify(data) === JSON.stringify(initial)) return
        sessionStorage.setItem(storageKey, JSON.stringify({ index, data: copy }))
        setSaved(true)
      } catch {
        // storage unavailable — the wizard still works without drafts
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [data, index, storageKey, pendingDraft, step.final, omitKey, initial])

  const reachable = (i: number) => i >= 0 && i < index && steps.slice(i + 1, index + 1).every((s) => !s.lockBack && !s.final)

  const setData = (patch: Partial<T>) => {
    setDataState((d) => ({ ...d, ...patch }))
    setError(null)
  }

  const next = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const result = step.validate ? await step.validate(data) : true
      if (result !== true) {
        setError(result)
        return
      }
      setIndex((i) => Math.min(i + 1, steps.length - 1))
    } catch {
      setError('network_error')
    } finally {
      setSubmitting(false)
    }
  }

  // No leaving a step while it is being checked: its answer applies to the data as it was.
  const back = () => {
    if (!submitting && reachable(index - 1)) {
      setIndex(index - 1)
      setError(null)
    }
  }

  if (pendingDraft) {
    return (
      <section className="flex flex-col gap-4 rounded-lg bg-paper p-6 shadow-card">
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-xl">มีข้อมูลที่กรอกค้างไว้</h2>
        <p>ต้องการทำต่อจากเดิม หรือเริ่มกรอกใหม่</p>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              setDataState({ ...initial, ...pendingDraft.data })
              setIndex(Math.min(pendingDraft.index, steps.length - 1))
              setPendingDraft(null)
            }}
          >
            ทำต่อจากเดิม
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              removeDraft(storageKey)
              setPendingDraft(null)
            }}
          >
            เริ่มใหม่
          </Button>
        </div>
      </section>
    )
  }

  const ctx: WizardCtx<T> = { data, setData, next, back, submitting }
  const showControls = !step.ownControls && !step.final
  // Keyed by step so each step fades in when it replaces the previous one (index.css .animate-step).
  const body = (
    <div key={step.id} ref={bodyRef} className="animate-step flex flex-col gap-4">
      <h2 ref={headingRef} tabIndex={-1} className="font-display text-2xl"><KeepWords>{step.title}</KeepWords></h2>
      <p className="text-ink-soft"><KeepWords>{step.description}</KeepWords></p>
      {step.render(ctx)}
      <FormError code={error} />
      {showControls && (
        <div data-sticky-actions className={`sticky bottom-[var(--bar-h,0px)] flex flex-wrap gap-3 py-3 ${bare ? 'z-10 border-t border-ink/15 bg-paper [&>*]:flex-1' : 'bg-paper md:static'}`}>
          {reachable(index - 1) && <Button type="button" variant="secondary" className="whitespace-nowrap" onClick={back}>ย้อนกลับ</Button>}
          <Button type="submit" loading={submitting}>{step.nextLabel ?? 'ถัดไป'}</Button>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="ขั้นตอน" className="flex flex-col gap-3">
        {/* Positivus step chips: done = ink, current = lime, ahead = outline. Reachable chips are buttons.
            In the sign-up popup (bare) they are small dots instead (D-064), the current one longer. */}
        <ol className={`flex items-center ${bare ? '' : 'gap-1.5'}`}>
          {steps.map((s, i) => {
            const label = `ขั้นที่ ${i + 1}: ${s.title}`
            if (bare) {
              const dot = `block h-2.5 rounded-full border border-field transition-[width,background-color] duration-200 ease-out ${i === index ? 'w-8 bg-ink' : i < index ? 'w-2.5 bg-ink' : 'w-2.5 bg-paper'}`
              return (
                <li key={s.id}>
                  {reachable(i) ? (
                    <button type="button" className="grid min-h-11 min-w-11 place-items-center" onClick={() => { if (!submitting) setIndex(i) }} aria-label={label}>
                      <span aria-hidden="true" className={dot} />
                    </button>
                  ) : (
                    <span className="grid min-h-11 min-w-11 place-items-center" aria-current={i === index ? 'step' : undefined} aria-label={label}>
                      <span aria-hidden="true" className={dot} />
                    </span>
                  )}
                </li>
              )
            }
            const look = i === index ? 'bg-brand text-ink' : i < index ? 'bg-primary text-on-primary' : 'bg-paper text-ink-soft'
            const chip = `inline-flex size-9 shrink-0 items-center sm:size-10 justify-center rounded-full border border-field font-medium tabular ${look}`
            return (
              <li key={s.id} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true" className={`h-px w-3 sm:w-5 ${i <= index ? 'bg-ink' : 'bg-muted'}`} />}
                {reachable(i) ? (
                  <button type="button" className={`${chip} transition-colors duration-150 hover:bg-brand hover:text-ink`} onClick={() => { if (!submitting) setIndex(i) }} aria-label={label}>{i + 1}</button>
                ) : (
                  <span className={chip} aria-current={i === index ? 'step' : undefined} aria-label={label}>{i + 1}</span>
                )}
              </li>
            )
          })}
        </ol>
        <p className="flex flex-wrap gap-x-3 text-ink-soft">
          <span>ขั้นที่ {index + 1}/{steps.length}: {step.title}</span>
          {storageKey && saved && !step.final && <span aria-live="polite">· บันทึกร่างแล้ว</span>}
        </p>
      </nav>
      {showControls ? (
        <form
          className={bare ? 'flex flex-col gap-4' : 'flex flex-col gap-4 rounded-lg bg-paper p-6 shadow-card'}
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void next()
          }}
        >
          {body}
        </form>
      ) : (
        <div className={bare ? 'flex flex-col gap-4' : 'flex flex-col gap-4 rounded-lg bg-paper p-6 shadow-card'}>{body}</div>
      )}
    </div>
  )
}
