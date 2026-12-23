import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PillTabs } from '../../components/ui/PillTabs'
import { InstitutionInfoPage } from './InstitutionInfoPage'
import { JoinRequestsPage } from './JoinRequestsPage'
import { MembersPage } from './MembersPage'
import { TemplatesPage } from './TemplatesPage'

/** `refresh`: queries of this tab that can change while it is hidden. */
type Tab = { key: string; label: string; page: ReactNode; refresh?: string[] }

/** Two pages of one menu item (D-085). The first tab has no ?tab=; changing tab drops the other tab's search.
 * A tab once opened stays mounted, so a form that was not saved yet is still filled in on the way back. */
function Tabbed({ id, label, tabs }: { id: string; label: string; tabs: [Tab, Tab] }) {
  const [params, setParams] = useSearchParams()
  const on = tabs.find((t) => t.key === params.get('tab')) ?? tabs[0]
  const [seen, setSeen] = useState([on.key])
  if (!seen.includes(on.key)) setSeen([...seen, on.key])

  // A tab stays mounted, so nothing refetches by itself when it is shown again: ask here. What was typed stays. A first visit
  // is already loading, which cancelRefetch: false joins instead of starting over.
  const qc = useQueryClient()
  // A link inside a page can change the tab, hiding the link that had the focus: hand it to the tab now open.
  const shown = useRef(on.key)
  useEffect(() => {
    if (shown.current === on.key) return
    shown.current = on.key
    for (const key of on.refresh ?? []) void qc.invalidateQueries({ queryKey: [key] }, { cancelRefetch: false })
    const at = document.activeElement
    if (at === document.body || at?.closest('[role="tabpanel"][hidden]')) document.getElementById(`${id}-tab-${on.key}`)?.focus()
  }, [id, on, qc])

  return (
    <div className="flex flex-col gap-6">
      <PillTabs label={label} idPrefix={id} tabs={tabs.map(({ key, label: text }) => ({ key, label: text }))} value={on.key}
        onChange={(key) => setParams(key === tabs[0].key ? {} : { tab: key }, { replace: true })} />
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`${id}-panel-${t.key}`} aria-labelledby={`${id}-tab-${t.key}`} hidden={t !== on}>
          {seen.includes(t.key) && t.page}
        </div>
      ))}
    </div>
  )
}

export function PeoplePage() {
  return <Tabbed id="people" label="สมาชิกและคำขอ" tabs={[
    { key: 'members', label: 'สมาชิก', page: <MembersPage />, refresh: ['members', 'invitations', 'member-certificates'] },
    { key: 'requests', label: 'คำขอเข้าร่วมสถาบัน', page: <JoinRequestsPage />, refresh: ['join-requests'] },
  ]} />
}

export function InstitutionSettingsPage() {
  return <Tabbed id="settings" label="ข้อมูลและแม่แบบ" tabs={[
    { key: 'info', label: 'ข้อมูลสถาบัน', page: <InstitutionInfoPage /> },
    { key: 'templates', label: 'แม่แบบเกียรติบัตร', page: <TemplatesPage /> },
  ]} />
}
