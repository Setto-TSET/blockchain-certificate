import { useState } from 'react'
import { useLocation } from 'react-router-dom'

/** Key for VerifyTool: a new visit to the same page (header or logo link) starts over. The skip link (#main) is not a new visit. */
export function useVisit(): string {
  const { key, hash } = useLocation()
  const [visit, setVisit] = useState(key)
  if (!hash && key !== visit) setVisit(key)
  return visit
}
