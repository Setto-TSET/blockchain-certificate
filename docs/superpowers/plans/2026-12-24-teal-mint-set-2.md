# Teal Mint Redesign, Set 2 (Public Pages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone holding a certificate learns whether it is real from the home page itself, and every page that needs no account shares one shell and look.

**Architecture:** The checking flow leaves `VerifyPage` and becomes `VerifyTool`, used by `/`, `/verify` and `/verify/:id`; its answer replaces the page. Ordering and wording of answers are pure functions. One `PublicShell` holds the header and footer of all public and sign-in pages. The code that reads, hashes and compares files (`features/public/verify/`) does not change.

**Tech Stack:** React 19, TypeScript strict, Tailwind v4 (`@theme inline`), React Router 7, TanStack Query 5, vitest 5 + Testing Library, Playwright 1.57 (demo mode).

**Spec:** `docs/superpowers/specs/2026-12-24-teal-mint-set-2-public-design.md`

## Global Constraints

- No file in `apps/api`, `supabase/` or `contracts/` changes.
- D-080 / D-081: the check result shows only the answer, the facts printed on the certificate and a preview with its codes blurred. Transaction hash, CID, institution wallet, contract, certificate code and download buttons appear only on `/s/<token>`. Do not change this without asking the project owner.
- A file that is not the original never gets the ✓ seal or the words "ตรวจสอบแล้ว".
- Files never leave the browser; only hashes and ids go to the API (D-035).
- `/verify/...`, `/s/...`, `/p/...`, `/org/...`, `/join/...`, `?as=`, `?tab=`, `?q=` and the `from` return address keep working.
- Public pages are up to 1920px wide (D-076).
- Colours only through tokens. No hex and no `dark:` in a component. The one exception is the dashed frame `#A3182C` in `Results.tsx`, which is drawn on a picture of white paper and must not follow the theme (it was there before).
- Text contrast ≥ 4.5:1, input borders ≥ 3:1, both themes. Body text ≥ 16px, Thai line-height ≥ 1.65. Targets ≥ 44px high. Keyboard focus is always visible.
- Instrument Serif italic is only for the CertChain logo and large numerals, never for Thai.
- UI text is Thai and uses `GLOSSARY.md` words only.
- Use demo mode or the local chain only. **Never send a transaction to the Sepolia contract.**
- No new npm dependency. TS strict, no `any`. Components reach Supabase only through `services/`.
- Never commit `.env` or a private key. Never push, merge or release without the user's approval; ask about the version first (`VERSIONING.md`).
- Commits: English Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Before each task: `git fetch`, then `git rev-list --count HEAD..origin/main`. If it is not 0, merge `origin/main` first.

**Run commands** from the worktree root after `export PATH=~/.local/bin:$PATH`:

| What | Command |
|---|---|
| One test file | `pnpm -C apps/web exec vitest run src/<file>` |
| All web tests | `pnpm -C apps/web exec vitest run --maxWorkers=4` |
| Types | `pnpm -C apps/web typecheck` |
| Lint | `pnpm -C apps/web lint` |
| Browser tests | `PW_CHANNEL=chrome pnpm -C apps/web exec playwright test` |

**Diff blocks** apply to the file as it is at commit `8c49a8c`. Each one can be saved and applied with `git apply --recount --ignore-whitespace <file>`, or typed in by hand.

## What has been tried

All code below was written and run in this worktree while the plan was made, then taken out again. In the finished state 598 web tests, types and lint passed, and so did all browser tests in Chrome (13 passed, 2 skipped on purpose). The build passed shortly before the last small edits. Each of Tasks 1–6 was also replayed in order on its own: its tests failed before the code and passed after it, and types passed after every task. The code blocks were checked to reproduce that state exactly.

Looked at in Chrome with demo data, before the pages went back to 1920px wide, at 375px and 1280px in both themes: home, one result, revoked, a signed copy, a ZIP, the code form, search, institution, portfolio, a share link with invented data, sign-in, sign-up and terms. No sideways scrolling and no console errors. One result was looked at in print view, and the final home page and one result at 1920px.

**Not tried:** the CAPTCHA with a real key, the real API and a real share link (demo mode has neither), the real sign-in form and code page in a browser (demo mode replaces them), using only the keyboard, and reduced motion. Task 7 covers what can be covered.

## File Structure

| File (under `apps/web/src/`) | Responsibility |
|---|---|
| `lib/cover.ts` | Stable cover colour from a name or slug |
| `features/public/verify/results.ts` | Order, wording and seal of answers (pure) |
| `features/public/PublicChrome.tsx` | Header, phone menu, footer, page width and heading classes |
| `features/public/PublicShell.tsx` | Puts header, back button, main and footer together |
| `features/public/VerifyTool.tsx` | The checking flow, from choosing a file to starting over |
| `features/public/Results.tsx` | One answer, or a list of answers |
| `features/public/StatusLegend.tsx` | The four answers explained |
| `features/public/directory.tsx` | Search box and the cards of people and institutions |
| `features/auth/AuthCard.tsx` | The card of every sign-in and sign-up page |

## Tasks


### Task 1: Order of results and cover colour (pure functions)

Which result comes first, which rows start open and when the ✓ seal is allowed live in one pure file. `coverOf` moves from the institution zone to `lib/`, because portfolio cards need it too.

**Files:**
- Create: `apps/web/src/lib/cover.test.ts`, `apps/web/src/features/public/verify/results.test.ts`, `apps/web/src/lib/cover.ts`, `apps/web/src/features/public/verify/results.ts`
- Modify: `apps/web/src/features/institution/albums.test.ts`, `apps/web/src/features/institution/albums.ts`, `apps/web/src/features/institution/CertificatesPage.tsx`

**Interfaces:**
- Consumes: `Outcome` from `features/public/verify/pipeline.ts`, `VerifyResult` from `services/verify.ts`, `SEAL_STATUS` and `COPY_LEVEL` from `lib/labels.ts`.
- Produces: `type View = { name: string | null; result: VerifyResult; copy: Outcome | null }`, `viewOf(o: Outcome): View`, `sealOf(v: View): SealStatus | null`, `levelLabel(copy: Outcome): string`, `headline(v: View): string`, `sortViews(views: View[]): View[]`, `startsOpen(v: View, index: number): boolean`; `coverOf(key: string): 1 | 2 | 3 | 4` from `lib/cover.ts`.

- [ ] **Step 1: Write the tests**

`apps/web/src/lib/cover.test.ts` (new file):

````ts
import { expect, it } from 'vitest'
import { coverOf } from './cover'

it('gives the same key the same colour and uses all four', () => {
  expect(coverOf('ค่ายวิทย์')).toBe(coverOf('ค่ายวิทย์'))
  expect(new Set(Array.from({ length: 40 }, (_, i) => coverOf(`กิจกรรม ${i}`)))).toEqual(new Set([1, 2, 3, 4]))
})
````

`apps/web/src/features/public/verify/results.test.ts` (new file):

````ts
import { expect, it } from 'vitest'
import type { VerifyResult } from '../../../services/verify'
import type { Outcome } from './pipeline'
import { headline, sealOf, sortViews, startsOpen, viewOf } from './results'

const chain = (status: VerifyResult['status']): VerifyResult => ({ status, chain: { issued_at: '2026-10-01T00:00:00Z', revoked: status === 'revoked', doc_hash: 'ab' }, certificate: null })
const file = (name: string, level: Outcome['level'], status: VerifyResult['status'] | null = 'verified'): Outcome =>
  ({ name, kind: 'pdf', level, chain: status && chain(status), image: null, text: null, reason: null, preview: null })

it('lists the most worrying files first and keeps the given order among equals', () => {
  const views = [
    file('ok', 'original'), file('same', 'content_match'), file('near', 'similar'), file('expired', 'original', 'expired'),
    file('unknown', 'no_compare'), file('missing', 'not_found', null), file('revoked', 'original', 'revoked'), file('forged', 'mismatch'), file('ok2', 'original'),
  ].map(viewOf)
  expect(sortViews(views).map((v) => v.name)).toEqual(['forged', 'revoked', 'missing', 'unknown', 'expired', 'near', 'same', 'ok', 'ok2'])
})

it('a forged copy of a revoked certificate stays on top and says both', () => {
  const views = sortViews([file('revoked', 'original', 'revoked'), file('both', 'mismatch', 'revoked')].map(viewOf))
  expect(views[0]!.name).toBe('both')
  expect(headline(views[0]!)).toBe('ถูกเพิกถอน · ไม่ตรงกับต้นฉบับ')
})

it('only the original gets the ✓ seal', () => {
  expect(sealOf(viewOf(file('a', 'original')))).toBe('verified')
  for (const level of ['content_match', 'similar', 'mismatch', 'no_compare'] as const) {
    const v = viewOf(file('a', level))
    expect(sealOf(v)).toBeNull()
    expect(headline(v)).not.toContain('ตรวจสอบแล้ว')
  }
})

it('opens every forged or revoked row, else only the first', () => {
  const bad = sortViews([file('ok', 'original'), file('r', 'original', 'revoked'), file('f', 'mismatch')].map(viewOf))
  expect(bad.map(startsOpen)).toEqual([true, true, false])
  const good = [file('ok', 'original'), file('ok2', 'original')].map(viewOf)
  expect(good.map(startsOpen)).toEqual([true, false])
})
````

`apps/web/src/features/institution/albums.test.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/albums.test.ts
+++ b/apps/web/src/features/institution/albums.test.ts
@@ -1,5 +1,5 @@
 import { describe, expect, it } from 'vitest'
 import type { CertStatus, IssuedCert } from '../../services/certificates'
-import { activityKey, albumsOf, coverOf, filterCerts } from './albums'
+import { activityKey, albumsOf, filterCerts } from './albums'
 
 const cert = (id: string, activity_name: string, day: number, status: CertStatus = 'verified', recipient_name = 'สมหญิง ใจดี'): IssuedCert =>
@@ -34,6 +34,2 @@ describe('filterCerts', () => {
 
 it('activityKey trims and joins spaces', () => expect(activityKey('  ค่าย \n วิทย์ ')).toBe('ค่าย วิทย์'))
-it('coverOf gives the same name the same colour and uses all four', () => {
-  expect(coverOf('ค่ายวิทย์')).toBe(coverOf('ค่ายวิทย์'))
-  expect(new Set(Array.from({ length: 40 }, (_, i) => coverOf(`กิจกรรม ${i}`)))).toEqual(new Set([1, 2, 3, 4]))
-})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/lib/cover.test.ts src/features/public/verify/results.test.ts src/features/institution/albums.test.ts
```

Expected: both new test files fail to load, because `lib/cover.ts` and `verify/results.ts` do not exist.

- [ ] **Step 3: Write the code**

`apps/web/src/lib/cover.ts` (new file):

````ts
/** Cover colour (--album-1..4) from a stable key (activity name, portfolio slug), so a card keeps its colour wherever it is listed.
 * It carries no meaning and may repeat. */
export function coverOf(key: string): 1 | 2 | 3 | 4 {
  let h = 0
  for (const ch of key) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return ((h % 4) + 1) as 1 | 2 | 3 | 4
}
````

`apps/web/src/features/public/verify/results.ts` (new file):

````ts
import { COPY_LEVEL, SEAL_STATUS, type CopyLevel, type SealStatus } from '../../../lib/labels'
import type { VerifyResult } from '../../../services/verify'
import type { Outcome } from './pipeline'

/** One answer to show. `copy` is set only for a file that is not the original, which never gets the ✓ seal (D-035). */
export type View = { name: string | null; result: VerifyResult; copy: Outcome | null }

export function viewOf(o: Outcome): View {
  if (!o.chain || o.level === 'not_found') return { name: o.name, result: { status: 'unverified', chain: null, certificate: null }, copy: null }
  return { name: o.name, result: o.chain, copy: o.level === 'original' ? null : o }
}

/** The seal to show, or null for a copy of a certificate that is still valid: it shows its level instead. */
export function sealOf({ result, copy }: View): SealStatus | null {
  return copy && result.status !== 'revoked' && result.status !== 'expired' ? null : result.status
}

export function levelLabel(copy: Outcome): string {
  const score = copy.level === 'similar' && copy.image ? ` ${Math.round(copy.image.score * 100)}%` : ''
  return COPY_LEVEL[copy.level as CopyLevel].label + score
}

/** The answer in a few words. The chain's bad news comes first, then how the copy compares. */
export function headline(v: View): string {
  const seal = sealOf(v)
  return [seal && SEAL_STATUS[seal].label, v.copy && levelLabel(v.copy)].filter(Boolean).join(' · ')
}

/** Most worrying first. A forged copy outranks everything, even when its certificate is also revoked. */
function rank(v: View): number {
  if (v.copy?.level === 'mismatch') return 0
  if (v.result.status === 'revoked') return 1
  if (v.result.status === 'unverified') return 2
  if (v.copy?.level === 'no_compare') return v.result.status === 'expired' ? 4 : 3
  if (v.result.status === 'expired') return 4
  return v.copy ? (v.copy.level === 'similar' ? 5 : 6) : 7
}

/** Array#sort keeps the order of equals, so files of the same kind stay in the order they were given. */
export const sortViews = (views: View[]): View[] => [...views].sort((a, b) => rank(a) - rank(b))

/** Which rows of a sorted list start open: every forged or revoked one, else the first. */
export const startsOpen = (v: View, index: number): boolean => index === 0 || rank(v) <= 1
````

`apps/web/src/features/institution/albums.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/albums.ts
+++ b/apps/web/src/features/institution/albums.ts
@@ -31,9 +31,2 @@ export function albumsOf(certs: IssuedCert[]): Album[] {
   }).sort((a, b) => (b.latest ?? '').localeCompare(a.latest ?? ''))
 }
-
-/** Cover colour (--album-1..4) from the name, so an activity keeps its colour. It carries no meaning and may repeat. */
-export function coverOf(name: string): 1 | 2 | 3 | 4 {
-  let h = 0
-  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
-  return ((h % 4) + 1) as 1 | 2 | 3 | 4
-}
````

`apps/web/src/features/institution/CertificatesPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/CertificatesPage.tsx
+++ b/apps/web/src/features/institution/CertificatesPage.tsx
@@ -13,5 +13,6 @@ import { listAllIssued, type CertStatus } from '../../services/certificates'
 import { useAuth } from '../auth/useAuth'
 import { AlbumDetail } from './AlbumDetail'
-import { activityKey, albumsOf, coverOf, filterCerts, type Album } from './albums'
+import { coverOf } from '../../lib/cover'
+import { activityKey, albumsOf, filterCerts, type Album } from './albums'
 
 const STATUSES = ['', ...Object.keys(CERT_STATUS_LABEL)] as ('' | CertStatus)[]
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/lib/cover.test.ts src/features/public/verify/results.test.ts src/features/institution/albums.test.ts
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/cover.test.ts apps/web/src/features/public/verify/results.test.ts apps/web/src/features/institution/albums.test.ts apps/web/src/lib/cover.ts apps/web/src/features/public/verify/results.ts apps/web/src/features/institution/albums.ts apps/web/src/features/institution/CertificatesPage.tsx
git commit -m "feat(web): order check results by concern and share the cover colour" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: Shared shell: header, phone menu, footer

The shell takes over the header and the footer. The home, search and institution pages keep their own copies until Task 5, so both exist for a while.

**Files:**
- Create: `apps/web/src/features/public/PublicChrome.test.tsx`, `apps/web/src/features/public/PublicChrome.tsx`
- Modify: `GLOSSARY.md`, `apps/web/src/features/public/PublicShell.tsx`, `apps/web/src/features/public/LegalPage.tsx`

**Interfaces:**
- Produces: `PAGE`, `H1` (class strings), `type HeaderKind = 'auto' | 'guest' | 'bare'`, `PublicHeader({ kind? })`, `PublicFooter()` from `PublicChrome.tsx`; `PublicShell({ children, bleed?, header? })`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/public/PublicChrome.test.tsx` (new file):

````tsx
import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { PublicHeader } from './PublicChrome'

const renderHeader = (kind?: 'bare') => render(<MemoryRouter initialEntries={['/search']}><PublicHeader kind={kind} /></MemoryRouter>)
const menu = () => document.getElementById('public-menu')!

it('the phone menu opens, closes with Escape and gives the keyboard back to its button', async () => {
  const user = userEvent.setup()
  renderHeader()
  const button = screen.getByRole('button', { name: 'เมนู' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(menu()).toHaveClass('hidden')
  await user.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(menu()).not.toHaveClass('hidden')
  await user.tab()
  await user.keyboard('{Escape}')
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(button).toHaveFocus()
})

it('closes when a link is followed', async () => {
  const user = userEvent.setup()
  renderHeader()
  await user.click(screen.getByRole('button', { name: 'เมนู' }))
  await user.click(screen.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }))
  expect(screen.getByRole('button', { name: 'เมนู' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('aria-current', 'page')
})

it('the second sign-in step shows the logo only', () => {
  renderHeader('bare')
  expect(screen.getByRole('link', { name: /CertChain/ })).toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/public/PublicChrome.test.tsx
```

Expected: the test file fails to load, because `PublicChrome.tsx` does not exist.

- [ ] **Step 3: Write the code**

`GLOSSARY.md` (edit; diff against the current file):

````diff
--- a/GLOSSARY.md
+++ b/GLOSSARY.md
@@ -125,5 +125,4 @@
 | ความเป็นส่วนตัวของแฟ้ม: เห็นได้เฉพาะเจ้าของ | เฉพาะฉัน | `private` (visibility) | 2026-10-18 |
 | ผลงานที่ให้คนอื่นเห็นในแฟ้มที่แชร์ได้ | แสดงในแฟ้มที่แชร์ | `is_public` | 2026-10-18 |
-| ปุ่มหยุดการ์ดตัวอย่างหน้าแรกที่สลับผลการตรวจสอบเอง | หยุดสลับอัตโนมัติ | `auto` (VerifyDemo) | 2026-12-20 |
 | โหมดดูหน้าจอด้วยข้อมูลตัวอย่างโดยไม่เข้าสู่ระบบจริง | โหมดเดโม | `demo_mode` | 2026-10-18 |
 | รหัสที่ใช้ตรวจสอบเกียรติบัตร (link id ใต้ QR หรือ cert_uid) | รหัสตรวจสอบเกียรติบัตร | `verify_code` | 2026-10-20 |
@@ -169,2 +168,6 @@
 | เมนูสถาบันของ `audit_log` (ชื่อสั้นในแถบเมนู D-085) | ประวัติ | `audit` | 2026-12-23 |
 | ปุ่มเปิดเมนูที่เหลือในแถบล่างของโทรศัพท์ (โซนสถาบัน) | เพิ่มเติม | `ZoneTabs` | 2026-12-23 |
+| ปุ่มเปิดรายการลิงก์บนหัวเว็บของหน้าสาธารณะ (โทรศัพท์) | เมนู | `GuestNav` | 2026-12-24 |
+| ปุ่มเริ่มตรวจใบต่อไปจากหน้าผล | ตรวจสอบใบอื่น | `again` | 2026-12-24 |
+| ปุ่มสลับจากช่องวางไฟล์ไปช่องกรอกรหัส และกลับ | กรอกรหัสแทน / เลือกไฟล์แทน | `mode` | 2026-12-24 |
+| หัวข้อผลเมื่อตรวจหลายไฟล์พร้อมกัน (ไม่ใช้ "ตรวจสอบแล้ว N ไฟล์" เพราะอ่านเป็นผลว่าผ่าน) | ผลการตรวจสอบ N ไฟล์ | `views` | 2026-12-24 |
````

`apps/web/src/features/public/PublicChrome.tsx` (new file):

````tsx
import { useCallback, useContext, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { MenuButton, ZoneNav } from '../../app/ZoneNav'
import { BrandMark } from '../../components/BrandMark'
import { ProfileMenu } from '../../components/ProfileMenu'
import { IdleWatcher } from '../auth/idle'
import { isStaff } from '../auth/session'
import { AuthContext } from '../auth/useAuth'
import { NotificationBell } from '../notifications/NotificationBell'

/** Width and side padding shared by the header, the pages and the footer (full width up to 1920px, D-076). */
export const PAGE = 'mx-auto w-full max-w-[1920px] px-4 md:px-10 xl:px-16'

/** Page heading of the public pages: plain bold, no slab. */
export const H1 = 'text-[1.875rem] font-semibold md:text-[2.5rem]'

/** `auto`: the account menu when signed in. `guest`: sign-in pages, always the visitor's links. `bare`: the logo only,
 *  for the second sign-in step, where a session exists but must not look signed in yet. */
export type HeaderKind = 'auto' | 'guest' | 'bare'

const link = 'inline-flex min-h-11 items-center font-medium hover:underline aria-[current=page]:underline aria-[current=page]:decoration-2'

/** One row on a phone: the links open under the header. Remounted per address (see `key`), so it closes on navigation. */
function GuestNav() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => setOpen(false)
  return (
    <nav aria-label="เมนูสาธารณะ" className="contents"
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { close(); button.current?.focus() } }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center rounded-full border border-field px-4 font-medium transition-colors duration-150 hover:bg-surface md:hidden">
        เมนู
      </button>
      <ul id="public-menu" className={`${open ? 'flex' : 'hidden'} basis-full flex-col gap-1 border-t border-rule pt-2 md:flex md:basis-auto md:flex-row md:items-center md:gap-6 md:border-0 md:pt-0`}>
        <li><NavLink to="/verify" onClick={close} className={link}>ตรวจสอบเกียรติบัตร</NavLink></li>
        <li><NavLink to="/search" onClick={close} className={link}>ค้นหา</NavLink></li>
        <li><NavLink to="/login" onClick={close} className={link}>เข้าสู่ระบบ</NavLink></li>
        <li><NavLink to="/register" onClick={close} className="inline-flex min-h-11 items-center rounded-full border border-field px-5 font-medium transition-colors duration-150 hover:bg-surface md:min-h-12">ลงทะเบียน</NavLink></li>
      </ul>
    </nav>
  )
}

export function PublicHeader({ kind = 'auto' }: { kind?: HeaderKind }) {
  // Context, not useAuth(): public pages also render outside <AuthProvider> (tests, the demo build).
  const profile = useContext(AuthContext)?.profile
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  const member = kind === 'auto' ? profile : null
  return (
    <>
      {/* Every public page renders this header and a <main id="main">, so the skip link lives here once. */}
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <header className="border-b border-rule bg-paper print:hidden">
        <div className={`${PAGE} flex min-h-18 flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3`}>
          <div className="flex items-center gap-3">
            {member && <MenuButton open={drawer} onClick={() => setDrawer((v) => !v)} />}
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-serif text-3xl italic"><BrandMark />CertChain</Link>
          </div>
          {member ? (
            <nav aria-label="เมนูสาธารณะ" className="relative flex items-center gap-x-2">
              <Link to="/verify" className={`${link} px-3`}>ตรวจสอบเกียรติบัตร</Link>
              <Link to="/search" className={`${link} px-3`}>ค้นหา</Link>
              <NotificationBell />
              <ProfileMenu />
            </nav>
          ) : kind !== 'bare' && <GuestNav key={pathname} />}
        </div>
      </header>
      {profile && <IdleWatcher />}
      {member && <ZoneNav zone={isStaff(member.role) ? 'admin' : 'me'} open={drawer} onClose={closeDrawer} />}
    </>
  )
}

export function PublicFooter() {
  return (
    <footer className="on-dark bg-deep text-on-dark print:hidden">
      <div className={`${PAGE} flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5`}>
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 font-serif text-3xl italic"><BrandMark />CertChain</Link>
        <nav aria-label="เมนูท้ายหน้า" className="flex flex-wrap gap-x-6">
          <Link to="/privacy" className="inline-flex min-h-11 items-center underline">นโยบายความเป็นส่วนตัว</Link>
          <Link to="/terms" className="inline-flex min-h-11 items-center underline">เงื่อนไขการใช้งาน</Link>
        </nav>
      </div>
    </footer>
  )
}
````

`apps/web/src/features/public/PublicShell.tsx` (replace the whole file):

````tsx
import type { ReactNode } from 'react'
import { BackButton } from '../../components/BackButton'
import { PAGE, PublicFooter, PublicHeader, type HeaderKind } from './PublicChrome'

/**
 * Header, main and footer of every page a visitor can open without an account.
 * `bleed`: main has no side padding, so a page can run a colour band edge to edge and pad its own parts with PAGE.
 */
export function PublicShell({ children, bleed = false, header = 'auto' }: { children: ReactNode; bleed?: boolean; header?: HeaderKind }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader kind={header} />
      <div className={`${PAGE} empty:hidden print:hidden`}><BackButton /></div>
      <main id="main" className={`animate-enter flex flex-1 flex-col ${bleed ? '' : `${PAGE} gap-10 pt-6 pb-16 md:pt-8`}`}>{children}</main>
      <PublicFooter />
    </div>
  )
}
````

`apps/web/src/features/public/LegalPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/LegalPage.tsx
+++ b/apps/web/src/features/public/LegalPage.tsx
@@ -2,5 +2,6 @@ import { usePageTitle } from '../../lib/usePageTitle'
 import type { ReactNode } from 'react'
 import { Link } from 'react-router-dom'
-import { SectionLabel } from '../../components/ui/SectionLabel'
+import { KeepWords } from '../../components/ui/KeepWords'
+import { H1 } from './PublicChrome'
 import { PublicShell } from './PublicShell'
 
@@ -44,5 +45,5 @@ function LegalDocument({ title, intro, sections, other, revised = LEGAL_UPDATED
     <PublicShell>
       <header className="flex max-w-[62ch] flex-col gap-4">
-        <SectionLabel as="h1" className="font-display text-4xl md:text-5xl">{title}</SectionLabel>
+        <h1 className={H1}><KeepWords>{title}</KeepWords></h1>
         <p className="text-lg">{intro}</p>
         <p className="text-ink-soft">มีผลใช้บังคับตั้งแต่ {LEGAL_UPDATED} · ปรับปรุงล่าสุด {revised}</p>
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/public/PublicChrome.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/public/PublicChrome.test.tsx GLOSSARY.md apps/web/src/features/public/PublicChrome.tsx apps/web/src/features/public/PublicShell.tsx apps/web/src/features/public/LegalPage.tsx
git commit -m "feat(web): one shell with a phone menu for the public pages" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: Checking tool and results on /verify

`VerifyTool` holds the whole flow: pick or type, CAPTCHA, check, answer, start over. `Results` draws one answer or a list. Points that are easy to break: the CAPTCHA widget mounts only after someone starts; every `await` is followed by `stale()`; a copy never gets the round ✓ seal; rows are buttons with `aria-expanded`, not `<details>`, because `main.tsx` opens every `<details>` before printing and closed rows must print as one line.

**Files:**
- Create: `apps/web/src/features/public/Results.tsx`, `apps/web/src/features/public/VerifyTool.tsx`, `apps/web/src/features/public/StatusLegend.tsx`
- Modify: `apps/web/src/features/public/verify.test.tsx`, `apps/web/src/features/public/verifyCaptcha.test.tsx`, `apps/web/src/lib/captcha.ts`, `apps/web/src/features/public/VerifyPage.tsx`, `apps/web/e2e/verify-files.spec.ts`, `apps/web/e2e/screenshots.spec.ts`
- Delete: `apps/web/src/features/public/VerifyResultCard.tsx`, `apps/web/src/features/public/CertPreview.tsx`, `apps/web/src/features/public/verify/CopyResult.tsx`

**Interfaces:**
- Consumes: Task 1 (`viewOf`, `sortViews`, `sealOf`, `levelLabel`, `headline`, `startsOpen`), Task 2 (`PAGE`, `H1`, `PublicShell`), `checkFiles` from `verify/pipeline.ts`, `previewOf` from `verify/preview.ts`.
- Produces: `VerifyTool({ id?, children? })`, `StatusLegend()`, `Results({ shown, onAgain })`; `takeCaptchaWhenReady(cancelled?: () => boolean)`. `captchaReady` is gone.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/public/verify.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/verify.test.tsx
+++ b/apps/web/src/features/public/verify.test.tsx
@@ -1,6 +1,6 @@
 import { beforeEach, describe, expect, it, vi } from 'vitest'
-import { render, screen } from '@testing-library/react'
+import { act, render, screen, waitFor, within } from '@testing-library/react'
 import userEvent from '@testing-library/user-event'
-import { MemoryRouter, Route, Routes } from 'react-router-dom'
+import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
 import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
 import { parseCode, verifyBatch, verifyCertificate, type VerifyResult } from '../../services/verify'
@@ -34,5 +34,7 @@ function renderAt(path: string) {
     <QueryClientProvider client={new QueryClient()}>
       <MemoryRouter initialEntries={[path]}>
+        <Link to="/">test-home</Link>
         <Routes>
+          <Route path="/" element={<p>HOME</p>} />
           <Route path="/verify" element={<VerifyPage />} />
           <Route path="/verify/:id" element={<VerifyPage />} />
@@ -61,5 +63,5 @@ describe('/verify', () => {
     const user = userEvent.setup()
     renderAt('/verify')
-    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
+    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
     await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), ID)
     await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
@@ -73,5 +75,8 @@ describe('/verify', () => {
     expect(document.body.innerHTML).not.toContain('bafyexample')
     expect(screen.queryByText(/ดาวน์โหลดต้นฉบับ/)).not.toBeInTheDocument()
-    expect(screen.getByText(/ขอลิงก์แชร์จากเจ้าของเกียรติบัตร/)).toBeInTheDocument()
+    expect(screen.getByText(/จากเจ้าของ/)).toBeInTheDocument()
+    // The answer takes the page over: the keyboard is on it and the form is gone.
+    expect(screen.getByRole('heading', { level: 1, name: 'ตรวจสอบแล้ว' })).toHaveFocus()
+    expect(screen.queryByLabelText('รหัสตรวจสอบเกียรติบัตร')).not.toBeInTheDocument()
   })
 
@@ -79,5 +84,5 @@ describe('/verify', () => {
     const user = userEvent.setup()
     renderAt('/verify')
-    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
+    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
     await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), 'not-a-code')
     await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
@@ -89,5 +94,5 @@ describe('/verify', () => {
     const user = userEvent.setup()
     renderAt('/verify')
-    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
+    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
     await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
     expect(verifyCertificate).not.toHaveBeenCalled()
@@ -104,5 +109,4 @@ describe('/verify', () => {
     const pdf = new File(['%PDF-1.7 x'], 'cert.pdf', { type: 'application/pdf' })
     await user.upload(screen.getByLabelText(FILE_LABEL), pdf)
-    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
     expect(await screen.findByRole('heading', { name: 'ไม่พบข้อมูล' }, { timeout: 8000 })).toBeInTheDocument()
     const [body] = vi.mocked(verifyBatch).mock.calls[0]!
@@ -119,5 +123,4 @@ describe('/verify', () => {
     renderAt('/verify')
     await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
-    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
     expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
   })
@@ -127,26 +130,65 @@ describe('/verify', () => {
     renderAt('/verify')
     await user.upload(screen.getByLabelText(FILE_LABEL), new File(['hello'], 'note.txt', { type: 'text/plain' }))
-    await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
     expect(await screen.findByRole('alert')).toHaveTextContent('ไม่มีไฟล์ที่ตรวจสอบได้')
     expect(verifyBatch).not.toHaveBeenCalled()
   })
 
-  it('asks for a file before calling the API', async () => {
+  it('shows API errors from the message catalogue', async () => {
+    vi.mocked(verifyCertificate).mockResolvedValue({ ok: false, code: 'captcha_failed' })
     const user = userEvent.setup()
     renderAt('/verify')
+    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
+    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), UID)
     await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
-    expect(verifyCertificate).not.toHaveBeenCalled()
-    expect(verifyBatch).not.toHaveBeenCalled()
-    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้เลือกไฟล์')
+    expect(await screen.findByRole('alert')).toHaveTextContent('ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ')
   })
 
-  it('shows API errors from the message catalogue', async () => {
-    vi.mocked(verifyCertificate).mockResolvedValue({ ok: false, code: 'captcha_failed' })
+  it('"ลองอีกครั้ง" checks the same file again without choosing it twice', async () => {
+    vi.mocked(verifyBatch).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValueOnce({ ok: true, data: { hashes: [verified], ids: [] } })
     const user = userEvent.setup()
     renderAt('/verify')
-    await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
-    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), UID)
+    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
+    expect(await screen.findByRole('alert', {}, { timeout: 8000 })).toBeInTheDocument()
+    expect(screen.queryByText('ไม่พบข้อมูล', { selector: 'h1' })).not.toBeInTheDocument()
+    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
+    expect(await screen.findByRole('heading', { level: 1, name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
+    expect(vi.mocked(verifyBatch).mock.calls[1]![0]).toEqual(vi.mocked(verifyBatch).mock.calls[0]![0])
+  })
+
+  it('"ตรวจสอบใบอื่น" clears the answer and puts the keyboard back on the file field', async () => {
+    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [verified], ids: [] } })
+    const user = userEvent.setup()
+    renderAt('/verify')
+    await user.upload(screen.getByLabelText(FILE_LABEL), new File(['%PDF-1.7 x'], 'cert.pdf'))
+    await user.click(await screen.findByRole('button', { name: 'ตรวจสอบใบอื่น' }, { timeout: 8000 }))
+    expect(screen.getByLabelText(FILE_LABEL)).toHaveFocus()
+    expect(screen.queryByRole('heading', { name: 'ตรวจสอบแล้ว' })).not.toBeInTheDocument()
+  })
+
+  it('several files: the worst comes first and is open, the rest are closed', async () => {
+    vi.mocked(verifyBatch).mockResolvedValue({ ok: true, data: { hashes: [verified, { ...verified, status: 'revoked' }], ids: [] } })
+    const user = userEvent.setup()
+    renderAt('/verify')
+    await user.upload(screen.getByLabelText(FILE_LABEL), [new File(['%PDF-1.7 a'], 'good.pdf'), new File(['%PDF-1.7 b'], 'bad.pdf')])
+    expect(await screen.findByRole('heading', { level: 1, name: 'ผลการตรวจสอบ 2 ไฟล์' }, { timeout: 8000 })).toHaveFocus()
+    const rows = screen.getAllByRole('heading', { level: 2 }).map((h) => within(h).getByRole('button'))
+    expect(rows.map((r) => [r.textContent, r.getAttribute('aria-expanded')])).toEqual([['bad.pdf ถูกเพิกถอน', 'true'], ['good.pdf ตรวจสอบแล้ว', 'false']])
+    await user.click(rows[1]!)
+    expect(rows[1]).toHaveAttribute('aria-expanded', 'true')
+  })
+
+  it('an answer that arrives after leaving the page changes nothing', async () => {
+    let answer: (r: Awaited<ReturnType<typeof verifyCertificate>>) => void = () => {}
+    vi.mocked(verifyCertificate).mockImplementationOnce(() => new Promise((r) => { answer = r }))
+    const user = userEvent.setup()
+    renderAt('/verify')
+    await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
+    await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), ID)
     await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
-    expect(await screen.findByRole('alert')).toHaveTextContent('ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ')
+    await waitFor(() => expect(verifyCertificate).toHaveBeenCalled())
+    await user.click(screen.getByRole('link', { name: 'test-home' }))
+    await act(async () => { answer({ ok: true, data: verified }) })
+    expect(screen.getByText('HOME')).toBeInTheDocument()
+    expect(screen.queryByRole('heading', { name: 'ตรวจสอบแล้ว' })).not.toBeInTheDocument()
   })
 })
@@ -174,4 +216,7 @@ describe('/verify/:id', () => {
     expect(await screen.findByRole('heading', { name: 'ตรวจสอบแล้ว' }, { timeout: 8000 })).toBeInTheDocument()
     expect(verifyCertificate).toHaveBeenCalledTimes(2)
+    // The next certificate starts at /verify, not at this link.
+    await user.click(screen.getByRole('button', { name: 'ตรวจสอบใบอื่น' }))
+    expect(screen.getByLabelText('ไฟล์เกียรติบัตร (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)')).toHaveFocus()
   })
 
````

`apps/web/src/features/public/verifyCaptcha.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/verifyCaptcha.test.tsx
+++ b/apps/web/src/features/public/verifyCaptcha.test.tsx
@@ -15,8 +15,7 @@ let release: (t: string | undefined) => void = () => {}
 vi.mock('../../lib/captcha', () => ({
   captchaSiteKey: 'site-key',
-  captchaReady: () => false,
   takeCaptchaWhenReady: () => new Promise<string | undefined>((r) => { release = r }),
 }))
-vi.mock('../../components/Turnstile', () => ({ CaptchaWidget: () => null }))
+vi.mock('../../components/Turnstile', () => ({ CaptchaWidget: () => <div data-testid="captcha" /> }))
 
 it('asks the visitor to tick the CAPTCHA, then explains when it was never ticked', async () => {
@@ -27,5 +26,8 @@ it('asks the visitor to tick the CAPTCHA, then explains when it was never ticked
     </QueryClientProvider>,
   )
-  await user.click(screen.getByRole('button', { name: 'กรอกรหัสตรวจสอบเกียรติบัตร' }))
+  // Nobody has started a check yet, so Cloudflare's script is not loaded.
+  expect(screen.queryByTestId('captcha')).not.toBeInTheDocument()
+  await user.click(screen.getByRole('button', { name: 'กรอกรหัสแทน' }))
+  expect(screen.getByTestId('captcha')).toBeInTheDocument()
   await user.type(screen.getByLabelText('รหัสตรวจสอบเกียรติบัตร'), '3f0c2b1a-1111-4222-8333-444455556666')
   await user.click(screen.getByRole('button', { name: 'ตรวจสอบเกียรติบัตร' }))
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/public/verify.test.tsx src/features/public/verifyCaptcha.test.tsx
```

Expected: 14 of 17 tests fail (no button "กรอกรหัสแทน", no check on choosing a file).

- [ ] **Step 3: Write the code**

`apps/web/src/lib/captcha.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/lib/captcha.ts
+++ b/apps/web/src/lib/captcha.ts
@@ -51,9 +51,4 @@ function flush(t: string | undefined): void {
 }
 
-/** True when a submit would not have to wait: CAPTCHA off, no widget, or a token already in hand. */
-export function captchaReady(): boolean {
-  return !captchaSiteKey || !widget || token !== undefined
-}
-
 /** Resolves undefined when CAPTCHA is off (no site key) or no widget is mounted; Supabase then decides. */
 export function takeCaptcha(): Promise<string | undefined> {
@@ -82,11 +77,12 @@ export function takeCaptcha(): Promise<string | undefined> {
  * render and may remount (React StrictMode, route change), which hands waiters `undefined`. Keep waiting for a
  * widget and a real token until WAIT_MS passes, instead of sending the request with no token.
+ * `cancelled`: true once the page that asked is gone, so it does not take the token of the next page's widget.
  */
-export async function takeCaptchaWhenReady(): Promise<string | undefined> {
+export async function takeCaptchaWhenReady(cancelled: () => boolean = () => false): Promise<string | undefined> {
   if (!captchaSiteKey) return undefined
   const deadline = Date.now() + WAIT_MS
   while (Date.now() < deadline) {
     if (!widget) await waitForWidget(deadline - Date.now())
-    if (!widget) break
+    if (!widget || cancelled()) break
     const t = await takeCaptcha()
     if (t) return t
````

`apps/web/src/features/public/Results.tsx` (new file):

````tsx
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StatusSeal } from '../../components/StatusSeal'
import { Button } from '../../components/ui/Button'
import { KeepWords } from '../../components/ui/KeepWords'
import { thaiDate } from '../../lib/format'
import { COPY_LEVEL, SEAL_STATUS, type CopyLevel, type SealStatus } from '../../lib/labels'
import type { VerifyResult } from '../../services/verify'
import { H1, PAGE } from './PublicChrome'
import { GRID } from './verify/image'
import type { Skip } from './verify/intake'
import type { Outcome } from './verify/pipeline'
import { headline, levelLabel, sealOf, startsOpen, type View } from './verify/results'

export type Shown = { views: View[]; skipped: Skip[] }

const SEAL_TONE: Record<SealStatus, string> = { verified: 'text-seal', revoked: 'text-void', expired: 'text-amber', unverified: 'text-ink-soft' }
const COPY_MARK: Record<CopyLevel, { sign: string; tone: string }> = {
  content_match: { sign: '=', tone: 'text-ink' },
  similar: { sign: '≈', tone: 'text-ink' },
  mismatch: { sign: '!', tone: 'text-void' },
  no_compare: { sign: '–', tone: 'text-ink-soft' },
}
const REASON: Record<NonNullable<Outcome['reason']>, string> = {
  original_unavailable: 'ดึงไฟล์ต้นฉบับจากที่จัดเก็บไฟล์แบบกระจาย (IPFS) ไม่ได้ในขณะนี้ ลองใหม่อีกครั้งภายหลัง',
  original_mismatch: 'ไฟล์ต้นฉบับที่ได้รับไม่ตรงกับบันทึกบนบล็อกเชน ระบบจึงไม่ใช้เทียบ',
  not_aligned: 'ระบบหาตำแหน่ง QR บนรูปไม่เจอ จึงวางรูปให้ตรงกับต้นฉบับไม่ได้ ลองถ่ายรูปใหม่ให้ตรงและเห็นทั้งใบ',
}
const SKIP_REASON: Record<Skip['reason'], string> = {
  unsupported: 'ไม่ใช่ไฟล์ PDF หรือรูปภาพ',
  too_large: 'ใหญ่เกิน 20 MB',
  nested_zip: 'เป็น ZIP ซ้อนใน ZIP',
  too_many: 'เกิน 10 ไฟล์ต่อครั้ง',
}
const pct = (x: number) => `${Math.round(x * 100)}%`
const toneOf = (v: View) => { const s = sealOf(v); return s ? SEAL_TONE[s] : COPY_MARK[v.copy!.level as CopyLevel].tone }

/** A round seal for what the chain says; a square sign for a copy, so the two are never confused. */
function Mark({ v, large = false }: { v: View; large?: boolean }) {
  const seal = sealOf(v)
  if (seal) return <StatusSeal status={seal} size={large ? 104 : 44} stamp={large} />
  const m = COPY_MARK[v.copy!.level as CopyLevel]
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center border-current font-semibold ${m.tone} ${large ? 'size-24 rounded-lg border-4 text-5xl' : 'size-11 rounded-sm border-2 text-xl'}`}>{m.sign}</span>
  )
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return <div className="min-w-0"><dt className="text-ink-soft">{label}</dt><dd className="text-lg font-semibold wrap-anywhere">{value}</dd></div>
}

function Facts({ result }: { result: VerifyResult }) {
  const c = result.certificate
  if (!c) {
    return result.chain && <p className="text-ink-soft">พบบันทึกบนบล็อกเชน วันที่ {thaiDate(result.chain.issued_at)} แต่ไม่พบรายละเอียดเกียรติบัตรที่ตรงกันในระบบ</p>
  }
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
      <Fact label="ชื่อกิจกรรม/หลักสูตร" value={c.activity_name} />
      <Fact label="ผู้รับ" value={c.recipient_name} />
      <Fact label="สถาบันผู้ออก" value={c.institution.name} />
      <Fact label="ผู้ออกเกียรติบัตร" value={c.issued_by_name} />
      <Fact label="วันที่ออก" value={thaiDate(c.issued_at ?? result.chain?.issued_at)} />
      <Fact label="มีผลถึง" value={c.expires_at ? thaiDate(c.expires_at) : null} />
    </dl>
  )
}

/** The checked copy lined up on the original, with the parts that differ outlined (shape and text, not colour alone). */
function CopyPicture({ copy }: { copy: Outcome }) {
  if (!copy.preview || !copy.image) return null
  const differs = copy.image.tiles.filter((t) => t.differs)
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative">
        <img src={copy.preview.copy} alt="ไฟล์ที่ตรวจสอบ วางให้ตรงกับต้นฉบับ" className="w-full rounded-md border border-rule" />
        {differs.map((t) => (
          <span key={`${t.col}-${t.row}`} aria-hidden="true" className="absolute border-2 border-dashed border-[#A3182C]"
            style={{ left: `${(t.col / GRID.cols) * 100}%`, top: `${(t.row / GRID.rows) * 100}%`, width: `${100 / GRID.cols}%`, height: `${100 / GRID.rows}%` }} />
        ))}
      </div>
      <figcaption className="text-ink-soft">ไฟล์ที่ตรวจสอบ (กรอบเส้นประ = จุดที่ต่างจากต้นฉบับ {differs.length} จุด)</figcaption>
    </figure>
  )
}

function CopyDetail({ copy }: { copy: Outcome }) {
  const badFields = copy.image?.regions.filter((r) => !r.ok).map((r) => r.name) ?? []
  return (
    <div className="flex flex-col gap-4">
      <p>{COPY_LEVEL[copy.level as CopyLevel].detail}</p>
      {copy.level === 'no_compare' && copy.reason && <p>{REASON[copy.reason]}</p>}
      {copy.image && (
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="ข้อมูลที่ต่างจากต้นฉบับ" value={badFields.join(', ')} />
          <Fact label="ส่วนที่พิมพ์ไว้ตรงกับต้นฉบับ" value={pct(copy.image.score)} />
          <Fact label="ข้อความในไฟล์" value={copy.text && (copy.text.equal ? 'ตรงกับต้นฉบับทุกตัวอักษร' : 'ไม่ตรงกับต้นฉบับ')} />
        </dl>
      )}
      {copy.text && copy.text.missing.length > 0 && <p>มีข้อความของต้นฉบับที่ไม่พบในไฟล์นี้ {copy.text.missing.length} บรรทัด</p>}
    </div>
  )
}

/** The original with its codes blurred (D-081). Hidden name or no file on IPFS: there is no picture to ask for. */
function useOriginalPicture({ certificate: c, chain }: VerifyResult) {
  const wanted = Boolean(c?.ipfs_cid && c.recipient_name && chain)
  const q = useQuery({
    queryKey: ['cert-preview', c?.ipfs_cid, chain?.doc_hash],
    queryFn: async () => (await import('./verify/preview')).previewOf(c!.ipfs_cid!, chain!.doc_hash),
    enabled: wanted, retry: false, staleTime: Infinity,
  })
  return { wanted, pending: wanted && q.isPending, src: q.data ?? null }
}

/** Everything about one answer. `title` is the page heading, or nothing inside a row that already shows the answer. */
function ResultBody({ v, title, actions }: { v: View; title?: ReactNode; actions?: ReactNode }) {
  const picture = useOriginalPicture(v.result)
  const seal = sealOf(v)
  const copyPicture = v.copy?.preview && v.copy.image
  const twoColumns = Boolean(copyPicture || picture.pending || picture.src)
  return (
    // The answer comes first for a screen reader and on a phone; on a wide screen the picture sits to its left.
    <div className={twoColumns ? 'grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12' : 'flex max-w-3xl flex-col gap-6'}>
      <div className="flex min-w-0 flex-col gap-6">
        {title}
        {seal && !title && <p>{SEAL_STATUS[seal].detail}</p>}
        {v.copy && <CopyDetail copy={v.copy} />}
        <Facts result={v.result} />
        {picture.wanted && !picture.pending && !picture.src && <p className="text-ink-soft">แสดงภาพตัวอย่างไม่ได้ในขณะนี้ ผลการตรวจสอบด้านบนยังใช้ได้ตามปกติ</p>}
        {actions}
        {/* D-080/D-081: the original file and its codes are only given out through the owner's share link (/s/:token). */}
        {v.result.certificate && <p className="text-ink-soft"><KeepWords>ถ้าต้องการไฟล์ต้นฉบับหรือรหัสบนบล็อกเชน ให้ขอลิงก์แชร์จากเจ้าของเกียรติบัตร</KeepWords></p>}
      </div>
      {twoColumns && (
        <div className="flex min-w-0 flex-col gap-6 lg:order-first">
          {v.copy && <CopyPicture copy={v.copy} />}
          {picture.pending && <div aria-busy="true" aria-label="กำลังโหลดภาพตัวอย่าง" className="skeleton"><div className="skel-block aspect-[842/595] w-full rounded-md" /></div>}
          {picture.src && (
            <figure className="flex flex-col gap-2">
              <img src={picture.src} alt={`ภาพตัวอย่างเกียรติบัตร ${v.result.certificate!.activity_name}`} className="w-full rounded-md border border-rule" />
              <figcaption className="text-ink-soft"><KeepWords>ภาพตัวอย่าง ระบบเบลอรหัสและคิวอาร์โค้ดไว้ จะเห็นได้เมื่อเจ้าของแชร์ลิงก์ให้</KeepWords></figcaption>
            </figure>
          )}
        </div>
      )}
    </div>
  )
}

function Row({ v, open: initial, id }: { v: View; open: boolean; id: string }) {
  const [open, setOpen] = useState(initial)
  return (
    <li className="overflow-hidden rounded-lg bg-paper shadow-card">
      <h2 className="text-base">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-4 p-4 text-left focus-visible:-outline-offset-4">
          <Mark v={v} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold wrap-anywhere">{v.name}</span>{' '}
            <span className={toneOf(v)}>{headline(v)}</span>
          </span>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`shrink-0 transition-transform duration-200 print:hidden ${open ? 'rotate-180' : ''}`}><path d="M5 8l5 5 5-5" /></svg>
        </button>
      </h2>
      {/* Mounted only while open, so a picture of the original is fetched for the rows someone looks at. */}
      <div id={id}>{open && <div className="px-4 pt-2 pb-6 md:px-6"><ResultBody v={v} /></div>}</div>
    </li>
  )
}

export function Results({ shown: { views, skipped }, onAgain }: { shown: Shown; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // The answer replaces the form: start at the top and let a screen reader read it once.
  useEffect(() => {
    document.documentElement.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [])
  const again = <Button onClick={onAgain} className="print:hidden">ตรวจสอบใบอื่น</Button>
  const print = <Button variant="secondary" onClick={() => window.print()} className="print:hidden">พิมพ์ผลการตรวจสอบ</Button>
  const one = views.length === 1 ? views[0]! : null
  const seal = one && sealOf(one)
  return (
    <div className={`${PAGE} flex flex-col gap-10 pt-6 pb-16 md:pt-8`}>
      {one ? (
        <ResultBody v={one}
          title={
            <div className="flex items-center gap-5">
              <Mark v={one} large />
              <div className="flex min-w-0 flex-col gap-1">
                <h1 ref={heading} tabIndex={-1} className={`${H1} ${toneOf(one)}`}>{seal ? SEAL_STATUS[seal].label : levelLabel(one.copy!)}</h1>
                {seal && <p>{SEAL_STATUS[seal].detail}</p>}
                {seal && one.copy && <p className="font-semibold">{levelLabel(one.copy)}</p>}
              </div>
            </div>
          }
          actions={<div className="flex flex-wrap gap-3">{again}{print}</div>} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 ref={heading} tabIndex={-1} className="text-[1.875rem] font-semibold">ผลการตรวจสอบ {views.length} ไฟล์</h1>
            <div className="flex flex-wrap gap-3">{again}{print}</div>
          </div>
          <ul className="flex flex-col gap-3">
            {views.map((v, i) => <Row key={`${v.name}-${i}`} v={v} open={startsOpen(v, i)} id={`result-${i}`} />)}
          </ul>
        </>
      )}
      {skipped.length > 0 && (
        <section aria-labelledby="skipped">
          <h2 id="skipped" className="text-2xl font-semibold">ไฟล์ที่ไม่ได้ตรวจสอบ</h2>
          <ul className="mt-2 list-disc pl-6">{skipped.map((k, i) => <li key={`${k.name}-${i}`} className="wrap-anywhere">{k.name}: {SKIP_REASON[k.reason]}</li>)}</ul>
        </section>
      )}
    </div>
  )
}

/** Same frame as the answer while a /verify/:id link is checked. */
export function ResultsLoading() {
  return (
    <div aria-busy="true" aria-label="กำลังตรวจสอบ" className="skeleton grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
      <div aria-hidden="true" className="flex items-start gap-5 lg:order-last">
        <div className="skel-block size-26 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-3"><div className="skel-block h-11 w-56 max-w-full rounded-sm" /><div className="skel-block h-5 w-72 max-w-full rounded-sm" /></div>
      </div>
      <div aria-hidden="true" className="skel-block aspect-[842/595] w-full rounded-md" />
    </div>
  )
}
````

`apps/web/src/features/public/VerifyTool.tsx` (new file):

````tsx
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { KeepWords } from '../../components/ui/KeepWords'
import { TextField } from '../../components/ui/TextField'
import { captchaSiteKey, takeCaptchaWhenReady } from '../../lib/captcha'
import { parseCode, verifyBatch, verifyCertificate, type VerifyQuery, type VerifyResult } from '../../services/verify'
import type { Result } from '../auth/session'
import { PAGE } from './PublicChrome'
import { Results, ResultsLoading, type Shown } from './Results'
import { sortViews, viewOf } from './verify/results'

const CAPTCHA_WAIT = 'ติ๊กช่อง "ยืนยันว่าคุณเป็นมนุษย์" ด้านบนเพื่อเริ่มตรวจสอบ'
const CHECKING = 'กำลังตรวจสอบกับบล็อกเชน…'
const FILE_LABEL = 'ไฟล์เกียรติบัตร (PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์)'
/** Problems of the chosen file or code itself: trying the same one again cannot help. */
const WRONG_INPUT = /^verify_/

type Job = { kind: 'files'; files: File[] } | { kind: 'code'; query: VerifyQuery }
const oneResult = (result: VerifyResult): Shown => ({ views: [{ name: null, result, copy: null }], skipped: [] })

/**
 * Check a certificate, on the home page, /verify and /verify/:id. The answer replaces the form and `children`
 * (the rest of the page). Files are read, hashed and compared in the browser; only hashes and ids go to the API (D-035).
 */
export function VerifyTool({ id, children }: { id?: string; children?: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  // A link whose id is not a certificate id opens the code form with that id filled in to fix (review #5).
  const linkQuery = id ? parseCode(id) : null
  const badLink = id !== undefined && linkQuery === null
  const [mode, setMode] = useState<'file' | 'code'>(badLink ? 'code' : 'file')
  const [code, setCode] = useState(badLink ? id : '')
  const [job, setJob] = useState<Job | null>(null)
  const [step, setStep] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(badLink ? 'verify_code_invalid' : null)
  const [shown, setShown] = useState<Shown | null>(null)
  const [dragging, setDragging] = useState(false)
  // Coming back from an answer: put the keyboard on the file field again.
  const [refocus, setRefocus] = useState(Boolean((location.state as { again?: boolean } | null)?.again))
  const fileField = useRef<HTMLInputElement>(null)
  const run = useRef(0) // the newest check; a slower, older answer is dropped
  const busy = step !== null

  useEffect(() => () => { run.current++ }, [])
  useEffect(() => { if (refocus && !shown) fileField.current?.focus() }, [refocus, shown])

  const start = async (next: Job) => {
    const mine = ++run.current
    const stale = () => run.current !== mine
    setJob(next)
    setError(null)
    setStep(captchaSiteKey ? CAPTCHA_WAIT : CHECKING)
    let r: Result<Shown>
    try {
      const token = await takeCaptchaWhenReady(stale)
      if (stale()) return
      if (captchaSiteKey && !token) r = { ok: false, code: 'captcha_missing' }
      else if (next.kind === 'code') {
        setStep(CHECKING)
        const a = await verifyCertificate(next.query, token ?? '')
        r = a.ok ? { ok: true, data: oneResult(a.data) } : a
      } else {
        const { checkFiles } = await import('./verify/pipeline')
        const a = await checkFiles(next.files, (b) => verifyBatch(b, token ?? ''), (s) => { if (!stale()) setStep(s) })
        r = a.ok ? { ok: true, data: { views: sortViews(a.data.outcomes.map(viewOf)), skipped: a.data.skipped } } : a
      }
    } catch {
      r = { ok: false, code: 'internal_error' }
    }
    if (stale()) return
    setStep(null)
    if (r.ok) setShown(r.data)
    else setError(r.code)
  }

  // From a QR code: check once as soon as the page opens (no refetch on focus; "ลองอีกครั้ง" refetches).
  const link = useQuery({
    queryKey: ['verify-link', id],
    queryFn: async () => verifyCertificate(linkQuery!, (await takeCaptchaWhenReady()) ?? ''),
    enabled: linkQuery !== null, retry: false, staleTime: Infinity, gcTime: 0,
  })

  const again = () => {
    if (id !== undefined) return navigate('/verify', { state: { again: true } })
    setShown(null)
    setJob(null)
    setMode('file')
    setCode('')
    setRefocus(true)
    document.documentElement.scrollTop = 0
  }

  const answer = link.data?.ok ? oneResult(link.data.data) : shown
  if (answer) return <Results shown={answer} onAgain={again} />

  if (linkQuery) {
    const linkError = link.isError ? 'network_error' : link.data && !link.data.ok ? link.data.code : null
    return (
      <div className={`${PAGE} flex flex-col gap-6 pt-6 pb-16 md:pt-8`}>
        <h1 className="text-[1.875rem] font-semibold">ตรวจสอบเกียรติบัตร</h1>
        <CaptchaWidget />
        {link.isFetching ? <ResultsLoading /> : (
          <>
            <FormError code={linkError} />
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void link.refetch()}>ลองอีกครั้ง</Button>
              <Button variant="secondary" onClick={again}>ตรวจสอบใบอื่น</Button>
            </div>
          </>
        )}
      </div>
    )
  }

  const pick = (files: File[]) => { if (files.length && !busy) void start({ kind: 'files', files }) }
  const submitCode = (e: FormEvent) => {
    e.preventDefault()
    setJob(null)
    if (!code.trim()) return setError('verify_code_required')
    const query = parseCode(code)
    if (!query) return setError('verify_code_invalid')
    void start({ kind: 'code', query })
  }
  const switchMode = () => {
    setMode(mode === 'file' ? 'code' : 'file')
    setJob(null)
    setError(null)
  }

  return (
    <>
      <section aria-labelledby="verify-title" className="bg-brand">
        <div className={`${PAGE} grid grid-cols-1 items-center gap-8 py-8 md:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12`}>
          <div className="flex flex-col items-start gap-5">
            <h1 id="verify-title" className="text-[1.875rem] font-semibold md:text-[2.75rem]"><span className="block"><KeepWords>เกียรติบัตรใบนี้จริงหรือไม่</KeepWords></span>{' '}<span className="block">รู้ผลได้ที่นี่</span></h1>
            <p className="max-w-[46ch] text-lg"><KeepWords>ระบบเทียบลายนิ้วมือไฟล์กับบันทึกบนบล็อกเชน ไม่ต้องมีบัญชี</KeepWords></p>
            <Button variant="secondary" disabled={busy} onClick={switchMode}>{mode === 'file' ? 'กรอกรหัสแทน' : 'เลือกไฟล์แทน'}</Button>
          </div>
          <div
            onDragOver={(e) => { e.preventDefault(); if (mode === 'file' && !busy) setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); if (mode === 'file') pick(Array.from(e.dataTransfer.files)) }}
            data-dragging={dragging || undefined}
            className="flex min-w-0 flex-col gap-4 rounded-lg border-2 border-dashed border-field bg-paper p-5 transition-colors duration-150 data-[dragging]:bg-surface-sunk md:p-8">
            {mode === 'file' ? (
              <>
                <label htmlFor="verify-file" className={`flex flex-col items-center gap-3 rounded-md text-center has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-focus ${busy ? 'cursor-progress' : 'cursor-pointer'}`}>
                  <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-brand">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V5M7 10l5-5 5 5M5 19h14" /></svg>
                  </span>
                  <span className="max-w-full text-xl font-semibold wrap-anywhere">
                    {busy && job?.kind === 'files' ? job.files.map((f) => f.name).join(', ') : <>เลือกไฟล์ <span className="whitespace-nowrap">หรือลากมาวางที่นี่</span></>}
                  </span>
                  <span className="text-ink-soft">PDF, รูปภาพ หรือ ZIP ไม่เกิน 10 ไฟล์</span>
                  {!busy && <span aria-hidden="true" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary">เลือกไฟล์</span>}
                  <input ref={fileField} id="verify-file" type="file" multiple disabled={busy} aria-label={FILE_LABEL} className="sr-only"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,application/pdf,image/png,image/jpeg,image/webp,application/zip"
                    onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; pick(files) }} />
                </label>
                <p className="text-center text-ink-soft">ไฟล์ไม่ถูกส่งออกจากเครื่องของคุณ</p>
              </>
            ) : (
              <form onSubmit={submitCode} className="flex flex-col gap-4">
                <TextField label="รหัสตรวจสอบเกียรติบัตร" hint="รหัสหรือลิงก์ที่พิมพ์ใต้คิวอาร์โค้ดบนเกียรติบัตร" value={code} disabled={busy}
                  onChange={(e) => { setCode(e.target.value); setError(null) }} />
                <Button type="submit" loading={busy} className="w-full sm:w-auto sm:self-start">ตรวจสอบเกียรติบัตร</Button>
              </form>
            )}
            {/* Only once someone starts: visitors who just open the home page do not load Cloudflare's script. */}
            {(job !== null || mode === 'code') && <CaptchaWidget />}
            {busy && <p role="status" className="flex items-center justify-center gap-2 text-center"><span aria-hidden="true" className="spinner" />{step}</p>}
            <FormError code={error} />
            {error && job && !WRONG_INPUT.test(error) && <Button variant="secondary" onClick={() => void start(job)} className="self-center">ลองอีกครั้ง</Button>}
          </div>
        </div>
      </section>
      {children}
    </>
  )
}
````

`apps/web/src/features/public/StatusLegend.tsx` (new file):

````tsx
import { StatusSeal } from '../../components/StatusSeal'
import { SEAL_STATUS, type SealStatus } from '../../lib/labels'

const ALL: SealStatus[] = ['verified', 'revoked', 'expired', 'unverified']

/** The four answers a check can give (home page and /verify). */
export function StatusLegend() {
  return (
    <section aria-labelledby="legend">
      <h2 id="legend" className="text-2xl font-semibold">ผลการตรวจสอบมี 4 แบบ</h2>
      <ul className="mt-4 grid grid-cols-1 gap-x-10 md:grid-cols-2">
        {ALL.map((st) => (
          <li key={st} className="flex items-center gap-4 border-b border-rule py-4">
            <StatusSeal status={st} size={48} stamp={false} />
            <span className="flex flex-col"><span className="font-semibold">{SEAL_STATUS[st].label}</span><span className="text-ink-soft">{SEAL_STATUS[st].detail}</span></span>
          </li>
        ))}
      </ul>
    </section>
  )
}
````

`apps/web/src/features/public/VerifyPage.tsx` (replace the whole file):

````tsx
import { useParams } from 'react-router-dom'
import { usePageTitle } from '../../lib/usePageTitle'
import { PAGE } from './PublicChrome'
import { PublicShell } from './PublicShell'
import { StatusLegend } from './StatusLegend'
import { VerifyTool } from './VerifyTool'

/** /verify (choose a file or type the code) and /verify/:id (opened from the QR code or a shared link). */
export function VerifyPage() {
  const { id } = useParams()
  usePageTitle('ตรวจสอบเกียรติบัตร')
  return (
    <PublicShell bleed>
      {/* key: going from a link to another link or to /verify starts over. */}
      <VerifyTool key={id ?? ''} id={id}><div className={`${PAGE} py-12`}><StatusLegend /></div></VerifyTool>
    </PublicShell>
  )
}
````

`apps/web/e2e/verify-files.spec.ts` (edit; diff against the current file):

````diff
--- a/apps/web/e2e/verify-files.spec.ts
+++ b/apps/web/e2e/verify-files.spec.ts
@@ -6,11 +6,12 @@ import { join } from 'node:path'
 const FIX = join(import.meta.dirname, 'fixtures', 'verify')
 
+/** Choosing the files starts the check. */
 async function check(page: Page, ...files: string[]) {
   await page.goto('/verify')
   await page.getByLabel(/ไฟล์เกียรติบัตร/).setInputFiles(files.map((f) => join(FIX, f)))
-  await page.getByRole('main').getByRole('button', { name: 'ตรวจสอบเกียรติบัตร', exact: true }).click()
 }
 
-const result = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 }).filter({ hasNotText: 'ผลการตรวจสอบมี 4 แบบ' }).first()
+// The answer replaces the form, so it is the page heading.
+const result = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 }).filter({ hasNotText: 'เกียรติบัตรใบนี้จริงหรือไม่' })
 
 test('the original PDF gets ✅', async ({ page }) => {
@@ -38,10 +39,13 @@ for (const [file, level] of [
 }
 
-test('a ZIP is checked file by file', async ({ page }) => {
+test('a ZIP is checked file by file, the most worrying first', async ({ page }) => {
   await check(page, 'bundle.zip')
-  const headings = page.getByRole('main').getByRole('heading', { level: 2 }).filter({ hasNotText: 'ผลการตรวจสอบมี 4 แบบ' })
-  await expect(headings.nth(0)).toHaveText('ตรวจสอบแล้ว', { timeout: 30_000 })
-  await expect(headings.nth(1)).toHaveText(/^ใกล้เคียงต้นฉบับ \d+%$/)
-  await expect(headings.nth(2)).toHaveText(/ไม่ตรงกับต้นฉบับ$/)
+  await expect(result(page)).toHaveText('ผลการตรวจสอบ 3 ไฟล์', { timeout: 30_000 })
+  const rows = page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('button')
+  await expect(rows.nth(0)).toHaveText(/ไม่ตรงกับต้นฉบับ$/)
+  await expect(rows.nth(0)).toHaveAttribute('aria-expanded', 'true')
+  await expect(rows.nth(1)).toHaveText(/ใกล้เคียงต้นฉบับ \d+%$/)
+  await expect(rows.nth(2)).toHaveText(/ตรวจสอบแล้ว$/)
+  await expect(rows.nth(2)).toHaveAttribute('aria-expanded', 'false')
 })
 
````

`apps/web/e2e/screenshots.spec.ts` (edit; diff against the current file):

````diff
--- a/apps/web/e2e/screenshots.spec.ts
+++ b/apps/web/e2e/screenshots.spec.ts
@@ -60,6 +60,5 @@ async function verifyFile(page: Page, file: string, name: string) {
     await page.goto('/verify')
     await page.getByLabel(/ไฟล์เกียรติบัตร/).setInputFiles(join(FIX, file))
-    await page.getByRole('main').getByRole('button', { name: 'ตรวจสอบเกียรติบัตร', exact: true }).click()
-    await page.getByRole('main').getByRole('heading', { level: 2 }).filter({ hasNotText: 'ผลการตรวจสอบมี 4 แบบ' }).first().waitFor({ timeout: 30_000 })
+    await page.getByRole('main').getByRole('heading', { level: 1 }).filter({ hasNotText: 'เกียรติบัตรใบนี้จริงหรือไม่' }).waitFor({ timeout: 30_000 })
     await shot(page, name, phone)
   }
````

Delete:

```bash
git rm apps/web/src/features/public/VerifyResultCard.tsx apps/web/src/features/public/CertPreview.tsx apps/web/src/features/public/verify/CopyResult.tsx
```

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/public/verify.test.tsx src/features/public/verifyCaptcha.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

```bash
PW_CHANNEL=chrome pnpm -C apps/web exec playwright test verify-files
```

Expected: 12 passed. Stop a running `web-demo` server first; Vite allows one server per project.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/public/verify.test.tsx apps/web/src/features/public/verifyCaptcha.test.tsx apps/web/src/lib/captcha.ts apps/web/src/features/public/Results.tsx apps/web/src/features/public/VerifyTool.tsx apps/web/src/features/public/StatusLegend.tsx apps/web/src/features/public/VerifyPage.tsx apps/web/e2e/verify-files.spec.ts apps/web/e2e/screenshots.spec.ts
git commit -m "feat(web): check a certificate as soon as its file is chosen" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: Sign-in and sign-up pages

The popup over the home page becomes a card on a page. The steps, messages and return address stay as they are. The second sign-in step already has a session, so its header is the logo only.

**Files:**
- Modify: `apps/web/src/features/auth/AuthCard.test.tsx`, `apps/web/src/features/auth/LoginPage.test.tsx`, `apps/web/src/features/auth/LoginOtpPage.test.tsx`, `apps/web/src/features/auth/AuthCard.tsx`, `apps/web/src/features/auth/LoginPage.tsx`, `apps/web/src/features/auth/LoginOtpPage.tsx`, `apps/web/src/features/auth/ForgotPasswordPage.tsx`, `apps/web/src/features/auth/register/RegisterPage.tsx`, `apps/web/src/components/BackButton.tsx`, `apps/web/src/components/wizard/Wizard.tsx`

**Interfaces:**
- Consumes: `PublicShell`, `HeaderKind` (Task 2).
- Produces: `AuthCard({ title, lead?, nav?, aside?, header?, children })`. It no longer imports `HomePage`, which Task 5 needs.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/auth/AuthCard.test.tsx` (replace the whole file):

````tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthCard } from './AuthCard'

function renderCard() {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/" element={<p>หน้าแรก</p>} />
        <Route path="/login" element={<AuthCard title="เข้าสู่ระบบ" lead="บรรทัดรอง"><p>ฟอร์ม</p></AuthCard>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AuthCard', () => {
  it('is a page of its own, not a dialog, and ยกเลิก leads home', async () => {
    renderCard()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
    expect(screen.getByText('บรรทัดรอง')).toBeInTheDocument()
    expect(screen.getByText('ฟอร์ม')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('link', { name: 'ยกเลิก' }))
    expect(await screen.findByText('หน้าแรก')).toBeInTheDocument()
  })
})
````

`apps/web/src/features/auth/LoginPage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/LoginPage.test.tsx
+++ b/apps/web/src/features/auth/LoginPage.test.tsx
@@ -1,6 +1,6 @@
 import { beforeEach, describe, expect, it, vi } from 'vitest'
-import { render, screen } from '@testing-library/react'
+import { render, screen, within } from '@testing-library/react'
 import userEvent from '@testing-library/user-event'
-import { MemoryRouter, Route, Routes } from 'react-router-dom'
+import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
 import { LoginPage } from './LoginPage'
 import { fetchAuthBundle, resendSignupOtp, sendLoginOtp, signInWithPassword, signOut } from './authService'
@@ -18,5 +18,10 @@ vi.mock('./authService', () => ({
 const profile = (over: Partial<Profile> = {}) => ({ id: 'u1', role: 'learner', two_factor_enabled: false, is_active: true, ...over }) as Profile
 
-function renderLogin(variant: 'user' | 'admin' = 'user', entry = '/login?as=student') {
+function StaffLogin() {
+  const { state } = useLocation()
+  return <p>STAFF LOGIN {(state as { from?: string } | null)?.from}</p>
+}
+
+function renderLogin(variant: 'user' | 'admin' = 'user', entry: string | { pathname: string; state: unknown } = '/login?as=student') {
   render(
     <MemoryRouter initialEntries={[entry]}>
@@ -25,5 +30,5 @@ function renderLogin(variant: 'user' | 'admin' = 'user', entry = '/login?as=stud
         <Route path="/login/otp" element={<p>OTP PAGE</p>} />
         <Route path="/" element={<p>ME HOME</p>} />
-        <Route path="/admin/login" element={<p>STAFF LOGIN</p>} />
+        <Route path="/admin/login" element={<StaffLogin />} />
       </Routes>
     </MemoryRouter>,
@@ -105,16 +110,24 @@ describe('LoginPage', () => {
     expect(await screen.findByRole('button', { name: 'ยืนยันอีเมล' })).toBeInTheDocument()
   })
-  it('asks for the role first (book fig 11) and sends staff to their own page', async () => {
+  it('opens the form at once and marks the current role', async () => {
     const user = userEvent.setup()
     renderLogin('user', '/login')
-    expect(screen.queryByLabelText('อีเมล')).toBeNull()
-    await user.click(screen.getByRole('button', { name: /^สถาบัน/ }))
+    expect(screen.getByLabelText('อีเมล')).toBeInTheDocument()
+    expect(screen.getByRole('link', { name: 'ผู้ใช้ทั่วไป' })).toHaveAttribute('aria-current', 'page')
+    await user.type(screen.getByLabelText('อีเมล'), 'a@b.co')
+    await user.click(screen.getByRole('link', { name: 'สถาบัน' }))
     expect(await screen.findByRole('heading', { name: 'เข้าสู่ระบบในฐานะสถาบัน' })).toBeInTheDocument()
+    expect(screen.getByRole('link', { name: 'สถาบัน' })).toHaveAttribute('aria-current', 'page')
+    expect(screen.getByLabelText('อีเมล')).toHaveValue('')
   })
-  it('opens the staff page from the picker', async () => {
+  it('keeps the page to return to when the role changes', async () => {
     const user = userEvent.setup()
-    renderLogin('user', '/login')
-    await user.click(screen.getByRole('button', { name: /เจ้าหน้าที่/ }))
-    expect(await screen.findByText('STAFF LOGIN')).toBeInTheDocument()
+    renderLogin('user', { pathname: '/login', state: { from: '/me/settings' } })
+    await user.click(screen.getByRole('link', { name: 'เจ้าหน้าที่' }))
+    expect(await screen.findByText('STAFF LOGIN /me/settings')).toBeInTheDocument()
+  })
+  it('the staff form has no sign-up link', () => {
+    renderLogin('admin')
+    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'ลงทะเบียน' })).not.toBeInTheDocument()
   })
   it('institution login refuses accounts outside any institution', async () => {
````

`apps/web/src/features/auth/LoginOtpPage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/LoginOtpPage.test.tsx
+++ b/apps/web/src/features/auth/LoginOtpPage.test.tsx
@@ -1,4 +1,4 @@
 import { describe, expect, it, vi } from 'vitest'
-import { render, screen } from '@testing-library/react'
+import { render, screen, within } from '@testing-library/react'
 import userEvent from '@testing-library/user-event'
 import { MemoryRouter, Route, Routes } from 'react-router-dom'
@@ -34,4 +34,12 @@ function renderOtp(state: { from?: string; sent?: boolean }) {
 
 describe('LoginOtpPage', () => {
+  it('does not look signed in before the second step: the header is the logo only', () => {
+    renderOtp({ sent: true })
+    expect(within(screen.getByRole('banner')).getAllByRole('link')).toHaveLength(1)
+    expect(screen.queryByRole('button', { name: /^บัญชีของฉัน/ })).not.toBeInTheDocument()
+    expect(screen.queryByRole('navigation', { name: 'เมนูสาธารณะ' })).not.toBeInTheDocument()
+    expect(screen.getByRole('button', { name: 'ใช้บัญชีอื่น' })).toBeInTheDocument()
+  })
+
   it('verifies the code and returns to where the user was going', async () => {
     vi.mocked(verifyLoginOtp).mockResolvedValue({ ok: true, data: { userId: 'u1' } })
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/auth/AuthCard.test.tsx src/features/auth/LoginPage.test.tsx src/features/auth/LoginOtpPage.test.tsx
```

Expected: 5 of 18 tests fail (a dialog is still there, no role links, the account menu shows on the code page).

- [ ] **Step 3: Write the code**

`apps/web/src/features/auth/AuthCard.tsx` (replace the whole file):

````tsx
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { KeepWords } from '../../components/ui/KeepWords'
import { usePageTitle } from '../../lib/usePageTitle'
import type { HeaderKind } from '../public/PublicChrome'
import { PublicShell } from '../public/PublicShell'

/** The one card of every sign-in and sign-up page. `nav` sits above the title (role links), `aside` under it. */
export function AuthCard({ title, lead, nav, aside, header = 'guest', children }: { title: string; lead?: string; nav?: ReactNode; aside?: ReactNode; header?: HeaderKind; children: ReactNode }) {
  usePageTitle(title)
  return (
    <PublicShell bleed header={header}>
      <div className="grid flex-1 place-items-center bg-brand px-4 py-8 md:py-14">
        <div className="flex w-full max-w-md flex-col gap-5 rounded-lg bg-paper p-6 shadow-card sm:p-8">
          {nav}
          <div className="flex flex-col gap-2">
            <h1 className="text-[1.875rem] font-semibold"><KeepWords>{title}</KeepWords></h1>
            {lead && <p className="text-ink-soft"><KeepWords>{lead}</KeepWords></p>}
            {aside}
          </div>
          <div className="flex flex-col gap-4">
            {children}
            <CaptchaWidget />
            <Link to="/" replace className="inline-flex min-h-11 items-center self-center px-4 font-medium underline">ยกเลิก</Link>
          </div>
        </div>
      </div>
    </PublicShell>
  )
}
````

`apps/web/src/features/auth/LoginPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/LoginPage.tsx
+++ b/apps/web/src/features/auth/LoginPage.tsx
@@ -14,11 +14,4 @@ type Variant = 'user' | 'admin'
 type As = 'student' | 'institution'
 
-/** Book fig 11: pick the role first; staff go to their own page (accounts made by the developers, no sign-up). */
-const ROLE_CHOICES = [
-  { id: 'student', title: 'ผู้ใช้ทั่วไป/นักเรียน', desc: 'จัดการแฟ้มสะสมผลงานและเกียรติบัตรของคุณ ครูและอาจารย์ใช้บัญชีนี้แล้วขอเข้าร่วมสถาบัน' },
-  { id: 'institution', title: 'สถาบัน', desc: 'อัปโหลด ตรวจสอบ และเพิกถอนเกียรติบัตรของสถาบัน' },
-  { id: 'staff', title: 'เจ้าหน้าที่', desc: 'ดูแลระบบ ยืนยันสถานะสถาบันและสมาชิก' },
-] as const
-
 const TITLE: Record<As | 'admin', string> = {
   student: 'เข้าสู่ระบบ',
@@ -27,28 +20,24 @@ const TITLE: Record<As | 'admin', string> = {
 }
 
-function RolePicker() {
-  const navigate = useNavigate()
-  const location = useLocation()
-  const go = (id: (typeof ROLE_CHOICES)[number]['id']) =>
-    navigate(id === 'staff' ? '/admin/login' : `/login?as=${id}`, { state: location.state })
+const ROLES: { id: As | 'admin'; label: string; to: string }[] = [
+  { id: 'student', label: 'ผู้ใช้ทั่วไป', to: '/login' },
+  { id: 'institution', label: 'สถาบัน', to: '/login?as=institution' },
+  { id: 'admin', label: 'เจ้าหน้าที่', to: '/admin/login' },
+]
+
+/** Who is signing in. Plain links, so each form keeps its own address; `from` travels along. */
+function RoleNav({ current }: { current: As | 'admin' }) {
+  const { state } = useLocation()
   return (
-    <AuthCard title="เข้าสู่ระบบ" lead="เลือกบทบาทของคุณ">
-      <ul className="grid gap-2.5">
-        {ROLE_CHOICES.map((c) => (
-          <li key={c.id}>
-            {/* Explicit name + description: some accessibility tools computed an empty name from the nested spans (review #16). */}
-            <button type="button" onClick={() => go(c.id)} aria-label={c.title} aria-describedby={`role-${c.id}`}
-              className="group flex w-full items-center gap-3 rounded-[1.75rem] border border-field bg-paper px-6 py-3 text-left transition-colors duration-150 hover:bg-brand">
-              <span className="flex min-w-0 flex-1 flex-col">
-                <span className="font-medium">{c.title}</span>
-                <span id={`role-${c.id}`} className="leading-relaxed text-ink-soft group-hover:text-ink">{c.desc}</span>
-              </span>
-              <span aria-hidden="true" className="font-display text-xl transition-transform duration-200 ease-out group-hover:translate-x-1">→</span>
-            </button>
+    <nav aria-label="บทบาท">
+      <ul className="flex gap-1 rounded-full bg-surface p-1">
+        {ROLES.map((r) => (
+          <li key={r.id} className="flex-auto">
+            <Link to={r.to} state={state} replace aria-current={r.id === current ? 'page' : undefined}
+              className="flex min-h-11 items-center justify-center rounded-full px-2 whitespace-nowrap transition-colors duration-150 hover:underline aria-[current=page]:bg-brand aria-[current=page]:font-semibold">{r.label}</Link>
           </li>
         ))}
       </ul>
-      <p className="text-center">ยังไม่มีบัญชี <Link to="/register" className="font-medium underline">ลงทะเบียน</Link></p>
-    </AuthCard>
+    </nav>
   )
 }
@@ -56,8 +45,7 @@ function RolePicker() {
 export function LoginPage({ variant = 'user' }: { variant?: Variant }) {
   const [params] = useSearchParams()
-  const as = params.get('as')
-  // Demo mode has its own sample-account picker (every role), so the role step is skipped there.
-  if (variant === 'user' && !DEMO && as !== 'student' && as !== 'institution') return <RolePicker />
-  return <LoginForm variant={variant} as={as === 'institution' ? 'institution' : 'student'} />
+  const as = params.get('as') === 'institution' ? 'institution' : 'student'
+  // key: switching role starts a clean form, so one role's error or password never shows under another.
+  return <LoginForm key={`${variant}-${as}`} variant={variant} as={as} />
 }
 
@@ -149,4 +137,5 @@ function LoginForm({ variant, as }: { variant: Variant; as: As }) {
     <AuthCard
       title={title}
+      nav={<RoleNav current={variant === 'admin' ? 'admin' : as} />}
       lead={variant === 'admin' ? 'บัญชีเจ้าหน้าที่สร้างโดยผู้พัฒนาระบบ' : institution ? 'สำหรับผู้ดูแลและผู้ออกเกียรติบัตรของสถาบัน' : 'จัดการแฟ้มสะสมผลงานและเกียรติบัตรของคุณ'}
     >
@@ -163,5 +152,4 @@ function LoginForm({ variant, as }: { variant: Variant; as: As }) {
         </p>
       )}
-      <p className="text-center"><Link to="/login" className="font-medium underline">เลือกบทบาทอื่น</Link></p>
     </AuthCard>
   )
````

`apps/web/src/features/auth/LoginOtpPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/LoginOtpPage.tsx
+++ b/apps/web/src/features/auth/LoginOtpPage.tsx
@@ -36,5 +36,5 @@ export function LoginOtpPage() {
 
   return (
-    <AuthCard title="การยืนยัน 2 ขั้นตอน">
+    <AuthCard title="การยืนยัน 2 ขั้นตอน" header="bare">
       {sent ? (
         <OtpForm
````

`apps/web/src/features/auth/ForgotPasswordPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/ForgotPasswordPage.tsx
+++ b/apps/web/src/features/auth/ForgotPasswordPage.tsx
@@ -15,5 +15,5 @@ type Step = 'email' | 'code' | 'password'
 const STRENGTH_LABEL = ['ยังไม่ผ่านเกณฑ์', 'พอใช้', 'ดี', 'แข็งแรง'] as const
 
-/** /login/forgot (D-038): email → 6-digit recovery code → new password. Same popup as sign-in. */
+/** /login/forgot (D-038): email → 6-digit recovery code → new password. Same card as sign-in. */
 export function ForgotPasswordPage() {
   const navigate = useNavigate()
````

`apps/web/src/features/auth/register/RegisterPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/register/RegisterPage.tsx
+++ b/apps/web/src/features/auth/register/RegisterPage.tsx
@@ -5,5 +5,5 @@ import { registerSteps } from './registerSteps'
 import { emptyRegister, type RegisterKind } from './validation'
 
-/** Sign-up popup: /register (student, book fig 7) or /register?as=institution (fig 9). The draft survives closing the popup. */
+/** Sign-up: /register (student, book fig 7) or /register?as=institution (fig 9). The draft survives leaving the page. */
 export function RegisterPage() {
   const [params] = useSearchParams()
````

`apps/web/src/components/BackButton.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/BackButton.tsx
+++ b/apps/web/src/components/BackButton.tsx
@@ -10,5 +10,5 @@ export function BackButton({ fallback = '/' }: { fallback?: string }) {
   const navigate = useNavigate()
   const { pathname } = useLocation()
-  // Home has nothing behind it; sign-in routes are a popup over home and close with their own button.
+  // Home has nothing behind it; sign-in pages have ยกเลิก.
   if (pathname === '/' || pathname.startsWith('/login') || pathname === '/admin/login' || pathname === '/register') return null
 
````

`apps/web/src/components/wizard/Wizard.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/wizard/Wizard.tsx
+++ b/apps/web/src/components/wizard/Wizard.tsx
@@ -30,5 +30,5 @@ export type WizardStep<T> = {
 type Draft<T> = { index: number; data: Partial<T> }
 
-/** `bare`: no card chrome, for a wizard that already sits inside a popup or card (no nested cards). */
+/** `bare`: no card chrome, for a wizard that already sits inside a card (no nested cards). */
 type Props<T> = { steps: WizardStep<T>[]; initial: T; storageKey?: string; draftOmit?: (keyof T)[]; bare?: boolean }
 
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/auth/AuthCard.test.tsx src/features/auth/LoginPage.test.tsx src/features/auth/LoginOtpPage.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/auth/AuthCard.test.tsx apps/web/src/features/auth/LoginPage.test.tsx apps/web/src/features/auth/LoginOtpPage.test.tsx apps/web/src/features/auth/AuthCard.tsx apps/web/src/features/auth/LoginPage.tsx apps/web/src/features/auth/LoginOtpPage.tsx apps/web/src/features/auth/ForgotPasswordPage.tsx apps/web/src/features/auth/register/RegisterPage.tsx apps/web/src/components/BackButton.tsx apps/web/src/components/wizard/Wizard.tsx
git commit -m "feat(web): sign in on a page of its own with role links" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 5: Home, search, portfolio and institution pages

The home page is the checking tool plus four short sections. Everything that only served the old home page goes: the sample card, the carousel, the logo row, tilt, scroll reveal, the counting number and their CSS. Before deleting, run `grep -rnE "Carousel|AvatarRail|VerifyDemo|useReveal|lib/tilt|CountUp|hasFinePointer" apps/web/src` and stop if anything outside the files of this task still imports them.

**Files:**
- Modify: `apps/web/src/features/public/public.test.tsx`, `apps/web/src/features/public/portfolio.test.tsx`, `apps/web/src/features/public/directory.tsx`, `apps/web/src/features/public/HomePage.tsx`, `apps/web/src/features/public/SearchPage.tsx`, `apps/web/src/features/public/PublicInstitutionPage.tsx`, `apps/web/src/features/public/PublicPortfolioPage.tsx`, `apps/web/src/lib/motion.ts`, `apps/web/src/index.css`
- Delete: `apps/web/src/features/public/VerifyDemo.tsx`, `apps/web/src/features/public/VerifyDemo.test.tsx`, `apps/web/src/components/ui/Carousel.tsx`, `apps/web/src/components/ui/Carousel.test.tsx`, `apps/web/src/components/ui/AvatarRail.tsx`, `apps/web/src/components/ui/AvatarRail.test.tsx`, `apps/web/src/components/ui/CountUp.tsx`, `apps/web/src/components/ui/CountUp.test.tsx`, `apps/web/src/lib/tilt.ts`, `apps/web/src/lib/tilt.test.tsx`, `apps/web/src/lib/useReveal.ts`, `apps/web/src/lib/useReveal.test.tsx`

**Interfaces:**
- Consumes: `VerifyTool`, `StatusLegend` (Task 3), `PublicShell`, `PAGE`, `H1` (Task 2), `coverOf` (Task 1).
- Produces: `CardGrid`, `InstitutionCard`, `PersonCard`, `SearchBox`, `LoadError` from `directory.tsx`; `HomePage()` without props.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/public/public.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/public.test.tsx
+++ b/apps/web/src/features/public/public.test.tsx
@@ -4,5 +4,6 @@ import userEvent from '@testing-library/user-event'
 import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
 import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
-import { getPublicInstitution, listInstitutions, searchPeople, type PublicInstitution } from '../../services/public'
+import { getPublicInstitution, listInstitutions, searchPeople, type PublicInstitution, type PublicPerson } from '../../services/public'
+import { AuthContext, type AuthState } from '../auth/useAuth'
 import { HomePage } from './HomePage'
 import { SearchPage } from './SearchPage'
@@ -16,7 +17,13 @@ vi.mock('../../services/public', async (orig) => ({
 }))
 
+vi.mock('../notifications/NotificationBell', () => ({ NotificationBell: () => null }))
+
 const inst = (over: Partial<PublicInstitution> = {}): PublicInstitution =>
   ({ id: 'i1', name: 'วิทยาลัยทดสอบ', address: 'กรุงเทพฯ', contact_email: null, website: null, logo_url: null, approved_at: '2026-10-01T00:00:00Z', ...over })
 
+const person = (over: Partial<PublicPerson> = {}): PublicPerson =>
+  ({ slug: 'abc123xyz0', first_name: 'เกียรติ', last_name: 'ดีงาม', education_level: 'higher', university: 'วิทยาลัยทดสอบ', position: null, cert_count: 2, ...over })
+const member = (over: Record<string, unknown>) => ({ profile: { id: 'u1', role: 'learner', first_name: 'เกียรติ', last_name: 'ดีงาม', ...over }, memberships: [] }) as unknown as AuthState
+
 function Where() {
   const l = useLocation()
@@ -29,8 +36,8 @@ function BackForTest() {
 }
 
-function renderAt(path: string) {
+function renderAt(path: string, auth: AuthState | null = null) {
   render(
     <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
-      <MemoryRouter initialEntries={[path]}>
+      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[path]}>
         <Routes>
           <Route path="/" element={<HomePage />} />
@@ -38,5 +45,5 @@ function renderAt(path: string) {
           <Route path="/org/:id" element={<PublicInstitutionPage />} />
         </Routes>
-      </MemoryRouter>
+      </MemoryRouter></AuthContext.Provider>
     </QueryClientProvider>,
   )
@@ -47,25 +54,39 @@ beforeEach(() => {
   vi.mocked(listInstitutions).mockResolvedValue([inst()])
   vi.mocked(searchPeople).mockResolvedValue([
-    { slug: 'abc123xyz0', first_name: 'เกียรติ', last_name: 'ดีงาม', education_level: 'higher', university: 'วิทยาลัยทดสอบ', position: null, cert_count: 2 },
+    person(),
   ])
 })
 
 describe('home page (no account)', () => {
-  it('shows portfolios in a carousel and institutions as round links', async () => {
+  it('has the checking tool, portfolios and institutions, and "ดูทั้งหมด" only when there is more', async () => {
     renderAt('/')
-    expect(await screen.findByRole('region', { name: 'แฟ้มสะสมผลงานแนะนำ' })).toBeInTheDocument()
+    expect(screen.getByLabelText(/^ไฟล์เกียรติบัตร/)).toBeInTheDocument()
     expect(await screen.findByRole('link', { name: /เกียรติ ดีงาม/ })).toHaveAttribute('href', '/p/abc123xyz0')
-    expect(screen.getByText('เกียรติบัตรที่ตรวจสอบได้ 2 ใบ')).toBeInTheDocument()
-    expect(await screen.findByRole('link', { name: 'วิทยาลัยทดสอบ' })).toHaveAttribute('href', '/org/i1')
-    expect(screen.getByRole('list', { name: 'สถาบันที่เข้าร่วม' })).toBeInTheDocument()
-    expect(screen.getByRole('link', { name: 'ดูทั้งหมด' })).toHaveAttribute('href', '/search?tab=institutions')
+    expect(screen.getByText('เกียรติบัตร 2 ใบ')).toBeInTheDocument()
+    expect(await screen.findByRole('link', { name: /^วิทยาลัยทดสอบ/ })).toHaveAttribute('href', '/org/i1')
+    expect(screen.queryByRole('link', { name: /ดูทั้งหมด/ })).not.toBeInTheDocument()
+  })
+
+  it('shows at most 8 people and 6 institutions and links to the rest', async () => {
+    vi.mocked(listInstitutions).mockResolvedValue(Array.from({ length: 7 }, (_, i) => inst({ id: `i${i}`, name: `สถาบัน ${i}` })))
+    vi.mocked(searchPeople).mockResolvedValue(Array.from({ length: 9 }, (_, i) => person({ slug: `slug${i}` })))
+    renderAt('/')
+    expect(await screen.findByRole('link', { name: 'ดูทั้งหมด: แฟ้มสะสมผลงานแนะนำ' })).toHaveAttribute('href', '/search?tab=people')
+    expect(await screen.findByRole('link', { name: 'ดูทั้งหมด: สถาบันที่เข้าร่วม' })).toHaveAttribute('href', '/search?tab=institutions')
+    expect(document.querySelectorAll('a[href^="/p/"]')).toHaveLength(8)
+    expect(document.querySelectorAll('a[href^="/org/"]')).toHaveLength(6)
+  })
+
+  it('a member never sees their own portfolio, and gets the hint when nothing else is public', async () => {
+    renderAt('/', member({ share_slug: 'abc123xyz0' }))
+    expect(await screen.findByText(/ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน/)).toBeInTheDocument()
+    expect(document.querySelector('a[href="/p/abc123xyz0"]')).toBeNull()
   })
 
-  it('search goes to /search with the query', async () => {
+  it('a failed list leaves the checking tool usable', async () => {
+    vi.mocked(listInstitutions).mockRejectedValue(new Error('boom'))
     renderAt('/')
-    await userEvent.type(screen.getByLabelText('ค้นหาแฟ้มสะสมผลงานหรือสถาบัน'), 'ดีงาม{Enter}')
-    expect(await screen.findByTestId('where')).toHaveTextContent('/search?q=%E0%B8%94%E0%B8%B5%E0%B8%87%E0%B8%B2%E0%B8%A1')
-    expect(searchPeople).toHaveBeenLastCalledWith('ดีงาม')
-    expect(listInstitutions).toHaveBeenLastCalledWith('ดีงาม')
+    expect(await screen.findByRole('alert')).toHaveTextContent('โหลดข้อมูลไม่สำเร็จ')
+    expect(screen.getByLabelText(/^ไฟล์เกียรติบัตร/)).toBeEnabled()
   })
 
@@ -83,4 +104,5 @@ describe('home page (no account)', () => {
     renderAt('/')
     expect(await screen.findByText('ยังไม่มีสถาบันที่เข้าร่วม')).toBeInTheDocument()
+    expect(screen.queryByRole('heading', { name: 'แฟ้มสะสมผลงานแนะนำ' })).not.toBeInTheDocument()
   })
 })
````

`apps/web/src/features/public/portfolio.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/portfolio.test.tsx
+++ b/apps/web/src/features/public/portfolio.test.tsx
@@ -41,5 +41,4 @@ describe('/p/:slug', () => {
     expect(about.getByText('วิทยาลัยตัวอย่าง')).toBeInTheDocument()
     expect(about.getByText('อุดมศึกษา')).toBeInTheDocument()
-    expect(screen.queryByRole('region', { name: 'รายการเกียรติบัตร' })).not.toBeInTheDocument()
     // D-068: certificates, works and about sit in side tabs; certificates open first.
     expect(within(screen.getByRole('tabpanel', { name: /เกียรติบัตร/ })).getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c1')
@@ -62,10 +61,10 @@ describe('/p/:slug', () => {
   })
 
-  it('three or more certificates scroll in a carousel', async () => {
+  it('lists every certificate at once', async () => {
     const certs = ['c1', 'c2', 'c3'].map((id) => ({ ...sample.certificates[0]!, id, activity_name: `กิจกรรม ${id}` }))
     vi.mocked(loadPublicPortfolio).mockResolvedValue({ ok: true, data: { ...sample, certificates: certs } })
     wrap(<PublicPortfolioPage />, '/p/abc123xyz0')
-    const carousel = await screen.findByRole('region', { name: 'รายการเกียรติบัตร' })
-    expect(within(carousel).getAllByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveLength(3)
+    const panel = await screen.findByRole('tabpanel', { name: /เกียรติบัตร/ })
+    expect(within(panel).getAllByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveLength(3)
   })
 
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/public/public.test.tsx src/features/public/portfolio.test.tsx
```

Expected: 3 of 23 tests fail (no file field on the home page, no "ดูทั้งหมด: …" links).

- [ ] **Step 3: Write the code**

`apps/web/src/features/public/directory.tsx` (replace the whole file):

````tsx
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { NavIcon } from '../../app/navIcons'
import { DocMarkBadge } from '../../components/CertThumb'
import { initialOf } from '../../components/ProfileCover'
import { Img } from '../../components/ui/Img'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { coverOf } from '../../lib/cover'
import { EDUCATION_LEVEL_LABEL } from '../../lib/labels'
import { fullName, type PublicInstitution, type PublicPerson } from '../../services/public'

export function SearchBox({ defaultValue = '', autoFocus = false }: { defaultValue?: string; autoFocus?: boolean }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const field = useRef<HTMLInputElement>(null)
  // Focus on arrival when the page asks for it (programmatic instead of the autoFocus attribute — Sonar S9379).
  useEffect(() => { if (autoFocus) field.current?.focus() }, [autoFocus])
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
    // Keep the chosen tab (on the home page there is none).
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    const tab = params.get('tab')
    if (tab) next.set('tab', tab)
    const query = next.toString()
    navigate(query ? `/search?${query}` : '/search')
  }
  return (
    <form role="search" onSubmit={submit} className="flex w-full max-w-xl flex-col gap-2">
      <label htmlFor="q" className="font-medium">ค้นหาแฟ้มสะสมผลงานหรือสถาบัน</label>
      <div className="flex gap-2">
        <input
          ref={field} id="q" name="q" type="search" defaultValue={defaultValue} placeholder="ชื่อ-นามสกุล หรือชื่อสถาบัน"
          className="min-h-12 min-w-0 flex-1 rounded-md border border-field bg-paper px-4 text-base"
        />
        <button type="submit" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover active:translate-y-px">
          ค้นหา
        </button>
      </div>
    </form>
  )
}

const CARD = 'flex h-full flex-col overflow-hidden rounded-lg bg-paper shadow-card transition-transform duration-150 ease-out hover:-translate-y-0.5'
const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4 2xl:grid-cols-5'

export function LoadError() {
  return <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
}

export function CardGrid({ loading, error, empty, count, skeletons = 4, children }: { loading: boolean; error: boolean; empty: ReactNode; count: number; skeletons?: number; children: ReactNode }) {
  if (loading) return <SkeletonCards gridClass={GRID} aspect="aspect-square" count={skeletons} />
  if (error) return <LoadError />
  if (count === 0) return <div className="text-ink-soft">{empty}</div>
  return <ul className={GRID}>{children}</ul>
}

/** The logo on a neutral surface: a rotating colour read as a status (review #12). */
export function InstitutionCard({ inst }: { inst: PublicInstitution }) {
  return (
    <li>
      <Link to={`/org/${inst.id}`} className={CARD}>
        <span className="grid aspect-square place-items-center overflow-hidden border-b border-rule bg-surface">
          {inst.logo_url
            ? <Img src={inst.logo_url} alt="" width={240} height={240} className="size-full object-contain p-6" />
            : <NavIcon zone="me" path="institutions" className="size-12" />}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="font-medium wrap-anywhere">{inst.name}</span>
          {inst.address && <span className="line-clamp-1 text-ink-soft">{inst.address}</span>}
        </span>
      </Link>
    </li>
  )
}

/** The photo, or the first letter on the portfolio's own colour, which follows its slug and not its place in the list. */
export function PersonCard({ person }: { person: PublicPerson }) {
  const name = fullName(person)
  const where = person.position ?? [person.education_level && EDUCATION_LEVEL_LABEL[person.education_level], person.university].filter(Boolean).join(' · ')
  const cover = coverOf(person.slug)
  return (
    <li>
      <Link to={`/p/${person.slug}`} className={CARD}>
        <span className="relative block aspect-square overflow-hidden border-b border-rule">
          {person.avatar_url
            ? <Img src={person.avatar_url} alt="" width={400} height={400} className="size-full object-cover" />
            : <span aria-hidden="true" data-cover={cover} className="grid size-full place-items-center font-display text-[5.5rem] leading-none" style={{ background: `var(--album-${cover})`, color: `var(--album-${cover}-ink)` }}>{initialOf(name)}</span>}
          {person.verified && (
            <span className="absolute top-3 right-3" title={person.verified_by_label ? `ผ่านการยืนยันโดย ${person.verified_by_label}` : 'ผ่านการยืนยัน'}><DocMarkBadge mark="ok" /></span>
          )}
        </span>
        <span className="flex flex-1 flex-col gap-1 p-4">
          <span className="font-medium wrap-anywhere">{name}</span>
          {where && <span className="line-clamp-2 text-ink-soft">{where}</span>}
          {person.cert_count > 0 && <span className="mt-auto pt-1">เกียรติบัตร {person.cert_count} ใบ</span>}
        </span>
      </Link>
    </li>
  )
}
````

`apps/web/src/features/public/HomePage.tsx` (replace the whole file):

````tsx
import { useQuery } from '@tanstack/react-query'
import { useContext, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { KeepWords } from '../../components/ui/KeepWords'
import { listInstitutions, searchPeople } from '../../services/public'
import { TimeoutNotice } from '../auth/idle'
import { AuthContext } from '../auth/useAuth'
import { CardGrid, InstitutionCard, PersonCard } from './directory'
import { PAGE } from './PublicChrome'
import { PublicShell } from './PublicShell'
import { StatusLegend } from './StatusLegend'
import { VerifyTool } from './VerifyTool'

const STEPS = [
  { title: 'สถาบันออกเกียรติบัตร', body: 'ลายนิ้วมือไฟล์ของเกียรติบัตรแต่ละใบถูกบันทึกไว้บนบล็อกเชน ซึ่งแก้ย้อนหลังไม่ได้' },
  { title: 'ผู้รับเก็บไว้ในแฟ้มสะสมผลงาน', body: 'เกียรติบัตรอยู่รวมกับผลงานที่อัปโหลดเอง พร้อมแชร์ลิงก์ให้ผู้อื่นดู' },
  { title: 'ใครก็ตรวจสอบได้', body: 'อัปโหลดไฟล์เกียรติบัตร รูปถ่าย หรือเปิดลิงก์ตรวจสอบ แล้วเห็นผลทันทีโดยไม่ต้องมีบัญชี' },
]
const PEOPLE = 8
const ORGS = 6

function Section({ id, title, more, children }: { id: string; title: string; more?: string | false; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6">
        <h2 id={id} className="text-2xl font-semibold"><KeepWords>{title}</KeepWords></h2>
        {more && <Link to={more} aria-label={`ดูทั้งหมด: ${title}`} className="inline-flex min-h-11 items-center font-medium underline">ดูทั้งหมด</Link>}
      </div>
      {children}
    </section>
  )
}

/** Public home (D-031): check a certificate first, then browse portfolios and institutions, all without an account. */
export function HomePage() {
  const institutions = useQuery({ queryKey: ['public', 'institutions', ''], queryFn: () => listInstitutions() })
  const people = useQuery({ queryKey: ['public', 'people', ''], queryFn: () => searchPeople() })
  // Signed in: do not recommend the visitor's own portfolio back to them.
  const me = useContext(AuthContext)?.profile
  const ppl = (people.data ?? []).filter((p) => p.slug !== me?.share_slug)
  const inst = institutions.data ?? []

  return (
    <PublicShell bleed>
      <TimeoutNotice />
      <VerifyTool>
        <div className={`${PAGE} flex flex-col gap-14 py-12`}>
          <StatusLegend />
          <Section id="how" title="ทำงานอย่างไร">
            <ol className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4 md:flex-col md:gap-2">
                  <span aria-hidden="true" className="font-serif text-5xl leading-none text-seal italic">{i + 1}</span>
                  <div>
                    <h3 className="text-xl font-semibold"><KeepWords>{s.title}</KeepWords></h3>
                    <p className="text-ink-soft"><KeepWords>{s.body}</KeepWords></p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
          {/* No public portfolio yet: a visitor sees nothing instead of an empty shelf (review #4); a member keeps the hint. */}
          {(me || people.isPending || people.isError || ppl.length > 0) && (
            <Section id="people" title="แฟ้มสะสมผลงานแนะนำ" more={ppl.length > PEOPLE && '/search?tab=people'}>
              <CardGrid loading={people.isPending} error={people.isError} count={ppl.length}
                empty={<p>ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน ตั้งแฟ้มของคุณเป็น "เปิดให้ทุกคน" ได้ที่ <Link to="/me/profile" className="inline-flex min-h-11 items-center underline">ข้อมูลส่วนตัว</Link></p>}>
                {ppl.slice(0, PEOPLE).map((p) => <PersonCard key={p.slug} person={p} />)}
              </CardGrid>
            </Section>
          )}
          <Section id="orgs" title="สถาบันที่เข้าร่วม" more={inst.length > ORGS && '/search?tab=institutions'}>
            <CardGrid loading={institutions.isPending} error={institutions.isError} count={inst.length} empty={<p>ยังไม่มีสถาบันที่เข้าร่วม</p>}>
              {inst.slice(0, ORGS).map((i) => <InstitutionCard key={i.id} inst={i} />)}
            </CardGrid>
          </Section>
        </div>
      </VerifyTool>
    </PublicShell>
  )
}
````

`apps/web/src/features/public/SearchPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/SearchPage.tsx
+++ b/apps/web/src/features/public/SearchPage.tsx
@@ -4,5 +4,7 @@ import { useSearchParams } from 'react-router-dom'
 import { listInstitutions, searchPeople } from '../../services/public'
 import { PillTabs } from '../../components/ui/PillTabs'
-import { CardGrid, InstitutionCard, PersonCard, PublicHeader, SearchBox } from './directory'
+import { CardGrid, InstitutionCard, PersonCard, SearchBox } from './directory'
+import { H1 } from './PublicChrome'
+import { PublicShell } from './PublicShell'
 
 type Tab = 'people' | 'institutions'
@@ -30,8 +32,7 @@ export function SearchPage() {
 
   return (
-    <main id="main" className="animate-enter mx-auto flex max-w-[1920px] flex-col gap-8 px-4 pb-24 md:px-10 xl:px-16">
-      <PublicHeader />
+    <PublicShell>
       <div className="flex flex-col gap-3">
-        <h1 className="font-display text-3xl md:text-4xl">{q ? `ผลการค้นหา “${q}”` : 'แฟ้มสะสมผลงานและสถาบันที่เข้าร่วม'}</h1>
+        <h1 className={H1}>{q ? `ผลการค้นหา “${q}”` : 'แฟ้มสะสมผลงานและสถาบันที่เข้าร่วม'}</h1>
         {/* key: a new search from the header box resets the field to the new query */}
         <SearchBox key={q} defaultValue={q} />
@@ -52,5 +53,5 @@ export function SearchPage() {
         ) : tab === 'people' ? (
           <CardGrid loading={false} error={people.isError} count={people.data?.length ?? 0} empty={<p>{noPeople}</p>}>
-            {people.data?.map((p, n) => <PersonCard key={p.slug} person={p} index={n} />)}
+            {people.data?.map((p) => <PersonCard key={p.slug} person={p} />)}
           </CardGrid>
         ) : (
@@ -60,5 +61,5 @@ export function SearchPage() {
         )}
       </section>
-    </main>
+    </PublicShell>
   )
 }
````

`apps/web/src/features/public/PublicInstitutionPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/PublicInstitutionPage.tsx
+++ b/apps/web/src/features/public/PublicInstitutionPage.tsx
@@ -9,6 +9,6 @@ import { getPublicInstitution } from '../../services/public'
 import { thaiDate } from '../../lib/format'
 import { ProfileCover } from '../../components/ProfileCover'
-import { SectionLabel } from '../../components/ui/SectionLabel'
-import { PublicFooter, PublicHeader } from './directory'
+import { LoadError } from './directory'
+import { H1 } from './PublicChrome'
 
 /** Public page of an approved institution (/org/:id; /institution/:instId is the members' zone, D-031). */
@@ -21,5 +21,5 @@ export function PublicInstitutionPage() {
     return (
       <PublicShell>
-        <h1 className="font-display text-3xl">ไม่พบสถาบัน</h1>
+        <h1 className={H1}>ไม่พบสถาบัน</h1>
         <FormError code="institution_not_found" />
         <Link to="/search" className="inline-flex min-h-11 items-center self-start underline">ดูรายชื่อสถาบันที่เข้าร่วม</Link>
@@ -30,10 +30,9 @@ export function PublicInstitutionPage() {
 
   return (
-    <main id="main" className="mx-auto flex max-w-[1920px] flex-col gap-10 px-4 pb-24 md:px-10 xl:px-16">
-      <PublicHeader />
+    <PublicShell>
       {q.isPending && <SkeletonProfile logo />}
-      {q.isError && <p role="alert" className="text-ink-soft">โหลดข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>}
+      {q.isError && <LoadError />}
       {inst && (
-        <section className="animate-enter flex flex-col gap-6">
+        <section className="flex flex-col gap-6">
           <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-[14rem_1fr] md:gap-10">
             <div className="aspect-square w-40 overflow-hidden rounded-lg shadow-card md:w-56">
@@ -41,5 +40,5 @@ export function PublicInstitutionPage() {
             </div>
             <div className="flex flex-col gap-3">
-              <SectionLabel as="h1" className="text-[2.25rem] md:text-[3rem]">{inst.name}</SectionLabel>
+              <h1 className={`${H1} wrap-anywhere`}>{inst.name}</h1>
               <p className="text-lg text-ink-soft">สถาบันที่เข้าร่วม · {INST_STATUS_LABEL.approved}</p>
             </div>
@@ -61,6 +60,5 @@ export function PublicInstitutionPage() {
         </section>
       )}
-      <PublicFooter />
-    </main>
+    </PublicShell>
   )
 }
````

`apps/web/src/features/public/PublicPortfolioPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/PublicPortfolioPage.tsx
+++ b/apps/web/src/features/public/PublicPortfolioPage.tsx
@@ -13,7 +13,5 @@ import { PillTabs, type PillTab } from '../../components/ui/PillTabs'
 import { ProfileHero, STAT_ICON } from '../../components/ProfileHero'
 import { useState } from 'react'
-import { Carousel } from '../../components/ui/Carousel'
-import { tilt } from '../../lib/tilt'
-import { useReveal } from '../../lib/useReveal'
+import { H1 } from './PublicChrome'
 import { PublicShell } from './PublicShell'
 
@@ -28,5 +26,5 @@ const CARD = 'flex h-full flex-col gap-2 rounded-lg bg-paper p-5 shadow-card'
 function CertCard({ c }: { c: Cert }) {
   return (
-    <article className={`${CARD} tilt`} {...tilt}>
+    <article className={CARD}>
       <h3 className="font-display text-xl break-words">{c.activity_name}</h3>
       <p className="text-ink-soft">{c.institution_name}</p>
@@ -39,5 +37,5 @@ function CertCard({ c }: { c: Cert }) {
 function ItemCard({ i }: { i: Item }) {
   return (
-    <article className={`${CARD} tilt`} {...tilt}>
+    <article className={CARD}>
       <h3 className="font-display text-xl break-words">{i.title || 'ผลงานไม่มีชื่อ'}</h3>
       <p className="text-ink-soft">{thaiDate(i.created_at)} · {formatBytes(i.size_bytes)}</p>
@@ -52,7 +50,4 @@ export function PublicPortfolioPage() {
   const q = useQuery({ queryKey: ['public-portfolio', slug], queryFn: () => loadPublicPortfolio(slug), retry: false })
   const owner = q.data?.ok ? `${q.data.data.profile.first_name ?? ''} ${q.data.data.profile.last_name ?? ''}`.trim() : ''
-  const ready = Boolean(q.data?.ok)
-  const certGrid = useReveal<HTMLUListElement>(ready)
-  const workGrid = useReveal<HTMLUListElement>(ready)
   const [tab, setTab] = useState<PortfolioTab>('certs')
   usePageTitle(owner ? `${owner} · แฟ้มสะสมผลงาน` : 'แฟ้มสะสมผลงาน')
@@ -63,5 +58,5 @@ export function PublicPortfolioPage() {
     return (
       <PublicShell>
-        <h1 className="font-display text-3xl">ไม่พบแฟ้มสะสมผลงาน</h1>
+        <h1 className={H1}>ไม่พบแฟ้มสะสมผลงาน</h1>
         <FormError code={q.data.code === 'not_found' ? 'portfolio_not_found' : q.data.code} />
         <Link to="/" className="underline">กลับไปหน้าแรก</Link>
@@ -106,12 +101,9 @@ export function PublicPortfolioPage() {
             <h2 className="font-display text-2xl">เกียรติบัตร</h2>
             {certificates.length === 0 && <p className="text-ink-soft">ยังไม่มีเกียรติบัตรที่แสดงในแฟ้มนี้</p>}
-            {/* Shoppe "Story + Dots": 3+ certificates scroll; one or two sit in a grid (a carousel of two looks broken). */}
-            {certificates.length > 2
-              ? <Carousel label="รายการเกียรติบัตร" items={certificates} itemKey={(c) => c.id} renderItem={(c) => <CertCard c={c} />} />
-              : certificates.length > 0 && (
-                <ul ref={certGrid} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
-                  {certificates.map((c) => <li key={c.id}><CertCard c={c} /></li>)}
-                </ul>
-              )}
+            {certificates.length > 0 && (
+              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
+                {certificates.map((c) => <li key={c.id}><CertCard c={c} /></li>)}
+              </ul>
+            )}
           </section>
 
@@ -120,5 +112,5 @@ export function PublicPortfolioPage() {
             {items.length === 0 && <p className="text-ink-soft">ยังไม่มีผลงานที่แสดงในแฟ้มนี้</p>}
             {items.length > 0 && (
-              <ul ref={workGrid} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
+              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                 {items.map((i) => <li key={i.id}><ItemCard i={i} /></li>)}
               </ul>
````

`apps/web/src/lib/motion.ts` (replace the whole file):

````ts
// DESIGN_SYSTEM.md §1 Motion — every scripted animation checks this first.
// matchMedia is missing in jsdom, so treat its absence as "reduce" (tests then skip animations).
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
````

`apps/web/src/index.css` (edit; diff against the current file):

````diff
--- a/apps/web/src/index.css
+++ b/apps/web/src/index.css
@@ -188,13 +188,4 @@ input::-ms-reveal, input::-ms-clear { display: none; }
 .stagger > :nth-child(6) { animation-delay: 200ms; }
 .stagger > :nth-child(n + 7) { animation-delay: 240ms; }
-/* Pointer tilt (D-066): composes with the hover lift, since Tailwind's translate-* uses the separate `translate` property.
-   The spotlight is a brand-tinted glow that follows the pointer; pointer-events none so links stay clickable. */
-.tilt { position: relative; transform: perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
-  transition: transform 300ms var(--ease-out), translate 150ms ease-out, box-shadow 150ms ease-out; }
-.tilt::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0;
-  background: radial-gradient(280px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--brand) 20%, transparent), transparent 65%);
-  transition: opacity 200ms ease-out; }
-@media (hover: hover) { .tilt:hover::after { opacity: 1; } }
-
 /* Account card grows out of the avatar it belongs to. */
 @keyframes popover-in { from { opacity: 0; transform: translate3d(0, -6px, 0) scale(0.96); } to { opacity: 1; transform: none; } }
@@ -234,22 +225,4 @@ input::-ms-reveal, input::-ms-clear { display: none; }
 ::view-transition-group(*.tab-pill) { animation-duration: 420ms; animation-timing-function: var(--ease-out); }
 
-/* Home demo (D-072). Chips have a 1px ring and the chosen one shows the gliding block behind it;
-   segment slide: one brand block (.seal-mark) glides to the chosen chip; .seal-timer runs out before the next status. */
-.chip-press { box-shadow: 0 0 0 1px var(--field); background: var(--paper); transition: background-color 150ms ease-out; }
-@media (hover: hover) { .chip-press:hover:not([aria-pressed="true"]) { background: var(--surface); } }
-.chip-press[aria-pressed="true"] { background: transparent; }
-.seal-mark { transition: transform 420ms var(--ease-out), width 420ms var(--ease-out); }
-@keyframes seal-timer { from { transform: scaleX(0); } to { transform: scaleX(1); } }
-.seal-timer { opacity: 0.35; animation-name: seal-timer; animation-timing-function: linear; animation-fill-mode: forwards; }
-
-/* Text roll (D-072): on hover the label rolls up and an identical copy with an arrow rolls in from below. */
-.roll { display: inline-grid; justify-items: center; overflow: hidden; } /* the arrow copy is wider: keep the resting label centred */
-.roll > * { grid-area: 1 / 1; transition: transform 420ms var(--ease-out); }
-.roll > * + * { transform: translate3d(0, 110%, 0); }
-@media (hover: hover) {
-  :is(a, button):hover > .roll > :first-child { transform: translate3d(0, -110%, 0); }
-  :is(a, button):hover > .roll > * + * { transform: none; }
-}
-
 /* Menu button (D-072): the three bars fold into an X while the drawer is open. */
 .burger line { transform-box: view-box; transition: transform 300ms var(--ease-out), opacity 150ms ease-out; }
@@ -260,20 +233,10 @@ input::-ms-reveal, input::-ms-clear { display: none; }
 [aria-expanded="true"] > .burger line:nth-child(3) { transform: translateY(-6px) rotate(-45deg); }
 
-/* Sign-in / sign-up popup: compositor-only (transform + opacity) so it holds 60 fps; no backdrop blur. */
+/* Dialog: compositor-only (transform + opacity) so it holds 60 fps; no backdrop blur. */
 @keyframes pop-in { from { opacity: 0; transform: translate3d(0, 20px, 0) scale(0.965); } to { opacity: 1; transform: none; } }
-@keyframes pop-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.98); } }
 @keyframes veil-in { from { opacity: 0; } to { opacity: 1; } }
-@keyframes veil-out { from { opacity: 1; } to { opacity: 0; } }
 .auth-pop[open] { animation: pop-in 420ms cubic-bezier(0.16, 1, 0.3, 1) both; backface-visibility: hidden; }
 .auth-pop[open]::backdrop { animation: veil-in 280ms var(--ease-out) both; }
-.auth-pop[data-closing] { animation: pop-out 180ms cubic-bezier(0.4, 0, 1, 1) both; pointer-events: none; }
-.auth-pop[data-closing]::backdrop { animation: veil-out 180ms ease-in both; }
-/* Inside the popup: the form rises in a short stagger. */
 @keyframes rise { from { opacity: 0; transform: translate3d(0, 10px, 0); } to { opacity: 1; transform: none; } }
-.auth-pop[open] .auth-stagger > * { animation: rise 480ms cubic-bezier(0.16, 1, 0.3, 1) both; }
-.auth-pop[open] .auth-stagger > :nth-child(2) { animation-delay: 70ms; }
-.auth-pop[open] .auth-stagger > :nth-child(3) { animation-delay: 130ms; }
-.auth-pop[open] .auth-stagger > :nth-child(4) { animation-delay: 190ms; }
-.auth-pop[open] .auth-stagger > :nth-child(5) { animation-delay: 250ms; }
 
 /* The side panel (Dialog `side`) slides in from the right instead of popping. */
@@ -284,11 +247,4 @@ input::-ms-reveal, input::-ms-clear { display: none; }
 [data-picked] :is(.text-seal, .text-amber, .text-void, .text-ink-soft, .text-muted), [data-picked] td::before { color: inherit; } /* ::before: the labels of a stacked row */
 
-/* Shoppe layout (D-064): inside the sign-in / sign-up popup only (.auth-card, not the shared Dialog which also has .auth-pop),
-   text fields and buttons are pills. Unlayered, so it wins over the Tailwind utilities on the shared TextField / Button.
-   OTP digit boxes (inputmode numeric) stay square; checkbox / radio are excluded. */
-.auth-card input:not([type="checkbox"]):not([type="radio"]):not([inputmode="numeric"]) { border-radius: 9999px; background: var(--surface); }
-.auth-card input + button { border-radius: 9999px; }
-.auth-card [data-button] { border-radius: 9999px; min-height: 3.5rem; }
-
 /* Wizard: each new step fades and slides in (compositor-only). */
 @keyframes step-in { from { opacity: 0; transform: translate3d(14px, 0, 0); } to { opacity: 1; transform: none; } }
@@ -320,5 +276,4 @@ input::-ms-reveal, input::-ms-clear { display: none; }
   @keyframes enter { from { opacity: 0; } to { opacity: 1; } }
   @keyframes pop-in { from { opacity: 0; } to { opacity: 1; } }
-  @keyframes pop-out { from { opacity: 1; } to { opacity: 0; } }
   @keyframes rise { from { opacity: 0; } to { opacity: 1; } }
   @keyframes panel-in { from { opacity: 0; } to { opacity: 1; } }
@@ -336,10 +291,5 @@ input::-ms-reveal, input::-ms-clear { display: none; }
   *, *::before, *::after { transition-property: color, background-color, border-color, opacity !important; }
   :active { scale: none !important; }
-  .tilt { transform: none; }
-  .seal-timer { animation: none; }
-  .roll > * + * { display: none; }
-  .roll > :first-child { transform: none !important; }
   .ripple { display: none; }
-  .tilt::after { display: none; }
 }
 
````

Delete:

```bash
git rm apps/web/src/features/public/VerifyDemo.tsx apps/web/src/features/public/VerifyDemo.test.tsx apps/web/src/components/ui/Carousel.tsx apps/web/src/components/ui/Carousel.test.tsx apps/web/src/components/ui/AvatarRail.tsx apps/web/src/components/ui/AvatarRail.test.tsx apps/web/src/components/ui/CountUp.tsx apps/web/src/components/ui/CountUp.test.tsx apps/web/src/lib/tilt.ts apps/web/src/lib/tilt.test.tsx apps/web/src/lib/useReveal.ts apps/web/src/lib/useReveal.test.tsx
```

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/public/public.test.tsx src/features/public/portfolio.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/public/public.test.tsx apps/web/src/features/public/portfolio.test.tsx apps/web/src/features/public/directory.tsx apps/web/src/features/public/HomePage.tsx apps/web/src/features/public/SearchPage.tsx apps/web/src/features/public/PublicInstitutionPage.tsx apps/web/src/features/public/PublicPortfolioPage.tsx apps/web/src/lib/motion.ts apps/web/src/index.css
git commit -m "feat(web): put checking first on the home page and simplify the directory" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 6: Share link page

One wide card per certificate. The first page of the PDF is drawn in the browser from the page's own short-lived link; when that fails the drawn certificate stays. The card says "บันทึกลงบล็อกเชนแล้ว", never "ตรวจสอบแล้ว": the API answers from the database and sends no expiry date.

**Files:**
- Modify: `apps/web/src/features/public/SharedFilePage.test.tsx`, `apps/web/src/components/CertThumb.tsx`, `apps/web/src/features/public/CertCodesPanel.tsx`, `apps/web/src/features/public/SharedFilePage.tsx`

**Interfaces:**
- Consumes: `H1`, `PublicShell` (Task 2), `decode` from `verify/raster.ts`, `toDataUrl` from `verify/pipeline.ts`, `openSharedFile` from `services/shares.ts`.
- Produces: `CertGlyph` exported from `components/CertThumb.tsx`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/public/SharedFilePage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/SharedFilePage.test.tsx
+++ b/apps/web/src/features/public/SharedFilePage.test.tsx
@@ -33,5 +33,10 @@ describe('SharedFilePage', () => {
     ] } })
     renderAt('C'.repeat(22))
-    expect(await screen.findByText('ใบที่ลบไฟล์แล้ว')).toBeInTheDocument()
+    expect(await screen.findByRole('heading', { name: 'ใบที่ลบไฟล์แล้ว' })).toBeInTheDocument()
+    // The share API does not know about expiry, so a card never claims "ตรวจสอบแล้ว".
+    expect(screen.getByText('บันทึกลงบล็อกเชนแล้ว')).toBeInTheDocument()
+    expect(screen.getByText('ถูกเพิกถอน')).toBeInTheDocument()
+    expect(screen.queryByText('ตรวจสอบแล้ว')).not.toBeInTheDocument()
+    expect(screen.queryByRole('img', { name: 'ผ่านการยืนยัน' })).not.toBeInTheDocument()
     const links = screen.getAllByRole('link', { name: 'ดาวน์โหลดต้นฉบับ' })
     expect(links).toHaveLength(1)
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/public/SharedFilePage.test.tsx
```

Expected: 1 of 3 tests fails (no "บันทึกลงบล็อกเชนแล้ว").

- [ ] **Step 3: Write the code**

`apps/web/src/components/CertThumb.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/CertThumb.tsx
+++ b/apps/web/src/components/CertThumb.tsx
@@ -27,5 +27,5 @@ export function DocMarkBadge({ mark, size = 'md' }: { mark: DocMark; size?: 'sm'
 
 /** A certificate drawn in the world's line weight, for files without an image preview (PDF). */
-function CertGlyph() {
+export function CertGlyph() {
   return (
     <svg viewBox="0 0 120 84" className="h-auto w-3/4 text-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
````

`apps/web/src/features/public/CertCodesPanel.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/CertCodesPanel.tsx
+++ b/apps/web/src/features/public/CertCodesPanel.tsx
@@ -20,5 +20,5 @@ function Row({ label, value, href }: { label: string; value: string | null; href
 export function CertCodesPanel({ id, codes: k }: { id: string; codes: CertCodes }) {
   return (
-    <details className="on-dark group overflow-hidden rounded-md bg-deep text-on-dark">
+    <details className="on-dark group overflow-hidden rounded-md border border-rule bg-deep text-on-dark">
       <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium [&::-webkit-details-marker]:hidden">
         รายละเอียดทางเทคนิค
````

`apps/web/src/features/public/SharedFilePage.tsx` (replace the whole file):

````tsx
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CertGlyph, DocMarkBadge } from '../../components/CertThumb'
import { FormError } from '../../components/ui/FormError'
import { Img } from '../../components/ui/Img'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { thaiDate } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { openSharedFile, type SharedBundle, type SharedFile } from '../../services/shares'
import { CertCodesPanel } from './CertCodesPanel'
import { H1 } from './PublicChrome'
import { PublicShell } from './PublicShell'

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const PRIMARY = 'inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-center font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover'
const SECONDARY = 'inline-flex min-h-12 items-center justify-center rounded-full border border-field px-6 text-center font-medium transition-colors duration-150 hover:bg-surface'

/** First page of a shared PDF, drawn in the browser from the page's own short-lived link. Null when it cannot be drawn. */
async function firstPage(url: string): Promise<string | null> {
  try {
    const [res, { decode }, { toDataUrl }] = await Promise.all([fetch(url), import('./verify/raster'), import('./verify/pipeline')])
    if (!res.ok) return null
    return toDataUrl((await decode(new Uint8Array(await res.arrayBuffer()), 'pdf')).image, 800)
  } catch {
    return null
  }
}

function Picture({ url, mime, name }: { url: string | null; mime: string | null; name: string }) {
  const pdf = mime === 'application/pdf'
  const page = useQuery({ queryKey: ['shared-page', url], queryFn: () => firstPage(url!), enabled: Boolean(url) && pdf, retry: false, staleTime: Infinity })
  const src = pdf ? page.data : mime?.startsWith('image/') ? url : null
  return (
    <div className="grid aspect-[842/595] w-full place-items-center overflow-hidden rounded-md border border-rule bg-surface-sunk">
      {src ? <Img src={src} alt={`เกียรติบัตร ${name}`} className="size-full object-contain" /> : <CertGlyph />}
    </div>
  )
}

/** /s/:token (D-041): what the owner shared, no account needed. File URLs are short-lived and re-issued per visit. */
export function SharedFilePage() {
  const { token = '' } = useParams()
  usePageTitle('เอกสารที่แชร์')
  const q = useQuery({ queryKey: ['shared', token], queryFn: () => openSharedFile(token), retry: false, staleTime: 5 * 60_000 })

  if (q.isPending) return <PublicShell><SkeletonPage label="กำลังเปิดไฟล์ที่แชร์" /></PublicShell>
  if (q.isError) return <PublicShell><FormError code="network_error" /></PublicShell>
  if (!q.data.ok) {
    return (
      <PublicShell>
        <h1 className={H1}>เปิดไฟล์นี้ไม่ได้</h1>
        <FormError code={q.data.code} />
        <Link to="/" className="inline-flex min-h-11 items-center self-start font-medium underline">ไปหน้าแรก</Link>
      </PublicShell>
    )
  }
  return q.data.data.kind === 'bundle' ? <BundleView b={q.data.data} /> : <FileView f={q.data.data} />
}

function Head({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="flex flex-col gap-2">
      <h1 className={`${H1} wrap-anywhere`}>{title}</h1>
      <p className="text-lg text-ink-soft">{children}</p>
    </header>
  )
}

function FileView({ f }: { f: SharedFile }) {
  return (
    <PublicShell>
      <Head title={f.title}>แชร์โดย {f.owner_name} · {thaiDate(f.created_at)} · {size(f.size_bytes)}{f.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(f.expires_at)}` : ''}</Head>
      {f.mime_type?.startsWith('image/')
        ? <img src={f.url} alt={f.title} className="max-h-[75dvh] w-auto max-w-full self-start rounded-md border border-rule object-contain" />
        : <p className="text-lg">ไฟล์นี้เป็นเอกสาร PDF เปิดดูหรือดาวน์โหลดได้จากปุ่มด้านล่าง</p>}
      <div className="flex flex-wrap gap-3">
        <a href={f.url} target="_blank" rel="noreferrer" className={PRIMARY}>เปิดไฟล์</a>
        <a href={f.url} download className={SECONDARY}>ดาวน์โหลด</a>
      </div>
      <p className="text-ink-soft">ผลงานนี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน ถ้าต้องการตรวจสอบเกียรติบัตร ไปที่ <Link to="/verify" className="underline">ตรวจสอบเกียรติบัตร</Link></p>
    </PublicShell>
  )
}

/** Book fig 32: a link with several documents. */
function BundleView({ b }: { b: SharedBundle }) {
  return (
    <PublicShell>
      <Head title="เอกสารที่แชร์">แชร์โดย {b.owner_name} · {b.certificates.length + b.files.length} รายการ{b.expires_at ? ` · ลิงก์ใช้ได้ถึง ${thaiDate(b.expires_at)}` : ''}</Head>
      {b.certificates.length > 0 && (
        <section aria-labelledby="b-certs">
          <h2 id="b-certs" className="mb-4 text-2xl font-semibold">เกียรติบัตร</h2>
          <ul className="flex flex-col gap-4">
            {b.certificates.map((c) => (
              <li key={c.id} className="grid grid-cols-1 gap-6 rounded-lg bg-paper p-4 shadow-card md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:p-6">
                <Picture url={c.url} mime={c.mime_type} name={c.activity_name} />
                <div className="flex min-w-0 flex-col gap-3">
                  {/* The API answers from the database and sends no expiry date, so this is not the ✓ seal; /verify has the real answer. */}
                  <p className={`flex items-center gap-2 font-medium ${c.status === 'revoked' ? 'text-void' : 'text-ink-soft'}`}>
                    {c.status === 'revoked' && <span aria-hidden="true"><DocMarkBadge mark="revoked" size="sm" /></span>}
                    {c.status === 'revoked' ? 'ถูกเพิกถอน' : 'บันทึกลงบล็อกเชนแล้ว'}
                  </p>
                  <div>
                    <h3 className="text-xl font-semibold wrap-anywhere">{c.activity_name}</h3>
                    <p className="text-ink-soft">{c.institution_name}</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {c.url && <a href={c.url} className={PRIMARY}>ดาวน์โหลดต้นฉบับ</a>}
                    <Link to={`/verify/${c.id}`} className={SECONDARY}>ตรวจสอบเกียรติบัตร</Link>
                  </div>
                  {c.codes && <CertCodesPanel id={c.id} codes={c.codes} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {b.files.length > 0 && (
        <section aria-labelledby="b-files">
          <h2 id="b-files" className="text-2xl font-semibold">ผลงานและ CV</h2>
          <p className="text-ink-soft">ผลงานเหล่านี้อัปโหลดโดยเจ้าของ ไม่ได้บันทึกบนบล็อกเชน</p>
          <ul className="mt-2">
            {b.files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule py-3">
                {f.mime_type?.startsWith('image/') && <Img src={f.url} alt="" width={64} height={64} className="size-16 shrink-0 rounded-sm bg-surface-sunk object-cover" />}
                <span className="flex min-w-0 flex-1 basis-40 flex-col">
                  <span className="font-medium wrap-anywhere">{f.title}</span>
                  <span className="text-ink-soft">{size(f.size_bytes)}</span>
                </span>
                <a href={f.url} target="_blank" rel="noreferrer" aria-label={`เปิดไฟล์ ${f.title}`} className="inline-flex min-h-11 items-center font-medium underline">เปิดไฟล์</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PublicShell>
  )
}
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/public/SharedFilePage.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/public/SharedFilePage.test.tsx apps/web/src/components/CertThumb.tsx apps/web/src/features/public/CertCodesPanel.tsx apps/web/src/features/public/SharedFilePage.tsx
git commit -m "feat(web): show shared certificates as wide cards with their first page" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 7: Whole-site checks and documents

**Files:**
- Modify: `DESIGN_SYSTEM.md`, `PROJECT_PLAN.md`, `DECISIONS.md`, `PROGRESS.md`

**Interfaces:**
- Consumes: Tasks 1–6 finished and committed.

- [ ] **Step 1: Run everything**

```bash
pnpm -C apps/web exec vitest run --maxWorkers=4
pnpm -C apps/web typecheck
pnpm -C apps/web lint
pnpm -C apps/web build
PW_CHANNEL=chrome pnpm -C apps/web exec playwright test
git diff --stat 8c49a8c -- apps/api supabase contracts
```

Expected: 598 web tests pass, no type or lint errors, the build works, 13 browser tests pass and 2 are skipped, and the last command prints nothing.

- [ ] **Step 2: Look at every page**

Start `web-demo` (`.claude/launch.json`, port 5176). At 375px and 1280px, in both themes, open `/`, `/verify`, `/verify/00000000-0000-4000-8000-0000000000c1` (verified), `/verify/00000000-0000-4000-8000-0000000000c3` (revoked), `/search`, `/org/00000000-0000-4000-8000-0000000000d1`, `/p/demo0slug2`, `/login`, `/login/forgot`, `/admin/login`, `/register`, `/privacy` and `/terms`. On `/verify` choose `apps/web/e2e/fixtures/verify/signed.jpg` and then `bundle.zip`.

For each page: `document.documentElement.scrollWidth` is not larger than `innerWidth`, the console has no errors, and nothing is cut off. Also open `/` signed in as a learner at 375px: the links to `/verify` and `/search` show, on a second row as before.

Share links do not work in demo mode. Look at `/s/<any 22 letters>` in Playwright by replacing the module that reads them:

```js
await context.route('**/src/services/shares.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: `
  export const openSharedFile = async () => ({ ok: true, data: { kind: 'bundle', owner_name: 'ธนกร ใจดี', expires_at: null,
    files: [{ id: 'f1', title: 'รายงาน.pdf', mime_type: 'application/pdf', size_bytes: 240000, created_at: null, url: '/x.pdf' }],
    certificates: [
      { id: '00000000-0000-4000-8000-0000000000c1', activity_name: 'ค่ายพัฒนาทักษะ', institution_name: 'วิทยาลัยตัวอย่าง', status: 'verified', url: '/demo/certificate.pdf', mime_type: 'application/pdf', codes: { cert_uid: '0xa', tx_hash_issue: '0xb', tx_hash_revoke: null, issuer_wallet: '0xc', contract_address: '0xd', ipfs_cid: 'bafy' } },
      { id: '00000000-0000-4000-8000-0000000000c3', activity_name: 'อบรมความปลอดภัย', institution_name: 'วิทยาลัยตัวอย่าง', status: 'revoked', url: null, mime_type: 'application/pdf' }] } })
  export const listShareLinks = async () => [], listCertShareLinks = async () => [], createShareLink = async () => 0, revokeShareLink = async () => 0, createBundleShare = async () => 0
` }))
```

The first card must show the page of the PDF and the second the drawn certificate.

- [ ] **Step 3: Keyboard, reduced motion, print**

- With Tab, Enter and Escape only: open and close the phone menu, check a file, open a row of the ZIP result, press "ตรวจสอบใบอื่น". Focus is visible at every stop, lands on the answer's heading, and returns to the file field.
- With `reducedMotion: 'reduce'`: `/` and one result show all their content and nothing slides.
- With `emulateMedia({ media: 'print' })` on the ZIP result in the dark theme: light paper, no header, footer or buttons, every row printed, details only for rows that are open.

Fix what fails with a test that shows it, one commit per problem.

- [ ] **Step 4: Update the documents**

`DESIGN_SYSTEM.md` (edit; diff against the current file):

````diff
--- a/DESIGN_SYSTEM.md
+++ b/DESIGN_SYSTEM.md
@@ -29,5 +29,5 @@
 **Motion หลักหนึ่งจังหวะ:** เมื่อผลตรวจสอบขึ้น ตราประทับ "ประทับลง" ครั้งเดียว (scale 1.15→1, เอียง −3°→0, 260ms, ease-out) แล้วนิ่ง — ที่เหลือทั้งระบบใช้ transition สั้น ๆ 120–180ms เท่านั้น ห้ามมี animation ประดับที่ไม่สื่อความหมาย และต้องเคารพ `prefers-reduced-motion` (ปิด transform เหลือ fade)
 
-**ข้อยกเว้น (D-029):** หน้า public และ auth มี motion ที่ออกแบบไว้ได้ด้วย `animejs` — หน้าแรกมีลำดับเปิดหน้าหนึ่งชุด (หัวเรื่องโผล่จากหน้ากาก → การ์ดตัวอย่างคำนวณลายนิ้วมือไฟล์แล้วตราประทับลง) และเส้นบรรทัดลากเข้าเมื่อเลื่อนถึง; การ์ด auth และเนื้อหาในโซนใช้ class `animate-enter` (fade + เลื่อนขึ้น 8px, 320ms) — ปุ่มกดยุบ `scale .98` 150ms; ห้ามใส่ scroll reveal ซ้ำทุก section, ห้าม bounce/elastic, ทุกอันต้องเช็ก `prefersReducedMotion()` (`src/lib/motion.ts`) — **D-072:** การ์ดตัวอย่างวน 4 สถานะเอง (ค้าง 4.2 วิ, เส้นเวลาใต้ปุ่ม, หยุดพักเมื่อชี้/โฟกัส/นอกจอ, ปุ่ม "หยุดสลับอัตโนมัติ", เลือกเองแล้วหยุดถาวร, reduced motion ไม่เล่น); ปุ่มสถานะเป็น 3D press (`.chip-press` เงาบล็อก 3px, ที่เลือกยุบลง) กับแถบ lime เลื่อน (`.seal-mark` 420ms); ปุ่มหลักหน้าแรก `.roll` (ข้อความหมุนขึ้นเมื่อชี้, เฉพาะ hover); ปุ่ม ☰ พับเป็น X (`.burger` 300ms); จุด carousel แบบหนอน (หัวยืดไปก่อน หางตาม 110ms)
+**ข้อยกเว้น (D-029, แก้ใน D-085 ชุดที่ 2):** หน้าสาธารณะและหน้าเข้าสู่ระบบใช้ `animate-enter` ครั้งเดียวตอนเปิดหน้า และตราสถานะประทับหนึ่งครั้งเมื่อได้ผล ไม่มีการ์ดที่เล่นเอง ไม่มี scroll reveal ไม่มีการ์ดเอียงตามเมาส์; ห้าม bounce/elastic และทุกอันต้องเช็ก `prefersReducedMotion()` (`src/lib/motion.ts`); ปุ่ม ☰ พับเป็น X (`.burger` 300ms)
 
 **โซนหลังเข้าสู่ระบบ (2026-11-28):** เส้นโค้งเดียว `--ease-out` (cubic-bezier(.16,1,.3,1)) สำหรับการมาถึง, `--ease-in` สำหรับการออก (ออกเร็วกว่าเข้า) — จังหวะหลักของโซน: แถบ lime "อยู่ที่หน้านี้" ในเมนูซ้ายเลื่อนไปยังเมนูใหม่ (View Transitions, `view-transition-name: nav-pill`, 420ms); หน้าใหม่ `animate-enter` (เลื่อนขึ้น 10px + blur 4px→0, 380ms); พับเมนูเป็นแถบไอคอน: ความกว้าง 300ms + ชื่อเมนูจางและหดพร้อมกัน; การ์ดโปรไฟล์ `animate-popover` ขยายจากรูปโปรไฟล์ (220ms); ตารางการ์ด `stagger` ไล่ทีละใบ 40ms สูงสุด 240ms; toast `animate-toast`; ข้อความผิดพลาด `animate-shake` ครั้งเดียว; ฉากหลังลิ้นชักมือถือ `animate-veil` — `prefers-reduced-motion` เหลือเฉพาะการจาง (opacity) ไม่มีการเคลื่อนที่
@@ -155,5 +155,5 @@
 **เพิ่มใน R3–R5 (D-061):** `StickyActions` (`components/ui/StickyActions.tsx` — ปุ่มหลักของหน้าติดล่างจอบนมือถือ เว้นที่ให้ปุ่ม "ย้อนกลับ"; จอ md ขึ้นไปอยู่ตามปกติ) และ `useUrlState` (`lib/useUrlState.ts` — เก็บตัวกรอง/แท็บไว้ใน URL ค่าที่ไม่รู้จักกลับเป็นค่าเริ่มต้น) — หน้าใหม่ที่มีตัวกรองต้องใช้ตัวนี้ ห้ามเก็บตัวกรองใน `useState` อย่างเดียว
 
-**เพิ่มใน Shoppe layout (D-064):** `Carousel` (`components/ui/Carousel.tsx` — scroll-snap, จุด+ลูกศร ≥ 44px, ←/→, ประกาศหน้า, ไม่เล่นเอง; ≤ 1 หน้าไม่มีปุ่ม), `AvatarRail` (แถวโลโก้วงกลม + ชื่อ), `PillTabs` (แท็บแคปซูล WAI-ARIA, ผู้เรียกเก็บค่าใน URL) — ในป๊อปอัป `AuthCard` ช่องกรอกและ `Button` เป็นแคปซูลอัตโนมัติผ่าน class `.auth-card` (`index.css`) ห้ามใส่ `auth-card` ให้ `Dialog` อื่น
+**เพิ่มใน Shoppe layout (D-064):** `PillTabs` (แท็บแคปซูล WAI-ARIA, ผู้เรียกเก็บค่าใน URL); `Carousel`, `AvatarRail` และ class `.auth-card` ถูกถอดออกใน D-085 ชุดที่ 2
 
 **เพิ่มใน D-084:** `NotificationBell` (`features/notifications/`), `CertTimeline` (`components/CertTimeline.tsx` — ใช้ในหน้าของเจ้าของและสถาบันเท่านั้น) และ `usePopup` (`lib/usePopup.ts` — แผงใต้ปุ่มบนแถบหัว ปิดด้วยคลิกข้างนอก, Esc, เปลี่ยนหน้า) — แผงใหม่บนแถบหัวต้องใช้ตัวนี้
@@ -169,4 +169,12 @@
 - `LeaveGuard` (`components/LeaveGuard.tsx`): ถามหรือกันการออกจากหน้าระหว่างงานที่เขียนลงบล็อกเชน
 
+**เพิ่มใน D-085 (ชุดที่ 2):**
+- `PublicShell` (`features/public/PublicShell.tsx`): โครงเดียวของทุกหน้าที่เปิดได้โดยไม่ต้องมีบัญชี `bleed` = ไม่มีขอบข้าง ให้แถบสีเต็มจอ (ใช้ `PAGE` จัดขอบเอง); `header`: `auto` / `guest` (หน้าเข้าสู่ระบบ) / `bare` (โลโก้อย่างเดียว หน้า OTP)
+- `H1` และ `PAGE` (`features/public/PublicChrome.tsx`): หัวข้อหน้าเป็นตัวหนาธรรมดา และขอบหน้าสาธารณะ (กว้างสุด 1920px ตาม D-076)
+- `VerifyTool`: ช่องตรวจสอบของหน้าแรก, `/verify` และ `/verify/:id` ผลแทนเนื้อหาทั้งหน้า; CAPTCHA โหลดเมื่อเริ่มตรวจเท่านั้น
+- `Results`: ตราวงกลมใช้กับผลจากบล็อกเชน เครื่องหมายสี่เหลี่ยม (`=` `≈` `!` `–`) ใช้กับไฟล์สำเนา ไฟล์สำเนา**ไม่มีตรา ✓**
+- `AuthCard`: การ์ดในหน้าของตัวเอง ไม่ใช่หน้าต่างลอย
+- `coverOf` (`lib/cover.ts`): สีปกคงที่จากชื่อกิจกรรมหรือ slug
+
 ---
 
@@ -176,5 +184,5 @@
 2. **Mobile-first สำหรับนักเรียน** — นักเรียนใช้มือถือเป็นหลัก: ปุ่มหลักตรึงล่างจอ, พื้นที่แตะ ≥ 44px, ฟอร์มใช้ `inputmode`/`autocomplete` ให้ถูก, อัปโหลดรองรับถ่ายรูปจากกล้อง
 3. **Desktop-dense สำหรับสถาบัน/แอดมิน** — งานคือจัดการทีละหลายรายการ: เลือกหลายแถว, คีย์ลัด (`/` ค้นหา, `Esc` ปิด), ตาราง compact, filter ค้างไว้ใน URL (แชร์/refresh ได้)
-4. **หน้า `/verify` คือหน้าที่ดีไซน์ = ความน่าเชื่อถือ** — โหลดเร็ว, ไม่ต้อง login, เห็นตราประทับใหญ่กลางจอภายใน 1 วินาที, ตามด้วยชื่อสถาบันและวันที่ออก, มีลิงก์ตรวจสอบด้วยตัวเองบน Etherscan/IPFS สำหรับคนที่อยากลึก, และมีประโยคอธิบายสั้น ๆ ว่าผลนี้แปลว่าอะไร
+4. **หน้า `/verify` คือหน้าที่ดีไซน์ = ความน่าเชื่อถือ** — โหลดเร็ว, ไม่ต้อง login, เห็นตราประทับใหญ่กลางจอภายใน 1 วินาที, ตามด้วยชื่อสถาบันและวันที่ออก, ไม่แสดงลิงก์ Etherscan/IPFS (D-080, D-081 อยู่เฉพาะในลิงก์แชร์ของเจ้าของ), และมีประโยคอธิบายสั้น ๆ ว่าผลนี้แปลว่าอะไร
 5. **สถานะต้องไม่ซ่อน** — ทุกที่ที่แสดงเอกสารต้องมีตราสถานะเสมอ ห้ามให้ผู้ใช้เดา
 6. **ไม่มี dead end** — ทุก empty state และทุก error มีปุ่มพาไปทำอย่างอื่นต่อ
````

`PROJECT_PLAN.md` (edit; diff against the current file):

````diff
--- a/PROJECT_PLAN.md
+++ b/PROJECT_PLAN.md
@@ -857,12 +857,14 @@ soft delete: `profiles.deleted_at`, ปิด login (ban ผ่าน `auth.admi
 
 ### Public
-- `/` หน้าหลัก: ปุ่มเข้าสู่ระบบ, ช่องค้นหา (ชื่อคน/สถาบัน → query `profiles` visibility=public + `institutions` approved), การ์ดตัวอย่างสถาบัน/สมาชิก
-- `/search?q=`
+- `/` หน้าหลัก (D-085 ชุดที่ 2): ช่องวางไฟล์ตรวจสอบเกียรติบัตรอยู่บนสุด ผลแทนทั้งหน้า ตามด้วยผล 4 แบบ, ทำงานอย่างไร, แฟ้มสะสมผลงานแนะนำ (สูงสุด 8) และสถาบันที่เข้าร่วม (สูงสุด 6)
+- `/search?q=&tab=` ช่องค้นหา แท็บบุคคลและสถาบัน (query `profiles` visibility=public + `institutions` approved)
 - `/p/:slug` โปรไฟล์ที่แชร์ (มุมมองบุคคลภายนอก) + แกลเลอรีผลงาน + เกียรติบัตร verified
 - `/org/:id` หน้ารายละเอียดสถาบัน + สถานะบัญชี (D-031: `/institution/:instId` เป็นโซนสมาชิก)
-- `/verify` ตรวจสอบเอกสาร: อัปโหลดไฟล์ หรือใส่รหัส/ลิงก์ → เรียก `verify-certificate` → แสดง ✅/❓/❌ พร้อม tx link (Etherscan) และ IPFS link
+- `/verify` ตรวจสอบเกียรติบัตร: เลือกหรือวางไฟล์แล้วตรวจทันที หรือกรอกรหัส/ลิงก์ ใช้ `VerifyTool` ตัวเดียวกับหน้าแรก; แสดงผล ข้อมูลบนใบ และภาพตัวอย่างที่เบลอรหัส (D-080, D-081) ไม่มี tx hash, CID หรือปุ่มดาวน์โหลด
+  - หลายไฟล์: เรียงใบที่ต้องระวังขึ้นก่อน เปิดแถวที่ไม่ตรงกับต้นฉบับและถูกเพิกถอนไว้
   - ทำจริง (D-035): รับ PDF / JPG / PNG / WebP / ZIP ≤ 10 ไฟล์ ประมวลผลในเบราว์เซอร์; ไฟล์ที่ hash ไม่ตรงแต่มี QR/รหัส → เทียบกับต้นฉบับจาก IPFS แล้วแสดงระดับ (เนื้อหาตรงกับต้นฉบับ / ใกล้เคียงต้นฉบับ NN% / ไม่ตรงกับต้นฉบับ / เทียบกับต้นฉบับไม่ได้) พร้อมภาพคู่และกรอบจุดที่ต่าง — ไม่มีตรา ✅
 - `/verify/:certId` ลิงก์ตรวจสอบเฉพาะใบ (ใช้ตอนแชร์/QR)
-- `/login` (บุคคล/สถาบัน) และ `/admin/login` (เจ้าหน้าที่ระบบ)
+- `/s/:token` ลิงก์แชร์ของเจ้าของ (D-041, D-081): ไฟล์ต้นฉบับและรหัสทางเทคนิค; สถานะบนการ์ดมาจากฐานข้อมูล จึงใช้คำว่า "บันทึกลงบล็อกเชนแล้ว" ผลจริงอยู่ที่ `/verify/:id`
+- `/login`, `/login?as=institution` และ `/admin/login`: ฟอร์มในหน้าของตัวเองพร้อมแถบบทบาท 3 ลิงก์ (ไม่มีหน้าเลือกบทบาทแล้ว รูปที่ 11 ในเล่มต้องเปลี่ยน)
 - `/register` **wizard 5 ขั้นตาม 8.2** — เลือก "นักเรียน/นักศึกษา" (ชื่อ, นามสกุล, อีเมล, รหัสผ่าน, ระดับการศึกษา, สถานศึกษา optional) หรือ "ครู/อาจารย์" (เพิ่มตำแหน่ง) → `/verify-email`
 
@@ -912,5 +914,5 @@ soft delete: `profiles.deleted_at`, ปิด login (ban ผ่าน `auth.admi
 - `useAuth()` อ่าน session + role จาก `profiles` + รายการ `institution_members` ของตัวเอง (institution_id, member_role)
 - `<RequireRole roles={[...]}>` สำหรับ platform role; `<RequireMemberRole instId roles={[...]}>` สำหรับหน้าในสถาบัน; redirect ไป `/403` ถ้าไม่ตรง
-- หน้า login เหลือ 2 ทาง: "บุคคล/สถาบัน" (learner, educator, institution_admin ใช้ทางเดียวกัน ระบบดู role เอง) และ "เจ้าหน้าที่ระบบ" (`/admin/login`, บังคับ 2FA)
+- หน้า login มีแถบบทบาท: ผู้ใช้ทั่วไป (`/login`), สถาบัน (`/login?as=institution`), เจ้าหน้าที่ (`/admin/login`, บังคับ 2FA); การสลับส่ง `from` ต่อ
 - หน้า register: เลือก "นักเรียน/นักศึกษา" หรือ "ครู/อาจารย์" (กำหนด learner/educator); บัญชีสถาบันสมัครจากภายในแอปหลัง login (`/institution/register`)
 - super_admin สร้างผ่าน seed script เท่านั้น; platform_admin สร้างโดย super_admin ผ่านหน้า `/admin/admins`
````

`DECISIONS.md` (edit; diff against the current file):

````diff
--- a/DECISIONS.md
+++ b/DECISIONS.md
@@ -142,2 +142,12 @@
 | 2026-10-13 | `revokeCertificate(certUid, reason)` + `revokeReason` ใน struct (§6) | `revokeCertificate(certUid)`; เหตุผลเก็บใน DB | D-019 | ✅ หมายเหตุ §6 |
 | 2026-10-21 | struct `Certificate` มี `ipfsCid` (§6) | ไม่เก็บ CID ใน storage — อยู่ใน event + DB | D-033 | ✅ หมายเหตุ §6 |
+
+### D-085: ข้อตัดสินใจระหว่างสร้างชุดที่ 2 (2026-12-24)
+
+- หน้าแรกใช้แบบ "ตรวจก่อน": ช่องวางไฟล์จริงอยู่บนสุด (ผู้ใช้เลือก) จึงตัดการ์ดตัวอย่างที่สลับสถานะเอง แถบเลื่อน และแถวโลโก้วงกลม
+- เลือกไฟล์แล้วตรวจทันที ไม่มีปุ่มยืนยันซ้ำ และ CAPTCHA โหลดเมื่อเริ่มตรวจเท่านั้น
+- ผลหลายไฟล์เรียงใบที่ต้องระวังขึ้นก่อน "ไม่ตรงกับต้นฉบับ" อยู่บนสุดเสมอแม้ใบนั้นถูกเพิกถอนด้วย
+- แถวผลหลายไฟล์ใช้ปุ่มกับ `aria-expanded` แทน `<details>` ในเอกสารแบบ เพราะ `main.tsx` เปิด `<details>` ทุกอันก่อนพิมพ์ ซึ่งจะพิมพ์รายละเอียดของแถวที่ปิดอยู่ด้วย
+- การ์ดในลิงก์แชร์ใช้คำว่า "บันทึกลงบล็อกเชนแล้ว" ไม่ใช้ตรา "ตรวจสอบแล้ว" เพราะ API ไม่ส่งวันหมดอายุของเกียรติบัตร
+- `/login` เปิดฟอร์มทันทีพร้อมแถบบทบาท ไม่มีหน้าเลือกบทบาท (รูปที่ 11 ในเล่มต้องเปลี่ยน)
+- คงความกว้างหน้าสาธารณะสูงสุด 1920px ตาม D-076
````

`PROGRESS.md`: change "อัปเดตล่าสุด" to the day of the work. In the "Redesign Teal Mint (D-085)" item, say that set 2 is built and waits for the user to look at it. List what was checked and what was not, using the real results of Steps 1–3. Set the next job to "ผู้ใช้ดูชุดที่ 2 แล้วยืนยัน จากนั้นออกแบบชุดที่ 3 (โซนบุคคล)". Do not write that the user has accepted anything.

- [ ] **Step 5: Commit**

```bash
git add DESIGN_SYSTEM.md PROJECT_PLAN.md DECISIONS.md PROGRESS.md
git commit -m "docs: record redesign set 2, the public pages" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

- [ ] **Step 6: Show the user and wait**

Send pictures of the home page, one result, the ZIP result, a share link and sign-in, at both widths. Set 3 starts only after the user accepts set 2. Do not push or merge.
