# Shoppe layout W4 — public portfolio `/p/:slug` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the shared portfolio page the Shoppe "Profile" layout: a round avatar with a big name, a row of capsule chips (about + up to 6 skills), certificates in a `Carousel` (a grid when there are ≤ 2), and works in a 2/3-column card grid.

**Architecture:** Change only one page file, `PublicPortfolioPage.tsx`, and reuse W1's `Carousel`. Data and API stay as they are. The public allow-list has no certificate preview image or status, so certificate cards are text cards, and no `StatusSeal` is shown. Showing a seal without knowing the status would make a claim the page cannot back. The not-found and error states are unchanged.

**Tech Stack:** React 19, TS strict, Tailwind v4 (Positivus tokens), React Router, TanStack Query, Vitest + Testing Library.

## Global Constraints

- Colours, fonts, borders and block shadows stay Positivus (D-037, D-061). Use token classes only (`bg-paper`, `bg-surface`, `bg-brand`, `border-ink`, `shadow-card`, `text-ink-soft`). No hex values.
- No new dependency. No API or data change.
- Thai copy stays as it is now (`GLOSSARY.md`). The only new visible text is the skills overflow chip `+N` (a number).
- Code, comments and commits are in English (Conventional Commits). Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Touch targets ≥ 44px. Text ≥ 16px. Thai line-height ≥ 1.65 (do not use `leading-snug` or `leading-tight` on Thai text). Keyboard focus stays visible.
- No page-wide horizontal scroll at 375px.
- Spec: `docs/superpowers/specs/2026-12-11-shoppe-layout-design.md` §3.4.
- TS strict, no `any`.

---

### Task 1: Shoppe profile layout for `/p/:slug`

**Files:**
- Modify: `apps/web/src/features/public/PublicPortfolioPage.tsx` (the success branch, which is the `return` after `const { profile: p, … }`; the imports change too)
- Test: `apps/web/src/features/public/portfolio.test.tsx`

**Interfaces:**
- Consumes `Carousel<T>({ label, items, itemKey, renderItem, slideClass? })` from `components/ui/Carousel.tsx`. It renders `role="region" aria-roledescription="carousel" aria-label={label}` and returns `null` for zero items.
- Consumes `initialOf(name)` from `components/ProfileCover.tsx` and `Img` from `components/ui/Img.tsx`.

- [ ] **Step 1: Update and add tests** in `portfolio.test.tsx`

In the first test, replace this line:

```tsx
    expect(screen.getByText('ผู้ใช้ทั่วไป/นักเรียน · วิทยาลัยตัวอย่าง · อุดมศึกษา')).toBeInTheDocument()
```

with:

```tsx
    const about = within(screen.getByRole('list', { name: 'ข้อมูลโดยย่อ' }))
    expect(about.getByText('ผู้ใช้ทั่วไป/นักเรียน')).toBeInTheDocument()
    expect(about.getByText('วิทยาลัยตัวอย่าง')).toBeInTheDocument()
    expect(about.getByText('อุดมศึกษา')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'รายการเกียรติบัตร' })).not.toBeInTheDocument()
```

Append these tests inside `describe('/p/:slug', …)`:

```tsx
  it('three or more certificates scroll in a carousel', async () => {
    const certs = ['c1', 'c2', 'c3'].map((id) => ({ ...sample.certificates[0]!, id, activity_name: `กิจกรรม ${id}` }))
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, certificates: certs } })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    const carousel = await screen.findByRole('region', { name: 'รายการเกียรติบัตร' })
    expect(within(carousel).getAllByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveLength(3)
  })

  it('shows at most six skills and counts the rest', async () => {
    const skills = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, profile: { ...sample.profile, skills } } })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    const list = within(await screen.findByRole('list', { name: 'ทักษะ' }))
    expect(list.getAllByRole('listitem')).toHaveLength(7)
    expect(list.getByText('+2')).toBeInTheDocument()
    expect(list.queryByText('G')).not.toBeInTheDocument()
  })

  it('without a photo the round avatar shows the first letter', async () => {
    vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: sample })
    wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
    await screen.findByRole('heading', { level: 1, name: 'ธนกร ใจดี' })
    expect(screen.getByText('ธ')).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run the tests and confirm they FAIL**

Run: `pnpm vitest run src/features/public/portfolio.test.tsx`
Expected: FAIL. The page has no list named "ข้อมูลโดยย่อ", no carousel, no `+2` chip and no initial.

- [ ] **Step 3: Implement**

Imports. Remove `ProfileCover` and `SectionLabel` from the imports and add these:

```tsx
import { initialOf } from '../../components/ProfileCover'
import { Img } from '../../components/ui/Img'
import { Carousel } from '../../components/ui/Carousel'
```

Above `export function PublicPortfolioPage`, add:

```tsx
type Cert = PublicPortfolio['certificates'][number]
type Item = PublicPortfolio['items'][number]

/** Shoppe "Profile" (D-064): capsule chips. Max 6 skills keeps the header to two rows on a phone. */
const CHIP = 'rounded-full border border-ink px-4 py-1' // background set per row: two bg-* classes would conflict
const MAX_SKILLS = 6
const CARD = 'flex h-full flex-col gap-2 rounded-lg bg-surface p-5 shadow-card'

function CertCard({ c }: { c: Cert }) {
  return (
    <article className={CARD}>
      <h3 className="font-display text-xl">{c.activity_name}</h3>
      <p className="text-ink-soft">{c.institution_name}</p>
      <p className="text-ink-soft">{thaiDate(c.issued_at)}{c.expires_at ? ` · มีผลถึง ${thaiDate(c.expires_at)}` : ''}</p>
      <Link to={`/verify/${c.id}`} className="mt-auto inline-flex min-h-11 items-center font-medium underline">ตรวจสอบเกียรติบัตร</Link>
    </article>
  )
}

function ItemCard({ i }: { i: Item }) {
  return (
    <article className={CARD}>
      <h3 className="font-display text-xl break-words">{i.title || 'ผลงานไม่มีชื่อ'}</h3>
      <p className="text-ink-soft">{thaiDate(i.created_at)} · {formatBytes(i.size_bytes)}</p>
      <a href={i.url} target="_blank" rel="noreferrer" className="mt-auto inline-flex min-h-11 items-center font-medium underline">เปิดผลงาน</a>
    </article>
  )
}
```

Add `PublicPortfolio` to the existing service import: `import { loadPublicPortfolio, type PublicPortfolio } from '../../services/publicPortfolio'`.

In the success branch, replace the `about` constant with an array:

```tsx
  const about = [roleLabel, p.position, p.university, p.education_level ? EDUCATION_LEVEL_LABEL[p.education_level as keyof typeof EDUCATION_LEVEL_LABEL] : null].filter((s): s is string => Boolean(s))
  const skills = p.skills.slice(0, MAX_SKILLS)
  const moreSkills = p.skills.length - skills.length
```

Replace the whole `return ( <PublicShell> … </PublicShell> )` of the success branch with:

```tsx
  return (
    <PublicShell>
      <header className="flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
        <div className="size-28 shrink-0 overflow-hidden rounded-full border border-ink bg-brand md:size-36">
          {p.avatar_url
            ? <Img src={p.avatar_url} alt="" width={144} height={144} className="size-full object-cover" />
            : <span aria-hidden="true" className="grid size-full place-items-center font-display text-5xl md:text-6xl">{initialOf(name)}</span>}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="text-[2.25rem] break-words md:text-[3rem]">{name}</h1>
          <VerifiedStatus verified={Boolean(p.verified)} by={p.verified_by_label} />
          {about.length > 0 && (
            <ul aria-label="ข้อมูลโดยย่อ" className="flex flex-wrap gap-2">
              {about.map((a) => <li key={a} className={`${CHIP} bg-brand`}>{a}</li>)}
            </ul>
          )}
          {skills.length > 0 && (
            <ul aria-label="ทักษะ" className="flex flex-wrap gap-2">
              {skills.map((s) => <li key={s} className={`${CHIP} bg-paper`}>{s}</li>)}
              {moreSkills > 0 && <li className={`${CHIP} bg-surface`}>+{moreSkills}</li>}
            </ul>
          )}
          {(p.address || p.phone) && <p>{[p.address, p.phone].filter(Boolean).join(' · ')}</p>}
          {p.bio && <p className="max-w-[60ch] whitespace-pre-line">{p.bio}</p>}
        </div>
      </header>

      <section aria-labelledby="certs" className="flex flex-col gap-4">
        <h2 id="certs" className="font-display text-2xl">เกียรติบัตร</h2>
        {certificates.length === 0 && <p className="text-ink-soft">ยังไม่มีเกียรติบัตรที่แสดงในแฟ้มนี้</p>}
        {/* Shoppe "Story + Dots": 3+ certificates scroll; one or two sit in a grid (a carousel of two looks broken). */}
        {certificates.length > 2
          ? <Carousel label="รายการเกียรติบัตร" items={certificates} itemKey={(c) => c.id} renderItem={(c) => <CertCard c={c} />} />
          : certificates.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {certificates.map((c) => <li key={c.id}><CertCard c={c} /></li>)}
            </ul>
          )}
      </section>

      <section aria-labelledby="works" className="flex flex-col gap-4">
        <h2 id="works" className="font-display text-2xl">ผลงาน</h2>
        {items.length === 0 && <p className="text-ink-soft">ยังไม่มีผลงานที่แสดงในแฟ้มนี้</p>}
        {items.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((i) => <li key={i.id}><ItemCard i={i} /></li>)}
          </ul>
        )}
      </section>
    </PublicShell>
  )
```

Note: the `<h1>` replaces `SectionLabel as="h1"`. Read `components/ui/SectionLabel.tsx` first. If it adds a visual treatment the spec keeps (for example the lime highlight), keep `SectionLabel as="h1"` with the same classes instead, and say so in the report.

- [ ] **Step 4: Run the tests and confirm they PASS**

Run: `pnpm vitest run src/features/public`
Expected: PASS. All portfolio tests and the other public tests pass.
Then run `pnpm typecheck`, `pnpm lint` and the full `pnpm vitest run` (292 tests before this task).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/public/PublicPortfolioPage.tsx apps/web/src/features/public/portfolio.test.tsx
git commit -m "feat(web): public portfolio uses round avatar, chips and certificate carousel (D-064)"
```

---

### Task 2: Verify, demo check, PR (controller)

- Demo (`web-demo` on 5176). Open a sample `/p/:slug` from the home carousel at 375px and at desktop width. Check that:
  - the avatar is round
  - the chips wrap
  - there is no horizontal scroll
  - the certificates show as a carousel or a grid
  - the works grid uses 2 or 3 columns
  - there are no console errors
- Add a PROGRESS.md line-79 note, push `redesign/shoppe-w4`, and open a draft PR stacked on #51 (base `redesign/shoppe-w3`).
- Then do the close-out:
  - record D-064 in DECISIONS.md
  - update DESIGN_SYSTEM.md (Carousel, AvatarRail, PillTabs, the `.auth-card` pills)
  - add a THESIS_MAP.md entry
  - ask the user about the version
