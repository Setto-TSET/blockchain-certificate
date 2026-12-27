import { Fragment, type ReactNode } from 'react'
import { ProfileCover } from '../../components/ProfileCover'
import type { AdminInstitution, AdminUser } from '../../services/admin'

/** The picture of a person, or the logo of an institution, in the staff lists and panels. */
export function Face({ user, inst, className = 'size-11' }: { user?: Pick<AdminUser, 'name' | 'avatar_url'>; inst?: Pick<AdminInstitution, 'name' | 'logo_url'>; className?: string }) {
  return (
    <span className={`block shrink-0 overflow-hidden rounded-md border border-rule ${className}`}>
      {inst ? <ProfileCover small name={inst.name} image={inst.logo_url} fit="contain" tone="dark" /> : user && <ProfileCover small name={user.name} image={user.avatar_url} />}
    </span>
  )
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
      {rows.map(([label, value]) => <Fragment key={label}><dt className="text-ink-soft">{label}</dt><dd className="wrap-anywhere">{value}</dd></Fragment>)}
    </dl>
  )
}

/** A link to somebody else's page. */
export const Outside = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="-my-2 inline-flex min-h-11 items-center wrap-anywhere underline">{children}</a>
)
