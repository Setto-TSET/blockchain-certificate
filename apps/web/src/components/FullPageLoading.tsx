import { DelayedBar } from './TopProgress'

export function FullPageLoading() {
  // The top bar is the visible signal (DESIGN_SYSTEM §9.1); the text is for screen readers only.
  return <><DelayedBar busy /><div role="status" className="sr-only">กำลังโหลด…</div></>
}
