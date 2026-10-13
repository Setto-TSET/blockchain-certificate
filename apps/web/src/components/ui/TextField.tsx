import { useId, type InputHTMLAttributes } from 'react'
import { msgOf } from '../../lib/messages'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; errorCode?: string | null }

export function TextField({ label, hint, errorCode, id, className = '', ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const error = errorCode ? msgOf(errorCode) : null
  const describedBy = error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="font-medium">{label}</label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`min-h-11 rounded-md border border-rule bg-surface px-3 text-base ${className}`}
        {...rest}
      />
      {hint && !error && <p id={`${inputId}-hint`} className="text-sm text-ink-soft">{hint}</p>}
      {error && <p id={`${inputId}-err`} className="text-sm font-semibold">{error.title}</p>}
    </div>
  )
}
