import { msgOf } from '../../lib/messages'

export function FormError({ code }: { code: string | null | undefined }) {
  if (!code) return null
  const m = msgOf(code)
  return (
    <div role="alert" className="rounded-md border-l-4 border-ink bg-surface-sunk p-3">
      <p className="font-semibold">{m.title}</p>
      <p>{m.detail}</p>
      {m.action && <p className="text-ink-soft">{m.action}</p>}
    </div>
  )
}
