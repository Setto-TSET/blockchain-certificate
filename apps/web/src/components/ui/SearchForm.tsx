import { useState, type FormEvent } from 'react'
import { Button } from './Button'

/** Search box used by the book's institution pages (figs 15, 20, 22). */
export function SearchForm({ label, placeholder, onSearch, initial = '' }: { label: string; placeholder: string; onSearch: (q: string) => void; initial?: string }) {
  const [text, setText] = useState(initial)
  // Follows `initial` without a remount, which would drop keyboard focus.
  const [was, setWas] = useState(initial)
  if (initial !== was) { setWas(initial); setText(initial) }
  const submit = (e: FormEvent) => { e.preventDefault(); onSearch(text.trim()) }
  return (
    <form role="search" onSubmit={submit} className="flex w-full max-w-xl gap-2">
      <label htmlFor="page-q" className="sr-only">{label}</label>
      <input id="page-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder}
        className="min-h-12 min-w-0 flex-1 rounded-md border border-field bg-paper px-4 text-base" />
      <Button type="submit">ค้นหา</Button>
    </form>
  )
}
