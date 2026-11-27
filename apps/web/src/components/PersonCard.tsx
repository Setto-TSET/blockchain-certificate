import { CertThumb, DocMarkBadge } from './CertThumb'
import { ProfileCover } from './ProfileCover'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import type { Person } from '../services/people'

/** Portrait card from the book's people grids (figs 15, 24, 41): photo, name, verified mark in the corner. */
export function PersonCard({ person, caption, onOpen }: { person: Pick<Person, 'name' | 'avatar_url' | 'verified'>; caption?: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`ดูข้อมูล ${person.name}`}
      className="flex w-full flex-col overflow-hidden rounded-lg bg-surface text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
      <span className="relative block aspect-square w-full overflow-hidden border-b border-ink">
        <ProfileCover name={person.name} image={person.avatar_url} />
        {person.verified && <span className="absolute right-2 top-2"><DocMarkBadge mark="ok" /></span>}
      </span>
      <span className="flex flex-col gap-0.5 p-3">
        <span className="font-medium leading-snug">{person.name || '—'}</span>
        {caption && <span className="text-ink-soft">{caption}</span>}
      </span>
    </button>
  )
}

/** Person detail popup (book fig 16): photo, name, university, verification status, documents. */
export function PersonDialog({ person, onClose }: { person: Person | null; onClose: () => void }) {
  return (
    <Dialog open={person !== null} title={person?.name ?? ''} onClose={onClose}>
      {person && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start gap-5">
            <span className="block size-28 shrink-0 overflow-hidden rounded-lg border border-ink"><ProfileCover name={person.name} image={person.avatar_url} /></span>
            <dl className="grid min-w-0 flex-1 gap-1">
              <dt className="font-medium">มหาวิทยาลัย</dt><dd>{person.university || '—'}</dd>
              <dt className="font-medium">สถานะการยืนยัน</dt>
              <dd className="inline-flex items-center gap-2">{person.verified && <DocMarkBadge mark="ok" />}{person.verified ? 'ผ่านการยืนยัน' : 'ยังไม่ผ่านการยืนยัน'}</dd>
            </dl>
          </div>
          <section aria-label="เอกสาร" className="flex flex-col gap-2">
            <h3 className="font-medium">เอกสาร ({person.docs.length})</h3>
            {person.docs.length === 0 ? <p className="text-ink-soft">ยังไม่มีเกียรติบัตรจากสถาบันนี้</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {person.docs.map((d) => (
                  <li key={d.id} className="flex flex-col gap-1">
                    <CertThumb cid={d.ipfs_cid} mime={d.mime_type} status={d.status} />
                    <span className="leading-snug">{d.activity_name}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Button variant="secondary" className="w-fit" onClick={onClose}>ปิด</Button>
        </div>
      )}
    </Dialog>
  )
}
