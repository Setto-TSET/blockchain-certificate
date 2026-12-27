import { StatusPill } from '../../components/ui/StatusPill'
import type { AdminInstitution } from '../../services/admin'
import { adminStatusLabel } from './status'

const MARK = { approved: 'ok', pending: 'wait', suspended: 'bad' } as const
export const InstitutionPill = ({ inst }: { inst: AdminInstitution }) => <StatusPill mark={MARK[inst.status]}>{adminStatusLabel(inst)}</StatusPill>
