import { INST_STATUS_LABEL } from '../../lib/labels'
import type { AdminInstitution } from '../../services/admin'

/** A suspended institution that was never approved was rejected at review (GLOSSARY §7 "ไม่อนุมัติ", D-030). */
export function adminStatusLabel(i: Pick<AdminInstitution, 'status' | 'approved_at'>): string {
  return i.status === 'suspended' && !i.approved_at ? 'ไม่อนุมัติ' : INST_STATUS_LABEL[i.status]
}
