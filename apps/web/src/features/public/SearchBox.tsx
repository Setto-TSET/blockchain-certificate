import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { MIN_QUERY, searchPublic } from '../../services/search'

const DEBOUNCE_MS = 300

/** Home-page search (0007 search_public): people who chose "เปิดให้ทุกคน" and approved institutions. */
export function SearchBox() {
  const id = useId()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [text])
  const ready = q.length >= MIN_QUERY
  const hits = useQuery({ queryKey: ['search', q], queryFn: () => searchPublic(q), enabled: ready, staleTime: 30_000 })

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 pb-16">
      <h2 id={`${id}-title`} className="font-display text-2xl md:text-3xl">ค้นหาแฟ้มสะสมผลงานและสถาบัน</h2>
      <label htmlFor={id} className="sr-only">คำค้นหา</label>
      <input
        id={id}
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="พิมพ์ชื่อคนหรือชื่อสถาบัน อย่างน้อย 2 ตัวอักษร"
        className="min-h-11 rounded-md border border-rule bg-surface px-3 text-base"
      />
      <div aria-live="polite">
        {ready && hits.isPending && <p className="text-ink-soft">กำลังค้นหา…</p>}
        {hits.isError && <FormError code="network_error" />}
        {ready && hits.data?.length === 0 && <p className="text-ink-soft">ไม่พบผลลัพธ์ที่ตรงกับ "{q}" แฟ้มที่เจ้าของตั้งเป็นเฉพาะคนที่มีลิงก์จะไม่แสดงในการค้นหา</p>}
        {hits.data && hits.data.length > 0 && (
          <ul className="flex flex-col gap-2">
            {hits.data.map((h) =>
              h.kind === 'person' ? (
                <li key={`p-${h.slug}`}>
                  <Link to={`/p/${h.slug}`} className="flex min-h-11 flex-col rounded-lg bg-surface p-4 shadow-card hover:bg-surface-sunk">
                    <span className="font-semibold">{h.title}</span>
                    <span className="text-ink-soft">แฟ้มสะสมผลงาน{h.subtitle ? ` · ${h.subtitle}` : ''}</span>
                  </Link>
                </li>
              ) : (
                <li key={`i-${h.institution_id}`} className="flex min-h-11 flex-col rounded-lg bg-surface p-4 shadow-card">
                  <span className="font-semibold">{h.title}</span>
                  <span className="text-ink-soft">สถาบันที่อนุมัติแล้ว</span>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </section>
  )
}
