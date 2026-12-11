# Shoppe layout W2 (PillTabs + search page) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/search` shows a pill tab switch "บุคคล / สถาบัน" kept in `?tab=`, with portfolios and institutions as card grids in the selected tab (spec `docs/superpowers/specs/2026-12-11-shoppe-layout-design.md` §2.3, §3.2).

**Architecture:** New controlled `PillTabs` in `components/ui/` (WAI-ARIA tabs, automatic activation, roving tabindex). `SearchPage` owns the tab state through `useSearchParams` (push history, so Back works) and renders one `role="tabpanel"`. `InstitutionCard` becomes a square-logo tile so both tabs share the 2/3/4-column `CardGrid`; the `wide` grid variant goes away.

**Tech Stack:** React 19 + TS strict, Tailwind v4 (token classes only), React Router `useSearchParams`, TanStack Query, Vitest + Testing Library, oxlint.

## Global Constraints

- Colours, fonts, borders, block shadows stay Positivus (D-037, D-061). Token classes only (`bg-paper`, `bg-surface`, `bg-brand`, `bg-ink`, `text-ink-soft`, `border-ink`, `shadow-card`); no hex values in components.
- No new dependency.
- Thai UI copy follows `GLOSSARY.md`; keep existing hint copy from review #10/#11 verbatim; code, comments and commits in English (Conventional Commits) ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Touch targets ≥ 44px (`min-h-11`), text ≥ 16px, keyboard focus visible (global `:focus-visible` outline 3px + 3px offset).
- Counts "(n)" only when there is a query (review #11).
- Tab state lives in the URL `?tab=people|institutions`; changing tab pushes a history entry; other params (`q`) are kept.
- No page-wide horizontal scroll at 375px.
- Work on branch `redesign/shoppe-w2` (cut from `redesign/shoppe-w1`, which is still a draft PR #49); PR targets `redesign/shoppe-layout`, never `main`.

Commands run from `apps/web` with `export PATH=~/.local/bin:$PATH`.

---

### Task 1: `PillTabs`

**Files:**
- Create: `apps/web/src/components/ui/PillTabs.tsx`
- Test: `apps/web/src/components/ui/PillTabs.test.tsx`

**Interfaces:**
- Produces: `export type PillTab<K extends string> = { key: K; label: string; count?: number | null }`
- Produces: `export function PillTabs<K extends string>(props: { label: string; idPrefix: string; tabs: PillTab<K>[]; value: K; onChange: (key: K) => void }): JSX.Element`
- Produces ids: tab `${idPrefix}-tab-${key}`, panel `${idPrefix}-panel-${key}` (the caller renders the panel with that id and `aria-labelledby` the tab id).

- [ ] **Step 1: Write the failing test**

`apps/web/src/components/ui/PillTabs.test.tsx`:

```tsx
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
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/ui/PillTabs.test.tsx`
Expected: FAIL — `Failed to resolve import "./PillTabs"`.

- [ ] **Step 3: Write the implementation**

`apps/web/src/components/ui/PillTabs.tsx`:

```tsx
import { useRef, type KeyboardEvent } from 'react'

export type PillTab<K extends string> = { key: K; label: string; count?: number | null }

const PILL = 'inline-flex min-h-11 items-center rounded-full border border-ink px-5 font-medium transition-colors duration-150 ease-out'

/** Shoppe-style capsule switch (D-064). WAI-ARIA tabs with automatic activation: arrows, Home and End move focus and
 * select; only the selected tab is in the Tab order. Controlled: the caller keeps the value (e.g. in the URL). */
export function PillTabs<K extends string>({ label, idPrefix, tabs, value, onChange }: {
  label: string; idPrefix: string; tabs: PillTab<K>[]; value: K; onChange: (key: K) => void
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const select = (i: number) => {
    const n = tabs.length
    const next = ((i % n) + n) % n
    onChange(tabs[next].key)
    refs.current[next]?.focus()
  }

  const onKey = (e: KeyboardEvent, i: number) => {
    const move = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (move === undefined) return
    e.preventDefault()
    select(move)
  }

  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-3">
      {tabs.map((t, i) => {
        const on = t.key === value
        return (
          <button key={t.key} ref={(el) => { refs.current[i] = el }} type="button" role="tab"
            id={`${idPrefix}-tab-${t.key}`} aria-controls={`${idPrefix}-panel-${t.key}`} aria-selected={on} tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)} onKeyDown={(e) => onKey(e, i)}
            className={`${PILL} ${on ? 'bg-brand text-ink' : 'bg-paper text-ink hover:bg-surface'}`}>
            {t.label}{t.count === null || t.count === undefined ? '' : ` (${t.count})`}
          </button>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/components/ui/PillTabs.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/PillTabs.tsx src/components/ui/PillTabs.test.tsx
git commit -m "feat(web): add PillTabs capsule tab switch (D-064)"
```

---

### Task 2: Search page uses PillTabs and square-logo institution tiles

**Files:**
- Modify: `apps/web/src/features/public/directory.tsx` (`CardGrid` drops `wide`; `InstitutionCard` becomes a tile)
- Modify: `apps/web/src/features/public/SearchPage.tsx` (rewrite body)
- Test: `apps/web/src/features/public/public.test.tsx` (new `describe('search page')`)

**Interfaces:**
- Consumes: `PillTabs`, `PillTab` (Task 1)
- Produces: `CardGrid({ loading, error, empty, count, children })` (no `wide`); `InstitutionCard({ inst })` unchanged signature, `<li>` tile.

- [ ] **Step 1: Write the failing tests**

Append to `apps/web/src/features/public/public.test.tsx` (helpers `renderAt`, `inst`, mocks and `beforeEach` already exist in the file):

```tsx
describe('search page', () => {
  it('opens on the people tab with counts for a query', async () => {
    renderAt('/search?q=ดีงาม')
    const people = await screen.findByRole('tab', { name: 'บุคคล (1)' })
    expect(people).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'สถาบัน (1)' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tabpanel', { name: 'บุคคล (1)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
  })

  it('switching tab keeps the query in the URL and shows institution tiles', async () => {
    renderAt('/search?q=ดีงาม')
    await userEvent.click(await screen.findByRole('tab', { name: 'สถาบัน (1)' }))
    expect(screen.getByTestId('where')).toHaveTextContent('tab=institutions')
    expect(screen.getByTestId('where')).toHaveTextContent('q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1')
    expect(screen.getByRole('link', { name: /วิทยาลัยทดสอบ/ })).toHaveAttribute('href', '/org/i1')
    expect(screen.queryByRole('link', { name: /เกียรติ ดีงาม/ })).toBeNull()
  })

  it('?tab=institutions deep-links to that tab', async () => {
    renderAt('/search?tab=institutions')
    expect(await screen.findByRole('tab', { name: 'สถาบัน' })).toHaveAttribute('aria-selected', 'true')
  })

  it('falls back to institutions when only institutions match', async () => {
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/search?q=วิทยาลัย')
    expect(await screen.findByRole('tab', { name: 'สถาบัน (1)' })).toHaveAttribute('aria-selected', 'true')
  })

  it('without a query: no counts, and the people tab invites a search', async () => {
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/search?tab=people')
    expect(await screen.findByRole('tab', { name: 'บุคคล' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('พิมพ์ชื่อหรือนามสกุลในช่องค้นหาด้านบนเพื่อหาแฟ้มสะสมผลงาน')).toBeInTheDocument()
  })

  it('a query with no people shows the people hint on that tab', async () => {
    vi.mocked(searchPeople).mockResolvedValue([])
    renderAt('/search?q=zzz&tab=people')
    expect(await screen.findByText('ไม่พบแฟ้มสะสมผลงาน “zzz” ลองค้นด้วยชื่อหรือนามสกุลอย่างเดียว')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/features/public/public.test.tsx`
Expected: FAIL — `Unable to find role="tab" and name "บุคคล (1)"`.

- [ ] **Step 3: `directory.tsx` — drop `wide`, make `InstitutionCard` a tile**

Replace `CardGrid` with:

```tsx
export function CardGrid({ loading, error, empty, count, children }: { loading: boolean; error: boolean; empty: ReactNode; count: number; children: ReactNode }) {
  const ref = useStagger(!loading && count > 0)
  if (loading) return <SkeletonCards gridClass={GRID} />
  if (error) return <LoadError />
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul ref={ref} className={GRID}>{children}</ul>
}
```

and add above it:

```tsx
/** Shoppe "Shop" grid (D-064): 2 columns on a phone, 3 on a tablet, 4 on a desktop, for people and institutions alike. */
const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4'
```

Replace the `InstitutionCard` doc comment and function with:

```tsx
/** Square-logo tile (D-064, Shoppe "Shop"): the logo on a neutral surface, name and one line of address below.
 * Neutral surface only: a rotating colour read as a status (review #12). */
export function InstitutionCard({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className={card}>
        <span className="grid aspect-square place-items-center overflow-hidden border-b border-ink bg-surface">
          {inst.logo_url
            ? <Img src={inst.logo_url} alt="" width={240} height={240} className="size-full object-contain p-6" />
            : <NavIcon zone="me" path="institutions" className="size-12" />}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="font-medium leading-snug">{inst.name}</span>
          {inst.address && <span className="line-clamp-1 text-ink-soft">{inst.address}</span>}
        </span>
      </Link>
    </li>
  )
}
```

(`card` is the existing portrait-card class constant in the same file, used by `PersonCardLink`. Move the `const card = …` line above `InstitutionCard` if it is currently declared below it. If `thaiDate` becomes unused in `directory.tsx`, remove its import.)

- [ ] **Step 4: Rewrite `SearchPage.tsx`**

```tsx
import { usePageTitle } from '../../lib/usePageTitle'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { listInstitutions, searchPeople } from '../../services/public'
import { PillTabs } from '../../components/ui/PillTabs'
import { CardGrid, InstitutionCard, PersonCard, PublicHeader, SearchBox } from './directory'

type Tab = 'people' | 'institutions'
const isTab = (v: string | null): v is Tab => v === 'people' || v === 'institutions'

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  usePageTitle(q ? `ค้นหา “${q}”` : 'ค้นหา')
  const people = useQuery({ queryKey: ['public', 'people', q], queryFn: () => searchPeople(q) })
  const institutions = useQuery({ queryKey: ['public', 'institutions', q], queryFn: () => listInstitutions(q) })
  const loading = people.isPending || institutions.isPending

  // ?tab= wins; otherwise the tab that has results, people first (spec §3.2).
  const asked = params.get('tab')
  const tab: Tab = isTab(asked) ? asked
    : !loading && (people.data?.length ?? 0) === 0 && (institutions.data?.length ?? 0) > 0 ? 'institutions' : 'people'
  // Push, not replace: Back returns to the previous tab.
  const choose = (next: Tab) => setParams((prev) => { const p = new URLSearchParams(prev); p.set('tab', next); return p })

  // Each list gets its own hint (review #10); with no query yet, an invitation instead of "(0)" (review #11).
  const noPeople = q ? `ไม่พบแฟ้มสะสมผลงาน “${q}” ลองค้นด้วยชื่อหรือนามสกุลอย่างเดียว` : 'พิมพ์ชื่อหรือนามสกุลในช่องค้นหาด้านบนเพื่อหาแฟ้มสะสมผลงาน'
  const noInstitutions = q ? `ไม่พบสถาบัน “${q}” ลองค้นด้วยชื่อสถาบันบางส่วน` : 'ยังไม่มีสถาบันที่เข้าร่วม'
  const count = (n: number | undefined) => (q && n !== undefined ? n : null)

  return (
    <main id="main" className="mx-auto flex max-w-6xl flex-col gap-8 px-4 pb-24 md:px-8">
      <PublicHeader />
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-3xl md:text-4xl">{q ? `ผลการค้นหา “${q}”` : 'แฟ้มสะสมผลงานและสถาบันที่เข้าร่วม'}</h1>
        {/* key: a new search from the header box resets the field to the new query */}
        <SearchBox key={q} defaultValue={q} />
      </div>

      <PillTabs label="หมวดผลการค้นหา" idPrefix="search" value={tab} onChange={choose} tabs={[
        { key: 'people', label: 'บุคคล', count: count(people.data?.length) },
        { key: 'institutions', label: 'สถาบัน', count: count(institutions.data?.length) },
      ]} />

      <section role="tabpanel" id={`search-panel-${tab}`} aria-labelledby={`search-tab-${tab}`} className="flex flex-col gap-4">
        {/* One placeholder until both lists arrive, so the counts and default tab do not jump (CLS, R0). */}
        {loading ? (
          <>
            <p role="status" className="text-ink-soft">{q ? `กำลังค้นหา “${q}”…` : 'กำลังโหลดรายการ…'}</p>
            <CardGrid loading error={false} count={0} empty={null}>{null}</CardGrid>
          </>
        ) : tab === 'people' ? (
          <CardGrid loading={false} error={people.isError} count={people.data?.length ?? 0} empty={<p>{noPeople}</p>}>
            {people.data?.map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
          </CardGrid>
        ) : (
          <CardGrid loading={false} error={institutions.isError} count={institutions.data?.length ?? 0} empty={<p>{noInstitutions}</p>}>
            {institutions.data?.map((i) => <InstitutionCard key={i.id} inst={i} />)}
          </CardGrid>
        )}
      </section>
    </main>
  )
}
```

- [ ] **Step 5: Run the public tests**

Run: `pnpm vitest run src/features/public`
Expected: PASS (existing home/institution tests + 6 new search tests).

- [ ] **Step 6: Commit**

```bash
git add src/features/public/directory.tsx src/features/public/SearchPage.tsx src/features/public/public.test.tsx
git commit -m "feat(web): search page switches people and institutions with pill tabs (D-064)"
```

---

### Task 3: Verify and open the W2 PR

- [ ] **Step 1:** `pnpm vitest run && pnpm typecheck && pnpm lint` — all pass, no new lint errors.
- [ ] **Step 2:** Demo mode (`web-demo`, port 5176): `/search`, `/search?q=ธนกร`, `/search?tab=institutions` at 375 and 1280 px — tabs 44px tall and focus ring visible, ←/→ switch tab, Back returns to the previous tab, home "ดูทั้งหมด" lands on the institutions tab, no page-wide horizontal scroll, no console errors. Reset viewport, stop server.
- [ ] **Step 3:** e2e `screenshots.spec.ts` (`02-public-search`) image will change; selectors unaffected.
- [ ] **Step 4:** Push `redesign/shoppe-w2`, open a draft PR into `redesign/shoppe-layout` (note it stacks on #49 until that merges).
