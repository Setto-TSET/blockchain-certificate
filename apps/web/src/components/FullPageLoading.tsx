import { DelayedBar } from './TopProgress'

/** A whole window that is being fetched. The mark it shows is the one in index.html (`#boot`, index.css), which has been there since
 *  before the app started and so does not begin again (D-092). The text is for screen readers only. */
export function FullPageLoading() {
  return <div data-page-loading=""><DelayedBar busy /><p role="status" className="sr-only">กำลังโหลด…</p></div>
}
