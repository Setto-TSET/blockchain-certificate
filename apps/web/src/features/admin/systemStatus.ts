import { useQuery } from '@tanstack/react-query'
import { getSystemStatus } from '../../services/logs'

/** Below this many certificates left, the wallet has to be topped up. */
export const LOW_ISSUES = 20

/** The state of the wallet, the blockchain and IPFS. The API answers the super admin only. */
export function useSystemStatus(enabled = true) {
  return useQuery({
    queryKey: ['system-status'], enabled, staleTime: 60_000,
    queryFn: async () => { const r = await getSystemStatus(); if (!r.ok) throw new Error(r.code); return r.data },
  })
}
