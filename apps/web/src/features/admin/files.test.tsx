import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from '../../components/ui/Toaster'
import { msgOf } from '../../lib/messages'
import { dismissToast, lastToastId } from '../../lib/notify'
import { LIBRARY_LIMIT, listLibrary, manageLibraryFile, type LibraryFile } from '../../services/files'
import { FilesPage } from './FilesPage'

vi.mock('../../services/files', async (orig) => ({ ...(await orig<typeof import('../../services/files')>()), listLibrary: vi.fn(), manageLibraryFile: vi.fn() }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const file = (over: Partial<LibraryFile> = {}): LibraryFile => ({
  id: 'f1', source: 'storage', name: 'ผลงาน.pdf', kind: 'pdf', mime: 'application/pdf', size_bytes: 2048, owner: 'ธนกร ศรีวัฒน์', institution: null,
  created_at: '2026-12-01T00:00:00Z', deleted_at: null, purge_at: null, deletable: true, cert_status: null, ...over,
})
const live = file({ id: 'c1', source: 'ipfs', name: 'ค่ายวิทย์.pdf', owner: 'ศิรินทร์ บุญมา', institution: 'วิทยาลัยตัวอย่าง', deletable: false, cert_status: 'verified' })
const gone = file({ id: 'f2', name: 'เก่า.png', kind: 'image', deleted_at: '2026-12-20T00:00:00Z', purge_at: '2027-01-19T00:00:00Z' })

let active: LibraryFile[], trash: LibraryFile[]
let client: QueryClient
function wrap(at = '/admin/files') {
  const router = createMemoryRouter([{ path: '/admin/files', element: <><FilesPage /><Toaster /></> }], { initialEntries: [at] })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}
const rows = async () => within(await screen.findByRole('table')).getAllByRole('row').slice(1)

beforeEach(() => {
  vi.clearAllMocks()
  for (let id = 1; id <= lastToastId(); id++) dismissToast(id) // a failure stays until it is closed
  ensure.mockResolvedValue(true)
  active = [file(), live]
  trash = [gone]
  vi.mocked(listLibrary).mockImplementation(async (view) => (view === 'trash' ? trash : active))
})

describe('/admin/files', () => {
  it('finds by file, owner or institution, and by kind and place; the choices are in the address', async () => {
    const user = userEvent.setup()
    const router = wrap()
    expect(await rows()).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'ค้นหา' }), 'ตัวอย่าง ศิรินทร์')
    expect(await rows()).toHaveLength(1)
    expect((await rows())[0]).toHaveTextContent('ค่ายวิทย์.pdf')
    await user.selectOptions(screen.getByRole('combobox', { name: 'แหล่งเก็บ' }), 'storage')
    expect(router.state.location.search).toContain('source=storage')
    expect(screen.getByText('ไม่พบไฟล์ที่ตรงกับเงื่อนไข')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(await rows()).toHaveLength(2)
    expect(router.state.location.search).toBe('')
  })

  it('a certificate in force has no way to the trash, and one line says why', async () => {
    wrap()
    await rows()
    expect(screen.getByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ย้าย ค่ายวิทย์.pdf ไปถังขยะ' })).not.toBeInTheDocument()
    expect(screen.getByText('เกียรติบัตรที่ยังมีผลย้ายไปถังขยะไม่ได้ เพราะยังต้องใช้ตรวจสอบ')).toBeInTheDocument()
  })

  it('asks before a file goes to the trash; afterwards the row is gone and the heading has the focus', async () => {
    vi.mocked(manageLibraryFile).mockImplementation(async () => { active = [live]; return { ok: true, data: { id: 'x', action: 'x' } } })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
    expect(manageLibraryFile).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('dialog', { name: 'ย้ายไฟล์ไปถังขยะ' })).getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(manageLibraryFile).toHaveBeenCalledWith('storage', 'f1', 'delete')
    expect(await rows()).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'คลังไฟล์' })).toHaveFocus()
  })

  it('a file that could not be moved to the trash: the dialog says why, once', async () => {
    vi.mocked(manageLibraryFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
    const box = within(screen.getByRole('dialog', { name: 'ย้ายไฟล์ไปถังขยะ' }))
    await user.click(box.getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    expect(await box.findByText(msgOf('network_error').title)).toBeInTheDocument()
    expect(screen.getAllByText(msgOf('network_error').title)).toHaveLength(1) // no message over the dialog's own
  })

  it('the trash: how many, until when, and a way back', async () => {
    vi.mocked(manageLibraryFile).mockImplementation(async () => { trash = []; return { ok: true, data: { id: 'x', action: 'x' } } })
    const user = userEvent.setup()
    const router = wrap()
    await user.click(await screen.findByRole('button', { name: 'ถังขยะ (1)' }))
    expect(router.state.location.search).toBe('?view=trash')
    expect(screen.getByRole('heading', { name: 'ถังขยะ' })).toHaveFocus()
    expect((await rows())[0]).toHaveTextContent(/จะลบถาวร.*2570/)
    await user.click(screen.getByRole('button', { name: 'กู้คืน เก่า.png' }))
    expect(manageLibraryFile).toHaveBeenCalledWith('storage', 'f2', 'restore')
    expect(await screen.findByText('ถังขยะว่างอยู่')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'ถังขยะ' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'กลับไปคลังไฟล์' }))
    expect(await rows()).toHaveLength(2)
  })

  it('opens the tab before the link is known, and closes it when there is none', async () => {
    const tab = { close: vi.fn(), location: { href: '' }, opener: {} }
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    vi.mocked(manageLibraryFile).mockResolvedValueOnce({ ok: true, data: { id: 'f1', action: 'open', url: 'https://files.example/x' } }).mockResolvedValueOnce({ ok: false, code: 'file_unavailable' })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'เปิดไฟล์ ผลงาน.pdf' }))
    expect(tab.location.href).toBe('https://files.example/x')
    expect(tab.opener).toBeNull()
    await user.click(screen.getByRole('button', { name: 'เปิดไฟล์ ผลงาน.pdf' }))
    expect(tab.close).toHaveBeenCalledOnce()
    expect(await screen.findByText(msgOf('file_unavailable').title)).toBeInTheDocument()
    expect(screen.getByText('"ผลงาน.pdf"')).toBeInTheDocument() // several rows look alike
    open.mockRestore()
  })

  it('says that older files may be missing once a source gives as many as it can', async () => {
    active = Array.from({ length: LIBRARY_LIMIT }, (_, i) => file({ id: `f${i}`, name: `ไฟล์ ${i}.pdf` }))
    wrap()
    expect(await rows()).toHaveLength(25)
    expect(screen.getByText('หน้า 1 จาก 40 · 1,000 ไฟล์')).toBeInTheDocument()
    expect(screen.getByText('แสดงเฉพาะไฟล์ล่าสุด ไฟล์เก่ากว่านี้อาจไม่อยู่ในรายการ')).toBeInTheDocument()
  })

  it('a library that did not load can be tried again', async () => {
    vi.mocked(listLibrary).mockRejectedValueOnce(new Error('network_error'))
    wrap('/admin/files')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await rows()).toHaveLength(2)
  })
})

/** The file is gone on the server: the action fails, and the next read no longer has it. */
const goneMeanwhile = () => vi.mocked(manageLibraryFile).mockImplementation(async () => { active = [live]; trash = []; return { ok: false, code: 'not_found' } })
const titled = (name: string) => screen.getByRole('heading', { name })

describe('a file that is gone leaves the list, and the focus is not lost', () => {
  it('open', async () => {
    goneMeanwhile()
    const open = vi.spyOn(window, 'open').mockReturnValue({ close: vi.fn() } as unknown as Window)
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'เปิดไฟล์ ผลงาน.pdf' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'เปิดไฟล์ ผลงาน.pdf' })).not.toBeInTheDocument())
    expect(screen.getByText('"ผลงาน.pdf"')).toBeInTheDocument()
    await waitFor(() => expect(titled('คลังไฟล์')).toHaveFocus())
    open.mockRestore()
  })

  it('restore', async () => {
    goneMeanwhile()
    const user = userEvent.setup()
    wrap('/admin/files?view=trash')
    await user.click(await screen.findByRole('button', { name: 'กู้คืน เก่า.png' }))
    expect(await screen.findByText('ถังขยะว่างอยู่')).toBeInTheDocument()
    expect(screen.getByText('"เก่า.png"')).toBeInTheDocument()
    await waitFor(() => expect(titled('ถังขยะ')).toHaveFocus())
  })

  it('move to the trash: the dialog keeps the reason, and closing it goes to the heading', async () => {
    goneMeanwhile()
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
    const box = within(screen.getByRole('dialog'))
    await user.click(box.getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    expect(await box.findByText(msgOf('not_found').title)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' })).not.toBeInTheDocument())
    await user.click(box.getByRole('button', { name: 'ยกเลิก' }))
    await waitFor(() => expect(titled('คลังไฟล์')).toHaveFocus())
  })
})

/**
 * jsdom has no showModal. This one does what a browser does with the focus: while a dialog is modal nothing outside it can take the focus,
 * and close() gives the focus back to where it was (as in lists.test.tsx).
 */
describe('the focus after the question, with a native dialog', () => {
  const focus = HTMLElement.prototype.focus
  const from = new WeakMap<HTMLDialogElement, Element | null>()
  beforeAll(() => {
    HTMLElement.prototype.focus = function (o?: FocusOptions) {
      const modal = document.querySelector('dialog[open]')
      if (!modal || modal.contains(this)) focus.call(this, o)
    }
    HTMLDialogElement.prototype.showModal = function () {
      from.set(this, document.activeElement)
      this.setAttribute('open', '')
      this.querySelector('button')?.focus()
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
      const back = from.get(this)
      if (back instanceof HTMLElement && back.isConnected) back.focus()
    }
  })
  afterAll(() => {
    HTMLElement.prototype.focus = focus
    delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).showModal
    delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).close
  })

  it('moved to the trash: the page heading has it', async () => {
    vi.mocked(manageLibraryFile).mockImplementation(async () => { active = [live]; return { ok: true, data: { id: 'x', action: 'x' } } })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(titled('คลังไฟล์')).toHaveFocus())
  })
})

it('a restore on its way keeps its button and its focus; when it fails, both stay', async () => {
  let done!: () => void
  vi.mocked(manageLibraryFile).mockImplementation(() => new Promise((r) => { done = () => r({ ok: false, code: 'network_error' }) }))
  const user = userEvent.setup()
  wrap('/admin/files?view=trash')
  const button = await screen.findByRole('button', { name: 'กู้คืน เก่า.png' })
  await user.click(button)
  expect(button).not.toBeDisabled() // Chrome drops the focus of a button that becomes disabled
  expect(button).toHaveAttribute('aria-disabled', 'true')
  await user.click(button)
  expect(manageLibraryFile).toHaveBeenCalledOnce()
  await act(async () => done())
  expect(button).not.toHaveAttribute('aria-disabled')
  expect(button).toHaveFocus()
})

it('a trash that is cut does not give an exact number', async () => {
  trash = Array.from({ length: LIBRARY_LIMIT }, (_, i) => ({ ...gone, id: `g${i}` }))
  wrap()
  expect(await screen.findByRole('button', { name: 'ถังขยะ (1,000+)' })).toBeInTheDocument()
})

it.each([
  ['moved to the trash', '/admin/files', 'ย้าย ผลงาน.pdf ไปถังขยะ'],
  ['restored', '/admin/files?view=trash', 'กู้คืน เก่า.png'],
])('a file that is %s: the requests are read again too', async (what, at, name) => {
  vi.mocked(manageLibraryFile).mockResolvedValue({ ok: true, data: { id: 'x', action: 'x' } })
  const user = userEvent.setup()
  wrap(at)
  client.setQueryData(['admin-requests', 'doc'], { reqs: [], full: false })
  await user.click(await screen.findByRole('button', { name }))
  if (what === 'moved to the trash') await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ย้ายไปถังขยะ' }))
  await waitFor(() => expect(client.getQueryState(['admin-requests', 'doc'])?.isInvalidated).toBe(true))
})

/** An identity check that answers when the test says so. */
const slowCheck = () => {
  let done!: (ok: boolean) => void
  ensure.mockImplementationOnce(() => new Promise<boolean>((r) => { done = r }))
  return (ok = true) => act(async () => done(ok))
}

it.each(['cancel', 'close'])('%s while the identity is being checked: nothing is sent, and the next question is not busy', async (how) => {
  const check = slowCheck()
  const user = userEvent.setup()
  wrap()
  await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
  const dialog = screen.getByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: 'ย้ายไปถังขยะ' }))
  if (how === 'cancel') await user.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }))
  else await act(async () => { dialog.dispatchEvent(new Event('close')) }) // what Escape ends in
  await user.click(screen.getByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'ย้ายไปถังขยะ' })).toBeEnabled()
  await check()
  expect(manageLibraryFile).not.toHaveBeenCalled()
})

it('busy from the press on: a second press does not send twice', async () => {
  vi.mocked(manageLibraryFile).mockResolvedValue({ ok: true, data: { id: 'x', action: 'x' } })
  const check = slowCheck()
  const user = userEvent.setup()
  wrap()
  await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
  const button = within(screen.getByRole('dialog')).getByRole('button', { name: 'ย้ายไปถังขยะ' })
  await user.click(button)
  expect(button).toHaveAttribute('aria-busy', 'true')
  await user.click(button)
  await check()
  expect(ensure).toHaveBeenCalledOnce()
  expect(manageLibraryFile).toHaveBeenCalledOnce()
})
