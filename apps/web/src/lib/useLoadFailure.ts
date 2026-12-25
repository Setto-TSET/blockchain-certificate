import { useState } from 'react'

type Read = { data: unknown; error: Error | null; isPlaceholderData: boolean; isFetchedAfterMount: boolean; isLoadingError: boolean }
export const loadCode = (e: Error) => (e.message === 'forbidden' ? 'forbidden' : 'network_error')

/**
 * Why there is nothing to show for a query, for LoadError; null while it is read for the first time, and once there is something.
 * A query that failed calls itself pending, and forgets why, each time it is read again. Going by that would take the message away and
 * bring it back: it scrolls into view and is read out once more, and its button loses the focus.
 */
export function useLoadFailure(q: Read): string | null {
  const [why, setWhy] = useState('network_error')
  const code = q.error && loadCode(q.error)
  if (code && code !== why) setWhy(code)
  const nothing = q.data === undefined || q.isPlaceholderData
  return nothing && (q.isFetchedAfterMount || q.isLoadingError) ? code ?? why : null
}
