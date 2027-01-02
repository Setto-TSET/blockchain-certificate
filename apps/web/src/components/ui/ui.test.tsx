import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Button } from './Button'
import { FormError } from './FormError'
import { TextField } from './TextField'
import { DataTable } from './DataTable'
import { Dialog } from './Dialog'
import { EmptyState } from './EmptyState'
import { HashText, shortHash } from './HashText'
import { ImageUploadField } from './ImageUploadField'
import { LoadError } from './LoadError'
import { StatCard } from './StatCard'
import { StatusPill } from './StatusPill'
import { SkeletonDashboard, SkeletonForm, SkeletonProfile } from './Skeleton'
import { removeImage } from '../../services/images'

vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn(async () => true) }))
vi.mock('../../services/images', async (orig) => ({ ...(await orig<typeof import('../../services/images')>()), removeImage: vi.fn() }))

describe('ui primitives', () => {
  it('Button shows busy state and is disabled while loading', () => {
    render(<Button loading>บันทึก</Button>)
    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })
  it('LoadError inside a form: trying again does not send the form', async () => {
    const send = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    const again = vi.fn(async () => {})
    render(<form onSubmit={send}><LoadError onRetry={again} /></form>)
    await userEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(again).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
  })
  const failedPart = (retry: () => Promise<unknown> = async () => {}) => {
    const ui = (failed: boolean) => <><h1 id="page-heading" tabIndex={-1}>หัวข้อ</h1>{failed && <LoadError onRetry={retry} />}<input aria-label="ช่องอื่น" /></>
    const { rerender } = render(ui(true))
    return { button: screen.getByRole('button', { name: 'ลองอีกครั้ง' }), arrive: () => rerender(ui(false)) }
  }
  // What Chrome does to a button that gets disabled. jsdom keeps the focus, and ignores blur() on a disabled button.
  const dropFocus = () => {
    const other = screen.getByRole('textbox')
    act(() => { other.focus(); other.blur() })
    expect(document.body).toHaveFocus()
  }
  it('LoadError: data that arrives by itself takes the focus on its button to the page heading', () => {
    const { button, arrive } = failedPart()
    button.focus()
    arrive()
    expect(screen.getByRole('heading')).toHaveFocus()
  })
  it('LoadError: a retry that fails again leaves the focus on its button', async () => {
    const { button } = failedPart()
    await userEvent.click(button)
    expect(button).toHaveFocus()
  })
  it('LoadError: data that arrives during a retry, after the busy button lost the focus, moves it to the heading', async () => {
    const { button, arrive } = failedPart(() => new Promise(() => {}))
    await userEvent.click(button)
    dropFocus()
    arrive()
    expect(screen.getByRole('heading')).toHaveFocus()
  })
  it('LoadError: a person who moved on keeps their place', async () => {
    const { button, arrive } = failedPart(() => new Promise(() => {}))
    await userEvent.click(button)
    screen.getByRole('textbox').focus()
    arrive()
    expect(screen.getByRole('textbox')).toHaveFocus()
  })
  // The real order of a retry that succeeds: the promise of refetch() resolves first, and React hears of the data afterwards.
  it('LoadError: a retry that resolves before its data is shown still moves the focus to the heading', async () => {
    let resolve: () => void = () => undefined
    const { button, arrive } = failedPart(() => new Promise<void>((done) => { resolve = done }))
    await userEvent.click(button)
    dropFocus()
    await act(async () => { resolve(); await Promise.resolve(); arrive() })
    expect(screen.getByRole('heading')).toHaveFocus()
  })
  it('LoadError: a retry that comes back forbidden takes the focus from its button to the heading', () => {
    const ui = (code: string) => <><h1 id="page-heading" tabIndex={-1}>หัวข้อ</h1><LoadError code={code} onRetry={async () => {}} /></>
    const { rerender } = render(ui('network_error'))
    screen.getByRole('button', { name: 'ลองอีกครั้ง' }).focus()
    rerender(ui('forbidden'))
    expect(screen.getByRole('heading')).toHaveFocus()
  })
  // Chrome drops the focus of a button that gets disabled; jsdom keeps it, so these tests drop it themselves.
  const loadingWithoutFocus = () => {
    const ui = (loading: boolean) => <><Button loading={loading}>บันทึก</Button><input aria-label="ช่องอื่น" /></>
    const { rerender } = render(ui(false))
    const button = screen.getByRole('button')
    const other = screen.getByRole('textbox')
    act(() => button.focus())
    rerender(ui(true))
    act(() => { other.focus(); other.blur() })
    expect(document.body).toHaveFocus()
    return { button, other, done: () => rerender(ui(false)) }
  }
  it('Button takes the focus back when loading ends', () => {
    const { button, done } = loadingWithoutFocus()
    done()
    expect(button).toHaveFocus()
  })
  it('Button leaves the focus where the person moved it while loading', () => {
    const { other, done } = loadingWithoutFocus()
    act(() => other.focus())
    done()
    expect(other).toHaveFocus()
  })
  it('Button that did not have the focus does not take it when loading ends', () => {
    const { rerender } = render(<Button loading>บันทึก</Button>)
    rerender(<Button>บันทึก</Button>)
    expect(document.body).toHaveFocus()
  })
  it('Button keeps its label and shows a spinner while loading (no width jump)', () => {
    render(<Button loading>บันทึก</Button>)
    const button = screen.getByRole('button')
    expect(button).toHaveTextContent('บันทึก')
    expect(button.querySelector('.spinner')).toHaveAttribute('aria-hidden', 'true')
    expect(button).toHaveTextContent('กำลังดำเนินการ')
  })
  it('Button ripples from the press point and cleans up', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const own = vi.fn()
    render(<Button onPointerDown={own}>บันทึก</Button>)
    const b = screen.getByRole('button', { name: 'บันทึก' })
    fireEvent.pointerDown(b, { button: 0, clientX: 10, clientY: 10 })
    const r = b.querySelector('.ripple')
    expect(r).not.toBeNull()
    expect(r).toHaveAttribute('aria-hidden', 'true')
    expect(own).toHaveBeenCalledTimes(1)
    fireEvent.animationEnd(r!)
    expect(b.querySelector('.ripple')).toBeNull()
    Reflect.deleteProperty(window, 'matchMedia')
  })

  it('Button has no ripple while loading', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    render(<Button loading>บันทึก</Button>)
    const b = screen.getByRole('button')
    fireEvent.pointerDown(b, { button: 0, clientX: 10, clientY: 10 })
    expect(b.querySelector('.ripple')).toBeNull()
    Reflect.deleteProperty(window, 'matchMedia')
  })
  it('Button has no ripple under reduced motion', () => {
    render(<Button>บันทึก</Button>)
    const b = screen.getByRole('button', { name: 'บันทึก' })
    fireEvent.pointerDown(b, { clientX: 10, clientY: 10 })
    expect(b.querySelector('.ripple')).toBeNull()
  })
  it('FormError renders nothing without a code', () => {
    const { container } = render(<FormError code={null} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('FormError renders the catalogue message as an alert', () => {
    render(<FormError code="invalid_credentials" />)
    expect(screen.getByRole('alert')).toHaveTextContent('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
  })
  it('TextField links label and error to the input', () => {
    render(<TextField label="อีเมล" errorCode="invalid_email" />)
    const input = screen.getByLabelText('อีเมล')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('รูปแบบอีเมลไม่ถูกต้อง')
  })
  it('DataTable renders a captioned table with one cell per column', () => {
    render(<DataTable caption="สมาชิก" rows={[{ id: 'a', name: 'ก' }, { id: 'b', name: 'ข' }]} rowKey={(r) => r.id}
      columns={[{ head: 'ชื่อ', cell: (r) => r.name }, { head: 'รหัส', cell: (r) => r.id }]} />)
    expect(screen.getByRole('table', { name: 'สมาชิก' })).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.getByRole('cell', { name: 'ข' })).toBeInTheDocument()
  })
  it('DataTable sorts by a heading: up, down, then back to the given order, with empty values last', async () => {
    const user = userEvent.setup()
    render(<DataTable caption="ใบ" rows={[{ id: 'ข', n: 2 }, { id: 'ค', n: null }, { id: 'ก', n: 10 }]} rowKey={(r) => r.id}
      columns={[{ head: 'ชื่อ', cell: (r) => r.id, sort: (r) => r.id }, { head: 'จำนวน', cell: (r) => r.n ?? '—', sort: (r) => r.n }]} />)
    const order = () => screen.getAllByRole('row').slice(1).map((r) => r.firstChild?.textContent).join('')
    const press = (name: string) => user.click(screen.getByRole('button', { name }))
    await press('จำนวน')
    expect(order()).toBe('ขกค')
    expect(screen.getByRole('columnheader', { name: 'จำนวน' })).toHaveAttribute('aria-sort', 'ascending')
    await press('จำนวน')
    expect(order()).toBe('กขค')
    await press('จำนวน')
    expect(order()).toBe('ขคก')
    await press('ชื่อ')
    expect(order()).toBe('กขค')
  })
  it('DataTable selects all rows shown, skips disabled ones and keeps keys that are not shown', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DataTable caption="ใบ" rows={[{ id: 'a' }, { id: 'b' }, { id: 'c' }]} rowKey={(r) => r.id} columns={[{ head: 'ชื่อ', cell: (r) => r.id }]}
      select={{ picked: new Set(['a', 'hidden']), onChange, label: (r) => r.id, disabled: (r) => r.id === 'c' }} />)
    const all = screen.getByRole<HTMLInputElement>('checkbox', { name: 'เลือกทั้งหมดที่แสดง' })
    expect(all.indeterminate).toBe(true)
    await user.click(all)
    expect([...onChange.mock.calls[0][0]].sort()).toEqual(['a', 'b', 'hidden'])
    expect(screen.getByRole('checkbox', { name: 'เลือก c' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'เลือก a' }))
    expect([...onChange.mock.calls[1][0]]).toEqual(['hidden'])
  })
  it('DataTable pages after sorting and stays on a real page when rows disappear', async () => {
    const user = userEvent.setup()
    const table = (n: number) => <DataTable caption="ใบ" pageSize={2} rows={Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, n: i }))} rowKey={(r) => r.id}
      columns={[{ head: 'ชื่อ', cell: (r) => r.id, sort: (r) => -r.n }]} />
    const { rerender } = render(table(5))
    const cells = () => screen.getAllByRole('cell').map((c) => c.textContent)
    expect(cells()).toEqual(['r1', 'r2'])
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(cells()).toEqual(['r5'])
    // Not the disabled attribute: that would drop keyboard focus on the button just pressed.
    const nextButton = screen.getByRole('button', { name: 'ถัดไป' })
    expect(nextButton).toHaveAttribute('aria-disabled', 'true')
    expect(nextButton).toBeEnabled()
    expect(nextButton).toHaveFocus()
    await user.click(nextButton)
    expect(cells()).toEqual(['r5'])
    await user.click(screen.getByRole('button', { name: 'ก่อนหน้า' }))
    await user.click(screen.getByRole('button', { name: 'ก่อนหน้า' }))
    const prevButton = screen.getByRole('button', { name: 'ก่อนหน้า' })
    expect(prevButton).toHaveAttribute('aria-disabled', 'true')
    expect(prevButton).toHaveFocus()
    await user.click(prevButton)
    expect(cells()).toEqual(['r1', 'r2'])
    await user.click(nextButton)
    await user.click(nextButton)
    rerender(table(3))
    expect(cells()).toEqual(['r3'])
    await user.click(screen.getByRole('button', { name: 'ชื่อ' })) // sorting goes back to page 1
    expect(cells()).toEqual(['r3', 'r2'])
    rerender(table(2))
    expect(screen.queryByRole('button', { name: 'ถัดไป' })).toBeNull()
  })
  it('DataTable pages the stacked table too', async () => {
    const user = userEvent.setup()
    render(<DataTable stack caption="ใบ" pageSize={2} rows={[{ id: 'a' }, { id: 'b' }, { id: 'c' }]} rowKey={(r) => r.id} columns={[{ head: 'ชื่อ', cell: (r) => r.id }]} />)
    const cells = () => screen.getAllByRole('cell').map((c) => c.textContent)
    expect(cells()).toEqual(['a', 'b'])
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(cells()).toEqual(['c'])
    expect(screen.getByText('หน้า 2 จาก 2')).toBeInTheDocument()
  })
  it('DataTable opens: a press on a row presses its first button, a press on a link in it does not', async () => {
    const user = userEvent.setup()
    const open = vi.fn()
    render(<DataTable opens stack="brief" unit="คน" caption="คน" rows={[{ id: 'a' }]} rowKey={(r) => r.id} columns={[
      { head: 'อีเมล', cell: (r) => <a href="#x">{r.id}@x.th</a> }, { head: 'ชื่อ', lead: true, cell: (r) => <button type="button" onClick={() => open(r.id)}>{r.id}</button> }, { head: 'บทบาท', cell: () => 'ครู' }]} />)
    await user.click(screen.getByText('ครู'))
    expect(open).toHaveBeenCalledExactlyOnceWith('a')
    expect(screen.getByRole('button', { name: 'a' })).toHaveFocus() // a panel that closes gives the focus back to it
    await user.click(screen.getByRole('link', { name: 'a@x.th' }))
    expect(open).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('navigation', { name: 'เลื่อนหน้า คน' })).toHaveTextContent(/^1 คน$/) // one page: how many, and no buttons
  })
  it('DataTable marks ticked rows', () => {
    render(<DataTable caption="ใบ" rows={[{ id: 'a' }, { id: 'b' }]} rowKey={(r) => r.id} columns={[{ head: 'ชื่อ', cell: (r) => r.id }]}
      select={{ picked: new Set(['a']), onChange: () => {}, label: (r) => r.id }} />)
    const [, a, b] = screen.getAllByRole('row')
    expect(a).toHaveAttribute('data-picked')
    expect(b).not.toHaveAttribute('data-picked')
  })
  it('two open dialogs keep their own names', () => {
    render(<><Dialog open title="แผง" side onClose={() => {}}>x</Dialog><Dialog open title="ยืนยัน" onClose={() => {}}>y</Dialog></>)
    expect(screen.getByRole('dialog', { name: 'แผง' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'ยืนยัน' })).toBeInTheDocument()
  })
  it('closing a dialog inside another one does not close the outer one', () => {
    const onClose = vi.fn()
    const nested = (locked: boolean) => <Dialog open title="แผง" side locked={locked} onClose={onClose}><Dialog open title="ยืนยัน" onClose={() => {}}>y</Dialog></Dialog>
    const { rerender } = render(nested(false))
    const inner = screen.getByRole('dialog', { name: 'ยืนยัน' })
    fireEvent(inner, new Event('close'))
    expect(onClose).not.toHaveBeenCalled()
    rerender(nested(true))
    const cancel = new Event('cancel', { cancelable: true })
    fireEvent(inner, cancel)
    expect(cancel.defaultPrevented).toBe(false) // the locked outer one does not answer for it
  })
  it('a side panel can be closed from the top, an ordinary dialog adds no button', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(<Dialog open title="แผง" side onClose={onClose}>x</Dialog>)
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    rerender(<Dialog open title="ยืนยัน" onClose={onClose}>y</Dialog>)
    expect(screen.queryByRole('button', { name: 'ปิด' })).toBeNull()
  })
  it('a locked side panel cannot be closed from the top', () => {
    render(<Dialog open title="แผง" side locked onClose={() => {}}>x</Dialog>)
    expect(screen.getByRole('button', { name: 'ปิด' })).toBeDisabled()
  })
  it.each(['goes away', 'ends up disabled'])('a button that %s with what it did leaves the focus on the title of its dialog', async (how) => {
    const user = userEvent.setup()
    function Once() {
      const [done, setDone] = useState(false)
      return done && how === 'goes away' ? <p>เสร็จ</p> : <button type="button" disabled={done} onClick={() => setDone(true)}>ทำ</button>
    }
    // As a browser does (jsdom has no showModal): the first control has the focus from the start.
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); this.querySelector('button')?.focus() }
    try {
      render(<Dialog open title="งาน" onClose={() => {}}><Once /></Dialog>)
      expect(screen.getByRole('button', { name: 'ทำ' })).toHaveFocus()
      await user.keyboard('{Enter}')
      await waitFor(() => expect(screen.getByRole('heading', { name: 'งาน' })).toHaveFocus())
    } finally { delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).showModal }
  })
  it.each([['removed', 'เลือกรูป'], ['kept, because that failed', 'ลบรูป']])('a picture is %s: the focus is on "%s"', async (what, name) => {
    vi.mocked(removeImage).mockResolvedValue(what === 'removed' ? { ok: true, data: { url: null } } : { ok: false, code: 'network_error' })
    function Photo() {
      const [url, setUrl] = useState<string | null>('data:,x')
      return <ImageUploadField target={{ kind: 'avatar' }} name="ส" label="รูปโปรไฟล์" current={url} onChanged={setUrl} />
    }
    render(<Photo />)
    await userEvent.click(screen.getByRole('button', { name: 'ลบรูป' }))
    await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled())
    expect(screen.getByRole('button', { name })).toHaveFocus()
  })
  it('EmptyState shows the title, the hint and its one action', () => {
    render(<EmptyState title="ยังไม่มีเอกสาร" action={<Button>อัปโหลด</Button>}>อัปโหลดไฟล์แรกได้เลย</EmptyState>)
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีเอกสาร')
    expect(screen.getByText('อัปโหลดไฟล์แรกได้เลย')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'อัปโหลด' })).toBeInTheDocument()
  })
  it('shortHash keeps the start and end of long ids and leaves short ones alone', () => {
    expect(shortHash('0x1234567890abcdef1234567890abcdef')).toBe('0x12345678…abcdef')
    expect(shortHash('abc123')).toBe('abc123')
  })
  it('HashText keeps the full value in the tooltip and names the copy button', () => {
    const v = '0x1234567890abcdef1234567890abcdef'
    render(<HashText value={v} label="รหัสตรวจสอบ" />)
    expect(screen.getByTitle(v)).toHaveTextContent('0x12345678…abcdef')
    expect(screen.getByRole('button', { name: 'คัดลอกรหัสตรวจสอบ' })).toBeInTheDocument()
  })
  it('HashText shows a check on the button after copying, then returns to its label', async () => {
    vi.useFakeTimers()
    render(<HashText value="0xabc" label="รหัสตรวจสอบ" />)
    const b = screen.getByRole('button', { name: 'คัดลอกรหัสตรวจสอบ' })
    // D-078: both labels stay in the DOM and crossfade; the shown one is the layer without data-off.
    const shown = () => b.querySelector('.swap > :not([data-off])')
    await act(async () => { fireEvent.click(b) })
    expect(shown()).toHaveTextContent('คัดลอกแล้ว')
    act(() => { vi.advanceTimersByTime(1500) })
    expect(shown()).toHaveTextContent(/^คัดลอก$/)
    vi.useRealTimers()
  })
  it('shaped skeletons are labelled busy and hide their blocks', () => {
    for (const el of [<SkeletonProfile key="p" />, <SkeletonProfile key="l" logo />, <SkeletonDashboard key="d" />, <SkeletonForm key="f" />]) {
      const { unmount } = render(el)
      const s = screen.getByLabelText('กำลังโหลด')
      expect(s).toHaveAttribute('aria-busy', 'true')
      expect(s).toHaveClass('skeleton')
      unmount()
    }
  })
})

describe('DataTable selection cap', () => {
  function Capped() {
    const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
    return <DataTable caption="ใบ" rows={[{ id: 'a' }, { id: 'b' }, { id: 'c' }]} rowKey={(r) => r.id} columns={[{ head: 'ชื่อ', cell: (r) => r.id }]}
      select={{ picked, max: 2, onChange: (next) => setPicked(new Set([...next].slice(0, 2))), label: (r) => r.id }} />
  }
  it('switches off the unticked rows with a reason, and the header box clears', async () => {
    const user = userEvent.setup()
    render(<Capped />)
    await user.click(screen.getByRole('checkbox', { name: 'เลือก a' }))
    await user.click(screen.getByRole('checkbox', { name: 'เลือก b' }))
    const c = screen.getByRole('checkbox', { name: 'เลือก c' })
    expect(c).toBeDisabled()
    expect(c).toHaveAccessibleDescription(/ครบ 2/)
    expect(screen.getByRole('checkbox', { name: 'เลือก a' })).toBeEnabled()
    await user.click(screen.getByRole('checkbox', { name: 'ล้างที่เลือกทั้งหมด' }))
    for (const id of ['a', 'b', 'c']) expect(screen.getByRole('checkbox', { name: `เลือก ${id}` })).not.toBeChecked()
    expect(c).toBeEnabled()
    await user.click(screen.getByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' })) // more rows than the cap
    await user.click(screen.getByRole('checkbox', { name: 'ล้างที่เลือกทั้งหมด' }))
    expect(screen.getByRole('checkbox', { name: 'เลือก a' })).not.toBeChecked()
  })
})

describe('emphasis goes to what needs someone (D-095)', () => {
  it('puts a pill around a status that waits or is refused, and leaves the usual one as plain words', () => {
    render(<><StatusPill mark="ok">ผ่านการยืนยัน</StatusPill><StatusPill mark="wait">รอ</StatusPill><StatusPill mark="bad">ถูกระงับ</StatusPill></>)
    expect(screen.getByText('ผ่านการยืนยัน')).not.toHaveClass('border')
    expect(screen.getByText('รอ')).toHaveClass('border')
    expect(screen.getByText('ถูกระงับ')).toHaveClass('border', 'text-void')
  })
  it('colours a figure only when it is a failure to act on', () => {
    render(<><StatCard label="ไม่สำเร็จ" value="2" unit="ใบ" alert /><StatCard label="มีผล" value="9" unit="ใบ" /></>)
    expect(screen.getByText('2')).toHaveClass('text-void')
    expect(screen.getByText('9')).not.toHaveClass('text-void')
  })
})
