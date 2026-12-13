import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { PillTabs, type PillTab } from './PillTabs'

type K = 'a' | 'b' | 'c'
const TABS: PillTab<K>[] = [
  { key: 'a', label: 'บุคคล', count: 3 },
  { key: 'b', label: 'สถาบัน', count: 0 },
  { key: 'c', label: 'อื่น ๆ', count: null },
]

function Harness({ onChange = () => {} }: { onChange?: (k: K) => void }) {
  const [v, setV] = useState<K>('a')
  return <PillTabs label="หมวด" idPrefix="t" tabs={TABS} value={v} onChange={(k) => { setV(k); onChange(k) }} />
}

describe('PillTabs', () => {
  it('is a labelled tablist wired to its panels, counts in the name', () => {
    render(<Harness />)
    expect(screen.getByRole('tablist', { name: 'หมวด' })).toBeInTheDocument()
    const a = screen.getByRole('tab', { name: 'บุคคล (3)' })
    expect(a).toHaveAttribute('aria-selected', 'true')
    expect(a).toHaveAttribute('id', 't-tab-a')
    expect(a).toHaveAttribute('aria-controls', 't-panel-a')
    expect(a).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: 'สถาบัน (0)' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tab', { name: 'อื่น ๆ' })).toHaveAttribute('aria-selected', 'false')
  })

  it('click selects', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByRole('tab', { name: 'สถาบัน (0)' }))
    expect(onChange).toHaveBeenLastCalledWith('b')
    expect(screen.getByRole('tab', { name: 'สถาบัน (0)' })).toHaveAttribute('aria-selected', 'true')
  })

  it('arrow keys, Home and End move focus and select (wrapping)', async () => {
    render(<Harness />)
    screen.getByRole('tab', { name: 'บุคคล (3)' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'สถาบัน (0)' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'สถาบัน (0)' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'อื่น ๆ' })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'บุคคล (3)' })).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'อื่น ๆ' })).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'บุคคล (3)' })).toHaveAttribute('aria-selected', 'true')
  })
  it('draws the selected fill as one named pill span', () => {
    render(<PillTabs label="หมวด" idPrefix="t" value="a" onChange={() => {}} tabs={[{ key: 'a', label: 'ก' }, { key: 'b', label: 'ข' }]} />)
    const pills = document.querySelectorAll('[data-pill]')
    expect(pills).toHaveLength(1)
    expect((pills[0] as HTMLElement).style.viewTransitionName).toBe('t-pill')
    expect(screen.getByRole('tab', { name: 'ก' })).toContainElement(pills[0] as HTMLElement)
  })
})
