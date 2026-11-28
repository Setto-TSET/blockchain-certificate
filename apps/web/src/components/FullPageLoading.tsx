import { DelayedBar } from './TopProgress'

export function FullPageLoading() {
  return <><DelayedBar busy /><div role="status" className="p-8 text-ink-soft">กำลังโหลด…</div></>
}
