import { useState } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { Result } from '../auth/session'
import {
  listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, REVIEW_LIMIT, reviewFile, setInstitutionApproval, stillWaiting,
  type AdminInstitution, type AdminUser, type ReviewItem, type ReviewOutcome,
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
/** `more`: the server had as many as it sends at most, so there may be others behind them. Stays until it is asked again. */
type Read = { reqs: Req[]; more: boolean }
const whole = (reqs: Req[]): Read => ({ reqs, more: false })
const docQuery = {
  queryKey: keyFor('doc'),
  queryFn: async (): Promise<Read> => { const all = await listReviewQueue(); return { reqs: all.map((doc) => ({ kind: 'doc', doc })), more: all.length >= REVIEW_LIMIT } },
}

export type Count = { n: number; more: boolean }
/** Null, so that nothing is shown, while a total is not known: a zero would say there is no work. */
export const countText = (c: Count | null) => (c ? `${c.n.toLocaleString('th-TH')}${c.more ? '+' : ''}` : null)

/** Everything that waits, longest first. The menu, ภาพรวม and the page itself share what was loaded. */
export function useRequests(enabled = true) {
  const qc = useQueryClient()
  const often = { enabled, staleTime: EVERY, refetchInterval: EVERY, refetchOnWindowFocus: true }
  const parts = {
    doc: useQuery({ ...docQuery, ...often }),
    inst: useQuery({ queryKey: keyFor('inst'), queryFn: async () => whole((await listInstitutionsForAdmin('pending')).map((inst) => ({ kind: 'inst', inst }))), ...often }),
    member: useQuery({ queryKey: keyFor('member'), queryFn: async () => whole((await listVerifyQueue()).map((user) => ({ kind: 'member', user }))), ...often }),
  }
  const reqs = KINDS.flatMap((k) => parts[k].data?.reqs ?? []).sort((a, b) => (sinceOf(a) ?? '').localeCompare(sinceOf(b) ?? ''))
  /** Not loaded, and nothing older to show instead. */
  const missing = KINDS.filter((k) => parts[k].isFetched && !parts[k].data)
  // A list that failed forgets why while it is read again, and would look as if it had never been read.
  const [why, setWhy] = useState<Partial<Record<Kind, string>>>({})
  for (const k of KINDS) {
    const code = parts[k].error?.message
    if (code && code !== why[k]) setWhy((all) => ({ ...all, [k]: code }))
  }
  const count = (tab: Tab): Count | null => {
    if (KINDS.some((k) => (tab === 'all' || tab === k) && !parts[k].data)) return null
    return { n: reqs.filter((r) => tab === 'all' || r.kind === tab).length, more: KINDS.some((k) => (tab === 'all' || tab === k) && parts[k].data?.more) }
  }
  return {
    reqs, missing, count,
    /** The documents the queue held when it was last read; undefined before that. */
    docs: parts.doc.data?.reqs,
    /** A kind has not answered yet, not even with an error. */
    loading: KINDS.some((k) => !parts[k].isFetched),
    forbidden: missing.some((k) => why[k] === 'forbidden'),
    retry: () => Promise.all(missing.map((k) => parts[k].refetch())),
    /** Takes answered requests out at once, then reads the lists again. */
    settle: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: ['admin-requests'] })
      qc.setQueriesData<Read>({ queryKey: ['admin-requests'] }, (was) => was && { ...was, reqs: was.reqs.filter((r) => !ids.includes(idOf(r))) })
      void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    },
  }
}

/** The link to a waiting document's file, asked for again when it is about to run out. */
export async function freshUrl(qc: QueryClient, id: string): Promise<Result<string>> {
  const { reqs } = await qc.fetchQuery({ ...docQuery, staleTime: LINK_LIFE })
  const url = reqs.find((r) => idOf(r) === id)
  return url?.kind === 'doc' && url.doc.url ? { ok: true, data: url.doc.url } : { ok: false, code: 'file_unavailable' }
}

/** `unrecorded`: the document passed, but is not on the blockchain (the code says why). It has left the queue, so only this page can try again. */
export type Answered = Result<{ unrecorded: string | null }>
const LOST = new Set(['network_error', 'internal_error'])
/** Documents this person passed without hearing back, with their names. Answered already, on the next try, then means by them. */
const unsure = new Map<string, string>()

/** Those that have left the queue since: the answer was saved, so only the recording may be missing. Each is given out once. */
export function takeSaved(waiting: Req[]): { id: string; name: string }[] {
  const saved = [...unsure].filter(([id]) => !waiting.some((r) => idOf(r) === id)).map(([id, name]) => ({ id, name }))
  for (const { id } of saved) unsure.delete(id)
  return saved
}

/** Why a document that passed is not on the blockchain, null when it is. The API also sends an `anchor` while the transaction is not confirmed. */
export function notRecorded({ anchor, anchor_error }: ReviewOutcome): string | null {
  if (!anchor) return anchor_error ?? 'anchor_failed'
  return anchor.status === 'pending' ? 'chain_pending' : anchor.status === 'failed' ? 'anchor_failed' : null
}

/** Sends one answer. Never throws. */
export async function answer(r: Req, approve: boolean, reason: string): Promise<Answered> {
  const id = idOf(r)
  try {
    if (r.kind === 'doc') {
      if (!approve) unsure.delete(id) // whatever comes of it, this document is not one to list as passed
      const res = await reviewFile(id, approve, approve ? undefined : reason)
      if (res.ok) {
        unsure.delete(id)
        return { ok: true, data: { unrecorded: approve ? notRecorded(res.data) : null } }
      }
      // The reply was lost, but the answer may be saved. Then the document has left the queue, and trying the second half again is safe.
      if (approve && LOST.has(res.code)) {
        unsure.set(id, nameOf(r))
        if ((await listReviewQueue()).some((d) => d.id === id)) return res
      } else if (!(approve && res.code === 'already_reviewed' && unsure.has(id))) return res
      unsure.delete(id)
      return { ok: true, data: { unrecorded: 'anchor_failed' } }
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
/** Documents last: they need no identity check, so they cannot outlive one. */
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
