import { msgOf } from './messages'
import type { Result } from '../features/auth/session'

// §8.1 toast level: success disappears after 4 s; failure stays until closed. Modal-level results use <ResultDialog />.
export type Toast = { id: number; kind: 'success' | 'error'; title: string; detail?: string; action?: string }
/** `top`: the last one to subscribe, so the one in the dialog opened last. */
type Listener = (toasts: Toast[], top: boolean) => void

let toasts: Toast[] = []
let seq = 0
const listeners = new Set<Listener>()
const emit = () => [...listeners].forEach((l, i, all) => l(toasts, i === all.length - 1))

export function subscribeToasts(l: Listener): () => void {
  listeners.add(l)
  emit()
  return () => { listeners.delete(l); emit() }
}
export const lastToastId = () => seq

export function dismissToast(id: number): void {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

function push(t: Omit<Toast, 'id'>): void {
  const id = ++seq
  toasts = [...toasts, { ...t, id }]
  emit()
  if (t.kind === 'success') setTimeout(() => dismissToast(id), t.detail ? 6000 : 4000)
}

/** The one way to report a mutation result (CLAUDE.md, PROJECT_PLAN §8.1). Error text always comes from messages.ts. */
/** A success toast with a second line (e.g. "อัปโหลดเสร็จสิ้น" + what happens next). */
export function notifySuccess(title: string, detail?: string): void {
  push({ kind: 'success', title, detail })
}

/** `failureDetail` replaces the catalogue's second line, for numbers only the caller knows. */
export function notifyResult<T>(result: Result<T>, success: string, failureDetail?: string): Result<T> {
  if (result.ok) push({ kind: 'success', title: success })
  else {
    const m = msgOf(result.code)
    push({ kind: 'error', title: m.title, detail: failureDetail ?? m.detail, action: m.action })
  }
  return result
}
