import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, stillWaiting, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { answer, answerAll, countText, daysSince, inOrder, siteOf, useRequests, type Req } from './requests'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), listVerifyQueue: vi.fn(), listReviewQueue: vi.fn(), stillWaiting: vi.fn(), setInstitutionApproval: vi.fn(), manageUser: vi.fn(), reviewFile: vi.fn(),
}))

const member = (id: string): Req => ({ kind: 'member', user: { id } as AdminUser })
const inst: Req = { kind: 'inst', inst: { id: 'i1' } as AdminInstitution }
const doc = (id: string): Extract<Req, { kind: 'doc' }> => ({ kind: 'doc', doc: { id } as ReviewItem })
const run = { stopped: () => false, onStep: () => {} }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(listReviewQueue).mockResolvedValue([])
  vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
  vi.mocked(listVerifyQueue).mockResolvedValue([])
  vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'm1' } })
})

// The list of documents as the API sends it: a full read of REVIEW_LIMIT (100) means more may wait behind it.
const docs = (n: number): ReviewItem[] => Array.from({ length: n }, (_, i) => ({ id: `d${i}`, title: `ไฟล์ ${i}` }) as ReviewItem)
const hang = () => new Promise<never>(() => {})
const hook = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return renderHook(() => useRequests(), { wrapper })
}
// settle changes the cache at once; the hook's returned value follows on its next render, so assertions wait for it.
const settleAll = async (result: { current: ReturnType<typeof useRequests> }, ids: string[]) => {
  await act(() => result.current.settle(ids))
}

describe('what is left after answers', () => {
  it('a full list with one answered still says more waits: 99+, not an exact 99', async () => {
    vi.mocked(listReviewQueue).mockResolvedValueOnce(docs(100)).mockImplementation(hang)
    const { result } = hook()
    await waitFor(() => expect(result.current.loading).toBe(false))
    await settleAll(result, ['d0'])
    await waitFor(() => expect(result.current.reqs).toHaveLength(99))
    expect(countText(result.current.count('doc'))).toBe('99+')
  })

  it('a full list all answered, re-read still running: no complete zero, the count is not known', async () => {
    vi.mocked(listReviewQueue).mockResolvedValueOnce(docs(100)).mockImplementation(hang)
    const { result } = hook()
    await waitFor(() => expect(result.current.loading).toBe(false))
    await settleAll(result, docs(100).map((d) => d.id))
    await waitFor(() => expect(result.current.reqs).toHaveLength(0))
    expect(result.current.count('doc')).toBeNull()
    expect(result.current.count('all')).toBeNull()
  })

  it('the re-read fails after a full list was answered out: the document list is named as missing', async () => {
    vi.mocked(listReviewQueue).mockResolvedValueOnce(docs(100)).mockRejectedValue(new Error('network'))
    const { result } = hook()
    await waitFor(() => expect(result.current.loading).toBe(false))
    await settleAll(result, docs(100).map((d) => d.id))
    await waitFor(() => expect(result.current.missing).toContain('doc'))
  })

  it('a short list answered to nothing is a complete zero', async () => {
    vi.mocked(listReviewQueue).mockResolvedValueOnce(docs(3)).mockImplementation(hang)
    const { result } = hook()
    await waitFor(() => expect(result.current.loading).toBe(false))
    await settleAll(result, docs(3).map((d) => d.id))
    await waitFor(() => expect(result.current.reqs).toHaveLength(0))
    expect(countText(result.current.count('doc'))).toBe('0')
  })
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
})

describe('several answers', () => {
  const three = ['m1', 'm2', 'm3'].map(member)

  it('documents come last: the API asks for no identity check with them, so it cannot run out on one', () => {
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
