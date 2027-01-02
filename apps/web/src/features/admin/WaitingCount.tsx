import { countText, useRequests } from './requests'

/** How many requests wait, beside คำขอยืนยันสถานะ in the menu. Nothing when there are none, or the number is not known. */
export default function WaitingCount() {
  const text = countText(useRequests().count('all'))
  if (text === null || text === '0') return null
  return <span className="relative ml-auto"><span className="rounded-sm border border-deep bg-mint px-2 leading-relaxed text-deep tabular">{text}</span><span className="sr-only"> รายการรอตรวจ</span></span>
}
