import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, stillWaiting, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { answer, answerAll, countText, daysSince, inOrder, siteOf, takeSaved, useRequests, type Req } from './requests'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listReviewQueue: vi.fn(), listInstitutionsForAdmin: vi.fn(), listVerifyQueue: vi.fn(), stillWaiting: vi.fn(), setInstitutionApproval: vi.fn(), manageUser: vi.fn(), reviewFile: vi.fn(),
}))

const member = (id: string): Req => ({ kind: 'member', user: { id } as AdminUser })
const inst: Req = { kind: 'inst', inst: { id: 'i1' } as AdminInstitution }
const doc = (id: string): Extract<Req, { kind: 'doc' }> => ({ kind: 'doc', doc: { id } as ReviewItem })
const run = { stopped: () => false, onStep: () => {} }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(listReviewQueue).mockResolvedValue([])
  vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'm1' } })
})

describe('one answer', () => {
  it('a request somebody answered in the meantime is not answered again', async () => {
    vi.mocked(stillWaiting).mockResolvedValue(false)
    expect(await answer(member('m1'), false, '')).toEqual({ ok: false, code: 'already_reviewed' })
    expect(await answer(inst, false, 'เหตุผล')).toEqual({ ok: false, code: 'already_reviewed' })
    expect(manageUser).not.toHaveBeenCalled()
    expect(setInstitutionApproval).not.toHaveBeenCalled()
  })

  it('a document that passed but is not on the blockchain is not a plain success', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor_error: 'chain_unavailable' } })
    expect(await answer(doc('d1'), true, '')).toEqual({ ok: true, data: { unrecorded: 'chain_unavailable' } })
  })

  it('the reply was lost: the queue says whether the answer was saved', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    vi.mocked(listReviewQueue).mockResolvedValue([doc('d2').doc])
    expect(await answer(doc('d2'), true, '')).toEqual({ ok: false, code: 'network_error' })
    expect(await answer(doc('d3'), true, '')).toEqual({ ok: true, data: { unrecorded: 'anchor_failed' } })
  })

  it.each([['pending', 'chain_pending'], ['failed', 'anchor_failed'], ['verified', null], ['unclaimed', null]])('an anchor that is %s: %s', async (status, unrecorded) => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: { certificate_id: 'c1', status, tx_hash: null, cid: null, doc_hash: 'h' } } })
    expect(await answer(doc('d1'), true, '')).toEqual({ ok: true, data: { unrecorded } })
  })

  it('the reply was lost and the queue cannot be read: found out later, once', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    const lost = (id: string): Req => ({ kind: 'doc', doc: { id, title: 'ค่ายภาษา' } as ReviewItem })
    expect(await answer(lost('d4'), true, '')).toEqual({ ok: false, code: 'network_error' })
    expect(takeSaved([lost('d4'), doc('d2')])).toEqual([])
    expect(takeSaved([doc('d2')])).toEqual([{ id: 'd4', name: 'ค่ายภาษา' }])
    expect(takeSaved([doc('d2')])).toEqual([])
  })

  it('answered already, after a lost reply: by this person, and only the recording is left', async () => {
    vi.mocked(reviewFile).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: false, code: 'already_reviewed' })
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    await answer(doc('d5'), true, '')
    expect(await answer(doc('d5'), true, '')).toEqual({ ok: true, data: { unrecorded: 'anchor_failed' } })
    expect(await answer(doc('d5'), true, '')).toEqual({ ok: false, code: 'already_reviewed' })
  })

  it('refused after a pass whose reply was lost: never listed as passed', async () => {
    vi.mocked(reviewFile).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: false, code: 'network_error' })
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    await answer(doc('d6'), true, '')
    await answer(doc('d6'), false, 'ไม่ชัด')
    expect(takeSaved([]).map((s) => s.id)).not.toContain('d6')
  })
})

describe('the lists', () => {
  const hook = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return renderHook(() => useRequests(), { wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children) })
  }
  beforeEach(() => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
  })

  it('one that failed stays missing, with its reason, while it is read again', async () => {
    vi.mocked(listReviewQueue).mockRejectedValueOnce(new Error('forbidden'))
    const { result } = hook()
    expect(result.current).toMatchObject({ loading: true, missing: [] })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current).toMatchObject({ missing: ['doc'], forbidden: true })
    let answerNow = (_: ReviewItem[]) => {}
    vi.mocked(listReviewQueue).mockReturnValueOnce(new Promise((r) => { answerNow = r }))
    act(() => { void result.current.retry() })
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(listReviewQueue).toHaveBeenCalledTimes(2)
    expect(result.current).toMatchObject({ loading: false, missing: ['doc'], forbidden: true })
    await act(async () => answerNow([]))
    await waitFor(() => expect(result.current).toMatchObject({ loading: false, missing: [], forbidden: false }))
  })

  it('keeps the "+" after an answer, until the list has been read again', async () => {
    vi.mocked(listReviewQueue).mockResolvedValueOnce(Array.from({ length: 100 }, (_, i) => doc(`x${i}`).doc))
    const { result } = hook()
    await waitFor(() => expect(countText(result.current.count('doc'))).toBe('100+'))
    let answerNow = (_: ReviewItem[]) => {}
    vi.mocked(listReviewQueue).mockReturnValueOnce(new Promise((r) => { answerNow = r }))
    await act(() => result.current.settle(['x0']))
    await waitFor(() => expect(countText(result.current.count('doc'))).toBe('99+'))
    await act(async () => answerNow([doc('x1').doc]))
    await waitFor(() => expect(countText(result.current.count('doc'))).toBe('1'))
  })
})

describe('several answers', () => {
  const three = ['m1', 'm2', 'm3'].map(member)

  it('documents come last: they need no identity check, so they cannot outlive one', () => {
    expect(inOrder([doc('d1'), inst, member('m1')]).map((r) => r.kind)).toEqual(['member', 'inst', 'doc'])
  })

  it('the code runs out on the way: asked for once more, and the run carries on', async () => {
    vi.mocked(manageUser).mockResolvedValueOnce({ ok: true, data: { user_id: 'm1' } }).mockResolvedValueOnce({ ok: false, code: 'reauth_required' })
    const ensure = vi.fn(async () => true)
    expect(await answerAll(three, true, '', { ...run, ensure })).toMatchObject({ done: 3, failed: [], waiting: [] })
    expect(ensure).toHaveBeenCalledTimes(1)
  })

  it('no new code: the rest is not sent, and is said to be waiting, not failed', async () => {
    vi.mocked(manageUser).mockResolvedValueOnce({ ok: true, data: { user_id: 'm1' } }).mockResolvedValue({ ok: false, code: 'reauth_required' })
    expect(await answerAll(three, true, '', { ...run, ensure: async () => false })).toMatchObject({ done: 1, failed: [], waiting: three.slice(1) })
    expect(manageUser).toHaveBeenCalledTimes(2)
  })
})

describe('helpers', () => {
  it('counts calendar days', () => {
    const now = new Date(2026, 11, 25, 0, 30)
    expect(daysSince(new Date(2026, 11, 24, 23, 50).toISOString(), now)).toBe(1)
    expect(daysSince(new Date(2026, 11, 25, 0, 10).toISOString(), now)).toBe(0)
  })
  it('opens only web addresses', () => {
    expect(siteOf('school.example/about')).toEqual({ href: 'https://school.example/about', host: 'school.example' })
    for (const none of ['ไม่มี เว็บไซต์', 'javascript:alert(1)', null]) expect(siteOf(none)).toBeNull()
  })
})
