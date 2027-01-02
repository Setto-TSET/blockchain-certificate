import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { firstPage } from '../../lib/firstPage'
import type { Doc } from './docs'
import { DocPicture, Picture } from './Picture'

vi.mock('../../lib/firstPage', () => ({ firstPage: vi.fn() }))

let come: () => void
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(seen: (e: { isIntersecting: boolean }[]) => void) { come = () => seen([{ isIntersecting: true }]) }
    observe() {}
    disconnect() {}
  })
})
afterEach(() => vi.unstubAllGlobals())

const source = vi.fn(async () => ({ ok: true as const, data: 'https://signed/a' }))
function show(mime: string | null) {
  source.mockClear()
  return render(<QueryClientProvider client={new QueryClient()}><Picture id="a" title="ค่ายวิทย์" mime={mime} source={source} /></QueryClientProvider>).container
}

it('loads an image only when it comes near the screen, and draws the glyph when it is broken', async () => {
  const box = show('image/png')
  expect(source).not.toHaveBeenCalled()
  expect(box.querySelector('img')).toBeNull()
  act(() => come())
  await waitFor(() => expect(box.querySelector('img')).toHaveAttribute('src', 'https://signed/a'))
  expect(firstPage).not.toHaveBeenCalled()
  fireEvent.error(box.querySelector('img')!)
  expect(box.querySelector('img')).toBeNull()
  expect(box.querySelector('svg')).not.toBeNull()
})

it('shows the first page of a PDF', async () => {
  vi.mocked(firstPage).mockResolvedValue('data:image/jpeg;base64,cGFnZQ==')
  const box = show('application/pdf')
  act(() => come())
  await waitFor(() => expect(box.querySelector('img')).toHaveAttribute('src', 'data:image/jpeg;base64,cGFnZQ=='))
})

it('keeps the drawing for a PDF that cannot be drawn, and asks for nothing when the type is unknown', async () => {
  vi.mocked(firstPage).mockResolvedValue(null)
  const pdf = show('application/pdf')
  act(() => come())
  await waitFor(() => expect(firstPage).toHaveBeenCalled())
  expect(pdf.querySelector('img')).toBeNull()
  const unknown = show(null)
  act(() => come())
  expect(source).not.toHaveBeenCalled()
  expect(unknown.querySelector('svg')).not.toBeNull()
})

it('draws a certificate for a certificate, and a plain page for an uploaded file', () => {
  const draw = (doc: Doc) => render(<QueryClientProvider client={new QueryClient()}><DocPicture doc={doc} /></QueryClientProvider>).container.querySelector('svg circle')
  const cert: Doc = { kind: 'cert', cert: { id: 'c', activity_name: 'ค่ายวิทย์', status: 'verified', issued_at: null, institution_name: 'วิทยาลัยทดสอบ' } }
  const item: Doc = { kind: 'item', item: { id: 'i', title: 'รายงานโครงงาน', file_url: 'a', mime_type: null, size_bytes: 1, is_public: true, created_at: null } }
  expect(draw(cert)).not.toBeNull() // the seal of the certificate
  expect(draw(item)).toBeNull()
})
