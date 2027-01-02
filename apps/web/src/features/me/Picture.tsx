import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { CertGlyph, PageGlyph } from '../../components/CertThumb'
import { Img } from '../../components/ui/Img'
import { coverOf } from '../../lib/cover'
import { firstPage } from '../../lib/firstPage'
import type { Result } from '../auth/session'
import { docKey, docMime, docTitle, docUrl, type Doc } from './docs'

/** True once the box has come within 300px of the screen. */
function useNear(box: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near || !box.current) return
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) setNear(true) }, { rootMargin: '300px' })
    io.observe(box.current)
    return () => io.disconnect()
  }, [near, box])
  return near
}

/** The document itself: an image as it is, a PDF as its first page. Loaded only near the screen, because each file is up to 4 MB.
 *  Until then, and when it cannot be shown, a drawing on the document's own colour, or `failed` where a person has to know.
 *  `linkLife`: how long the link of `source` lasts. */
export function Picture({ id, title, mime, source, className = '', failed, linkLife = 50 * 60_000, certificate = false }: {
  id: string; title: string; mime: string | null; source: () => Promise<Result<string | Blob>>; className?: string; failed?: ReactNode; linkLife?: number; certificate?: boolean
}) {
  const box = useRef<HTMLSpanElement>(null)
  const near = useNear(box)
  const pdf = mime === 'application/pdf'
  const q = useQuery({
    queryKey: ['doc-picture', id],
    queryFn: async ({ signal }) => {
      const from = await source()
      if (!from.ok) throw new Error(from.code)
      const src = pdf ? await firstPage(from.data, signal) : from.data
      if (typeof src !== 'string') throw new Error('file_unavailable')
      return src
    },
    enabled: near && (pdf || Boolean(mime?.startsWith('image/'))),
    retry: false, gcTime: Infinity, meta: { quiet: true },
    staleTime: pdf ? Infinity : linkLife, // an image is shown from its own link
  })
  const [broken, setBroken] = useState<string>()
  return (
    <span ref={box} className={`grid aspect-[4/3] w-full place-items-center overflow-hidden ${className}`} style={{ background: `var(--album-${coverOf(title)})` }}>
      {q.data && q.data !== broken
        ? <Img src={q.data} alt="" onError={() => setBroken(q.data)} className="size-full bg-surface-sunk object-contain" />
        : (q.isError || q.data) && failed ? failed : certificate ? <CertGlyph /> : <PageGlyph />}
    </span>
  )
}

export const DocPicture = ({ doc, className }: { doc: Doc; className?: string }) =>
  <Picture key={docKey(doc)} id={docKey(doc)} title={docTitle(doc)} mime={docMime(doc)} source={() => docUrl(doc)} certificate={doc.kind === 'cert'} className={className} />
