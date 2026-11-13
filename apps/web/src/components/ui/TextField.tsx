import { useId, useState, type InputHTMLAttributes } from 'react'
import { msgOf } from '../../lib/messages'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; errorCode?: string | null }

export function TextField({ label, hint, errorCode, id, className = '', type, ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const [reveal, setReveal] = useState(false)
  const isPassword = type === 'password'
  const error = errorCode ? msgOf(errorCode) : null
  const describedBy = error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="font-medium">{label}</label>
      <div className="relative">
        <input
          id={inputId}
          type={isPassword && reveal ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`min-h-11 w-full rounded-md border border-rule bg-surface px-3 text-base ${isPassword ? 'pr-12' : ''} ${className}`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
            aria-pressed={reveal}
            aria-controls={inputId}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-ink-soft transition-colors duration-150 hover:text-ink"
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {reveal && <path d="M3 3l18 18" />}
            </svg>
          </button>
        )}
      </div>
      {hint && !error && <p id={`${inputId}-hint`} className="text-sm text-ink-soft">{hint}</p>}
      {error && <p id={`${inputId}-err`} className="text-sm font-semibold">{error.title}</p>}
    </div>
  )
}
