import type { Database } from '../types/database'
import { CERT_STATUS_LABEL } from '../lib/labels'
import { StatusSeal } from './StatusSeal'
import { ClockIcon, CrossIcon } from './ui/Icons'

type CertStatus = Database['public']['Enums']['cert_status']

/** Certificate status as symbol + word: the same seal shapes as /verify for verified/revoked, drawn icons for internal states. */
export function CertStatusBadge({ status }: { status: CertStatus }) {
  const mark =
    status === 'verified' ? <StatusSeal status="verified" size={22} stamp={false} />
      : status === 'revoked' ? <StatusSeal status="revoked" size={22} stamp={false} />
        : status === 'failed' ? <CrossIcon size={18} className="text-void" />
          : status === 'pending' ? <ClockIcon size={18} className="text-amber" />
            : null
  return <span className="inline-flex items-center gap-2 whitespace-nowrap">{mark}{CERT_STATUS_LABEL[status]}</span>
}
