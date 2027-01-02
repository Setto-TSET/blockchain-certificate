import { act, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { useState, type ComponentType, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrandMark } from './BrandMark'
import { FullPageLoading } from './FullPageLoading'
import { PageLoading } from './TopProgress'
import { EmptyState } from './ui/EmptyState'
import { SkeletonBlock, SkeletonRows } from './ui/Skeleton'

describe('loading signs', () => {
  it('a page inside the frame shows the mark being drawn, and says so to screen readers', () => {
    const { container } = render(<PageLoading />)
    expect(screen.getByRole('status')).toHaveTextContent('กำลังโหลด…')
    expect(container.querySelector('svg.mark-draw')).toHaveAttribute('aria-hidden', 'true')
  })

  it('a whole page uses the sign that index.html already shows, so it does not start over', () => {
    const { container } = render(<FullPageLoading />)
    expect(container.querySelector('[data-page-loading]')).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()
  })

  it('the sign in index.html is the same drawing as the mark of the app', () => {
    const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
    const { container } = render(<BrandMark />)
    const shapes = (root: ParentNode) => [...root.querySelectorAll('svg > *')].map((e) => Object.fromEntries([...e.attributes].map((a) => [a.name, a.value])))
    expect(shapes(page.querySelector('#boot')!)).toEqual(shapes(container))
    expect(page.querySelector('#root + #boot svg.mark-draw')).not.toBeNull()
  })
})

describe('what takes the place of a placeholder', () => {
  const faded: Element[] = []
  afterEach(() => { faded.length = 0; Reflect.deleteProperty(Element.prototype, 'animate') })
  const stub = () => { Element.prototype.animate = vi.fn(function (this: Element) { faded.push(this); return {} as Animation }) }

  function Page({ Wait, then }: { Wait: ComponentType; then: ReactNode }) {
    const [ready, setReady] = useState(false)
    return <div><h1>หัวข้อ</h1>{ready ? then : <Wait />}<button onClick={() => setReady(true)}>มา</button></div>
  }

  it('fades in, and what was there already does not', async () => {
    stub()
    render(<Page Wait={SkeletonRows} then={<p>รายการ</p>} />)
    await act(async () => screen.getByRole('button').click())
    expect(faded).toEqual([screen.getByText('รายการ')])
  })

  it('works for a single block and for a page that is still loading', async () => {
    stub()
    const { unmount } = render(<Page Wait={() => <SkeletonBlock className="h-32" />} then={<p>ตัวเลข</p>} />)
    await act(async () => screen.getByRole('button').click())
    expect(faded).toEqual([screen.getByText('ตัวเลข')])
    unmount()
    faded.length = 0
    render(<Page Wait={PageLoading} then={<p>หน้า</p>} />)
    await act(async () => screen.getByRole('button').click())
    expect(faded).toEqual([screen.getByText('หน้า')])
  })

  it('leaves the next placeholder and a list that arrives one by one to their own animation', async () => {
    stub()
    const { unmount } = render(<Page Wait={PageLoading} then={<SkeletonRows />} />)
    await act(async () => screen.getByRole('button').click())
    expect(faded).toEqual([])
    unmount()
    render(<Page Wait={SkeletonRows} then={<ul className="stagger"><li>ก</li></ul>} />)
    await act(async () => screen.getByRole('button').click())
    expect(faded).toEqual([])
  })
})

describe('EmptyState', () => {
  it('has a picture that only decorates', () => {
    const { container } = render(<EmptyState title="ยังไม่มีเอกสาร" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(/^ยังไม่มีเอกสาร$/)
  })
})
