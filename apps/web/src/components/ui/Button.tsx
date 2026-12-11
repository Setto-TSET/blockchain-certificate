import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'brand'
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }

/** Positivus buttons: 14px corners, ink border; pressing sinks the button into its block shadow. */
const LOOK: Record<Variant, string> = {
  primary: 'bg-ink text-on-dark enabled:hover:bg-ink-soft',
  secondary: 'border border-ink bg-paper text-ink enabled:hover:bg-surface',
  brand: 'bg-brand text-ink shadow-[0_0_0_1px_var(--ink),0_4px_0_1px_var(--ink)] enabled:hover:-translate-y-px enabled:active:translate-y-1 enabled:active:shadow-[0_0_0_1px_var(--ink)]',
}

export function Button({ variant = 'primary', loading = false, disabled, className = '', children, ...rest }: Props) {
  return (
    <button
      {...rest}
      data-button=""
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-md px-6 text-base font-medium transition-[background-color,transform,box-shadow] duration-150 ease-out enabled:active:translate-y-px disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-ink-soft disabled:bg-surface-sunk disabled:text-ink-soft disabled:shadow-none ${LOOK[variant]} ${className}`}
    >
      {loading ? 'กำลังดำเนินการ…' : children}
    </button>
  )
}
