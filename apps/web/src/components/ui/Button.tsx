import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary'; loading?: boolean }

export function Button({ variant = 'primary', loading = false, disabled, className = '', children, ...rest }: Props) {
  const look = variant === 'primary' ? 'bg-ink text-surface enabled:hover:bg-ink-soft' : 'border border-rule bg-surface text-ink enabled:hover:border-ink-soft'
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-base font-medium transition-[background-color,border-color,transform] duration-150 enabled:active:scale-[.98] disabled:opacity-60 ${look} ${className}`}
    >
      {loading ? 'กำลังดำเนินการ…' : children}
    </button>
  )
}
