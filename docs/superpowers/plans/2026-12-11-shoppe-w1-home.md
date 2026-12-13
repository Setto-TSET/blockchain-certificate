# Shoppe layout W1 (Carousel + AvatarRail + home) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Home page shows recommended portfolios as a dotted carousel and member institutions as a rail of round logos (spec `docs/superpowers/specs/2026-12-11-shoppe-layout-design.md` §2.1, §2.2, §3.1).

**Architecture:** Two new shared components in `apps/web/src/components/ui/`: `Carousel` (native CSS scroll-snap, page maths in a pure `pageInfo` function so it is testable without layout) and `AvatarRail` (plain scrollable list of round links). `HomePage` swaps its two `CardGrid`s for them; `PersonCard` is split so its link body can sit inside a carousel slide.

**Tech Stack:** React 19 + TS strict, Tailwind v4 (token classes only), React Router, TanStack Query, Vitest + Testing Library (jsdom), Playwright, oxlint.

## Global Constraints

- Colours, fonts, borders, block shadows stay Positivus (D-037, D-061). Use token classes (`bg-paper`, `bg-surface`, `bg-brand`, `bg-ink`, `text-ink-soft`, `border-ink`, `shadow-card`); no hex values in components.
- No new dependency. Carousel = CSS `scroll-snap` + a few lines of React.
- Thai UI copy follows `GLOSSARY.md` ("เกียรติบัตร", "แฟ้มสะสมผลงาน", "สถาบัน"); code, comments and commits in English (Conventional Commits) ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Touch targets ≥ 44px (`min-h-11`/`size-11`), text ≥ 16px, keyboard focus visible (global `:focus-visible` outline is 3px + 3px offset: scroll containers need ≥ 8px inner padding so it is not clipped).
- `prefers-reduced-motion`: no smooth scrolling (`prefersReducedMotion()` from `src/lib/motion.ts`).
- No autoplay. No horizontal scroll of the whole page at 375px.
- Work on branch `redesign/shoppe-w1` cut from `redesign/shoppe-layout`; PR targets `redesign/shoppe-layout`, never `main` (nothing reaches prod before 17 Dec 2026).

Commands run from `apps/web` with `export PATH=~/.local/bin:$PATH` (pnpm lives there).

---

### Task 0: Branches

- [ ] **Step 1: Push the integration branch and cut W1**

```bash
cd "D:/Blockchain Certificate/.claude/worktrees/web-testing-improvements-a8d882"
git branch --unset-upstream redesign/shoppe-layout
git push -u origin redesign/shoppe-layout
git switch -c redesign/shoppe-w1
```
Expected: `redesign/shoppe-layout` exists on origin with the spec commit; now on `redesign/shoppe-w1`.

---

### Task 1: `Carousel`

**Files:**
- Modify: `apps/web/src/components/ui/Icons.tsx` (append one icon)
- Create: `apps/web/src/components/ui/Carousel.tsx`
- Test: `apps/web/src/components/ui/Carousel.test.tsx`

**Interfaces:**
- Produces: `export function pageInfo(scrollLeft: number, scrollWidth: number, clientWidth: number): { page: number; pages: number }`
- Produces: `export function Carousel<T>(props: { label: string; items: T[]; itemKey: (item: T) => string; renderItem: (item: T, index: number) => ReactNode; slideClass?: string }): JSX.Element | null`
- Produces: `export const ChevronRightIcon` in `Icons.tsx` (same `P` props as the other icons)

- [ ] **Step 1: Write the failing test**

`apps/web/src/components/ui/Carousel.test.tsx`:

```tsx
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/ui/Carousel.test.tsx`
Expected: FAIL — `Failed to resolve import "./Carousel"`.

- [ ] **Step 3: Add the chevron icon**

Append to `apps/web/src/components/ui/Icons.tsx`:

```tsx
export const ChevronRightIcon = ({ size = 20, className }: P) => <svg {...base(size)} className={className}><path d="M9.5 6l6 6-6 6" /></svg>
```

- [ ] **Step 4: Write the implementation**

`apps/web/src/components/ui/Carousel.tsx`:

```tsx
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../lib/motion'
import { ChevronRightIcon } from './Icons'

/** Page maths kept pure: jsdom has no layout, so tests feed widths in directly. The last page may be partial,
 * so "at the end of the track" always counts as the last page. */
export function pageInfo(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  if (clientWidth <= 0 || scrollWidth <= clientWidth) return { page: 0, pages: 1 }
  const pages = Math.ceil(scrollWidth / clientWidth)
  const end = scrollWidth - clientWidth
  const page = scrollLeft >= end - 1 ? pages - 1 : Math.round(scrollLeft / clientWidth)
  return { page, pages }
}

/** About 1.15 cards on a phone (the next card peeks in), 2.5 on a tablet, 3.5 on a desktop (spec §2.1). */
const SLIDE = 'w-[85%] sm:w-[45%] md:w-[38%] lg:w-[27%]'
const ARROW = 'grid size-11 place-items-center rounded-full border border-ink bg-paper transition-colors duration-150 ease-out hover:bg-brand disabled:opacity-40 disabled:hover:bg-paper'

/** Shoppe "Story + Dots" (D-064): a native scroll-snap row with dots and arrows. No autoplay. */
export function Carousel<T>({ label, items, itemKey, renderItem, slideClass = SLIDE }: {
  label: string; items: T[]; itemKey: (item: T) => string; renderItem: (item: T, index: number) => ReactNode; slideClass?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [{ page, pages }, setInfo] = useState({ page: 0, pages: 1 })
  const [announce, setAnnounce] = useState('')

  const measure = useCallback(() => {
    const el = track.current
    if (el) setInfo(pageInfo(el.scrollLeft, el.scrollWidth, el.clientWidth))
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    let frame = 0
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    el.addEventListener('scroll', onScroll, { passive: true })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)
    return () => { el.removeEventListener('scroll', onScroll); resize?.disconnect(); cancelAnimationFrame(frame) }
  }, [measure, items.length])

  const goTo = (i: number) => {
    const el = track.current
    if (!el) return
    const target = Math.max(0, Math.min(i, pages - 1))
    el.scrollTo({ left: Math.min(target * el.clientWidth, el.scrollWidth - el.clientWidth), behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    setInfo({ page: target, pages })
    setAnnounce(`หน้า ${target + 1} จาก ${pages}`)
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(page + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(page - 1) }
  }

  if (items.length === 0) return null
  return (
    <div role="region" aria-roledescription="carousel" aria-label={label} className="flex flex-col gap-4">
      {/* Inner padding keeps the hover lift, block shadow and focus outline inside the scroll box. */}
      {/* Divs, not ul/li: a list may only hold list items, and each slide needs role="group". */}
      <div ref={track} onKeyDown={onKey}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pt-2 pb-4 [scrollbar-width:none] md:-mx-2 md:scroll-px-2 md:gap-6 md:px-2 [&::-webkit-scrollbar]:hidden">
        {items.map((item, i) => (
          <div key={itemKey(item)} role="group" aria-roledescription="slide" aria-label={`${i + 1} จาก ${items.length}`} className={`shrink-0 snap-start ${slideClass}`}>
            {renderItem(item, i)}
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-center">
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} type="button" onClick={() => goTo(i)} aria-label={`ไปหน้า ${i + 1}`} aria-current={i === page ? 'true' : undefined}
                className="grid min-h-11 min-w-7 place-items-center">
                {/* Current dot is longer, not only darker: the state does not rely on colour. */}
                <span aria-hidden="true" className={`block h-2.5 rounded-full border border-ink transition-[width,background-color] duration-200 ease-out ${i === page ? 'w-8 bg-ink' : 'w-2.5 bg-paper'}`} />
              </button>
            ))}
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => goTo(page - 1)} disabled={page === 0} aria-label="เลื่อนไปก่อนหน้า" className={ARROW}><ChevronRightIcon className="rotate-180" /></button>
            <button type="button" onClick={() => goTo(page + 1)} disabled={page === pages - 1} aria-label="เลื่อนไปถัดไป" className={ARROW}><ChevronRightIcon /></button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="sr-only">{announce}</p>
    </div>
  )
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm vitest run src/components/ui/Carousel.test.tsx`
Expected: PASS (10 tests).

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/Icons.tsx src/components/ui/Carousel.tsx src/components/ui/Carousel.test.tsx
git commit -m "feat(web): add scroll-snap Carousel with dots (D-064)"
```

---

### Task 2: `AvatarRail`

**Files:**
- Create: `apps/web/src/components/ui/AvatarRail.tsx`
- Test: `apps/web/src/components/ui/AvatarRail.test.tsx`

**Interfaces:**
- Produces: `export type AvatarRailItem = { key: string; to: string; name: string; image?: string | null; fallback: ReactNode }`
- Produces: `export function AvatarRail(props: { label: string; items: AvatarRailItem[] }): JSX.Element | null`
- Produces: `export function AvatarRailSkeleton(props: { count?: number }): JSX.Element`

- [ ] **Step 1: Write the failing test**

`apps/web/src/components/ui/AvatarRail.test.tsx`:

```tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AvatarRail, AvatarRailSkeleton } from './AvatarRail'

describe('AvatarRail', () => {
  it('lists round links named after each item, with the fallback when there is no image', () => {
    render(
      <MemoryRouter>
        <AvatarRail label="สถาบันที่เข้าร่วม" items={[
          { key: 'a', to: '/org/a', name: 'วิทยาลัย ก', image: 'https://example.test/a.png', fallback: <span>ไม่มีโลโก้</span> },
          { key: 'b', to: '/org/b', name: 'วิทยาลัย ข', image: null, fallback: <span>ไม่มีโลโก้</span> },
        ]} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('list', { name: 'สถาบันที่เข้าร่วม' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'วิทยาลัย ก' })).toHaveAttribute('href', '/org/a')
    expect(screen.getByRole('link', { name: /วิทยาลัย ข/ })).toHaveTextContent('ไม่มีโลโก้')
  })

  it('renders nothing without items', () => {
    const { container } = render(<MemoryRouter><AvatarRail label="ว่าง" items={[]} /></MemoryRouter>)
    expect(container).toBeEmptyDOMElement()
  })

  it('skeleton is a busy list', () => {
    render(<AvatarRailSkeleton count={3} />)
    expect(screen.getByRole('list', { name: 'กำลังโหลด' })).toHaveAttribute('aria-busy', 'true')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/ui/AvatarRail.test.tsx`
Expected: FAIL — `Failed to resolve import "./AvatarRail"`.

- [ ] **Step 3: Write the implementation**

`apps/web/src/components/ui/AvatarRail.tsx`:

```tsx
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Img } from './Img'

export type AvatarRailItem = { key: string; to: string; name: string; image?: string | null; fallback: ReactNode }

/** Inner padding keeps the hover lift, block shadow and focus outline inside the scroll box. */
const RAIL = '-mx-4 flex snap-x gap-5 overflow-x-auto px-4 pt-2 pb-4 [scrollbar-width:thin] md:-mx-2 md:gap-8 md:px-2'
const CIRCLE = 'grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border border-ink bg-surface md:size-24'

/** Shoppe "Recently viewed" (D-064): a short row of round logos or photos, name underneath. No arrows or dots:
 * the list is short and scrolls with a finger, trackpad or Tab. */
export function AvatarRail({ label, items }: { label: string; items: AvatarRailItem[] }) {
  if (items.length === 0) return null
  return (
    <ul aria-label={label} className={RAIL}>
      {items.map((it) => (
        <li key={it.key} className="w-24 shrink-0 snap-start md:w-28">
          <Link to={it.to} className="group flex flex-col items-center gap-2 rounded-md text-center">
            <span className={`${CIRCLE} shadow-[0_4px_0_var(--ink)] transition-transform duration-150 ease-out group-hover:-translate-y-1`}>
              {it.image ? <Img src={it.image} alt="" width={96} height={96} className="size-full object-contain p-3" /> : it.fallback}
            </span>
            <span className="line-clamp-2 font-medium leading-snug">{it.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Same shape while loading, so the section does not jump when the logos arrive. */
export function AvatarRailSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul aria-busy="true" aria-label="กำลังโหลด" className={`skeleton ${RAIL} overflow-hidden`}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} aria-hidden="true" className="flex w-24 shrink-0 flex-col items-center gap-2 md:w-28">
          <div className="skel-block size-20 rounded-full md:size-24" />
          <div className="skel-block h-4 w-3/4 rounded-sm" />
        </li>
      ))}
    </ul>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/components/ui/AvatarRail.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/AvatarRail.tsx src/components/ui/AvatarRail.test.tsx
git commit -m "feat(web): add AvatarRail of round links (D-064)"
```

---

### Task 3: Home page uses Carousel and AvatarRail

**Files:**
- Modify: `apps/web/src/features/public/directory.tsx` (`CardGrid` error text → `LoadError`; `PersonCard` → `PersonCardLink` + wrapper)
- Modify: `apps/web/src/features/public/HomePage.tsx` (imports, `PREVIEW`, `SectionHead`, people + institutions sections)
- Test: `apps/web/src/features/public/public.test.tsx` (home `describe`)

**Interfaces:**
- Consumes: `Carousel` (Task 1), `AvatarRail`, `AvatarRailSkeleton` (Task 2)
- Produces: `export function LoadError(): JSX.Element` and `export function PersonCardLink(props: { person: PublicPerson; index?: number }): JSX.Element` in `directory.tsx`; `PersonCard` keeps its signature (still used by `SearchPage`)

- [ ] **Step 1: Write the failing test**

In `apps/web/src/features/public/public.test.tsx`, replace the first test of `describe('home page (no account)')` with:

```tsx
  it('shows portfolios in a carousel and institutions as round links', async () => {
    renderAt('/')
    expect(await screen.findByRole('region', { name: 'แฟ้มสะสมผลงานแนะนำ' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
    expect(screen.getByText('เกียรติบัตรที่ตรวจสอบได้ 2 ใบ')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'วิทยาลัยทดสอบ' })).toHaveAttribute('href', '/org/i1')
    expect(screen.getByRole('list', { name: 'สถาบันที่เข้าร่วม' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ดูทั้งหมด' })).toHaveAttribute('href', '/search?tab=institutions')
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/features/public/public.test.tsx`
Expected: FAIL — `Unable to find role="region" and name "แฟ้มสะสมผลงานแนะนำ"`.

- [ ] **Step 3: Split `PersonCard` and export `LoadError` in `directory.tsx`**

Replace the `if (error) return <p role="alert" …>…</p>` line inside `CardGrid` with `if (error) return <LoadError />`, and add above `CardGrid`:

```tsx
export function LoadError() {
  return <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
}
```

Rename the existing `export function PersonCard({ person, index = 0 }…)` to `export function PersonCardLink({ person, index = 0 }: { person: PublicPerson; index?: number })`, remove its outer `<li>` / `</li>` so it returns the `<Link …>…</Link>` directly, and add below it:

```tsx
/** Grid version: the same card as a list item (search page). The carousel wraps `PersonCardLink` in its own slide. */
export function PersonCard({ person, index = 0 }: { person: PublicPerson; index?: number }) {
  return <li><PersonCardLink person={person} index={index} /></li>
}
```

- [ ] **Step 4: Rewire `HomePage.tsx`**

Imports — replace the `directory` import line and add the new ones:

```tsx
import { LoadError, PersonCardLink, PublicFooter, PublicHeader, SearchBox } from './directory'
import { Carousel } from '../../components/ui/Carousel'
import { AvatarRail, AvatarRailSkeleton } from '../../components/ui/AvatarRail'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { NavIcon } from '../../app/navIcons'
```

Constants — replace `const PREVIEW = 8` with:

```tsx
/** A carousel costs no height, so it can hold more than the old grid's 8 (spec §3.1). */
const PREVIEW = 12
/** Loading cards laid out like the carousel's first slides. */
const CAROUSEL_SKELETON = 'flex gap-4 overflow-hidden md:gap-6 [&>li]:w-[85%] [&>li]:shrink-0 sm:[&>li]:w-[45%] md:[&>li]:w-[38%] lg:[&>li]:w-[27%]'
```

`SectionHead` — the "ดูทั้งหมด" link now takes a target:

```tsx
function SectionHead({ id, title, lead, more }: { id: string; title: string; lead: string; more?: string }) {
  return (
    <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
      <SectionLabel id={id} className="shrink-0 text-[2.25rem] md:text-[2.5rem]">{title}</SectionLabel>
      <p className="max-w-[48ch]">{lead}</p>
      {more && <Link to={more} className="inline-flex min-h-11 shrink-0 items-center font-medium underline md:ml-auto">ดูทั้งหมด</Link>}
    </div>
  )
}
```

People section — replace the `<SectionHead id="people" …/>` and its `<CardGrid …>…</CardGrid>` with:

```tsx
        <SectionHead id="people" title="แฟ้มสะสมผลงานแนะนำ" lead="แฟ้มที่เจ้าของเปิดให้ทุกคนดู กดที่การ์ดเพื่อดูผลงานและเกียรติบัตรที่ตรวจสอบได้" more={ppl.length > PREVIEW ? '/search?tab=people' : undefined} />
        {people.isPending ? <SkeletonCards count={4} gridClass={CAROUSEL_SKELETON} />
          : people.isError ? <LoadError />
          : ppl.length === 0
            ? <p className="text-ink-soft">ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน ตั้งแฟ้มของคุณเป็น "เปิดให้ทุกคน" ได้ที่ <Link to="/me/profile" className="inline-flex min-h-11 items-center underline">ข้อมูลส่วนตัว</Link></p>
            : <Carousel label="แฟ้มสะสมผลงานแนะนำ" items={ppl.slice(0, PREVIEW)} itemKey={(p) => p.slug} renderItem={(p, n) => <PersonCardLink person={p} index={n} />} />}
```

Institutions section — replace the `<SectionHead id="orgs" …/>` and its `<CardGrid wide …>…</CardGrid>` with:

```tsx
        <SectionHead id="orgs" title="สถาบันที่เข้าร่วม" lead="สถาบันที่ผ่านการอนุมัติจากเจ้าหน้าที่ระบบแล้วเท่านั้นจึงออกเกียรติบัตรได้ กดที่โลโก้เพื่อดูรายละเอียด" more={inst.length > 0 ? '/search?tab=institutions' : undefined} />
        {institutions.isPending ? <AvatarRailSkeleton />
          : institutions.isError ? <LoadError />
          : inst.length === 0 ? <p className="text-ink-soft">ยังไม่มีสถาบันที่เข้าร่วม</p>
          : <AvatarRail label="สถาบันที่เข้าร่วม" items={inst.map((i) => ({
              key: i.id, to: `/org/${i.id}`, name: i.name, image: i.logo_url,
              fallback: <NavIcon zone="me" path="institutions" className="size-8" />,
            }))} />}
```

- [ ] **Step 5: Run the public tests**

Run: `pnpm vitest run src/features/public`
Expected: PASS (all, including the unchanged "search goes to /search" and "empty state" tests).

- [ ] **Step 6: Commit**

```bash
git add src/features/public/directory.tsx src/features/public/HomePage.tsx src/features/public/public.test.tsx
git commit -m "feat(web): home shows portfolios as a carousel and institutions as a logo rail (D-064)"
```

---

### Task 4: Verify and open the W1 PR

- [ ] **Step 1: Full checks**

Run: `pnpm vitest run && pnpm typecheck && pnpm lint`
Expected: all tests pass (previous 261 + 13 new), `tsc -b` silent, oxlint no errors (existing warnings only).

- [ ] **Step 2: Look at it in demo mode**

Start launch config `web-demo` (port 5176, `VITE_DEMO_MODE=true`), open `/` at 375, 768 and 1280 px and check:
- carousel: next card peeks in on 375; dots and arrows work; ←/→ from a focused card moves a page; no page-wide horizontal scroll (`document.documentElement.scrollWidth === innerWidth`)
- focus outline and hover lift are not clipped in either row
- institution rail: round logos with names; fallback icon when no logo
- with emulated `prefers-reduced-motion: reduce` the arrows jump without smooth scrolling
- no console errors
Reset the viewport to desktop and stop the server afterwards.

- [ ] **Step 3: e2e on CI only**

`e2e/screenshots.spec.ts` visits `/` (`01-public-home`): image changes are expected; no selector there depends on the old grid.

- [ ] **Step 4: Push and open the PR into the integration branch**

```bash
git push -u origin redesign/shoppe-w1
gh pr create --repo Setto-TSET/blockchain-certificate --base redesign/shoppe-layout --head redesign/shoppe-w1 --draft \
  --title "feat(web): Shoppe layout W1 – carousel and logo rail on home (D-064)" \
  --body "W1 of docs/superpowers/specs/2026-12-11-shoppe-layout-design.md: Carousel (scroll-snap, dots, arrows, keys, live region), AvatarRail, home page uses both. Targets redesign/shoppe-layout; nothing goes to main before 17 Dec.

🤖 Generated with [Claude Code](https://claude.com/claude-code)"
```
