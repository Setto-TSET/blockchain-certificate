import dashboard from '../assets/nav/dashboard.svg'
import eventAvailable from '../assets/nav/event-available.svg'
import payments from '../assets/nav/payments.svg'
import people from '../assets/nav/people.svg'
import settings from '../assets/nav/settings.svg'
import type { ReactNode } from 'react'

/** Icons from the Figma sidebar kit (Material, community file) are drawn as masks so they take the text colour.
 *  The URL is quoted: Vite inlines small SVGs as data URIs that contain spaces. */
const FIGMA: Record<string, string> = { dashboard, people, payments, eventAvailable, settings }

/** The kit has 5 icons; the rest of the menu uses outline icons drawn on the same 24px grid. */
const DRAWN: Record<string, ReactNode> = {
  home: <><path d="M4 10.5L12 4l8 6.5" /><path d="M6 9v10.5h4.5V14h3v5.5H18V9" /></>,
  person: <><circle cx="12" cy="8" r="3.6" /><path d="M5 20c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6" /></>,
  upload: <><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4.5 15v3.5a1.5 1.5 0 001.5 1.5h12a1.5 1.5 0 001.5-1.5V15" /></>,
  docCheck: <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /><path d="M9 14l2 2 4-4" /></>,
  building: <><path d="M4 20V9l8-5 8 5v11" /><path d="M2.5 20h19M9 20v-5h6v5M8 11h.01M12 11h.01M16 11h.01" /></>,
  revoke: <><circle cx="12" cy="12" r="8.5" /><path d="M6 6l12 12" /></>,
  history: <><path d="M3.5 12a8.5 8.5 0 101.8-5.2" /><path d="M3.5 4v3.5H7M12 8v4.5l3 2" /></>,
  stack: <><path d="M12 3l9 4.5-9 4.5-9-4.5z" /><path d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" /></>,
  template: <><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M3.5 9h17M9 9v11" /></>,
  folder: <><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" /></>,
  shield: <><path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z" /><path d="M9 12l2 2 4-4" /></>,
}

/** Menu path → icon, per zone (paths repeat across zones with different meanings). */
const BY_PATH: Record<string, Record<string, string>> = {
  me: { dashboard: 'home', profile: 'person', upload: 'upload', documents: 'docCheck', institutions: 'building', settings: 'settings' },
  institution: { home: 'home', dashboard: 'dashboard', info: 'building', issue: 'upload', issued: 'payments', revoke: 'revoke', members: 'people', audit: 'history', jobs: 'stack', templates: 'template' },
  admin: { home: 'home', profile: 'person', upload: 'upload', documents: 'docCheck', dashboard: 'dashboard', institutions: 'building', users: 'people', requests: 'eventAvailable', logs: 'history', files: 'folder', admins: 'shield', system: 'settings' },
}

export function NavIcon({ zone, path, className = 'size-6' }: { zone: string; path: string; className?: string }) {
  const name = BY_PATH[zone]?.[path] ?? 'folder'
  const url = FIGMA[name]
  if (url) {
    return <span aria-hidden="true" className={`inline-block shrink-0 bg-current ${className}`}
      style={{ maskImage: `url("${url}")`, WebkitMaskImage: `url("${url}")`, maskSize: 'contain', WebkitMaskSize: 'contain', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', maskPosition: 'center', WebkitMaskPosition: 'center' }} />
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      {DRAWN[name]}
    </svg>
  )
}
