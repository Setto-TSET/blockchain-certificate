import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ReviewItem } from '../../services/admin'
import { Picture } from '../me/Picture'
import { Face } from './parts'
import { freshUrl, type Req } from './requests'

/** The file as the owner uploaded it. Its links last 10 minutes. */
export function DocFile({ doc, className, failed }: { doc: ReviewItem; className?: string; failed?: ReactNode }) {
  const qc = useQueryClient()
  return <Picture id={`review-${doc.id}`} title={doc.title ?? ''} mime={doc.mime_type} source={() => freshUrl(qc, doc.id)} linkLife={9 * 60_000} className={className} failed={failed} />
}

export function RequestThumb({ req }: { req: Req }) {
  if (req.kind === 'inst') return <Face inst={req.inst} className="size-13" />
  if (req.kind === 'member') return <Face user={req.user} className="size-13" />
  return <span className="block size-13 shrink-0 overflow-hidden rounded-md border border-rule"><DocFile doc={req.doc} className="h-full" /></span>
}
