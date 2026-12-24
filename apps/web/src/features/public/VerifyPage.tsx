import { useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { usePageTitle } from '../../lib/usePageTitle'
import { PAGE } from './PublicChrome'
import { PublicShell } from './PublicShell'
import { StatusLegend } from './StatusLegend'
import { VerifyTool } from './VerifyTool'

/** /verify (choose a file or type the code) and /verify/:id (opened from the QR code or a shared link). */
export function VerifyPage() {
  const { id } = useParams()
  usePageTitle('ตรวจสอบเกียรติบัตร')
  // A new visit to /verify (the header link) starts over. The skip link (#main) is not a new visit.
  const { key, hash } = useLocation()
  const [visit, setVisit] = useState(key)
  if (!hash && key !== visit) setVisit(key)
  return (
    <PublicShell bleed>
      {/* key: going from a link to another link, or to /verify again, starts over. */}
      <VerifyTool key={id ?? visit} id={id}><div className={`${PAGE} py-12`}><StatusLegend /></div></VerifyTool>
    </PublicShell>
  )
}
