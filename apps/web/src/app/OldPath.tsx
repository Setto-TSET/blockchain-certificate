import { Navigate, useParams, useSearchParams } from 'react-router-dom'

/** An institution address from before D-085. Notifications and emails already sent use them. The new page checks the role. */
export function OldPath({ to, tab, keepQ = false }: { to: string; tab?: string; keepQ?: boolean }) {
  const { instId } = useParams()
  const q = useSearchParams()[0].get('q')
  const next = new URLSearchParams()
  if (tab) next.set('tab', tab)
  if (keepQ && q) next.set('q', q)
  return <Navigate replace to={{ pathname: `/institution/${instId}/${to}`, search: next.toString() }} />
}
