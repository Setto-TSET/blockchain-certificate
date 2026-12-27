import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { Result } from '../auth/session'
import {
  listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, REVIEW_LIMIT, reviewFile, setInstitutionApproval, stillWaiting,
  type AdminInstitution, type AdminUser, type ReviewItem,
} from '../../services/admin'

/** Something staff have to answer: an uploaded document, an institution, or a member nobody has checked yet. */
export type Req = { kind: 'doc'; doc: ReviewItem } | { kind: 'inst'; inst: AdminInstitution } | { kind: 'member'; user: AdminUser }
export type Kind = Req['kind']
export type Tab = 'all' | Kind
export const KINDS: Kind[] = ['doc', 'inst', 'member']
export const TABS: Tab[] = ['all', ...KINDS]
export const KIND_LABEL: Record<Kind, string> = { doc: 'เอกสาร', inst: 'สถาบัน', member: 'สมาชิก' }

export const idOf = (r: Req) => (r.kind === 'doc' ? r.doc.id : r.kind === 'inst' ? r.inst.id : r.user.id)
export const nameOf = (r: Req) => (r.kind === 'doc' ? r.doc.title || 'ไฟล์ไม่มีชื่อ' : r.kind === 'inst' ? r.inst.name : r.user.name)
export const sinceOf = (r: Req) => (r.kind === 'doc' ? r.doc.created_at : r.kind === 'inst' ? r.inst.request?.created_at ?? r.inst.created_at : r.user.created_at)

/** Calendar days since then. */
export function daysSince(iso: string | null, now = new Date()): number {
  if (!iso) return 0
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.max(0, Math.round((midnight(now) - midnight(new Date(iso))) / 86_400_000))
}
export const waited = (r: Req) => { const n = daysSince(sinceOf(r)); return n === 0 ? 'วันนี้' : `รอ ${n.toLocaleString('th-TH')} วัน` }

/** An address staff can open. Null for anything that is not a web address. */
export function siteOf(website: string | null): { href: string; host: string } | null {
  if (!website) return null
  try {
    const { href, host } = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`)
    return { href, host }
  } catch {
    return null
  }
}

// The documents come with links that last 10 minutes, so every read asks the API for all of them again.
const EVERY = 5 * 60_000
const LINK_LIFE = 9 * 60_000
const keyFor = (kind: Kind) => ['admin-requests', kind]
/** `full`: the API stopped at its limit, so more may wait behind these. Only the document read can be full. */
type Part = { reqs: Req[]; full: boolean }
const docQuery = {
  queryKey: keyFor('doc'),
  queryFn: async (): Promise<Part> => {
    const list = await listReviewQueue()
    return { reqs: list.map((doc): Req => ({ kind: 'doc', doc })), full: list.length >= REVIEW_LIMIT }
  },
}

export type Count = { n: number; more: boolean }
/** Null, so that nothing is shown, while a total is not known: a zero would say there is no work. */
export const countText = (c: Count | null) => (c ? `${c.n.toLocaleString('th-TH')}${c.more ? '+' : ''}` : null)

/** Everything that waits, longest first. The menu, ภาพรวม and the page itself share what was loaded.
 *  `held`: an answer that is on its way. The API saves it before it replies, so a list read in between has it no more; here it stays. */
export function useRequests(enabled = true, held?: Req) {
  const qc = useQueryClient()
  const often = { enabled, staleTime: EVERY, refetchInterval: EVERY, refetchOnWindowFocus: true }
  const parts = {
    doc: useQuery({ ...docQuery, ...often }),
    inst: useQuery<Part>({ queryKey: keyFor('inst'), queryFn: async () => ({ reqs: (await listInstitutionsForAdmin('pending')).map((inst): Req => ({ kind: 'inst', inst })), full: false }), ...often }),
    member: useQuery<Part>({ queryKey: keyFor('member'), queryFn: async () => ({ reqs: (await listVerifyQueue()).map((user): Req => ({ kind: 'member', user })), full: false }), ...often }),
  }
  const reqs = KINDS.flatMap((k) => parts[k].data?.reqs ?? [])
  if (held && !reqs.some((r) => idOf(r) === idOf(held))) reqs.push(held)
  reqs.sort((a, b) => (sinceOf(a) ?? '').localeCompare(sinceOf(b) ?? ''))
  /** Not loaded, and nothing older to show instead, also while it is tried again (TanStack then says pending, as before the first try).
   *  Or a re-read failed after a full list was emptied: more may wait, and nothing is shown. */
  const missing = KINDS.filter((k) => {
    const d = parts[k].data
    return (!d && parts[k].errorUpdateCount > 0) || (parts[k].isRefetchError && d?.full === true && d.reqs.length === 0)
  })
  const count = (tab: Tab): Count | null => {
    if (KINDS.some((k) => (tab === 'all' || tab === k) && !parts[k].data)) return null
    const more = (tab === 'all' || tab === 'doc') && parts.doc.data?.full === true
    const n = reqs.filter((r) => tab === 'all' || r.kind === tab).length
    // Nothing left to count, but the list was cut at its limit: the number is not known, and a zero would say there is no work.
    if (n === 0 && more) return null
    return { n, more }
  }
  return {
    reqs, missing, count,
    loading: KINDS.some((k) => parts[k].isPending && parts[k].errorUpdateCount === 0),
    forbidden: missing.some((k) => parts[k].error?.message === 'forbidden'),
    retry: () => Promise.all(missing.map((k) => parts[k].refetch())),
    /** Takes answered requests out at once, then reads the lists again. */
    settle: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: ['admin-requests'] })
      qc.setQueriesData<Part>({ queryKey: ['admin-requests'] }, (p) => p && { ...p, reqs: p.reqs.filter((r) => !ids.includes(idOf(r))) })
      void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    },
  }
}

/** The link to a waiting document's file, asked for again when it is about to run out. */
export async function freshUrl(qc: QueryClient, id: string): Promise<Result<string>> {
  const all = await qc.fetchQuery({ ...docQuery, staleTime: LINK_LIFE })
  const url = all.reqs.find((r) => idOf(r) === id)
  return url?.kind === 'doc' && url.doc.url ? { ok: true, data: url.doc.url } : { ok: false, code: 'file_unavailable' }
}

/** `unrecorded`: the document passed, but is not on the blockchain (the code says why). It has left the queue, so only this page can try again. */
export type Answered = Result<{ unrecorded: string | null }>
const LOST = new Set(['network_error', 'internal_error'])
/** Documents this person passed without hearing back. Answered already, on the next try, then means by them. */
const unsure = new Set<string>()

/** Sends one answer. Never throws. */
export async function answer(r: Req, approve: boolean, reason: string): Promise<Answered> {
  const id = idOf(r)
  try {
    if (r.kind === 'doc') {
      const res = await reviewFile(id, approve, approve ? undefined : reason)
      if (res.ok) return { ok: true, data: { unrecorded: approve && !res.data.anchor ? res.data.anchor_error ?? 'anchor_failed' : null } }
      // The reply was lost, but the answer may be saved. Then the document has left the queue, and trying the second half again is safe.
      if (approve && LOST.has(res.code)) unsure.add(id)
      else if (!(approve && res.code === 'already_reviewed')) return res
      const saved = unsure.has(id) && (res.code === 'already_reviewed' || !(await listReviewQueue()).some((d) => d.id === id))
      return saved ? { ok: true, data: { unrecorded: 'anchor_failed' } } : res
    }
    if (!(await stillWaiting(r.kind, id))) return { ok: false, code: 'already_reviewed' }
    const res = r.kind === 'inst' ? await setInstitutionApproval(id, approve, approve ? undefined : reason) : await manageUser({ action: 'verify', user_id: id, approve })
    return res.ok ? { ok: true, data: { unrecorded: null } } : res
  } catch {
    return { ok: false, code: 'network_error' }
  }
}

export type BatchEnd = { done: number; failed: { req: Req; code: string }[]; unrecorded: { req: Req; code: string }[]; waiting: Req[] }
const ORDER: Record<Kind, number> = { member: 0, inst: 1, doc: 2 }
/** Documents last: every run starts with the identity confirmed, but the API asks for it only with members and institutions. So it cannot run out on a document. */
export const inOrder = (list: Req[]) => [...list].sort((a, b) => ORDER[a.kind] - ORDER[b.kind])

/** Answers one request after the other. Call it with the identity confirmed; when that runs out on the way it is asked for again. */
export async function answerAll(list: Req[], approve: boolean, reason: string, io: { ensure: () => Promise<boolean>; stopped: () => boolean; onStep: (n: number, r: Req) => void }): Promise<BatchEnd> {
  const end: BatchEnd = { done: 0, failed: [], unrecorded: [], waiting: [] }
  for (const [i, req] of list.entries()) {
    if (io.stopped()) return { ...end, waiting: list.slice(i) }
    io.onStep(i + 1, req)
    let res = await answer(req, approve, reason)
    if (!res.ok && res.code === 'reauth_required') {
      if (!(await io.ensure().catch(() => false)) || io.stopped()) return { ...end, waiting: list.slice(i) }
      res = await answer(req, approve, reason)
      if (!res.ok && res.code === 'reauth_required') return { ...end, waiting: list.slice(i) } // not accepted a second time: the rest would only ask again
    }
    if (!res.ok) end.failed.push({ req, code: res.code })
    else {
      end.done += 1
      if (res.data.unrecorded) end.unrecorded.push({ req, code: res.data.unrecorded })
    }
  }
  return end
}
