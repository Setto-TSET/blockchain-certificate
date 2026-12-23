/** Date presets for logs and audit pages (PROJECT_PLAN §12.14). Returns an ISO lower bound or undefined for "all". */
export type Range = 'today' | '7d' | '30d' | 'all'
export const RANGE_LABEL: Record<Range, string> = { today: 'วันนี้', '7d': '7 วัน', '30d': '30 วัน', all: 'ทั้งหมด' }

export function rangeSince(r: Range, now = new Date()): string | undefined {
  if (r === 'all') return undefined
  if (r === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
  return new Date(now.getTime() - (r === '7d' ? 7 : 30) * 86_400_000).toISOString()
}

export function RangeFilter({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div role="group" aria-label="ช่วงเวลา" className="inline-flex flex-wrap gap-1 self-start rounded-md border border-field bg-paper p-1">
      {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={value === r}
          onClick={() => onChange(r)}
          className="min-h-11 rounded-[calc(var(--r-md)-4px)] px-3 font-medium sm:px-4 transition-colors duration-150 hover:bg-surface aria-pressed:bg-primary aria-pressed:text-on-primary"
        >
          {RANGE_LABEL[r]}
        </button>
      ))}
    </div>
  )
}
