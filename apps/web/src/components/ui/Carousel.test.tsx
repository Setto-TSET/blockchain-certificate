import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Carousel, pageInfo } from './Carousel'

describe('pageInfo', () => {
  it('counts pages from track and viewport width', () => {
    expect(pageInfo(0, 1000, 400)).toEqual({ page: 0, pages: 3 })
    expect(pageInfo(400, 1000, 400)).toEqual({ page: 1, pages: 3 })
  })
  it('reports the last page when scrolled to the end, even if that is less than a full page', () => {
    expect(pageInfo(600, 1000, 400)).toEqual({ page: 2, pages: 3 })
  })
  it('is a single page when everything fits or there is no layout', () => {
    expect(pageInfo(0, 400, 400)).toEqual({ page: 0, pages: 1 })
    expect(pageInfo(0, 0, 0)).toEqual({ page: 0, pages: 1 })
  })
})

describe('Carousel', () => {
  const scrollTo = vi.fn()
  const items = ['ก', 'ข', 'ค', 'ง', 'จ']
  const view = () => render(<Carousel label="แฟ้มแนะนำ" items={items} itemKey={(s) => s} renderItem={(s) => <a href={`#${s}`}>{s}</a>} />)

  beforeEach(() => {
    // jsdom has no layout: fake a 1000px track in a 400px viewport (3 pages).
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1000)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
    HTMLElement.prototype.scrollTo = scrollTo
  })
  afterEach(() => {
    vi.restoreAllMocks()
    scrollTo.mockReset()
  })

  it('labels the region and each slide', () => {
    view()
    expect(screen.getByRole('region', { name: 'แฟ้มแนะนำ' })).toHaveAttribute('aria-roledescription', 'carousel')
    expect(screen.getByRole('group', { name: '2 จาก 5' })).toHaveAttribute('aria-roledescription', 'slide')
  })

  it('shows one dot per page and disables "previous" on the first page', () => {
    view()
    expect(screen.getAllByRole('button', { name: /^ไปหน้า/ })).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'ไปหน้า 1' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'เลื่อนไปก่อนหน้า' })).toBeDisabled()
  })

  it('"next" scrolls one page and announces it', async () => {
    view()
    await userEvent.click(screen.getByRole('button', { name: 'เลื่อนไปถัดไป' }))
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 400 }))
    expect(screen.getByRole('button', { name: 'ไปหน้า 2' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText('หน้า 2 จาก 3')).toBeInTheDocument()
  })

  it('a dot jumps to its page; the last page is clamped to the end of the track', async () => {
    view()
    await userEvent.click(screen.getByRole('button', { name: 'ไปหน้า 3' }))
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 600 }))
    expect(screen.getByRole('button', { name: 'เลื่อนไปถัดไป' })).toBeDisabled()
  })

  it('arrow keys inside the track change page', async () => {
    view()
    screen.getByRole('link', { name: 'ก' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 400 }))
    await userEvent.keyboard('{ArrowLeft}')
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 0 }))
  })

  it('hides the controls when everything fits on one page', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400)
    view()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('renders nothing without items', () => {
    const { container } = render(<Carousel label="ว่าง" items={[]} itemKey={(s: string) => s} renderItem={(s) => s} />)
    expect(container).toBeEmptyDOMElement()
  })
})
