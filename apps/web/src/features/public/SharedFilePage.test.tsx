import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openSharedFile } from '../../services/shares'
import { SharedFilePage } from './SharedFilePage'
import { decode } from './verify/raster'

vi.mock('../../services/shares', () => ({ openSharedFile: vi.fn() }))
vi.mock('./verify/raster', () => ({ decode: vi.fn() }))
vi.mock('./verify/pipeline', () => ({ toDataUrl: () => 'data:image/jpeg;base64,cGFnZQ==' }))

const found = () => new Response(new Uint8Array([1]))
const missing = () => new Response(null, { status: 404 })
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => missing())
  vi.stubGlobal('fetch', fetchMock)
  vi.mocked(decode).mockReset().mockResolvedValue({ image: { data: new Uint8ClampedArray(4), width: 1, height: 1 }, text: null, lines: [] })
})
afterEach(() => vi.unstubAllGlobals())

function renderAt(token: string, client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/s/${token}`]}>
        <Routes><Route path="/s/:token" element={<SharedFilePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SharedFilePage', () => {
  it('shows a shared image with open and download actions', async () => {
    vi.mocked(openSharedFile).mockResolvedValue({ ok: true, data: { title: 'โปสเตอร์โครงงาน', mime_type: 'image/png', size_bytes: 2048, created_at: '2026-11-01T00:00:00Z', owner_name: 'ธนกร', url: 'https://signed/x.png', expires_at: null } })
    renderAt('A'.repeat(22))
    expect(await screen.findByRole('heading', { name: 'โปสเตอร์โครงงาน' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'โปสเตอร์โครงงาน' })).toHaveAttribute('src', 'https://signed/x.png')
    expect(screen.getByRole('link', { name: 'ดาวน์โหลด' })).toBeInTheDocument()
  })

  it('a shared certificate offers the original file, its codes and the verify page (D-080, D-081)', async () => {
    vi.mocked(openSharedFile).mockResolvedValue({ ok: true, data: { kind: 'bundle', owner_name: 'ธนกร', expires_at: null, files: [], certificates: [
      { id: 'c1', activity_name: 'ค่ายวิทย์', institution_name: 'วิทยาลัยตัวอย่าง', status: 'verified', url: 'https://signed/c1.pdf', mime_type: 'application/pdf', codes: { cert_uid: '0xuid', tx_hash_issue: '0xtxissue', tx_hash_revoke: null, issuer_wallet: '0xwallet', contract_address: '0xcontract', ipfs_cid: 'bafyexample' } },
      { id: 'c2', activity_name: 'ใบที่ลบไฟล์แล้ว', institution_name: 'วิทยาลัยตัวอย่าง', status: 'revoked', url: null, mime_type: 'application/pdf', codes: { cert_uid: '0xuid', tx_hash_issue: '0xtxissue', tx_hash_revoke: null, issuer_wallet: '0xwallet', contract_address: '0xcontract', ipfs_cid: 'bafyexample' } },
    ] } })
    renderAt('C'.repeat(22))
    expect(await screen.findByRole('heading', { name: 'ใบที่ลบไฟล์แล้ว' })).toBeInTheDocument()
    // The share API does not know about expiry, so a card never claims "ตรวจสอบแล้ว".
    expect(screen.getByText('บันทึกลงบล็อกเชนแล้ว')).toBeInTheDocument()
    expect(screen.getByText('ถูกเพิกถอน')).toBeInTheDocument()
    expect(screen.queryByText('ตรวจสอบแล้ว')).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'ผ่านการยืนยัน' })).not.toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: 'ดาวน์โหลดต้นฉบับ' })
    expect(links).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: /0xtxissue/, hidden: true })[0]).toHaveAttribute('href', expect.stringContaining('/tx/0xtxissue'))
    expect(screen.getAllByText('0xcontract')).toHaveLength(2)
    expect(links[0]).toHaveAttribute('href', 'https://signed/c1.pdf')
    expect(screen.getAllByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }).some((a) => a.getAttribute('href') === '/verify/c1')).toBe(true)
  })

  it('explains an expired or revoked link plainly', async () => {
    vi.mocked(openSharedFile).mockResolvedValue({ ok: false, code: 'share_unavailable' })
    renderAt('B'.repeat(22))
    expect(await screen.findByText('ลิงก์นี้ใช้ไม่ได้แล้ว')).toBeInTheDocument()
  })
})

describe('SharedFilePage PDF pictures', () => {
  const bundle = (...names: string[]) => vi.mocked(openSharedFile).mockResolvedValue({ ok: true, data: { kind: 'bundle', owner_name: 'ธนกร', expires_at: null, files: [],
    certificates: names.map((n) => ({ id: n, activity_name: n, institution_name: 'วิทยาลัยตัวอย่าง', status: 'verified' as const, url: `https://signed/${n}.pdf`, mime_type: 'application/pdf' })) } })
  const picture = (n: string) => screen.queryByRole('img', { name: `เกียรติบัตร ${n}` })
  /** A fetch that waits to be answered and rejects when aborted, as the real one does. */
  function heldFetch() {
    const held: ((r: Response) => void)[] = []
    fetchMock.mockImplementation((_url, init) => new Promise((resolve, reject) => {
      held.push(resolve)
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    }))
    return held
  }
  const tick = () => new Promise((r) => setTimeout(r, 50))

  it('shows the first page once it is drawn', async () => {
    bundle('a1')
    fetchMock.mockImplementation(async () => found())
    renderAt('D'.repeat(22))
    await waitFor(() => expect(picture('a1')).toHaveAttribute('src', 'data:image/jpeg;base64,cGFnZQ=='))
  })

  it('keeps the drawn certificate on a failed answer and goes on to the next', async () => {
    bundle('b1', 'b2')
    fetchMock.mockImplementation(async (url) => (url.includes('b1') ? missing() : found()))
    renderAt('E'.repeat(22))
    await waitFor(() => expect(picture('b2')).toBeInTheDocument())
    expect(picture('b1')).not.toBeInTheDocument()
    expect(decode).toHaveBeenCalledTimes(1)
  })

  it('a PDF that cannot be read keeps the drawn certificate and the next one still shows', async () => {
    bundle('r1', 'r2')
    fetchMock.mockImplementation(async () => found())
    vi.mocked(decode).mockRejectedValueOnce(new Error('damaged'))
    renderAt('H'.repeat(22))
    await waitFor(() => expect(picture('r2')).toBeInTheDocument())
    expect(decode).toHaveBeenCalledTimes(2)
    expect(picture('r1')).not.toBeInTheDocument()
    const card = screen.getByRole('heading', { name: 'r1' }).closest('li')!
    expect(card.querySelector('svg[viewBox="0 0 120 84"]')).toBeInTheDocument()
  })

  it('never fetches two PDFs at the same time', async () => {
    bundle('c1', 'c2', 'c3')
    const held = heldFetch()
    renderAt('F'.repeat(22))
    for (let n = 1; n <= 3; n++) {
      await waitFor(() => expect(held.length).toBeGreaterThanOrEqual(n))
      await tick()
      expect(fetchMock).toHaveBeenCalledTimes(n)
      held[n - 1]!(found())
    }
    await waitFor(() => expect(picture('c3')).toBeInTheDocument())
  })

  it('leaving the page stops the queued ones, and coming back draws them', async () => {
    bundle('d1', 'd2', 'd3')
    heldFetch()
    const client = new QueryClient()
    const page = renderAt('G'.repeat(22), client)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    page.unmount()
    await tick()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]![1]?.signal?.aborted).toBe(true)
    // Nothing was cached as "cannot be drawn".
    fetchMock.mockImplementation(async () => found())
    renderAt('G'.repeat(22), client)
    await waitFor(() => expect(picture('d1')).toBeInTheDocument())
    await waitFor(() => expect(picture('d3')).toBeInTheDocument())
  })
})
