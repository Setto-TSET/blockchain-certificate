import type { SelectHTMLAttributes } from 'react'

/** A native select under its label, as tall as a TextField beside it. */
export function SelectField({ label, className = '', ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="font-medium">{label}</span>
      <select {...rest} className={`min-h-12 w-full rounded-md border border-field bg-paper px-4 text-base ${className}`} />
    </label>
  )
}
