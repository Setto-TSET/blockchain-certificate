import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Wizard, type WizardStep } from './Wizard'

type D = { name: string; secret: string }
const initial: D = { name: '', secret: '' }

const steps: WizardStep<D>[] = [
  {
    id: 'one', title: 'ขั้นแรก', description: 'กรอกชื่อ',
    render: (ctx) => (
      <>
        <label>ชื่อ<input value={ctx.data.name} onChange={(e) => ctx.setData({ name: e.target.value })} /></label>
        <label>ลับ<input value={ctx.data.secret} onChange={(e) => ctx.setData({ secret: e.target.value })} /></label>
      </>
    ),
    validate: (d) => (d.name ? true : 'name_required'),
  },
  { id: 'two', title: 'ขั้นสอง', description: 'ยืนยัน', render: () => <p>STEP TWO</p>, lockBack: true },
  { id: 'done', title: 'เสร็จสิ้น', description: 'จบ', render: () => <p>DONE</p>, final: true },
]

describe('Wizard', () => {
  it('blocks next until the step validates, then shows the catalogue message', async () => {
    const user = userEvent.setup()
    render(<Wizard steps={steps} initial={initial} />)
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกชื่อ')
    await user.type(screen.getByLabelText('ชื่อ'), 'ก')
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByText('STEP TWO')).toBeInTheDocument()
  })

  it('the action bar has the colour of the card around it', () => {
    render(<Wizard steps={steps} initial={initial} />)
    const bar = screen.getByRole('button', { name: 'ถัดไป' }).parentElement!
    expect(bar).toHaveClass('bg-paper')
    expect(bar).not.toHaveClass('bg-surface')
  })

  it('shows progress as x/y', () => {
    render(<Wizard steps={steps} initial={initial} />)
    expect(screen.getByText('ขั้นที่ 1/3: ขั้นแรก')).toBeInTheDocument()
  })

  it('hides back on a lockBack step', async () => {
    const user = userEvent.setup()
    render(<Wizard steps={steps} initial={initial} />)
    await user.type(screen.getByLabelText('ชื่อ'), 'ก')
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.queryByRole('button', { name: 'ย้อนกลับ' })).not.toBeInTheDocument()
  })

  it.each(['ทำต่อจากเดิม', 'เริ่มใหม่'])('%s on a draft at the first step leaves the keyboard on the step heading', async (button) => {
    sessionStorage.setItem('f', JSON.stringify({ index: 0, data: { name: 'ก' } }))
    const user = userEvent.setup()
    render(<Wizard steps={steps} initial={initial} storageKey="f" />)
    await user.click(screen.getByRole('button', { name: button }))
    expect(screen.getByRole('heading', { name: 'ขั้นแรก' })).toHaveFocus()
    sessionStorage.removeItem('f')
  })

  it('autosaves without omitted keys and offers to restore', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Wizard steps={steps} initial={initial} storageKey="t" draftOmit={['secret']} />)
    await user.type(screen.getByLabelText('ชื่อ'), 'สมชาย')
    await user.type(screen.getByLabelText('ลับ'), 'pw123')
    await waitFor(() => expect(sessionStorage.getItem('t')).toContain('สมชาย'))
    expect(sessionStorage.getItem('t')).not.toContain('pw123')
    unmount()
    render(<Wizard steps={steps} initial={initial} storageKey="t" draftOmit={['secret']} />)
    await user.click(screen.getByRole('button', { name: 'ทำต่อจากเดิม' }))
    expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมชาย')
    expect(screen.getByLabelText('ลับ')).toHaveValue('')
  })

  it('clears the draft on reaching a final step', async () => {
    const user = userEvent.setup()
    render(<Wizard steps={[steps[0]!, steps[2]!]} initial={initial} storageKey="t" />)
    await user.type(screen.getByLabelText('ชื่อ'), 'ก')
    await waitFor(() => expect(sessionStorage.getItem('t')).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(screen.getByText('DONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('t')).toBeNull()
  })

  it('bare mode (sign-up popup) shows steps as dots, not numbers', () => {
    render(<Wizard steps={steps} initial={initial} bare />)
    expect(screen.getByText('ขั้นที่ 1/3: ขั้นแรก')).toBeInTheDocument()
    expect(screen.queryByText('1')).not.toBeInTheDocument()
    expect(screen.getByLabelText('ขั้นที่ 1: ขั้นแรก')).toHaveAttribute('aria-current', 'step')
  })
})
