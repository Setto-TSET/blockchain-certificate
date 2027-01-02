# Teal Mint Redesign, Set 1 (Foundation and Institution) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the whole site the Teal Mint colours, fonts and a dark theme, and replace the institution's 11 menu items with 5, built around albums of certificates per activity.

**Architecture:** All colours stay in `apps/web/src/index.css`; a one-off script renames the classes that used `ink` as a background, so pages from later sets follow the new tokens too. The institution's certificates are read once in full, then grouped, searched and filtered in the browser. The loop that issues one certificate per person moves out of the UI into a plain function. Old addresses redirect.

**Tech Stack:** React 19, TypeScript strict, Tailwind v4 (`@theme inline`), React Router 7, TanStack Query 5, vitest 5 + Testing Library, Playwright 1.57 (demo mode).

**Spec:** `docs/superpowers/specs/2026-12-23-teal-mint-redesign-design.md`

## Global Constraints

- After Task 0, no file in `apps/api`, `supabase/` or `contracts/` changes.
- D-080 / D-081: public pages never show a transaction hash, CID, institution wallet, contract, certificate code or download button. This set does not change what public pages show.
- `/verify/...`, `/s/...`, `/p/...`, `/org/...` and `/join/...` keep working.
- Colours only through tokens. No hex and no `dark:` in a component. Colour values live only in `index.css`, except `public/theme.js` (browser bar colour) and `public/favicon.svg`.
- Text contrast ≥ 4.5:1 and input borders ≥ 3:1 in both themes. No white text on `#14B8A6`. No gradient behind text.
- Body text ≥ 16px, Thai line-height ≥ 1.65, headings 1.5, no letter-spacing on Thai.
- Instrument Serif italic is only for the CertChain logo and large numerals, never for Thai.
- Buttons are capsules, inputs 12px, cards 18px. Buttons and links in menus are at least 44px high.
- Certificate drawings, PDFs and QR codes do not follow the theme. Print always uses the light theme.
- UI text is Thai and uses `GLOSSARY.md` words; a new word is added there in the same commit that first uses it. Every mutation reports its result through `notifyResult`, `ResultDialog` or `FormError` with codes from `messages.ts`.
- Limits that stay: 50 people per run, 20 issues per minute, 10 revocations per run, own file ≤ 4 MB with 1 recipient.
- Use demo mode or the local chain only. **Never send a transaction to the Sepolia contract.**
- No new npm dependency. Font files are copied in, not installed.
- Never commit `.env` or a private key. Never push or merge without the user's approval; ask about the version first (`VERSIONING.md`).
- TS strict, no `any`. Components reach Supabase only through `services/`.
- Commits: English Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

**Run commands** from the worktree root after `export PATH=~/.local/bin:$PATH`:

| What | Command |
|---|---|
| One test file | `pnpm -C apps/web exec vitest run src/<file>` |
| All web tests | `pnpm -C apps/web test` |
| Types | `pnpm -C apps/web typecheck` |
| Lint | `pnpm -C apps/web lint` |

Paths below are relative to `apps/web/src/` unless they start with `apps/`, `docs/` or name a root document. "Move lines A–B" always refers to the file as committed in Task 0; read it with `git show <task-0-commit>:apps/web/src/<file>` if it has already changed.

## What has been tried

On a copy outside the repo, together with the existing tests, types and build, all passing: the token block, the script and the contrast test (Task 1), `theme.js` and `theme.ts` (Task 3), paging and dialog names (Task 4), and Tasks 5–7 except the route. Of Task 8, only `sendRows.ts` and `issueData.ts`. Not tried: fonts, the theme picker, the issue pages, and Tasks 9–11. Nothing has been looked at in a browser.

## File Structure

| File | Responsibility |
|---|---|
| `index.css` | Token values for both themes, fonts, motion |
| `theme.test.ts` | Contrast of every colour pair, and a source scan for forbidden classes |
| `apps/web/public/theme.js`, `lib/theme.ts` | Set the theme before first paint; read and save the choice |
| `components/ui/SearchForm.tsx` | Search box, moved out of `IssuedPage` |
| `features/institution/albums.ts` | Group, filter, note and cover colour (pure) |
| `features/institution/CertificatesPage.tsx` | Loads the certificates; shows the albums |
| `features/institution/AlbumDetail.tsx` | Table of one activity, selection |
| `features/institution/CertPanel.tsx` | Side panel for one certificate |
| `features/institution/RevokeDialog.tsx` | Reason, confirmation, one-by-one revocation |
| `features/institution/issueData.ts` | Data and checks of the issue flow (pure) |
| `features/institution/sendRows.ts` | One issue call per person, without UI |
| `features/institution/IssueSteps.tsx` | The three wizard steps |
| `features/institution/IssueRun.tsx` | Progress screen |
| `features/institution/IssuePage.tsx` | Puts the flow together (replaces the old page of the same name) |
| `features/institution/TabbedPages.tsx` | สมาชิก + คำขอ, ข้อมูลสถาบัน + แม่แบบ |
| `app/ZoneTabs.tsx`, `app/OldPath.tsx` | Top and bottom menu; redirects from old addresses |

Deleted: `BatchIssuePage.tsx` (Task 8), `IssuedPage.tsx` and `RevokePage.tsx` (Task 10), and their tests.

---

### Task 0: Commit round 1 of D-084 on its own

The working tree holds finished, tested work (notifications, timeline, sortable table) that is not part of the redesign. It includes migration `0034`.

**Files:** everything `git status` shows, except `.impeccable/` (tool state) and this plan.

- [ ] **Step 1: Check it is still green**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck`
Expected: 357 tests pass, no type errors.

- [ ] **Step 2: Check what is included**

Run: `git status --short`
Expected: only the 21 modified files and the untracked `CertTimeline.tsx`, `CertTimeline.test.ts`, `features/notifications/`, `usePopup.ts`, `services/notifications.ts`, `docs/ui-candidates.html`, `0034_notification_wording.sql`, `.impeccable/` and this plan. If anything else appears, stop and ask.

- [ ] **Step 3: Commit, then commit the plan**

```bash
git add -u
git add apps/web/src/components/CertTimeline.tsx apps/web/src/components/CertTimeline.test.ts apps/web/src/features/notifications apps/web/src/lib/usePopup.ts apps/web/src/services/notifications.ts docs/ui-candidates.html supabase/migrations/0034_notification_wording.sql
git commit -m "feat(web): notification bell, certificate timeline, sortable and selectable tables (D-084)"
git add docs/superpowers/plans/2026-12-23-teal-mint-set-1.md
git commit -m "docs(plan): add Teal Mint set 1 implementation plan"
```

Migration `0034` and its pgTAP test have not been run against a database. Note this in `PROGRESS.md` under round 1; it must be run with `supabase test db` before release.

---

### Task 1: Colour tokens for both themes

**Files:**
- Modify: `index.css`, `apps/web/vite.config.ts:14`, every `.tsx` the script touches, `components/ui/{Button,SectionLabel,StatCard,EmptyState,AvatarRail}.tsx`, `components/{BrandMark,ShareBox}.tsx`, `features/admin/GasTopUp.tsx`, `features/auth/idle.tsx`, `features/public/{CertCodesPanel,directory}.tsx`, `features/institution/templateLook.tsx`, `apps/web/index.html`, `apps/web/public/favicon.svg`
- Test: `theme.test.ts` (new)

**Interfaces:**
- Produces: Tailwind colours `paper, surface, surface-sunk, ink, ink-soft, muted, rule, field, primary, primary-hover, on-primary, brand, picked, seal, amber, void, on-void, focus, deep, on-dark, mint, veil`; CSS variables `--album-1..4` and `--album-1..4-ink`; the attribute `data-theme="light" | "dark"` on `<html>` or on any element.

- [ ] **Step 1: Let tests read `index.css`**

With `css: false`, vitest returns an empty string even for `?raw`. In `apps/web/vite.config.ts` replace `css: false,` with:

```ts
    css: { include: [/index\.css/] }, // theme.test.ts reads the real colour values
```

- [ ] **Step 2: Write the failing test** in `theme.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import css from './index.css?raw'

const sources = import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true })

/** `--name: value` pairs of one theme block. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  expect(start, `${selector} is in index.css`).toBeGreaterThan(-1)
  const open = css.indexOf('{', start)
  const body = css.slice(open, css.indexOf('}', open))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]))
}
const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const lum = (hex: string) => [1, 3, 5].reduce((sum, i, n) => sum + [0.2126, 0.7152, 0.0722][n]! * channel(parseInt(hex.slice(i, i + 2), 16) / 255), 0)
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }

const light = tokens(':root, [data-theme="light"]')
const themes = { light, dark: { ...light, ...tokens('[data-theme="dark"] {') } } as Record<string, Record<string, string>>

/** [text, background] pairs the site uses. ink-soft and the status colours are not used on brand or picked. */
const TEXT: [string, string][] = [
  ...['paper', 'surface', 'surface-sunk'].flatMap((bg) => ['ink', 'ink-soft', 'muted', 'seal', 'amber', 'void'].map((t): [string, string] => [t, bg])),
  ['ink', 'brand'], ['ink', 'picked'],
  ['on-primary', 'primary'], ['on-primary', 'primary-hover'], ['on-primary', 'seal'], ['on-void', 'void'],
  ['on-dark', 'deep'], ['mint', 'deep'],
  ['album-1-ink', 'album-1'], ['album-2-ink', 'album-2'], ['album-3-ink', 'album-3'], ['album-4-ink', 'album-4'],
]

describe.each(Object.keys(themes))('%s theme', (name) => {
  const t = themes[name]!
  it.each(TEXT)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5)
  })
  it.each(['paper', 'surface', 'surface-sunk'])('input borders and the focus ring are at least 3:1 on %s', (bg) => {
    expect(ratio(t.field!, t[bg]!)).toBeGreaterThanOrEqual(3)
    expect(ratio(t.focus!, t[bg]!)).toBeGreaterThanOrEqual(3)
  })
})

describe('source rules', () => {
  const lines = Object.entries(sources).filter(([f]) => !f.includes('.test.')).flatMap(([f, s]) => s.split('\n').map((l, i) => ({ at: `${f}:${i + 1}`, l })))
  const bad = (re: RegExp) => lines.filter(({ l }) => re.test(l)).map(({ at }) => at)
  it('themes switch by token, never by a dark: class', () => expect(bad(/["'`\s]dark:[a-z[]/)).toEqual([]))
  it('ink is not a background under white text', () => expect(bad(/(?<![\w/-])bg-ink(?![\w/-])[^"'`]*text-on-dark/)).toEqual([]))
  it('no solid block shadows', () => expect(bad(/shadow-\[[^\]]*var\(--ink\)/)).toEqual([]))
})
```

- [ ] **Step 3: Run it to see it fail**

Run: `pnpm -C apps/web exec vitest run src/theme.test.ts`
Expected: FAIL, `:root, [data-theme="light"] is in index.css`.

- [ ] **Step 4: Replace the token block** (`index.css:18-36`)

```css
/* DESIGN_SYSTEM.md §2: the only place colour values live (Teal Mint, D-085). theme.test.ts checks every pair. */
:root, [data-theme="light"] {
  color-scheme: light;
  --surface: #F0FDFA;       /* page ground */
  --paper: #FFFFFF;         /* cards, tables, inputs */
  --surface-sunk: #DDF3EE;
  --ink: #0B3D3B;
  --ink-soft: #3A6663;      /* not on brand or picked: 4.35:1 there */
  --muted: #3A6663;
  --rule: #C5E8E3;          /* dividers */
  --field: #2F827B;         /* input and control borders */
  --primary: #115E59;
  --primary-hover: #0B3D3B;
  --on-primary: #FFFFFF;
  --brand: #5EEAD4;         /* heading bands, selected tab */
  --picked: #CFFAFE;        /* ticked rows */
  --seal: #115E59;          /* verified */
  --amber: #8A5300;
  --void: #A3182C;
  --on-void: #FFFFFF;
  --focus: #0B3D3B;
  --focus-gap: #FFFFFF;
  --shadow-soft: 0 1px 2px rgb(11 61 59 / 0.06), 0 8px 24px rgb(11 61 59 / 0.07);
}
/* Screen only, so a page printed from the dark theme comes out light. */
@media screen {
  [data-theme="dark"] {
    color-scheme: dark;
    --surface: #062423;
    --paper: #0B3D3B;
    --surface-sunk: #0F4A47;
    --ink: #F0FDFA;
    --ink-soft: #A5CFCA;
    --muted: #A5CFCA;
    --rule: #1F5B57;
    --field: #5AA39B;
    --primary: #5EEAD4;
    --primary-hover: #99F6E4;
    --on-primary: #0B3D3B;
    --brand: #115E59;
    --picked: #115E59;
    --seal: #5EEAD4;
    --amber: #F5C669;
    --void: #FFA3A3;
    --on-void: #3D0710;
    --focus: #F0FDFA;
    --focus-gap: #062423;
    --shadow-soft: 0 8px 24px rgb(0 0 0 / 0.28);
  }
}
/* The same in both themes. */
:root {
  --deep: #0B3D3B;          /* large dark areas: drawer, footer, cover band */
  --on-dark: #FFFFFF;
  --mint: #5EEAD4;          /* accent on deep */
  --veil: rgb(4 26 25 / 0.55);
  --album-1: #5EEAD4; --album-1-ink: #0B3D3B;
  --album-2: #CFFAFE; --album-2-ink: #0B3D3B;
  --album-3: #14B8A6; --album-3-ink: #0B3D3B;
  --album-4: #115E59; --album-4-ink: #FFFFFF;
  --r-sm: 8px;
  --r-md: 12px;             /* inputs; buttons are capsules */
  --r-lg: 18px;             /* cards */
}
```

`album-*` and `deep` live outside the two theme blocks, so the test must merge them in. Change its `light` line to:

```ts
const fixed = tokens('/* The same in both themes. */')
const light = { ...fixed, ...tokens(':root, [data-theme="light"]') }
```

The spec's dark theme puts `#FFFFFF` on heading bands and picked rows; this plan uses `--ink` (`#F0FDFA`, 7.27:1) there so no extra token is needed. The difference is not visible.

- [ ] **Step 5: Expose the new tokens and soften the shadows**

In `@theme inline` after `--color-on-dark`:

```css
  --color-field: var(--field);
  --color-primary: var(--primary);
  --color-primary-hover: var(--primary-hover);
  --color-on-primary: var(--on-primary);
  --color-picked: var(--picked);
  --color-on-void: var(--on-void);
  --color-deep: var(--deep);
  --color-mint: var(--mint);
  --color-veil: var(--veil);
  --shadow-card: 0 0 0 1px var(--rule), var(--shadow-soft);
```

Delete `--shadow-card`, `--shadow-press` and their comment from the plain `@theme` block. If `grep -rn "shadow-press" apps/web/src --include=*.tsx` finds a use, replace that class with `shadow-card`.

Replace the matching rules further down:

```css
html { background: var(--surface); }                 /* was var(--paper); keep the other lines of the rule */
:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px; box-shadow: 0 0 0 3px var(--focus-gap); }
.on-dark :focus-visible { outline-color: var(--mint); box-shadow: 0 0 0 3px var(--deep); }
html { caret-color: var(--ink); scrollbar-color: var(--field) var(--surface); }
::-webkit-scrollbar-thumb { background: var(--field); border: 3px solid var(--surface); border-radius: 999px; }
::-webkit-scrollbar-track { background: var(--surface); }
```

`.skel-block::after`: change the sweep to `linear-gradient(90deg, transparent, color-mix(in oklab, var(--paper) 55%, transparent), transparent)`. This is a loading shimmer, not a background for text.

`.chip-press` (four rules) becomes:

```css
.chip-press { box-shadow: 0 0 0 1px var(--field); background: var(--paper); transition: background-color 150ms ease-out; }
@media (hover: hover) { .chip-press:hover:not([aria-pressed="true"]) { background: var(--surface); } }
.chip-press[aria-pressed="true"] { background: transparent; }
```

In `@media print` change `border: 1px solid var(--ink)` to `var(--rule)`.

- [ ] **Step 6: Rename the classes with a one-off script**

`--ink` was both text and button background. In the dark theme it is a light colour, so every `bg-ink` behind white text has to change. Save this **outside the repo** as `$TMPDIR/migrate-tokens.mjs`; it is not committed. It has been tried on a copy of `src`: 76 files change and nothing in the scan of Step 2 is left except the lines handled in Step 7.

```js
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const root = process.argv[2]
const files = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.tsx') && !f.includes('.test.') && !f.endsWith('templateLook.tsx'))
// Big dark areas: dark in both themes. [file, text before, text after]; each must be found once.
const DEEP = [
  ['app/ZoneNav.tsx', 'rounded-r-[2rem] bg-ink', 'rounded-r-[2rem] bg-deep'],
  ['components/ui/StatCard.tsx', 'on-dark bg-ink', 'on-dark bg-deep'],
  ['features/public/HomePage.tsx', 'on-dark bg-ink', 'on-dark bg-deep'],
  ['features/public/CertCodesPanel.tsx', 'rounded-md bg-ink text-on-dark', 'rounded-md bg-deep text-on-dark'],
  ['features/public/directory.tsx', 'rounded-t-lg bg-ink', 'rounded-t-lg bg-deep'],
  ['features/me/ProfilePage.tsx', 'rounded-lg bg-ink p-5', 'on-dark rounded-lg bg-deep p-5'],
  ['features/auth/DemoPicker.tsx', 'border-amber bg-ink', 'border-amber bg-deep'],
  ['components/ProfileHero.tsx', 'h-14 bg-ink', 'h-14 bg-deep'],
  ['components/ProfileCover.tsx', 'bg-ink text-on-dark', 'bg-deep text-on-dark'],
  ['components/FileTypeTiles.tsx', 'bg-ink text-on-dark', 'bg-deep text-on-dark'],
]
const seen = new Set()
const has = (s, c) => new RegExp(`(?<![\\w:/-])${c}(?![\\w/-])`).test(s)
const swap = (s, a, b) => s.replace(new RegExp(`(?<![\\w:/-])${a}(?![\\w/-])`, 'g'), b)
function classes(s) {
  if (/(?<![\w/-])bg-ink(?![\w/-])/.test(s) && s.includes('text-on-dark'))
    s = s.replace(/(?<![\w/-])bg-ink(?![\w/-])/g, 'bg-primary').replaceAll('text-on-dark', 'text-on-primary').replaceAll('hover:bg-ink-soft', 'hover:bg-primary-hover')
  if (s.includes('bg-void')) s = s.replaceAll('text-on-dark', 'text-on-void')
  if (s.includes('bg-seal')) s = s.replaceAll('text-on-dark', 'text-on-primary')
  if (has(s, 'border-ink')) {
    if (/(?<![\w-])border-(t|b|y|l-2)(?![\w-])/.test(s) && !has(s, 'border')) s = swap(s, 'border-ink', 'border-rule')
    else if (has(s, 'border') || has(s, 'border-2')) s = swap(s, 'border-ink', 'border-field')
  }
  if (s.includes('shadow-card') && has(s, 'bg-surface')) s = swap(s, 'bg-surface', 'bg-paper')
  if (/inline-flex min-h-1[0-9]/.test(s)) s = swap(s, 'rounded-md', 'rounded-full')
  return s
}
for (const f of files) {
  const path = join(root, f), name = f.replaceAll('\\', '/')
  const old = readFileSync(path, 'utf8')
  let t = old
  for (const [file, a, b] of DEEP) if (file === name && t.split(a).length === 2) { t = t.replace(a, b); seen.add(file) }
  t = t.replace(/backdrop:bg-ink\/\d+/g, 'backdrop:bg-veil').replaceAll('bg-ink/50', 'bg-veil')
  t = t.split('\n').map((l) => /^\s*(\/\/|\*|\/\*)/.test(l) ? l : l.replace(/(["'`])((?:(?!\1).)*)\1/g, (_m, q, s) => q + classes(s) + q)).join('\n')
  if (t !== old) writeFileSync(path, t)
}
const missed = DEEP.filter(([f]) => !seen.has(f)).map(([f]) => f)
if (missed.length) { console.error('not found:', missed); process.exit(1) }
```

Run once only: `node "$TMPDIR/migrate-tokens.mjs" apps/web/src && git diff --stat | tail -1`
Expected: about 76 files changed, exit code 0. `templateLook.tsx` is skipped on purpose.

- [ ] **Step 7: Edit by hand what the script cannot decide**

```tsx
// components/ui/Button.tsx, LOOK (and its comment: "capsule buttons"). rounded-md became rounded-full by script.
  primary: 'bg-primary text-on-primary enabled:hover:bg-primary-hover',
  secondary: 'border border-field bg-paper text-ink enabled:hover:bg-surface',
  brand: 'bg-brand text-ink enabled:hover:brightness-95',

// components/ui/SectionLabel.tsx, TONE
  grey: 'bg-surface-sunk text-ink',

// components/ui/StatCard.tsx, TONE (white card on a mint page)
const TONE = { grey: 'bg-paper text-ink', brand: 'bg-brand text-ink', dark: 'on-dark bg-deep text-on-dark' } as const
// and the note line: soft text is too weak on brand
{note && <p className={tone === 'dark' ? 'text-on-dark/80' : tone === 'brand' ? 'text-ink' : 'text-ink-soft'}>{note}</p>}

// components/ui/EmptyState.tsx, wrapper
<div role="status" className="flex flex-col items-start gap-3 rounded-lg bg-paper p-6 shadow-card">

// components/ui/AvatarRail.tsx:20
<span className={`${CIRCLE} transition-transform duration-150 ease-out group-hover:-translate-y-1`}>

// features/institution/templateLook.tsx: a certificate drawing stays light in the dark theme
<span aria-hidden="true" data-theme="light" className="relative block aspect-[842/595] w-full overflow-hidden rounded-sm bg-paper">
```

- `features/public/directory.tsx:126`: delete the `hover:shadow-[...]` class from `card`.
- `features/auth/idle.tsx:116` and `features/public/CertCodesPanel.tsx:10`: `text-brand` becomes `text-mint` (both sit on `deep`).
- `components/BrandMark.tsx`: `var(--ink)` becomes `var(--deep)`, `var(--brand)` becomes `var(--mint)`. `components/ProfileHero.tsx:22`: `var(--brand)` becomes `var(--mint)`.
- `components/ShareBox.tsx:13-14` and `features/admin/GasTopUp.tsx:33`: a QR code must stay dark on white. Read `--deep` instead of `--ink`, and `--on-dark` instead of `--paper`.
- `apps/web/public/favicon.svg`: `#191A23` becomes `#0B3D3B`, `#B9FF66` becomes `#5EEAD4`. `apps/web/index.html:9`: theme-color becomes `#F0FDFA`.

- [ ] **Step 8: Run tests, types and build**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm -C apps/web build`
Expected: all pass. If a scan test names a line, fix that line; do not add an exception.

- [ ] **Step 9: Look at both themes**

Start `web-demo` (port 5176). Open `/`, `/verify`, `/me/documents`, `/admin/dashboard` and `/institution/<demo id>/issued`; in the console run `document.documentElement.dataset.theme = 'dark'` and look again. Expected: no text that cannot be read, QR codes still dark on white.

- [ ] **Step 10: Commit**

```bash
git add apps/web && git commit -m "feat(web): Teal Mint colour tokens for light and dark (D-085)"
```

---

### Task 2: Fonts

**Files:**
- Create: `assets/fonts/instrument-sans-latin.woff2`, `instrument-sans-latin-ext.woff2`, `instrument-serif-latin-italic.woff2`, `OFL-Instrument-Sans.txt`, `OFL-Instrument-Serif.txt`
- Delete: `assets/fonts/space-grotesk-latin.woff2`, `space-grotesk-latin-ext.woff2`, `OFL-Space-Grotesk.txt`
- Modify: `index.css:13-16,55-58`, `app/ZoneNav.tsx:58`, `components/ui/StatCard.tsx`

**Interfaces:**
- Produces: the class `font-serif`, always written together with `italic`.

- [ ] **Step 1: Download the two font packages** (npm registry, OFL-1.1, about 300 KB; nothing is added to `package.json`)

```bash
D=$(mktemp -d) && cd "$D" && npm pack @fontsource-variable/instrument-sans @fontsource/instrument-serif
for f in *.tgz; do mkdir "x-$f" && tar -xzf "$f" -C "x-$f"; done
ls x-*/package/files | grep -E "sans-latin(-ext)?-wght-normal.woff2|serif-latin-400-italic.woff2"; ls x-*/package/LICENSE; grep '"license"' x-*/package/package.json
```

Expected: three font files, two licence files, `OFL-1.1` twice. Stop if the licence differs.

- [ ] **Step 2: Copy them in** under the names above, with each `LICENSE` as its `OFL-*.txt`, and `git rm` the three Space Grotesk files.

- [ ] **Step 3: Replace the Space Grotesk rules in `index.css`**

Keep the two existing `unicode-range` lines as they are and change what precedes them:

```css
@font-face { font-family: "Instrument Sans"; font-style: normal; font-weight: 400 700; font-display: swap; src: url("./assets/fonts/instrument-sans-latin-ext.woff2") format("woff2");
@font-face { font-family: "Instrument Sans"; font-style: normal; font-weight: 400 700; font-display: swap; src: url("./assets/fonts/instrument-sans-latin.woff2") format("woff2");
/* Logo and large numerals only (DESIGN_SYSTEM §3): it has no Thai. */
@font-face { font-family: "Instrument Serif"; font-style: italic; font-weight: 400; font-display: swap; src: url("./assets/fonts/instrument-serif-latin-italic.woff2") format("woff2"); }
```

```css
  /* Instrument Sans has no Thai glyphs: Thai falls through to Noto Sans Thai per character */
  --font-display: "Instrument Sans", "Noto Sans Thai", system-ui, sans-serif;
  --font-sans: "Instrument Sans", "Noto Sans Thai", system-ui, sans-serif;
  --font-serif: "Instrument Serif", Georgia, serif;
```

- [ ] **Step 4: Use the serif** in the two shared places

```tsx
// app/ZoneNav.tsx, logo link: replace `font-display text-xl font-bold` with
font-serif text-3xl italic
// components/ui/StatCard.tsx, value: numbers only, because a string value may contain Thai
<p className={`text-[2.5rem] leading-tight tabular ${typeof value === 'number' ? 'font-serif italic' : 'font-display'}`}>
```

- [ ] **Step 5: Check and commit**

Run: `grep -rni "space.grotesk" apps/web/src apps/web/index.html; pnpm -C apps/web test && pnpm -C apps/web build`
Expected: grep prints nothing; tests and build pass. In `web-demo`, `document.fonts.check('16px "Instrument Sans"')` is `true` and no request leaves the site.

```bash
git add -A apps/web && git commit -m "feat(web): self-host Instrument Sans and Instrument Serif"
```

---

### Task 3: Light, dark or the device's theme

**Files:**
- Create: `apps/web/public/theme.js`, `lib/theme.ts`, `lib/theme.test.ts`
- Modify: `apps/web/index.html`, `components/ProfileMenu.tsx`, `components/ProfileMenu.test.tsx`, `features/public/LegalPage.tsx:264`, `GLOSSARY.md` §7

**Interfaces:**
- Produces: `type Theme = 'light' | 'dark' | 'system'`, `getTheme(): Theme`, `setTheme(t: Theme): void`; window event `certchain-theme` with `detail: Theme`.

- [ ] **Step 1: Write the failing test** `lib/theme.test.ts`

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import script from '../../public/theme.js?raw'
import { getTheme, setTheme } from './theme'

let deviceDark = false
let deviceChanged = () => {}
let off = new AbortController()
/** The real file runs once per page; its listeners are removed after each test. */
function runScript() {
  vi.mocked(window.addEventListener).mockRestore?.() // a second run in one test
  const add = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string, fn: EventListenerOrEventListenerObject) => add(type, fn, { signal: off.signal }))
  new Function(script)()
}

beforeEach(() => {
  deviceDark = false
  off = new AbortController()
  localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ get matches() { return deviceDark }, addEventListener: (_: string, fn: () => void) => { deviceChanged = fn } }))
  document.head.innerHTML = '<meta name="theme-color" content="">'
})
afterEach(() => { off.abort(); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete document.documentElement.dataset.theme })

const shown = () => document.documentElement.dataset.theme

describe('theme', () => {
  it('follows the device until a theme is chosen, then remembers the choice', () => {
    runScript()
    expect(shown()).toBe('light')
    deviceDark = true
    deviceChanged()
    expect(shown()).toBe('dark')
    setTheme('light')
    expect(shown()).toBe('light')
    expect(getTheme()).toBe('light')
    expect(document.querySelector('meta[name=theme-color]')).toHaveAttribute('content', '#F0FDFA')
    runScript() // the next visit
    expect(shown()).toBe('light')
    setTheme('system')
    expect(shown()).toBe('dark')
    expect(localStorage.getItem('certchain-theme')).toBeNull()
  })
  it('ignores an unknown stored value', () => {
    localStorage.setItem('certchain-theme', 'purple')
    runScript()
    expect(shown()).toBe('light')
    expect(getTheme()).toBe('system')
  })
  // Last: the choice stays in the module's memory when storage is blocked.
  it('still switches for this visit when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    runScript()
    expect(shown()).toBe('light')
    setTheme('dark')
    expect(shown()).toBe('dark')
    expect(getTheme()).toBe('dark')
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm -C apps/web exec vitest run src/lib/theme.test.ts`
Expected: FAIL, cannot resolve `../../public/theme.js`.

- [ ] **Step 3: Write `apps/web/public/theme.js`**

```js
// Sets the theme before the first paint. A file of our own rather than an inline script, so the CSP stays strict (vercel.json).
// Shares the key and the event name with src/lib/theme.ts.
(function () {
  var KEY = 'certchain-theme'
  var device = window.matchMedia('(prefers-color-scheme: dark)')
  var choice = read()
  function read() { try { return localStorage.getItem(KEY) } catch (e) { return null } }
  function apply() {
    var theme = choice === 'light' || choice === 'dark' ? choice : device.matches ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    var bar = document.querySelector('meta[name="theme-color"]')
    if (bar) bar.setAttribute('content', theme === 'dark' ? '#062423' : '#F0FDFA')
  }
  apply()
  device.addEventListener('change', apply)
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { choice = read(); apply() } }) // another tab
  window.addEventListener('certchain-theme', function (e) { choice = e.detail; apply() })
})()
```

In `index.html`, directly after the `theme-color` line: `<script src="/theme.js"></script>`.

- [ ] **Step 4: Write `lib/theme.ts`**

```ts
export type Theme = 'light' | 'dark' | 'system'
const KEY = 'certchain-theme'
const valid = (v: unknown): Theme => (v === 'light' || v === 'dark' ? v : 'system')
let blocked: Theme | null = null // the choice for this visit when storage cannot be used

export function getTheme(): Theme {
  if (blocked) return blocked
  try { return valid(localStorage.getItem(KEY)) } catch { return 'system' }
}

/** public/theme.js listens for the event and paints. */
export function setTheme(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme)
    blocked = null
  } catch { blocked = theme }
  window.dispatchEvent(new CustomEvent('certchain-theme', { detail: theme }))
}
```

Run the test again. Expected: PASS.

- [ ] **Step 5: Write the failing menu test**, inside `describe('ProfileMenu')`

```tsx
  it('offers light, dark and the device theme', async () => {
    const user = userEvent.setup()
    renderMenu(10)
    await user.click(screen.getByRole('button', { name: /^บัญชีของฉัน/ }))
    const group = screen.getByRole('group', { name: 'ธีม' })
    expect(within(group).getByRole('radio', { name: 'ตามเครื่อง' })).toBeChecked()
    await user.click(within(group).getByRole('radio', { name: 'มืด' }))
    expect(within(group).getByRole('radio', { name: 'มืด' })).toBeChecked()
    expect(localStorage.getItem('certchain-theme')).toBe('dark')
    localStorage.clear()
  })
```

Import `within` from Testing Library. Run `vitest run src/components/ProfileMenu.test.tsx`; expected: FAIL, no group "ธีม".

- [ ] **Step 6: Add the picker to `ProfileMenu.tsx`**, rendered just before `<IdleBar />`

```tsx
const THEMES: [Theme, string][] = [['light', 'สว่าง'], ['dark', 'มืด'], ['system', 'ตามเครื่อง']]

function ThemePicker() {
  const [theme, setChoice] = useState(getTheme)
  return (
    <fieldset className="border-t border-rule px-5 py-4">
      <legend className="float-left mb-2 w-full text-ink-soft">ธีม</legend>
      <div className="clear-both grid grid-cols-3 gap-1 rounded-full border border-field p-1">
        {THEMES.map(([value, label]) => (
          <label key={value} className="grid min-h-11 cursor-pointer place-items-center rounded-full font-medium transition-colors duration-150 hover:bg-surface has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus">
            <input type="radio" name="theme" className="sr-only" checked={theme === value} onChange={() => { setTheme(value); setChoice(value) }} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
```

`import { getTheme, setTheme, type Theme } from '../lib/theme'`.

- [ ] **Step 7: Tell people what is stored**

`LegalPage.tsx`, last bullet of the `storage` section: `เช่น การย่อแถบเมนู และโหมดเดโม` becomes `ธีมที่เลือก และโหมดเดโม`. `GLOSSARY.md` §7: add `| ตัวเลือกสีของเว็บในเมนูโปรไฟล์ | ธีม: สว่าง / มืด / ตามเครื่อง | \`theme\` | 2026-12-23 |`.

- [ ] **Step 8: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm -C apps/web build && ls apps/web/dist/theme.js`
Expected: all pass, the file exists. In `web-demo` choose มืด and reload: no light flash. Print preview is light.

```bash
git add apps/web GLOSSARY.md && git commit -m "feat(web): choose light, dark or device theme"
```

---

### Task 4: Shared components for the institution pages

**Files:**
- Create: `components/ui/SearchForm.tsx`
- Modify: `components/ui/Dialog.tsx`, `components/ui/DataTable.tsx`, `index.css`, imports in `features/institution/{IssuedPage,RevokePage,InstitutionDashboardPage}.tsx`
- Test: `components/ui/ui.test.tsx`

**Interfaces:**
- Produces: `<Dialog side>`; `<DataTable pageSize={20}>`; `<SearchForm label placeholder onSearch initial?>` in `components/ui/SearchForm.tsx`.

- [ ] **Step 1: Write the failing tests** in `ui.test.tsx`

```tsx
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
    expect(screen.getByRole('button', { name: 'ถัดไป' })).toBeDisabled()
    rerender(table(3))
    expect(cells()).toEqual(['r3'])
    await user.click(screen.getByRole('button', { name: 'ชื่อ' })) // sorting goes back to page 1
    expect(cells()).toEqual(['r3', 'r2'])
    rerender(table(2))
    expect(screen.queryByRole('button', { name: 'ถัดไป' })).toBeNull()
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
```

Import `Dialog` if the file does not already. Run `vitest run src/components/ui/ui.test.tsx`; expected: 3 failures.

- [ ] **Step 2: `Dialog.tsx`**

```tsx
/** `side`: a panel on the right, full screen on a phone (certificate details). */
export function Dialog({ open, title, onClose, children, side = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const titleId = useId()
```

Use `aria-labelledby={titleId}` and `id={titleId}`, import `useId`, and set:

```tsx
      className={`auth-pop overflow-y-auto overscroll-contain bg-paper p-6 text-ink shadow-card backdrop:bg-veil md:p-8 ${side
        ? 'side-panel ml-auto mr-0 my-0 h-dvh max-h-none w-full max-w-none sm:w-[30rem] sm:rounded-l-lg'
        : 'm-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] rounded-lg'}`}>
```

Run `grep -rn "dialog-title" apps/web/src`; point any other use at the accessible name instead.

`index.css`, after the `.auth-pop` rules, and inside the reduced-motion block next to the other keyframes:

```css
@keyframes panel-in { from { opacity: 0; transform: translate3d(32px, 0, 0); } to { opacity: 1; transform: none; } }
.side-panel[open] { animation-name: panel-in; }
/* reduced motion: */
  @keyframes panel-in { from { opacity: 0; } to { opacity: 1; } }
```

- [ ] **Step 3: `DataTable.tsx`**

Add `pageSize` to the props (`pageSize?: number`, doc comment: `Shows this many rows at a time. The page must hold the whole list.`) and replace the line that computes `rows`:

```tsx
  const [page, setPage] = useState(0)
  const sorted = sort ? sortRows(unsorted, given[sort.col]?.sort, sort.desc) : unsorted
  const pages = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1
  const at = Math.min(page, pages - 1) // rows can disappear under an open page (search, revoke)
  const rows = pageSize ? sorted.slice(at * pageSize, (at + 1) * pageSize) : sorted
```

In the sort button call `setPage(0)` before `setSort(...)`. In both `<tr>` of the body, replace `border-ink`/`border-field` with `border-rule` and spread the mark; keep the other classes:

```tsx
  const mark = (r: T, i: number) => (select?.picked.has(rowKey(r, i)) ? { 'data-picked': '' } : {})
  // <tr key=… {...mark(r, i)} className="border-t border-rule data-picked:bg-picked …">
```

Wrap both returns so the pager follows the table:

```tsx
  const pager = pages > 1 && (
    <nav aria-label={`เลื่อนหน้า ${caption}`} className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" disabled={at === 0} onClick={() => setPage(at - 1)}>ก่อนหน้า</Button>
      <span aria-live="polite" className="tabular">หน้า {at + 1} / {pages}</span>
      <Button variant="secondary" disabled={at + 1 >= pages} onClick={() => setPage(at + 1)}>ถัดไป</Button>
    </nav>
  )
  // return (<div className="flex min-w-0 flex-col gap-4"><div className="relative overflow-x-auto …">…</div>{pager}</div>)
```

`index.css`:

```css
/* Some status and soft colours are too weak on a ticked row: symbol and word still tell the status (DESIGN_SYSTEM §2). */
[data-picked] :is(.text-seal, .text-amber, .text-void, .text-ink-soft) { color: inherit; }
```

- [ ] **Step 4: Move `SearchForm`** (`IssuedPage.tsx:24-36`) unchanged into `components/ui/SearchForm.tsx`, importing `useState, type FormEvent` and `./Button`. Update the three pages that import it from `./IssuedPage`.

- [ ] **Step 5: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck`
Expected: all pass.

```bash
git add apps/web && git commit -m "feat(web): side panel, table paging and shared search form"
```

---

### Task 5: Read every certificate and group it into albums

**Files:**
- Create: `features/institution/albums.ts`, `features/institution/albums.test.ts`, `services/certificates.test.ts`
- Modify: `services/certificates.ts`, `lib/demo.ts:211`

**Interfaces:**
- Consumes: `IssuedCert`, `CertStatus` from `services/certificates.ts`.
- Produces:
  - `listAllIssued(institutionId: string): Promise<IssuedCert[]>`, newest first. Query key everywhere: `['issued', instId]`.
  - `activityKey(name: string): string`
  - `filterCerts(certs: IssuedCert[], f: { q: string; status: string }): IssuedCert[]`
  - `albumsOf(certs: IssuedCert[]): Album[]` with `Album = { name: string; certs: IssuedCert[]; latest: string | null; note: { status: CertStatus; count: number } | null }`
  - `coverOf(name: string): 1 | 2 | 3 | 4`

- [ ] **Step 1: Write the failing tests**

`features/institution/albums.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { CertStatus, IssuedCert } from '../../services/certificates'
import { activityKey, albumsOf, coverOf, filterCerts } from './albums'

const cert = (id: string, activity_name: string, day: number, status: CertStatus = 'verified', recipient_name = 'สมหญิง ใจดี'): IssuedCert =>
  ({ id, activity_name, status, recipient_name, student_email: null, issued_at: null, created_at: `2026-10-${String(day).padStart(2, '0')}T00:00:00Z` })

describe('albumsOf', () => {
  it('joins names that differ only in spaces, keeps other spellings apart, newest activity first', () => {
    const albums = albumsOf([cert('a', 'ค่ายวิทย์', 1), cert('b', ' ค่ายวิทย์  ', 3), cert('c', 'ค่าย วิทย์', 5), cert('d', 'อบรม  AI', 2), cert('e', 'อบรม AI', 2)])
    expect(albums.map((a) => [a.name, a.certs.length])).toEqual([['ค่าย วิทย์', 1], ['ค่ายวิทย์', 2], ['อบรม AI', 2]])
    expect(albums[1]!.latest).toBe('2026-10-03T00:00:00Z')
  })
  it('notes only the most urgent matter', () => {
    const note = (...s: CertStatus[]) => albumsOf(s.map((x, i) => cert(String(i), 'ก', 1, x)))[0]!.note
    expect(note('revoked', 'unclaimed', 'pending', 'failed', 'failed')).toEqual({ status: 'failed', count: 2 })
    expect(note('revoked', 'unclaimed', 'pending')).toEqual({ status: 'pending', count: 1 })
    expect(note('revoked', 'unclaimed')).toEqual({ status: 'unclaimed', count: 1 })
    expect(note('verified', 'revoked')).toEqual({ status: 'revoked', count: 1 })
    expect(note('verified')).toBeNull()
  })
})

describe('filterCerts', () => {
  const all = [cert('a', 'Camp', 1), cert('b', 'อบรม', 1, 'failed', 'Somchai Dee')]
  it('finds an activity or a recipient, ignoring case, and combines with the status', () => {
    expect(filterCerts(all, { q: 'cAMP', status: '' }).map((c) => c.id)).toEqual(['a'])
    expect(filterCerts(all, { q: ' somchai ', status: '' }).map((c) => c.id)).toEqual(['b'])
    expect(filterCerts(all, { q: 'somchai', status: 'verified' })).toEqual([])
    expect(filterCerts(all, { q: '', status: 'failed' }).map((c) => c.id)).toEqual(['b'])
    expect(filterCerts(all, { q: '', status: '' })).toHaveLength(2)
  })
})

it('activityKey trims and joins spaces', () => expect(activityKey('  ค่าย \n วิทย์ ')).toBe('ค่าย วิทย์'))
it('coverOf gives the same name the same colour and uses all four', () => {
  expect(coverOf('ค่ายวิทย์')).toBe(coverOf('ค่ายวิทย์'))
  expect(new Set(Array.from({ length: 40 }, (_, i) => coverOf(`กิจกรรม ${i}`)))).toEqual(new Set([1, 2, 3, 4]))
})
```

`services/certificates.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listAllIssued } from './certificates'

type Row = { id: string; created_at: string; metadata: unknown }
const db = vi.hoisted(() => ({ rows: [] as unknown[], cap: 1000, count: null as number | null, error: null as Error | null, orders: [] as unknown[][] }))
vi.mock('../lib/supabase', () => {
  const query = {
    select: () => query, eq: () => query,
    order: (...a: unknown[]) => { db.orders.push(a); return query },
    range: async (from: number, to: number) => ({ data: db.error ? null : db.rows.slice(from, Math.min(to + 1, from + db.cap)), error: db.error, count: db.count ?? db.rows.length }),
  }
  return { supabase: { from: () => query } }
})
const row = (i: number): Row => ({ id: String(i), created_at: String(i).padStart(5, '0'), metadata: { recipient_name: `คน ${i}` } })

beforeEach(() => { Object.assign(db, { rows: [], cap: 1000, count: null, error: null, orders: [] }) })

describe('listAllIssued', () => {
  it('reads past 1,000 rows, each once, newest first', async () => {
    db.rows = Array.from({ length: 2345 }, (_, i) => row(i))
    const got = await listAllIssued('i1')
    expect(got).toHaveLength(2345)
    expect(new Set(got.map((c) => c.id)).size).toBe(2345)
    expect(got[0]).toMatchObject({ id: '2344', recipient_name: 'คน 2344' })
    expect(db.orders.slice(0, 2)).toEqual([['created_at', { ascending: true }], ['id', { ascending: true }]])
  })
  it('works when the server sends smaller pages than asked for', async () => {
    db.cap = 400
    db.rows = Array.from({ length: 900 }, (_, i) => row(i))
    expect(await listAllIssued('i1')).toHaveLength(900)
  })
  it('fails rather than returning an incomplete list', async () => {
    db.rows = [row(1)]
    db.count = 5
    await expect(listAllIssued('i1')).rejects.toThrow()
    db.error = new Error('down')
    await expect(listAllIssued('i1')).rejects.toThrow('down')
  })
  it('returns nothing for an institution without certificates, and an empty name for old metadata', async () => {
    expect(await listAllIssued('i1')).toEqual([])
    db.rows = [{ ...row(1), metadata: null }]
    expect((await listAllIssued('i1'))[0]!.recipient_name).toBe('')
  })
})
```

Run: `pnpm -C apps/web exec vitest run src/features/institution/albums.test.ts src/services/certificates.test.ts`
Expected: FAIL, `./albums` missing and `listAllIssued is not a function`.

- [ ] **Step 2: `albums.ts`**

```ts
import type { CertStatus, IssuedCert } from '../../services/certificates'

export type Album = { name: string; certs: IssuedCert[]; latest: string | null; note: { status: CertStatus; count: number } | null }

/** One activity = one name after trimming and joining spaces. Different spellings stay apart. */
export const activityKey = (name: string): string => name.trim().replace(/\s+/g, ' ')

/** What an album points out: only the first of these that it has. */
const NOTES: CertStatus[] = ['failed', 'pending', 'unclaimed', 'revoked']

export function filterCerts(certs: IssuedCert[], { q, status }: { q: string; status: string }): IssuedCert[] {
  const needle = activityKey(q).toLowerCase()
  return certs.filter((c) => (!status || c.status === status)
    && (!needle || activityKey(c.activity_name).toLowerCase().includes(needle) || activityKey(c.recipient_name).toLowerCase().includes(needle)))
}

export function albumsOf(certs: IssuedCert[]): Album[] {
  const groups = new Map<string, IssuedCert[]>()
  for (const c of certs) {
    const key = activityKey(c.activity_name)
    const group = groups.get(key)
    if (group) group.push(c); else groups.set(key, [c])
  }
  return [...groups].map(([name, list]): Album => {
    const status = NOTES.find((s) => list.some((c) => c.status === s))
    return {
      name, certs: list,
      latest: list.reduce<string | null>((max, c) => (c.created_at && (!max || c.created_at > max) ? c.created_at : max), null),
      note: status ? { status, count: list.filter((c) => c.status === status).length } : null,
    }
  }).sort((a, b) => (b.latest ?? '').localeCompare(a.latest ?? ''))
}

/** Cover colour (--album-1..4) from the name, so an activity keeps its colour. It carries no meaning and may repeat. */
export function coverOf(name: string): 1 | 2 | 3 | 4 {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return ((h % 4) + 1) as 1 | 2 | 3 | 4
}
```

- [ ] **Step 3: `services/certificates.ts`**

Replace the select string in `listIssued` with `ISSUED_FIELDS`, its row mapping with `data.map(toIssued)`, and add:

```ts
const ISSUED_FIELDS = 'id, student_email, activity_name, status, issued_at, created_at, metadata, ipfs_cid, mime_type, revoke_reason, revoked_at'
function toIssued({ metadata, ...r }: Omit<IssuedCert, 'recipient_name'> & { metadata: unknown }): IssuedCert {
  const name = (metadata as { recipient_name?: unknown } | null)?.recipient_name
  return { ...r, recipient_name: typeof name === 'string' ? name : '' }
}

/** PostgREST returns at most 1,000 rows a call (supabase/config.toml max_rows). */
const READ_ROWS = 1000

/**
 * Every certificate of the institution this person may see (RLS: issuers only their own), newest first.
 * Reads oldest first so a certificate issued meanwhile lands at the end and shifts no page. Throws rather than return part of the list.
 * ponytail: fine for a few thousand per institution; group in the database beyond that (spec §5.1).
 */
export async function listAllIssued(institutionId: string): Promise<IssuedCert[]> {
  if (DEMO) return demo.listAllIssued()
  const rows: IssuedCert[] = []
  for (;;) {
    const { data, error, count } = await supabase.from('certificates').select(ISSUED_FIELDS, { count: 'exact' }).eq('institution_id', institutionId)
      .order('created_at', { ascending: true }).order('id', { ascending: true }).range(rows.length, rows.length + READ_ROWS - 1)
    if (error) throw error
    rows.push(...data.map(toIssued))
    if (count !== null && rows.length >= count) return rows.reverse()
    if (count === null || data.length === 0) throw new Error('issued list incomplete')
  }
}
```

- [ ] **Step 4: `lib/demo.ts`**, next to `listIssued`

```ts
  /** Issuers see only their own (RLS in the real app); in the demo the issuer "issued" every other one. */
  async listAllIssued(): Promise<IssuedCert[]> {
    return issued.filter((_, i) => demoRole() !== 'issuer' || i % 2 === 0).map((c) => ({ ...c }))
  },
```

The parity changes when a certificate is added at the front, so an issuer would lose sight of old ones after each issue. This already happens today and only in demo data; the e2e flow in Task 11 issues one certificate, which is index 0 and therefore visible.

Give the demo albums something to show by adding rows to `issued` after `c4`:

```ts
  ...['ปวีณา สุขสม', 'ภูมิพัฒน์ แก้วใส', 'ศิริพร ทองดี', 'อนุชา พึ่งธรรม', 'กมลชนก วงษ์ทอง', 'ธีรภัทร จันทร์เพ็ญ'].map((name, i) =>
    cert(`d${i + 1}`, name, `student${i + 1}@example.com`, 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', i === 4 ? 'unclaimed' : 'verified', 12)),
```

- [ ] **Step 5: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck`
Expected: all pass.

```bash
git add apps/web && git commit -m "feat(web): read all issued certificates and group them by activity"
```

---

### Task 6: The เกียรติบัตร page

**Files:**
- Create: `features/institution/CertificatesPage.tsx`, `AlbumDetail.tsx`, `CertPanel.tsx`, `CertificatesPage.test.tsx`
- Modify: `app/router.tsx` (route only, the menu follows in Task 10), `GLOSSARY.md`

**Interfaces:**
- Consumes: Tasks 4 and 5; `useUrlState(key, fallback, allowed?)`; `CertShareDialog` from `features/me/ShareDialogs`.
- Produces: `CertificatesPage()`; `AlbumDetail({ instId, name, certs }: { instId: string; name: string; certs: IssuedCert[] })`; `CertPanel({ cert, instId, onClose }: { cert: IssuedCert | null; instId: string; onClose: () => void })`. URL parameters `activity`, `q`, `status`.

- [ ] **Step 1: Write the failing test** `CertificatesPage.test.tsx`

```tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { MemberRole } from '../auth/session'
import { listAllIssued, retryCertificate, type IssuedCert } from '../../services/certificates'
import { CertificatesPage } from './CertificatesPage'

vi.mock('../../services/certificates', () => ({ listAllIssued: vi.fn(), retryCertificate: vi.fn(), revokeCertificate: vi.fn() }))
vi.mock('../../services/institutions', () => ({ getInstitution: vi.fn().mockResolvedValue({ id: 'i1', name: 'สถาบัน', status: 'approved' }) }))
const ensure = vi.fn()
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const cert = (over: Partial<IssuedCert>): IssuedCert => ({ id: 'c1', recipient_name: 'สมหญิง ใจดี', student_email: 's@x.th', activity_name: 'ค่ายวิทย์', status: 'verified', issued_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z', ...over })
const CERTS = [cert({}), cert({ id: 'c2', recipient_name: 'สมชาย ดีมาก', status: 'failed' }), cert({ id: 'c3', activity_name: 'อบรม AI', status: 'revoked', revoke_reason: 'ออกซ้ำ' })]

let where = ''
function Where() { const l = useLocation(); where = l.pathname + decodeURIComponent(l.search); return null }
function renderAt(search = '', role: MemberRole = 'owner') {
  const auth = { memberships: [{ institution_id: 'i1', member_role: role, institution_name: 'สถาบัน' }] } as unknown as AuthState
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[`/institution/i1/certificates${search}`]}>
          <Where /><Routes><Route path="/institution/:instId/certificates" element={<CertificatesPage />} /></Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => { vi.clearAllMocks(); ensure.mockResolvedValue(true); vi.mocked(listAllIssued).mockResolvedValue(CERTS) })

describe('albums', () => {
  it('shows one album per activity with its count and most urgent matter, and opens it', async () => {
    const user = userEvent.setup()
    renderAt()
    const albums = within(await screen.findByRole('list', { name: 'กิจกรรม' })).getAllByRole('link')
    expect(albums).toHaveLength(2)
    const camp = screen.getByRole('link', { name: /ค่ายวิทย์/ })
    expect(camp).toHaveTextContent('2 ใบ')
    expect(camp).toHaveTextContent('บันทึกไม่สำเร็จ 1 ใบ')
    await user.click(camp)
    expect(await screen.findByRole('heading', { level: 1, name: 'ค่ายวิทย์' })).toBeInTheDocument()
    expect(where).toBe('/institution/i1/certificates?activity=ค่ายวิทย์')
    expect(screen.getByRole('link', { name: 'ออกเพิ่มในกิจกรรมนี้' })).toHaveAttribute('href', `/institution/i1/certificates/issue?activity=${encodeURIComponent('ค่ายวิทย์')}`)
  })
  it('a search counts only what matches and stays on when the album opens', async () => {
    const user = userEvent.setup()
    renderAt()
    await user.type(await screen.findByLabelText('ค้นหาเกียรติบัตร'), 'สมชาย')
    await user.click(screen.getByRole('button', { name: 'ค้นหา' }))
    const camp = await screen.findByRole('link', { name: /ค่ายวิทย์/ })
    expect(camp).toHaveTextContent('1 ใบ')
    await user.click(camp)
    expect(await screen.findByRole('button', { name: 'สมชาย ดีมาก' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'สมหญิง ใจดี' })).toBeNull()
    expect(where).toContain('q=สมชาย')
  })
  it('the status filter works from the URL', async () => {
    renderAt('?status=failed')
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toHaveTextContent('1 ใบ')
    expect(screen.getByLabelText('สถานะ')).toHaveValue('failed')
  })
  it('tells issuers they see only their own', async () => {
    renderAt('', 'issuer')
    expect(await screen.findByText('เฉพาะใบที่คุณออก')).toBeInTheDocument()
  })
})

describe('when there is nothing to show', () => {
  it('a failed load offers another try and shows no count', async () => {
    vi.mocked(listAllIssued).mockRejectedValueOnce(new Error('down'))
    const user = userEvent.setup()
    renderAt()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/ใบ$/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toBeInTheDocument()
  })
  it('nothing issued yet: offers to issue', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([])
    renderAt()
    const box = await screen.findByRole('status')
    expect(within(box).getByRole('link', { name: 'ออกเกียรติบัตร' })).toHaveAttribute('href', '/institution/i1/certificates/issue')
  })
  it('nothing found: repeats the search and clears it', async () => {
    const user = userEvent.setup()
    renderAt('?q=ไม่มี')
    expect(await screen.findByText('ไม่พบเกียรติบัตรที่ตรงกับ “ไม่มี”')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toBeInTheDocument()
    expect(screen.getByLabelText('ค้นหาเกียรติบัตร')).toHaveValue('')
  })
  it('an activity that is not there: links back', async () => {
    renderAt('?activity=เก่า')
    expect(await screen.findByText('ไม่พบกิจกรรมนี้')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'กิจกรรมทั้งหมด' })).toHaveAttribute('href', '/institution/i1/certificates')
  })
})

describe('certificate panel', () => {
  it('shares only live certificates, tells why one was revoked', async () => {
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    const panel = await screen.findByRole('dialog', { name: 'สมหญิง ใจดี' })
    expect(within(panel).getByText('c1')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'แชร์' })).toBeInTheDocument()
  })
  it('a revoked one has no share button', async () => {
    const user = userEvent.setup()
    renderAt('?activity=อบรม AI')
    await user.click(await screen.findByRole('button', { name: 'สมหญิง ใจดี' }))
    expect(await screen.findByText('เหตุผล: ออกซ้ำ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'แชร์' })).toBeNull()
  })
  it('a failed one can be tried again after confirming who you are', async () => {
    vi.mocked(retryCertificate).mockResolvedValue({ ok: true, data: { id: 'c2', cert_uid: '0x', status: 'verified', tx_hash: '0x1', cid: 'b' } })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('button', { name: 'สมชาย ดีมาก' }))
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(retryCertificate).toHaveBeenCalledWith('c2')
    expect(await screen.findByText('ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว')).toBeInTheDocument()
  })
})
```

Run: `pnpm -C apps/web exec vitest run src/features/institution/CertificatesPage.test.tsx`
Expected: FAIL, cannot resolve `./CertificatesPage`.

- [ ] **Step 2: `CertPanel.tsx`** (the details from `IssuedPage.tsx:107-130` with its retry)

```tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { CertCode } from '../../components/CertCode'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertThumb } from '../../components/CertThumb'
import { CertTimeline } from '../../components/CertTimeline'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { retryCertificate, type IssuedCert } from '../../services/certificates'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { CertShareDialog } from '../me/ShareDialogs'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

/** One certificate beside the table. For the institution that issued it only: code and file never go on a public page (D-080, D-081). */
export function CertPanel({ cert, instId, onClose }: { cert: IssuedCert | null; instId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  const [sharing, setSharing] = useState<IssuedCert | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const [busy, setBusy] = useState(false)

  const retry = async (c: IssuedCert) => {
    if (!(await ensure())) return setResult({ ok: false, code: 'reauth_required' })
    setBusy(true)
    const r = await retryCertificate(c.id)
    setBusy(false)
    onClose()
    setResult(r.ok ? { ok: true, title: 'ส่งบันทึกลงบล็อกเชนอีกครั้งแล้ว', detail: `สถานะ: ${CERT_STATUS_LABEL[r.data.status]}` } : r)
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
  }

  return (
    <>
      <Dialog side open={cert !== null} title={cert?.recipient_name || 'เกียรติบัตร'} onClose={onClose}>
        {cert && (
          <div className="flex flex-col gap-5">
            <CertThumb cid={cert.ipfs_cid} mime={cert.mime_type} status={cert.status} />
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[8rem_1fr]">
              {cert.student_email && <><dt className="font-medium">อีเมลผู้รับ</dt><dd className="wrap-anywhere">{cert.student_email}</dd></>}
              <dt className="font-medium">กิจกรรม</dt><dd>{cert.activity_name}</dd>
              <dt className="font-medium">สถาบัน</dt><dd>{inst.data?.name ?? '—'}</dd>
              <dt className="font-medium">สถานะ</dt><dd><CertStatusBadge status={cert.status} /></dd>
              <dt className="font-medium">รหัสเกียรติบัตร</dt><dd><CertCode id={cert.id} label={false} /><span className="mt-1 block text-ink-soft">ใช้ตรวจสอบได้ที่หน้าตรวจสอบเกียรติบัตร</span></dd>
            </dl>
            {cert.status === 'pending' && <p className="rounded-md bg-surface-sunk px-4 py-3">ระบบกำลังบันทึกให้ ไม่ต้องออกซ้ำ</p>}
            <CertTimeline cert={cert} />
            <div className="flex flex-wrap gap-2">
              {(cert.status === 'verified' || cert.status === 'unclaimed') && <Button onClick={() => { setSharing(cert); onClose() }}>แชร์</Button>}
              {cert.ipfs_cid && (
                <a href={`${gateway}/${cert.ipfs_cid}`} target="_blank" rel="noreferrer"
                  className="inline-flex min-h-12 items-center rounded-full border border-field px-6 font-medium transition-colors duration-150 hover:bg-surface">เปิดไฟล์</a>
              )}
              {cert.status === 'failed' && <Button loading={busy} onClick={() => void retry(cert)}>ลองอีกครั้ง</Button>}
              <Button variant="secondary" onClick={onClose}>ปิด</Button>
            </div>
          </div>
        )}
      </Dialog>
      <CertShareDialog cert={sharing ? { id: sharing.id, activity_name: sharing.activity_name } : null} onClose={() => setSharing(null)} />
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </>
  )
}
```

- [ ] **Step 3: `AlbumDetail.tsx`** (selection and revocation arrive in Task 7)

```tsx
import { useState } from 'react'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { DataTable } from '../../components/ui/DataTable'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { thaiDate } from '../../lib/format'
import type { IssuedCert } from '../../services/certificates'
import { CertPanel } from './CertPanel'

/** The certificates of one activity (already searched and filtered by the page). */
export function AlbumDetail({ instId, name, certs }: { instId: string; name: string; certs: IssuedCert[] }) {
  const [openId, setOpenId] = useState<string | null>(null)
  return (
    <>
      <DataTable stack compact caption={`เกียรติบัตรของ ${name}`} minWidth="36rem" pageSize={20} rows={certs} rowKey={(c) => c.id} columns={[
        { head: 'ผู้รับ', sort: (c) => c.recipient_name, cell: (c) => (
          <>
            <button type="button" onClick={() => setOpenId(c.id)} className="-my-2 min-h-11 text-left font-medium underline decoration-field hover:decoration-2">{c.recipient_name || 'ไม่ระบุชื่อ'}</button>
            {c.student_email && <span className="block text-ink-soft">{c.student_email}</span>}
          </>
        ) },
        { head: 'วันที่ออก', className: 'whitespace-nowrap tabular', sort: (c) => c.created_at, cell: (c) => thaiDate(c.created_at) },
        { head: 'สถานะ', sort: (c) => CERT_STATUS_LABEL[c.status], cell: (c) => <CertStatusBadge status={c.status} /> },
      ]} />
      <CertPanel instId={instId} cert={certs.find((c) => c.id === openId) ?? null} onClose={() => setOpenId(null)} />
    </>
  )
}
```

- [ ] **Step 4: `CertificatesPage.tsx`**

```tsx
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { SearchForm } from '../../components/ui/SearchForm'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { CERT_STATUS_LABEL } from '../../lib/labels'
import { thaiDate } from '../../lib/format'
import { useUrlState } from '../../lib/useUrlState'
import { listAllIssued, type CertStatus } from '../../services/certificates'
import { useAuth } from '../auth/useAuth'
import { AlbumDetail } from './AlbumDetail'
import { activityKey, albumsOf, coverOf, filterCerts, type Album } from './albums'

const STATUSES = ['', ...Object.keys(CERT_STATUS_LABEL)] as ('' | CertStatus)[]
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-5 gap-y-8'
const primaryLink = 'inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover'
const n = (v: number) => v.toLocaleString('th-TH')

/** /institution/:instId/certificates: albums by activity; ?activity= opens one. Replaces เอกสารที่อัปโหลด and เพิกถอนเกียรติบัตร (D-085). */
export function CertificatesPage() {
  const { instId = '' } = useParams()
  const { memberships } = useAuth()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useUrlState<string>('q', '')
  const [status, setStatus] = useUrlState('status', '', STATUSES)
  const activity = params.get('activity')
  // Always asks again: a certificate still waiting for the blockchain changes status by itself.
  const list = useQuery({ queryKey: ['issued', instId], queryFn: () => listAllIssued(instId), staleTime: 0 })
  const base = `/institution/${instId}/certificates`

  const onlyOwn = memberships.find((m) => m.institution_id === instId)?.member_role === 'issuer'
  const inActivity = (list.data ?? []).filter((c) => activity === null || activityKey(c.activity_name) === activityKey(activity))
  const found = filterCerts(inActivity, { q, status })
  const clear = () => setParams(activity === null ? {} : { activity }, { replace: true })
  const albumLink = (name: string | null) => {
    const next = new URLSearchParams(params)
    if (name === null) next.delete('activity'); else next.set('activity', name)
    return { pathname: base, search: next.toString() }
  }

  return (
    <section className="flex flex-col gap-6">
      {activity !== null && <Link to={albumLink(null)} className="inline-flex min-h-11 w-fit items-center underline">กิจกรรมทั้งหมด</Link>}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-brand px-5 py-5 md:px-8">
        <div className="min-w-0">
          <h1 className="wrap-anywhere text-[1.75rem] md:text-[2.25rem]">{activity === null ? 'เกียรติบัตร' : activityKey(activity)}</h1>
          {list.isSuccess && <p><span className="font-serif text-4xl italic tabular">{n(found.length)}</span> ใบ</p>}
          {onlyOwn && <p>เฉพาะใบที่คุณออก</p>}
        </div>
        <Link to={`${base}/issue${activity === null ? '' : `?${new URLSearchParams({ activity: activityKey(activity) }).toString().replaceAll('+', '%20')}`}`} className={primaryLink}>
          {activity === null ? 'ออกเกียรติบัตร' : 'ออกเพิ่มในกิจกรรมนี้'}
        </Link>
      </header>

      {list.isPending && <SkeletonCards framed aspect="aspect-[1.4]" gridClass={GRID} />}
      {list.isError && <><FormError code="network_error" /><Button className="w-fit" onClick={() => void list.refetch()}>ลองอีกครั้ง</Button></>}
      {list.isSuccess && (inActivity.length === 0
        ? activity === null
          ? <EmptyState title="ยังไม่ได้ออกเกียรติบัตร" action={<Link to={`${base}/issue`} className={primaryLink}>ออกเกียรติบัตร</Link>}>เกียรติบัตรที่ออกแล้วจะรวมเป็นกลุ่มตามกิจกรรมที่หน้านี้</EmptyState>
          : <EmptyState title="ไม่พบกิจกรรมนี้">อาจพิมพ์ลิงก์ไม่ครบ หรือคุณไม่มีสิทธิ์เห็นเกียรติบัตรของกิจกรรมนี้ กด "กิจกรรมทั้งหมด" เพื่อกลับไปเลือกใหม่</EmptyState>
        : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <SearchForm key={q} label="ค้นหาเกียรติบัตร" placeholder="ชื่อกิจกรรม หรือชื่อผู้รับ" initial={q} onSearch={setQ} />
              <label className="flex items-center gap-2 font-medium">สถานะ
                <select value={status} onChange={(e) => setStatus(e.target.value as '' | CertStatus)} className="min-h-12 rounded-md border border-field bg-paper px-4 text-base">
                  {STATUSES.map((s) => <option key={s} value={s}>{s === '' ? 'ทั้งหมด' : CERT_STATUS_LABEL[s]}</option>)}
                </select>
              </label>
            </div>
            {found.length === 0
              ? <EmptyState title={q ? `ไม่พบเกียรติบัตรที่ตรงกับ “${q}”` : 'ไม่มีเกียรติบัตรในสถานะนี้'} action={<Button variant="secondary" onClick={clear}>ล้างการค้นหา</Button>} />
              : activity === null
                ? <ul aria-label="กิจกรรม" className={`stagger ${GRID} pt-4`}>{albumsOf(found).map((a) => <li key={a.name}><AlbumCard album={a} to={albumLink(a.name)} /></li>)}</ul>
                : <AlbumDetail key={activity} instId={instId} name={activityKey(activity)} certs={found} />}
          </>
        ))}
    </section>
  )
}

/** A stack of sheets with the count on top. The colour comes from the name and means nothing, so the name is always there. */
function AlbumCard({ album, to }: { album: Album; to: { pathname: string; search: string } }) {
  const cover = coverOf(album.name)
  const sheet = 'absolute rounded-md border border-rule'
  const background = `var(--album-${cover})`
  return (
    <Link to={to} className="group flex h-full flex-col gap-3 rounded-lg bg-paper p-4 shadow-card">
      <span aria-hidden="true" className="relative mt-4 block aspect-[1.4] transition-transform duration-150 ease-out group-hover:-translate-y-1">
        <span className={`${sheet} inset-x-5 -top-4 h-3/5 opacity-40`} style={{ background }} />
        <span className={`${sheet} inset-x-2.5 -top-2 h-3/5 opacity-65`} style={{ background }} />
        <span className={`${sheet} inset-0 grid place-content-center font-serif text-6xl italic`} style={{ background, color: `var(--album-${cover}-ink)` }}>{n(album.certs.length)}</span>
      </span>
      <span className="wrap-anywhere text-lg font-medium leading-snug">{album.name}</span>
      <span className="mt-auto text-ink-soft"><span className="tabular">{n(album.certs.length)}</span> ใบ · ล่าสุด {thaiDate(album.latest)}</span>
      {album.note && <span className="font-medium">{CERT_STATUS_LABEL[album.note.status]} {n(album.note.count)} ใบ</span>}
    </Link>
  )
}
```

`replaceAll('+', '%20')` keeps spaces readable and equals `encodeURIComponent` for Thai names.

The "ไม่พบกิจกรรมนี้" test expects the back link to have no search string; it is the "กิจกรรมทั้งหมด" link at the top.

- [ ] **Step 5: Route and words**

`app/router.tsx`: add the lazy import `CertificatesPage` like its neighbours, and in the institution route change `children: zoneChildren(...)` to `children: [...zoneChildren(...), { path: 'certificates', element: <RequireMemberRole roles={ISSUERS}><CertificatesPage /></RequireMemberRole> }]`. Export `ISSUERS` from `app/nav.ts` and import it.

`GLOSSARY.md` §7, date 2026-12-23: `เกียรติบัตร` (หน้ารวมเกียรติบัตรของสถาบัน, `certificates`), `กิจกรรมทั้งหมด`, `ออกเพิ่มในกิจกรรมนี้`, `เฉพาะใบที่คุณออก`, `ล้างการค้นหา`. The word "อัลบั้ม" is not shown to users; add it as a developer note: กลุ่มเกียรติบัตรของกิจกรรมเดียวกัน = `album` ในโค้ด.

- [ ] **Step 6: Check and commit**

Run: `pnpm -C apps/web exec vitest run src/features/institution/CertificatesPage.test.tsx && pnpm -C apps/web typecheck`
Expected: PASS. In `web-demo` as ผู้ดูแลสถาบัน open `/institution/<demo id>/certificates` at 375px and 1280px in both themes.

```bash
git add apps/web GLOSSARY.md && git commit -m "feat(web): certificates page with an album per activity"
```

---

### Task 7: Tick and revoke

**Files:**
- Create: `features/institution/RevokeDialog.tsx`
- Modify: `features/institution/AlbumDetail.tsx`
- Test: `CertificatesPage.test.tsx`

**Interfaces:**
- Consumes: `revokeCertificate(id, reason)`, `useReauth().ensure()`.
- Produces: `MAX_REVOKE = 10`; `RevokeDialog({ instId, open, items, onClose, onDone }: { instId: string; open: boolean; items: IssuedCert[]; onClose: () => void; onDone: (failedIds: string[]) => void })`.

- [ ] **Step 1: Write the failing tests** (add `revokeCertificate` to the imports)

```tsx
describe('revoking', () => {
  const many = (count: number, status: IssuedCert['status'] = 'verified') => Array.from({ length: count }, (_, i) => cert({ id: `m${i}`, recipient_name: `คน ${i}`, status }))
  const done = { ok: true as const, data: { id: 'x', status: 'revoked' as const, tx_hash: '0x1' } }
  const openDialog = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /^เพิกถอน/ }))

  it('only live certificates can be ticked, ten at most', async () => {
    vi.mocked(listAllIssued).mockResolvedValue([...many(12), cert({ id: 'f', recipient_name: 'ไม่ผ่าน', status: 'failed' }), cert({ id: 'p', recipient_name: 'รอ', status: 'pending' })])
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    expect(await screen.findByRole('checkbox', { name: 'เลือก ไม่ผ่าน' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'เลือก รอ' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    expect(screen.getByText(/เลือกแล้ว 10 ใบ/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ล้างที่เลือก' }))
    expect(screen.queryByText(/เลือกแล้ว/)).toBeNull()
  })

  it('asks for a reason, names everyone, confirms identity once, then revokes', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(2))
    vi.mocked(revokeCertificate).mockResolvedValue(done)
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    const box = await screen.findByRole('dialog', { name: 'เพิกถอนเกียรติบัตร 2 ใบ' })
    expect(within(box).getByText('คน 0')).toBeInTheDocument()
    expect(within(box).getByText(/ย้อนกลับไม่ได้/)).toBeInTheDocument()
    await user.click(within(box).getByRole('radio', { name: 'อื่น ๆ' }))
    await user.click(within(box).getByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await within(box).findByText('ยังไม่ได้ระบุเหตุผล')).toBeInTheDocument()
    await user.type(within(box).getByLabelText('ระบุเหตุผล'), 'ผู้รับขอยกเลิก')
    await user.click(within(box).getByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText('เพิกถอนเกียรติบัตรแล้ว')).toBeInTheDocument()
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(vi.mocked(revokeCertificate).mock.calls).toEqual([['m0', 'ผู้รับขอยกเลิก'], ['m1', 'ผู้รับขอยกเลิก']])
  })

  it('keeps the ones that failed ticked', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(2))
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockResolvedValueOnce({ ok: false, code: 'revoke_failed' })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    await user.click(await screen.findByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText(/สำเร็จ 1 ใบ ไม่สำเร็จ 1 ใบ/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 0' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'เลือก คน 1' })).toBeChecked()
  })

  it('sends nothing without identity confirmation, and stops when it runs out and is refused', async () => {
    vi.mocked(listAllIssued).mockResolvedValue(many(3))
    ensure.mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    vi.mocked(revokeCertificate).mockResolvedValueOnce(done).mockResolvedValueOnce({ ok: false, code: 'reauth_required' })
    const user = userEvent.setup()
    renderAt('?activity=ค่ายวิทย์')
    await user.click(await screen.findByRole('checkbox', { name: 'เลือกทั้งหมดที่แสดง' }))
    await openDialog(user)
    await user.click(await screen.findByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText('กรุณายืนยันตัวตนอีกครั้ง', { exact: false })).toBeInTheDocument()
    expect(revokeCertificate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'ยืนยันการเพิกถอน' }))
    expect(await screen.findByText(/สำเร็จ 1 ใบ ไม่สำเร็จ 2 ใบ/)).toBeInTheDocument()
    expect(revokeCertificate).toHaveBeenCalledTimes(2)
  })
})
```

Run the file. Expected: the four new tests fail, no checkboxes.

- [ ] **Step 2: `RevokeDialog.tsx`**

```tsx
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { ResultDialog, type DialogResult } from '../../components/ui/ResultDialog'
import { revokeCertificate, type IssuedCert } from '../../services/certificates'
import { useReauth } from '../auth/useReauth'

const REASONS = ['ข้อมูลในเกียรติบัตรไม่ถูกต้อง', 'ออกให้ผู้รับผิดคน', 'ผู้รับไม่มีสิทธิ์ได้รับ', 'ออกซ้ำ'] as const
const OTHER = 'อื่น ๆ'
/** Each revocation is its own blockchain transaction (15–40 s); keep a run short enough to finish inside the reauth window. */
export const MAX_REVOKE = 10

export function RevokeDialog({ instId, open, items, onClose, onDone }: {
  instId: string; open: boolean; items: IssuedCert[]; onClose: () => void; onDone: (failedIds: string[]) => void
}) {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [choice, setChoice] = useState<string>(REASONS[0])
  const [other, setOther] = useState('')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DialogResult | null>(null)
  const reason = (choice === OTHER ? other : choice).trim()
  const close = () => { if (!progress) { setError(null); onClose() } }

  const run = async () => {
    if (!reason) return setError('reason_required')
    if (items.length === 0) return setError('revoke_selection_required')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    let failed: IssuedCert[] = []
    setProgress({ done: 0, total: items.length })
    for (const [i, c] of items.entries()) {
      let r = await revokeCertificate(c.id, reason)
      if (!r.ok && r.code === 'reauth_required') {
        // A long run can outlive the reauth window: confirm again and carry on, or stop here with the rest still ticked.
        if (!(await ensure())) { failed = [...failed, ...items.slice(i)]; break }
        r = await revokeCertificate(c.id, reason)
      }
      if (!r.ok) failed = [...failed, c]
      setProgress({ done: i + 1, total: items.length })
    }
    setProgress(null)
    await qc.invalidateQueries({ queryKey: ['issued', instId] })
    await qc.invalidateQueries({ queryKey: ['inst-dashboard', instId] })
    onDone(failed.map((c) => c.id))
    onClose()
    const ok = items.length - failed.length
    setResult(failed.length === 0
      ? { ok: true, title: 'เพิกถอนเกียรติบัตรแล้ว', detail: `เพิกถอน ${ok} ใบ ใครตรวจสอบจะเห็นสถานะ ถูกเพิกถอน` }
      : { ok: false, code: 'revoke_partial', detail: `สำเร็จ ${ok} ใบ ไม่สำเร็จ ${failed.length} ใบ: ${failed.map((c) => c.recipient_name).join(', ')}` })
  }

  return (
    <>
      <Dialog open={open} title={`เพิกถอนเกียรติบัตร ${items.length} ใบ`} onClose={close}>
        <fieldset disabled={progress !== null} className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">เหตุผล</legend>
          {[...REASONS, OTHER].map((r) => (
            <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="radio" name="revoke-reason" checked={choice === r} onChange={() => setChoice(r)} className="size-5 accent-primary" />{r}
            </label>
          ))}
          {choice === OTHER && (
            <label className="flex flex-col gap-1">
              <span className="font-medium">ระบุเหตุผล</span>
              <textarea className="rounded-md border border-field bg-paper px-4 py-2 text-base" rows={3} maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} />
            </label>
          )}
        </fieldset>
        <div>
          <p className="font-medium">ผู้รับ</p>
          <ul className="max-h-48 list-disc overflow-y-auto pl-6">{items.map((c) => <li key={c.id}>{c.recipient_name}</li>)}</ul>
        </div>
        <p className="font-medium text-void">เพิกถอนแล้วย้อนกลับไม่ได้ ใครตรวจสอบจะเห็นว่าถูกเพิกถอนพร้อมเหตุผล</p>
        <p className="text-ink-soft">ระบบจะบันทึกลงบล็อกเชนทีละใบ ใบละประมาณ 15–40 วินาที กรุณาอย่าปิดหน้านี้</p>
        {progress && <p aria-live="polite" className="font-medium">กำลังเพิกถอน {progress.done}/{progress.total}…</p>}
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" loading={progress !== null} onClick={() => void run()}>ยืนยันการเพิกถอน</Button>
          <Button variant="secondary" disabled={progress !== null} onClick={close}>ยกเลิก</Button>
        </div>
      </Dialog>
      <ResultDialog result={result} onClose={() => setResult(null)} />
      {dialog}
    </>
  )
}
```

The `danger` variant is new: `bg-primary` and `bg-void` in one class list are decided by Tailwind's order, not by position. Add it to `Button` (`danger: 'bg-void text-on-void enabled:hover:brightness-95'`, extend `Variant`), and change the two admin buttons that pass `className="bg-void …"` (`InstitutionsPage.tsx:118`, `UsersPage.tsx:161`) to it.

Pressing Esc closes a native dialog even when `onClose` ignores it. While `progress` is set the run continues and its result dialog still appears, as on the old page.

- [ ] **Step 3: Selection in `AlbumDetail.tsx`**

```tsx
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [revoking, setRevoking] = useState(false)
  const revocable = (c: IssuedCert) => c.status === 'verified' || c.status === 'unclaimed'
  // Only what is on screen: a search or a changed status takes a certificate out of the run.
  const items = certs.filter((c) => picked.has(c.id) && revocable(c))
```

Add to `DataTable`:

```tsx
select={{ picked: new Set(items.map((c) => c.id)), onChange: (next) => setPicked(new Set([...next].slice(0, MAX_REVOKE))), label: (c) => c.recipient_name || 'ไม่ระบุชื่อ', disabled: (c) => !revocable(c) }}
```

Above the table and after `CertPanel`:

```tsx
{items.length > 0 && (
  <div className="flex flex-wrap items-center gap-3 rounded-lg bg-picked px-4 py-3">
    <p aria-live="polite" className="font-medium">เลือกแล้ว {items.length} ใบ (ครั้งละไม่เกิน {MAX_REVOKE} ใบ)</p>
    <Button variant="danger" onClick={() => setRevoking(true)}>เพิกถอน ({items.length})</Button>
    <Button variant="secondary" onClick={() => setPicked(new Set())}>ล้างที่เลือก</Button>
  </div>
)}
<RevokeDialog instId={instId} open={revoking} items={items} onClose={() => setRevoking(false)} onDone={(ids) => setPicked(new Set(ids))} />
```

`run` keeps the `items` of the render that started it, so the refresh in the middle does not change the list it works on.

- [ ] **Step 4: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck`
Expected: all pass, including the older revoke tests of `RevokePage`.

```bash
git add apps/web && git commit -m "feat(web): revoke ticked certificates from an activity"
```

---

### Task 8: One flow for issuing

**Files:**
- Create: `features/institution/issueData.ts`, `issueData.test.ts`, `sendRows.ts`, `sendRows.test.ts`, `IssueSteps.tsx`, `IssueRun.tsx`, `IssuePage.test.tsx`
- Rewrite: `features/institution/IssuePage.tsx`
- Modify: `features/institution/batchCsv.ts` (`toIssueInput`) and its test, `lib/messages.ts`, `app/router.tsx`, `features/institution/institution.test.tsx`, `GLOSSARY.md`
- Delete: `features/institution/BatchIssuePage.tsx`, `BatchIssuePage.test.tsx`

**Interfaces:**
- Consumes: `issueCertificate(input, file?)`, `retryCertificate(id)`, `BatchRow`, `RowOutcome`, `Wizard`, `listAllIssued`.
- Produces: `IssuePage()` at `certificates/issue`, reading `?activity=`. Internal names used across its files:
  - `issueData.ts`: `Design`, `Activity`, `Extra`, `IssueData`, `emailKey`, `maxRecipients(d)`, `peopleCount(d)`, `emailsOf(d)`, `activityErrors(a)`, `checkActivity(d)`, `checkRecipients(d)`, `rowsOf(d)`, `withKeys(keys, emails)`
  - `sendRows.ts`: `issueOne(input, file?)`, `sendRows(rows, send, deps)`, `RATE_WAIT_SEC`, `FRESH_MS`

- [ ] **Step 1: Write the failing test for the loop** `sendRows.test.ts`

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { issueCertificate, retryCertificate, type IssueInput } from '../../services/certificates'
import type { BatchRow, RowOutcome } from './batchCsv'
import { issueOne, RATE_WAIT_SEC, sendRows, type Step } from './sendRows'

vi.mock('../../services/certificates', () => ({ issueCertificate: vi.fn(), retryCertificate: vi.fn(), CERT_TEMPLATES: ['classic'] }))
const rows = ['a', 'b', 'c'].map((id, i): BatchRow => ({ id, row: i + 1, recipient_name: id, student_email: `${id}@x.th`, activity_name: 'ก', description: '', category: 'activity', expires_at: '' }))
const ok: Step = { kind: 'done', out: { status: 'success', certId: 'x' } }

function setup(steps: Step[], over: Partial<Parameters<typeof sendRows>[2]> = {}) {
  const sent: string[] = []
  const out: Record<string, RowOutcome> = {}
  const waits: number[] = []
  const send = async (r: BatchRow) => { sent.push(r.id); return steps.shift() ?? ok }
  const deps = {
    ensure: vi.fn(async () => true), stopped: () => false, fresh: { until: Infinity },
    onRow: (id: string, o: RowOutcome) => { out[id] = o }, onWait: (s: number) => { waits.push(s) }, sleep: async () => {}, ...over,
  }
  return { run: () => sendRows(rows, send, deps), sent, out, waits, deps }
}
const status = (out: Record<string, RowOutcome>) => rows.map((r) => out[r.id]?.status)

describe('sendRows', () => {
  it('sends each person once, in order, and carries on after a failure', async () => {
    const t = setup([ok, { kind: 'done', out: { status: 'failed', code: 'issue_failed' } }, ok])
    expect(await t.run()).toEqual({ kind: 'done' })
    expect(t.sent).toEqual(['a', 'b', 'c'])
    expect(status(t.out)).toEqual(['success', 'failed', 'success'])
  })
  it('waits out the rate limit, then sends the same person again', async () => {
    const t = setup([ok, { kind: 'again', code: 'rate_limited' }])
    expect(await t.run()).toEqual({ kind: 'done' })
    expect(t.sent).toEqual(['a', 'b', 'b', 'c'])
    expect(t.waits).toHaveLength(RATE_WAIT_SEC + 1)
    expect(t.waits.at(-1)).toBe(0)
  })
  it('asks who you are again when the confirmation ran out, once per person', async () => {
    const t = setup([ok, { kind: 'again', code: 'reauth_required' }])
    expect(await t.run()).toEqual({ kind: 'done' })
    expect(t.deps.ensure).toHaveBeenCalledTimes(1)
    expect(t.sent).toEqual(['a', 'b', 'b', 'c'])
    const again: Step = { kind: 'again', code: 'reauth_required' }
    expect(await setup([again, again]).run()).toEqual({ kind: 'paused', code: 'reauth_required' })
  })
  it('sends nothing when the confirmation is refused', async () => {
    const t = setup([], { fresh: { until: 0 }, ensure: vi.fn(async () => false) })
    expect(await t.run()).toEqual({ kind: 'paused', code: 'reauth_required' })
    expect(t.sent).toEqual([])
  })
  it('stops after the current person, also while waiting', async () => {
    let n = 0
    const t = setup([], { stopped: () => n++ > 0 })
    expect(await t.run()).toEqual({ kind: 'paused', code: null })
    expect(t.sent).toEqual(['a'])
    let waited = false
    const w = setup([{ kind: 'again', code: 'rate_limited' }], { stopped: () => waited, onWait: () => { waited = true } })
    expect(await w.run()).toEqual({ kind: 'paused', code: null })
    expect(w.sent).toEqual(['a'])
  })
  it('stops on an error everyone would get, leaving that person waiting', async () => {
    const t = setup([ok, { kind: 'halt', code: 'forbidden' }])
    expect(await t.run()).toEqual({ kind: 'paused', code: 'forbidden' })
    expect(status(t.out)).toEqual(['success', 'waiting', 'waiting'])
  })
})

describe('issueOne', () => {
  const input = { idempotency_key: 'k' } as IssueInput
  const answer = (s: 'verified' | 'pending' | 'failed') => ({ ok: true as const, data: { id: 'c', cert_uid: '0x', status: s, tx_hash: null, cid: null } })
  beforeEach(() => { vi.clearAllMocks() })
  it.each([
    ['rate_limited', { kind: 'again', code: 'rate_limited' }],
    ['forbidden', { kind: 'halt', code: 'forbidden' }],
    ['chain_pending', { kind: 'done', out: { status: 'pending', code: 'chain_pending' } }],
    ['file_changed', { kind: 'done', out: { status: 'failed', code: 'file_changed' } }],
  ])('%s', async (code, step) => {
    vi.mocked(issueCertificate).mockResolvedValue({ ok: false, code })
    expect(await issueOne(input)).toEqual(step)
  })
  it('a repeated key whose certificate failed on chain goes to retry, not to a second certificate', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(answer('failed'))
    vi.mocked(retryCertificate).mockResolvedValue(answer('verified'))
    expect(await issueOne(input)).toEqual({ kind: 'done', out: { status: 'success', certId: 'c' } })
    expect(retryCertificate).toHaveBeenCalledWith('c')
  })
  it('passes the uploaded file on', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(answer('verified'))
    const file = new File(['x'], 'a.pdf')
    await issueOne(input, file)
    expect(issueCertificate).toHaveBeenCalledWith(input, file)
  })
})
```

Run it. Expected: FAIL, cannot resolve `./sendRows`.

- [ ] **Step 2: `sendRows.ts`**

```ts
// The issuing loop of ออกเกียรติบัตร without any UI. No server queue: one issue-certificate call per person, in order, each with its own idempotency key.
import { issueCertificate, retryCertificate, type IssueInput } from '../../services/certificates'
import type { BatchRow, RowOutcome } from './batchCsv'

/** API: 20 issue calls/min/user (docs/api.md). A 429 waits out the window, then the same row is sent again. */
export const RATE_WAIT_SEC = 60
/** After a confirmed code, skip asking again for this long; useReauth itself decides when a new code is needed. */
export const FRESH_MS = 60_000
/** Errors that would fail every remaining row the same way: stop and say so instead of burning through the list. */
const HALT = new Set(['unauthorized', 'forbidden', 'account_suspended', 'profile_missing', 'otp_required', 'institution_not_ready'])

export type Step = { kind: 'done'; out: RowOutcome } | { kind: 'again'; code: 'rate_limited' | 'reauth_required' } | { kind: 'halt'; code: string }
export type SendEnd = { kind: 'done' } | { kind: 'paused'; code: string | null }
export type SendDeps = {
  ensure: () => Promise<boolean>
  stopped: () => boolean
  onRow: (id: string, outcome: RowOutcome) => void
  /** Seconds left before the next try; 0 when the wait is over. */
  onWait: (seconds: number) => void
  /** When identity has to be confirmed again. Shared between runs of one page. */
  fresh: { until: number }
  sleep?: (ms: number) => Promise<void>
}

const wait = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms) })
```

Then `issueOne`: move `BatchIssuePage.tsx:361-382` here, export it, change its signature to `issueOne(input: IssueInput, file?: File)` and its first line to `const r = await issueCertificate(input, file)`. And the loop:

```ts
export async function sendRows(rows: BatchRow[], send: (row: BatchRow) => Promise<Step>, deps: SendDeps): Promise<SendEnd> {
  const { ensure, stopped, onRow, onWait, fresh, sleep = wait } = deps
  for (const r of rows) onRow(r.id, { status: 'waiting' })
  for (const r of rows) {
    let confirmedAgain = false
    for (;;) {
      if (stopped()) return { kind: 'paused', code: null }
      if (Date.now() > fresh.until) {
        // The emailed-code window (5 min on the API) runs out on long runs: ask again, then carry on from this row.
        if (!(await ensure())) return { kind: 'paused', code: 'reauth_required' }
        fresh.until = Date.now() + FRESH_MS
      }
      onRow(r.id, { status: 'running' })
      const step = await send(r)
      if (step.kind === 'done') { onRow(r.id, step.out); break }
      onRow(r.id, { status: 'waiting' })
      if (step.kind === 'halt') return { kind: 'paused', code: step.code }
      if (step.code === 'reauth_required') {
        if (confirmedAgain) return { kind: 'paused', code: 'reauth_required' }
        confirmedAgain = true
        fresh.until = 0
        continue
      }
      for (let s = RATE_WAIT_SEC; s > 0; s--) {
        if (stopped()) return { kind: 'paused', code: null }
        onWait(s)
        await sleep(1000)
      }
      onWait(0)
    }
  }
  return { kind: 'done' }
}
```

Run the test. Expected: PASS.

- [ ] **Step 3: Write the failing test for the data** `issueData.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { checkActivity, checkRecipients, rowsOf, withKeys, type IssueData } from './issueData'

const extra = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, recipient_name: `คน ${i}`, student_email: `p${i}@x.th` }))
const data = (over: Partial<IssueData> = {}): IssueData => ({
  activity: { activity_name: 'ค่าย', category: 'activity', description: '', expires_at: '' },
  tpl: { template: 'classic', signer_name: '', signer_title: '' }, design: 'template', custom: null, file: null, picked: [], extra: extra(1), keys: {}, ...over,
})

describe('issue flow data', () => {
  it('needs the activity, then whatever the chosen design needs', () => {
    expect(checkActivity(data())).toBe(true)
    expect(checkActivity(data({ activity: { ...data().activity, activity_name: ' ' } }))).toBe('batch_activity_invalid')
    expect(checkActivity(data({ design: 'custom' }))).toBe('batch_background_missing')
    expect(checkActivity(data({ design: 'file' }))).toBe('certificate_file_required')
    expect(checkActivity(data({ design: 'file', file: new File(['x'], 'a.pdf') }))).toBe(true)
  })
  it('takes 1 to 50 different people, or one for an own file', () => {
    expect(checkRecipients(data({ extra: [] }))).toBe('batch_no_recipients')
    expect(checkRecipients(data({ extra: extra(50) }))).toBe(true)
    expect(checkRecipients(data({ extra: extra(51) }))).toBe('batch_too_many_rows')
    expect(checkRecipients(data({ design: 'file' }))).toBe(true)
    expect(checkRecipients(data({ design: 'file', extra: extra(2) }))).toBe('file_one_recipient')
    const member = { user_id: 'u', name: 'ก', email: 'P0@x.th', avatar_url: null, member_role: 'member' as const, verified: true }
    expect(checkRecipients(data({ picked: [member] }))).toBe('batch_duplicate')
  })
  it('a person keeps one idempotency key however often they are added', () => {
    const first = withKeys({}, ['A@x.th'])
    expect(withKeys(first, ['a@x.th ', 'b@x.th'])['a@x.th']).toBe(first['a@x.th'])
    expect(rowsOf(data({ keys: { 'p0@x.th': 'key-0' } }))[0]).toMatchObject({ id: 'key-0', row: 1, recipient_name: 'คน 0', activity_name: 'ค่าย' })
  })
})
```

Run it. Expected: FAIL, cannot resolve `./issueData`.

- [ ] **Step 4: `issueData.ts`**

```ts
// Data and checks of the ออกเกียรติบัตร steps. No React, so the steps and the tests share it.
import type { CustomLayout } from '../../services/certificates'
import type { Recipient } from '../../services/members'
import { BATCH_MAX_ROWS, rowErrors, type BatchRow, type RowErrors } from './batchCsv'
import type { TemplateChoice } from './templateChoice'

/** Ready-made template, the institution's own background (D-073), or a finished file (D-042). */
export type Design = 'template' | 'custom' | 'file'
export type Activity = { activity_name: string; category: string; description: string; expires_at: string }
export type Extra = { id: string; recipient_name: string; student_email: string }
export type IssueData = {
  activity: Activity; design: Design; tpl: TemplateChoice; custom: CustomLayout | null; file: File | null
  picked: Recipient[]; extra: Extra[]
  /** Idempotency key per email address, fixed when the person is first added. */
  keys: Record<string, string>
}

export const emailKey = (e: string) => e.trim().toLowerCase()
export const emailsOf = (d: IssueData) => [...d.picked.map((p) => emailKey(p.email)), ...d.extra.map((x) => emailKey(x.student_email))]
export const peopleCount = (d: IssueData) => d.picked.length + d.extra.length
/** The API takes an uploaded file for one person only. */
export const maxRecipients = (d: IssueData) => (d.design === 'file' ? 1 : BATCH_MAX_ROWS)

/** Activity fields checked with the same rules as a CSV row (a stand-in recipient fills the recipient fields). */
export function activityErrors(a: Activity): RowErrors {
  const { recipient_name: _n, student_email: _e, ...rest } = rowErrors({ id: '', row: 0, recipient_name: 'x', student_email: 'x@x.co', ...a })
  return rest
}

export function checkActivity(d: IssueData): true | string {
  if (Object.keys(activityErrors(d.activity)).length > 0) return 'batch_activity_invalid'
  if (d.design === 'custom' && !d.custom) return 'batch_background_missing'
  if (d.design === 'file' && !d.file) return 'certificate_file_required'
  return true
}

export function checkRecipients(d: IssueData): true | string {
  const n = peopleCount(d)
  if (n === 0) return 'batch_no_recipients'
  if (n > maxRecipients(d)) return d.design === 'file' ? 'file_one_recipient' : 'batch_too_many_rows'
  return new Set(emailsOf(d)).size === n ? true : 'batch_duplicate'
}
```

Append `rowsOf` and `withKeys` from `BatchIssuePage.tsx:119-136`, exported, with `Data` changed to `IssueData`.

`lib/messages.ts`, after `batch_no_recipients`:

```ts
  file_one_recipient: { title: 'ไฟล์ที่ทำเสร็จแล้วออกได้ครั้งละ 1 คน', detail: 'ไฟล์มีชื่อผู้รับอยู่แล้ว จึงใช้กับหลายคนไม่ได้', action: 'เหลือผู้รับ 1 คน หรือย้อนกลับไปเลือกแม่แบบแทน' },
```

Run the test. Expected: PASS.

- [ ] **Step 5: `toIssueInput` without a template**

In `batchCsv.ts` the third parameter becomes `t: TemplateFields | null` (null: the institution's own file), the first line `const signer = t?.signer_name.trim()`, and the three template fields become:

```ts
    ...(t ? { template: t.template, signer_name: signer || undefined, signer_title: signer ? t.signer_title.trim() || undefined : undefined } : {}),
```

Test in `batchCsv.test.ts`:

```ts
  it('sends no template fields with an uploaded file', () => {
    const body = toIssueInput(row(), 'i1', null)
    for (const k of ['template', 'signer_name', 'signer_title', 'custom']) expect(body).not.toHaveProperty(k)
  })
```

- [ ] **Step 6: Write the failing page test** `IssuePage.test.tsx`

Copy the mocks, `renderPage`, `csvFile`, `ok`, `next`, `PEOPLE` and `beforeEach` from `BatchIssuePage.test.tsx:1-80`. Changes: import `IssuePage`; `listAllIssued: vi.fn().mockResolvedValue([])` in the certificates mock; `renderPage(search = '')` with the entry `/institution/i1/certificates/issue${search}`. Copy its tests as well, with these changes:

| Old | New |
|---|---|
| heading `ตรวจทานและดูตัวอย่าง` | `ตรวจทานและออก` |
| radio `แบบเกียรติบัตรของสถาบัน` | the same |
| link `ดูเอกสารที่อัปโหลด` → `/institution/i1/issued` | link `ดูเกียรติบัตรของกิจกรรมนี้` → `/institution/i1/certificates?activity=${encodeURIComponent('ค่ายวิทย์')}` |

`vi.clearAllMocks()` keeps mock implementations in vitest 5 only for `vi.fn(impl)`; set `vi.mocked(listAllIssued).mockResolvedValue([])` in `beforeEach`. Then add:

```tsx
describe('one person', () => {
  const fillActivity = async (user: User) => { await user.type(await screen.findByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทย์') }
  const addPerson = async (user: User, name: string, email: string) => {
    await user.type(await screen.findByLabelText('ชื่อ-นามสกุลผู้รับ'), name)
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), `${email}{Enter}`)
  }

  it('typed by hand: Enter adds the person and stays on the step', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await fillActivity(user)
    await next(user)
    await addPerson(user, 'แขก รับเชิญ', 'not-an-email')
    expect(await screen.findByText('รูปแบบอีเมลไม่ถูกต้อง')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('อีเมลผู้รับ'))
    await user.type(screen.getByLabelText('อีเมลผู้รับ'), 'Guest@x.th{Enter}')
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/50')
    expect(screen.getByRole('heading', { name: 'เลือกผู้รับ' })).toBeInTheDocument()
    await addPerson(user, 'แขก รับเชิญ', 'guest@x.th')
    expect(await screen.findByText('รายการซ้ำ')).toBeInTheDocument()
    await next(user)
    await user.click(await screen.findByRole('button', { name: 'ยืนยันและออกเกียรติบัตร' }))
    expect(await screen.findByText('สรุปผล')).toBeInTheDocument()
    expect(vi.mocked(issueCertificate).mock.calls[0]![0]).toMatchObject({ recipient_name: 'แขก รับเชิญ', student_email: 'guest@x.th', template: 'classic' })
  })

  it('own file: says one person before the file is chosen, needs the file, sends it without a template', async () => {
    vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
    const user = userEvent.setup()
    renderPage()
    await fillActivity(user)
    await user.click(screen.getByRole('radio', { name: 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว' }))
    expect(screen.getByText(/ออกได้ครั้งละ 1 คน/)).toBeInTheDocument()
    await next(user)
    expect(await screen.findByText('ยังไม่ได้เลือกไฟล์เกียรติบัตร')).toBeInTheDocument()
    const pdf = new File(['%PDF-1.4'], 'cert.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('เลือกไฟล์เกียรติบัตร'), pdf)
    await next(user)
    await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
    expect(screen.getByText(/เลือกแล้ว/)).toHaveTextContent('1/1')
    expect(screen.getByLabelText('เลือก สมชาย ดีมาก')).toBeDisabled()
    await next(user)
    expect(await screen.findByTitle('ตัวอย่าง cert.pdf')).toBeInTheDocument()
    expect(previewCertificate).not.toHaveBeenCalled()
    await next(user, 'ยืนยันและออกเกียรติบัตร')
    await screen.findByText('สรุปผล')
    const [input, file] = vi.mocked(issueCertificate).mock.calls[0]!
    expect(file).toBe(pdf)
    expect(input).not.toHaveProperty('template')
  })

  it('a file over 4 MB is refused', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว' }))
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('เลือกไฟล์เกียรติบัตร'), big)
    expect(await screen.findByText('ไฟล์ใหญ่เกินไป')).toBeInTheDocument()
  })
})

it('fills in the activity from the link and suggests earlier ones', async () => {
  vi.mocked(listAllIssued).mockResolvedValue([{ activity_name: 'ค่ายเดิม' }, { activity_name: ' ค่ายเดิม ' }] as never)
  renderPage('?activity=%E0%B8%81%20%E0%B8%82')
  expect(await screen.findByLabelText('ชื่อกิจกรรม')).toHaveValue('ก ข')
  await vi.waitFor(() => expect([...document.querySelectorAll('datalist option')].map((o) => o.getAttribute('value'))).toEqual(['ค่ายเดิม']))
})

it('refusing to confirm identity keeps the review on screen and issues nothing', async () => {
  ensure.mockResolvedValue(false)
  const user = userEvent.setup()
  renderPage('?activity=x')
  await screen.findByLabelText('ชื่อกิจกรรม')
  await next(user)
  await user.click(await screen.findByLabelText('เลือก สมหญิง ใจดี'))
  await next(user)
  await next(user, 'ยืนยันและออกเกียรติบัตร')
  expect(await screen.findByRole('heading', { name: 'ตรวจทานและออก' })).toBeInTheDocument()
  expect(issueCertificate).not.toHaveBeenCalled()
})

it('a new run starts empty', async () => {
  vi.mocked(issueCertificate).mockResolvedValue(ok('c1'))
  const user = userEvent.setup()
  renderPage()
  await pickAndReachRun(user)
  await user.click(await screen.findByRole('button', { name: 'ออกชุดใหม่' }))
  expect(await screen.findByLabelText('ชื่อกิจกรรม')).toHaveValue('')
})

it('an institution that is not approved cannot start', async () => {
  vi.mocked(getInstitution).mockResolvedValueOnce({ id: 'i1', name: 'ส', status: 'pending' } as never)
  renderPage()
  expect(await screen.findByText('สถาบันยังออกเกียรติบัตรไม่ได้')).toBeInTheDocument()
})
```

Import `getInstitution` and `listAllIssued`. From `institution.test.tsx`, move the test "starts from the institution defaults" here without the `ให้ระบบสร้างเกียรติบัตร` click, and delete the whole `describe('IssuePage')` there: the retry-with-the-same-key, signer and file cases are covered above.

Run it. Expected: FAIL.

- [ ] **Step 7: `IssueSteps.tsx`**

Move from `BatchIssuePage.tsx`: `ActivityStep` (140-173), `RecipientStep` (177-228), `withActivityColumn` and `ExtraRecipients` (230-281), `CategorySelect` (283-295), `Review` (299-355), the constants `TEMPLATE_TITLE` and `fieldClass` (43-45). Change `Data` to `IssueData`, export the three steps, then make these edits:

*`ActivityStep`*: suggestions, three designs and the file.

```tsx
const DESIGNS: [Design, string][] = [['template', 'แม่แบบสำเร็จรูป'], ['custom', 'แบบเกียรติบัตรของสถาบัน'], ['file', 'อัปโหลดไฟล์ที่ทำเสร็จแล้ว']]

  const listId = useId()
  // Suggestions only: the step works without them.
  const issued = useQuery({ queryKey: ['issued', instId], queryFn: () => listAllIssued(instId) })
  const earlier = [...new Set((issued.data ?? []).map((c) => activityKey(c.activity_name)))]

      <TextField label="ชื่อกิจกรรม" list={listId} hint="เลือกกิจกรรมเดิม หรือพิมพ์ชื่อใหม่" value={data.activity.activity_name} maxLength={120} errorCode={show('activity_name')}
        onChange={(e) => set({ activity_name: e.target.value })} />
      <datalist id={listId}>{earlier.map((a) => <option key={a} value={a} />)}</datalist>
```

The radio group maps over `DESIGNS` with `aria-checked={data.design === v}` and `onClick={() => setData({ design: v })}`; its button class becomes `min-h-11 rounded-full border border-field bg-paper px-5 font-medium transition-colors duration-150 hover:bg-surface aria-checked:border-primary aria-checked:bg-primary aria-checked:text-on-primary`. Below it:

```tsx
      {data.design === 'custom' && <CustomTemplateField /* props unchanged, line 167-168 */ />}
      {data.design === 'template' && <TemplatePicker /* props unchanged, line 169-170 */ />}
      {data.design === 'file' && <FileField file={data.file} onChange={(file) => setData({ file })} />}
```

Copy the props from the named lines. New components:

```tsx
const MAX_FILE = 4 * 1024 * 1024
const ACCEPT = '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg'

function FileField({ file, onChange }: { file: File | null; onChange: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pick = (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_FILE) return setError('file_too_large')
    setError(null)
    onChange(f)
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-md bg-surface-sunk px-4 py-3">ไฟล์แบบนี้ออกได้ครั้งละ 1 คน เพราะในไฟล์มีชื่อผู้รับอยู่แล้ว ถ้าออกหลายคน ให้เลือกแม่แบบ</p>
      <div onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]) }}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-field p-8 text-center ${dragging ? 'bg-surface-sunk' : 'bg-paper'}`}>
        {file ? <p className="wrap-anywhere font-medium">{file.name} <span className="font-normal text-ink-soft">({Math.max(1, Math.round(file.size / 1024))} KB)</span></p> : <p>กดเลือกไฟล์เพื่ออัปโหลด หรือลากไฟล์มาวางที่นี่</p>}
        <Button type="button" variant="secondary" onClick={() => input.current?.click()}>{file ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์'}</Button>
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label="เลือกไฟล์เกียรติบัตร" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        <p className="text-ink-soft">PDF, PNG หรือ JPG ไม่เกิน 4 MB</p>
      </div>
      <FormError code={error} />
    </div>
  )
}

/** The chosen file as it is, so staff check the name on it before it goes on chain (D-077). */
function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const made = URL.createObjectURL(file)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])
  if (!url) return null
  return file.type === 'application/pdf'
    ? <iframe title={`ตัวอย่าง ${file.name}`} src={`${url}#toolbar=0&navpanes=0`} className="aspect-[842/595] w-full rounded-md border border-rule bg-surface" />
    : <img src={url} alt={`ตัวอย่าง ${file.name}`} className="w-full rounded-md border border-rule" />
}
```

*`RecipientStep`*: replace `total` with `peopleCount(data)` and every `BATCH_MAX_ROWS` with `const max = maxRecipients(data)`, including the counter (`{total}/{max}`). Between the member list and `ExtraRecipients` add `<ManualRecipient data={data} setData={setData} />`:

```tsx
/** Someone who is not a member. A div, not a form: it sits inside the wizard's form. */
function ManualRecipient({ data, setData }: { data: IssueData; setData: (p: Partial<IssueData>) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = () => {
    if (!name.trim()) return setError('recipient_name_required')
    if (!validEmail(email)) return setError('invalid_email')
    if (emailsOf(data).includes(emailKey(email))) return setError('batch_duplicate')
    if (peopleCount(data) >= maxRecipients(data)) return setError(data.design === 'file' ? 'file_one_recipient' : 'batch_too_many_rows')
    setError(null)
    setData({ extra: [...data.extra, { id: crypto.randomUUID(), recipient_name: name.trim(), student_email: emailKey(email) }], keys: withKeys(data.keys, [email]) })
    setName('')
    setEmail('')
  }
  const onEnter = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); add() } }
  return (
    <div role="group" aria-label="เพิ่มผู้รับที่ไม่ใช่สมาชิก" className="flex flex-col gap-3 rounded-md border border-rule p-4">
      <p className="font-medium">เพิ่มผู้รับที่ไม่ใช่สมาชิก</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="ชื่อ-นามสกุลผู้รับ" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onKeyDown={onEnter} />
        <TextField label="อีเมลผู้รับ" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={onEnter} />
      </div>
      <FormError code={error} />
      <Button type="button" variant="secondary" className="w-fit" onClick={add}>เพิ่มผู้รับ</Button>
    </div>
  )
}
```

`KeyboardEvent` is React's type.

*`ExtraRecipients`*: move the `<ul>` of added people (lines 268-277) out of `<details>`, below it, so people added by hand show without opening the CSV part. Remove `open={...}` from `<details>`. The summary becomes `นำเข้ารายชื่อจากไฟล์ CSV`.

*`Review`*: the hooks stay unconditional. In the preview effect change the first line to `if (!first || data.design === 'file') return` and add `data.design` to its dependencies. `customOf(data)` becomes `const custom = data.design === 'custom' ? data.custom : null`. The items for template and signer become:

```tsx
    ['แบบเกียรติบัตร', data.design === 'file' ? data.file?.name ?? '' : custom ? 'แบบเกียรติบัตรของสถาบัน' : TEMPLATE_TITLE[data.tpl.template]],
    // An own design or file carries its own signature.
    ...(data.design === 'template' ? [['ผู้ลงนาม', signer ? [signer, data.tpl.signer_title.trim()].filter(Boolean).join(' · ') : 'ไม่ระบุ'] as [string, string]] : []),
```

The preview block starts with `data.design === 'file' ? data.file && <FilePreview file={data.file} /> : (existing block)`. Change the summary list's `bg-paper p-4` to `bg-surface p-4`, because the wizard card is now white.

- [ ] **Step 8: `IssueRun.tsx`**

Move `STATUS_LABEL`, `StatusIcon`, `Phase` and `BatchRun` (386-564) here. `BatchRun` becomes:

```tsx
export function IssueRun({ instId, data, ensure, onAgain }: { instId: string; data: IssueData; ensure: () => Promise<boolean>; onAgain: () => void }) {
  const [rows] = useState(() => rowsOf(data)) // fixed for the whole run: the ids are the idempotency keys
```

Keep the state and refs of lines 400-411, with `freshUntil` replaced by `const fresh = useRef({ until: 0 })`; keep `set`. Replace `pause`, `run` and `start` (418-479) with:

```tsx
  const run = async (queue: BatchRow[]) => {
    stopRef.current = false
    setStopping(false)
    setPauseCode(null)
    setPhase('running')
    const tpl = data.design === 'file' ? null : data.tpl
    const custom = data.design === 'custom' ? data.custom : null
    const file = data.design === 'file' ? data.file ?? undefined : undefined
    const end = await sendRows(queue, (r) => issueOne(toIssueInput(r, instId, tpl, custom), file), {
      ensure: () => ensureRef.current(), stopped: () => stopRef.current, onRow: set, onWait: setCountdown, fresh: fresh.current,
    })
    setStopping(false)
    setCountdown(0)
    // Also after a pause: some certificates may exist already.
    void qc.invalidateQueries({ queryKey: ['issued', instId] })
    void qc.invalidateQueries({ queryKey: ['inst-dashboard', instId] })
    if (end.kind === 'paused') {
      setPauseCode(end.code)
      return setPhase('paused')
    }
    setPhase('done')
    const all = Object.values(outRef.current)
    const ok = all.filter((o) => o.status === 'success' || o.status === 'pending').length
    notifyResult(all.some((o) => o.status === 'failed') ? { ok: false, code: 'batch_issue_partial' } : { ok: true, data: null }, `ออกเกียรติบัตรแล้ว ${ok.toLocaleString('th-TH')} ใบ`)
  }

  const start = useEffectEvent(() => {
    stopRef.current = false
    if (started.current) return // StrictMode re-runs effects: start the run only once
    started.current = true
    fresh.current.until = Date.now() + FRESH_MS // the review step has just confirmed
    void run(rows)
  })
```

`onRow` sets rows to `waiting` first, which is what the old loop did. The heading takes focus because the wizard is gone:

```tsx
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  // first children of the returned card: <div className="flex flex-col gap-5 rounded-lg bg-paper p-6 shadow-card">
  <h2 ref={heading} tabIndex={-1} className="text-2xl">ความคืบหน้า</h2>
  <p className="text-ink-soft">อย่าปิดหรือออกจากหน้านี้จนกว่าจะเสร็จ ใบที่ออกแล้วจะไม่ถูกออกซ้ำ</p>
```

The progress bar fill becomes `bg-primary`. The summary's `bg-paper` becomes `bg-surface`, and its sentence about pending ones ends `ตรวจสถานะได้ที่หน้าเกียรติบัตร ไม่ต้องออกซ้ำ`. The two links (544-545) become:

```tsx
        {!busy && <Link to={{ pathname: `/institution/${instId}/certificates`, search: `?activity=${encodeURIComponent(activityKey(data.activity.activity_name))}` }} className="inline-flex min-h-12 items-center underline">ดูเกียรติบัตรของกิจกรรมนี้</Link>}
        {phase === 'done' && <Button variant="secondary" onClick={onAgain}>ออกชุดใหม่</Button>}
```

- [ ] **Step 9: `IssuePage.tsx`** (replace the whole file)

```tsx
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { Wizard, type WizardStep } from '../../components/wizard/Wizard'
import { getInstitution } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { activityKey } from './albums'
import { checkActivity, checkRecipients, type IssueData } from './issueData'
import { IssueRun } from './IssueRun'
import { ActivityStep, RecipientStep, Review } from './IssueSteps'
import { initialChoice, type TemplateChoice } from './templateChoice'

/** /institution/:instId/certificates/issue: one flow for one person or many (D-085; replaces D-042's form and D-053's batch page). */
export function IssuePage() {
  const { instId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const [round, setRound] = useState(0)
  const inst = useQuery({ queryKey: ['institution', instId], queryFn: () => getInstitution(instId) })
  if (inst.isPending) return <SkeletonPage />
  if (inst.isError || !inst.data) return <FormError code={inst.isError ? 'network_error' : 'not_found'} />
  if (inst.data.status !== 'approved') return <FormError code="institution_not_ready" />
  // A new key throws away the finished run and its idempotency keys.
  return <IssueFlow key={round} instId={instId} defaults={initialChoice(inst.data)} activity={activityKey(params.get('activity') ?? '')}
    onAgain={() => { setParams({}, { replace: true }); setRound((n) => n + 1) }} />
}

function IssueFlow({ instId, defaults, activity, onAgain }: { instId: string; defaults: TemplateChoice; activity: string; onAgain: () => void }) {
  const { ensure, dialog } = useReauth()
  const [running, setRunning] = useState<IssueData | null>(null)
  const initial = useMemo<IssueData>(() => ({
    activity: { activity_name: activity, category: 'activity', description: '', expires_at: '' },
    design: 'template', tpl: defaults, custom: null, file: null, picked: [], extra: [], keys: {},
  }), []) // eslint-disable-line react-hooks/exhaustive-deps -- starting values only
  const steps: WizardStep<IssueData>[] = [
    {
      id: 'activity', title: 'กิจกรรมและแบบเกียรติบัตร', description: 'ผู้รับทุกคนในครั้งนี้ใช้กิจกรรมและแบบเดียวกัน',
      render: ({ data, setData }) => <ActivityStep instId={instId} data={data} setData={setData} />, validate: checkActivity,
    },
    {
      id: 'recipients', title: 'เลือกผู้รับ', description: 'เลือกจากสมาชิก พิมพ์ชื่อกับอีเมล หรือนำเข้าจากไฟล์ CSV',
      render: ({ data, setData }) => <RecipientStep instId={instId} data={data} setData={setData} />, validate: checkRecipients,
    },
    {
      id: 'review', title: 'ตรวจทานและออก', description: 'ออกแล้วแก้ไขไม่ได้ ทำได้เพียงเพิกถอน',
      render: ({ data }) => <Review instId={instId} data={data} />, nextLabel: 'ยืนยันและออกเกียรติบัตร',
      validate: async (d) => {
        if (!(await ensure())) return 'reauth_required'
        setRunning(d)
        return true
      },
    },
  ]
  return (
    <section className="flex max-w-4xl flex-col gap-6">
      <PageHeader title="ออกเกียรติบัตร" lead="1 คนได้ 1 ใบ ระบบบันทึกลงบล็อกเชนทีละใบ ใบละประมาณ 15–40 วินาที" />
      {running ? <IssueRun instId={instId} data={running} ensure={ensure} onAgain={onAgain} /> : <Wizard steps={steps} initial={initial} />}
      {dialog}
    </section>
  )
}
```

- [ ] **Step 10: Routes, words, removal**

- `git rm features/institution/BatchIssuePage.tsx BatchIssuePage.test.tsx`.
- `app/router.tsx`: drop the `BatchIssuePage` import; `jobs: <IssuePage />` for now; add `{ path: 'certificates/issue', element: <RequireMemberRole roles={ISSUERS}><IssuePage /></RequireMemberRole> }` beside `certificates`.
- `app/router.test.tsx:87`: the heading is now `ออกเกียรติบัตร`.
- `features/institution/validation.ts`: delete `IssueForm`, `checkIssueDetails`, `checkRecipient` and `expiresIso` if `grep -rn` finds no other use.
- `GLOSSARY.md` §7: `แม่แบบสำเร็จรูป`, `อัปโหลดไฟล์ที่ทำเสร็จแล้ว`, `เพิ่มผู้รับ`, `ออกชุดใหม่`, `ดูเกียรติบัตรของกิจกรรมนี้`; mark `งานออกเกียรติบัตรหลายใบ` as no longer shown (รวมเป็น "ออกเกียรติบัตร", D-085).

- [ ] **Step 11: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm -C apps/web lint`
Expected: all pass, no new lint errors.

```bash
git add -A apps/web GLOSSARY.md && git commit -m "feat(web): one issuing flow for one person, many people or an own file"
```

---

### Task 9: สมาชิก, ข้อมูลสถาบัน and ภาพรวม

**Files:**
- Create: `features/institution/TabbedPages.tsx`, `TabbedPages.test.tsx`
- Modify: `JoinRequestsPage.tsx`, `MembersPage.tsx:138`, `InstitutionDashboardPage.tsx`, `app/router.tsx`

**Interfaces:**
- Consumes: `MembersPage`, `JoinRequestsPage`, `InstitutionInfoPage`, `TemplatesPage` (unchanged names), `PillTabs`, `useUrlState`.
- Produces: `PeoplePage()` (`?tab=requests`), `InstitutionSettingsPage()` (`?tab=templates`).

- [ ] **Step 1: Write the failing test** `TabbedPages.test.tsx`

```tsx
import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { InstitutionSettingsPage, PeoplePage } from './TabbedPages'

vi.mock('./MembersPage', () => ({ MembersPage: () => <h1>สมาชิก</h1> }))
vi.mock('./JoinRequestsPage', () => ({ JoinRequestsPage: () => <h1>คำขอเข้าร่วมสถาบัน</h1> }))
vi.mock('./InstitutionInfoPage', () => ({ InstitutionInfoPage: () => <h1>ข้อมูลสถาบัน</h1> }))
vi.mock('./TemplatesPage', () => ({ TemplatesPage: () => <h1>แม่แบบเกียรติบัตร</h1> }))

let search = ''
function Where() { search = useLocation().search; return null }

it.each([
  ['people', <PeoplePage key="p" />, 'สมาชิก', 'คำขอเข้าร่วมสถาบัน', '?tab=requests'],
  ['settings', <InstitutionSettingsPage key="s" />, 'ข้อมูลสถาบัน', 'แม่แบบเกียรติบัตร', '?tab=templates'],
])('%s: the second tab is in the URL and drops the first tab\'s search', async (_n, page, first, second, url) => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/?q=x']}><Where />{page}</MemoryRouter>)
  expect(screen.getByRole('heading', { name: first })).toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: second }))
  expect(await screen.findByRole('heading', { name: second })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: first })).toBeNull()
  expect(search).toBe(url)
})
it('opens the second tab from a link', () => {
  render(<MemoryRouter initialEntries={['/?tab=requests']}><PeoplePage /></MemoryRouter>)
  expect(screen.getByRole('tab', { name: 'คำขอเข้าร่วมสถาบัน' })).toHaveAttribute('aria-selected', 'true')
})
```

Run it. Expected: FAIL, cannot resolve `./TabbedPages`.

- [ ] **Step 2: `TabbedPages.tsx`**

```tsx
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PillTabs } from '../../components/ui/PillTabs'
import { InstitutionInfoPage } from './InstitutionInfoPage'
import { JoinRequestsPage } from './JoinRequestsPage'
import { MembersPage } from './MembersPage'
import { TemplatesPage } from './TemplatesPage'

type Tab = { key: string; label: string; page: ReactNode }

/** Two pages of one menu item (D-085). The first tab has no ?tab=; changing tab drops the other tab's search. */
function Tabbed({ id, label, tabs }: { id: string; label: string; tabs: [Tab, Tab] }) {
  const [params, setParams] = useSearchParams()
  const on = tabs.find((t) => t.key === params.get('tab')) ?? tabs[0]
  return (
    <div className="flex flex-col gap-6">
      <PillTabs label={label} idPrefix={id} tabs={tabs.map(({ key, label: text }) => ({ key, label: text }))} value={on.key}
        onChange={(key) => setParams(key === tabs[0].key ? {} : { tab: key }, { replace: true })} />
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`${id}-panel-${t.key}`} aria-labelledby={`${id}-tab-${t.key}`} hidden={t !== on}>{t === on && t.page}</div>
      ))}
    </div>
  )
}

export function PeoplePage() {
  return <Tabbed id="people" label="สมาชิกและคำขอ" tabs={[
    { key: 'members', label: 'สมาชิก', page: <MembersPage /> },
    { key: 'requests', label: 'คำขอเข้าร่วมสถาบัน', page: <JoinRequestsPage /> },
  ]} />
}

export function InstitutionSettingsPage() {
  return <Tabbed id="settings" label="ข้อมูลและแม่แบบ" tabs={[
    { key: 'info', label: 'ข้อมูลสถาบัน', page: <InstitutionInfoPage /> },
    { key: 'templates', label: 'แม่แบบเกียรติบัตร', page: <TemplatesPage /> },
  ]} />
}
```

`tabs` is rebuilt on each render, but `on` comes from the same array, so `t === on` holds.

- [ ] **Step 3: Links and search inside the pages**

- `JoinRequestsPage.tsx`: `setParams(v ? { q: v } : {})` would drop `tab`. Replace the three lines `params` / `q` / `setQ` with `const [q, setQ] = useUrlState<string>('q', '')`.
- `MembersPage.tsx:138`: `<Link to="?tab=requests" className="font-medium underline">`.
- Test in `join.test.tsx`: render `JoinRequestsPage` at `/institution/i1/members?tab=requests`, type in `ค้นหาคำขอ`, and expect the location search to keep `tab=requests`.

```tsx
  it('searching keeps the tab in the address (D-085)', async () => {
    let at = ''
    function Where() { at = useLocation().search; return null }
    const user = userEvent.setup()
    renderAt('/institution/i1/members?tab=requests', '/institution/:instId/members', <><Where /><JoinRequestsPage /></>)
    await user.type(await screen.findByLabelText('ค้นหาคำขอ'), 'a')
    expect(at).toBe('?tab=requests&q=a')
  })
```

- [ ] **Step 4: ภาพรวม**

In `InstitutionDashboardPage.tsx`:
- The action link: `to="../certificates/issue"`, text `ออกเกียรติบัตร`.
- The failed card's `note`, when `d.certs.failed > 0` and `canIssue`: `<Link to="../certificates?status=failed" relative="path" className="underline">ดูใบที่บันทึกไม่สำเร็จ</Link>`.
- The note `เฉพาะที่คุณอัปโหลด` becomes `เฉพาะใบที่คุณออก`.

`GLOSSARY.md`: add `ดูใบที่บันทึกไม่สำเร็จ`.

- [ ] **Step 5: Router**: `members: <PeoplePage />` and `info: <InstitutionSettingsPage />`, lazy, replacing the two imports. `requests` and `templates` stay as they are until Task 10.

- [ ] **Step 6: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck`
Expected: all pass.

```bash
git add apps/web GLOSSARY.md && git commit -m "feat(web): members with requests, institution details with templates"
```

---

### Task 10: Five menu items, a top bar, a bottom bar and redirects

**Files:**
- Create: `app/ZoneTabs.tsx`, `app/OldPath.tsx`
- Modify: `app/nav.ts`, `app/navIcons.tsx:30`, `app/ZoneLayout.tsx`, `app/ZoneNav.tsx:107`, `app/router.tsx`, `components/ui/StickyActions.tsx`, `components/wizard/Wizard.tsx:160`, `components/ui/Toaster.tsx:9`, `features/auth/DemoPicker.tsx:6-7`, `services/certificates.ts`, `lib/demo.ts`
- Delete: `features/institution/IssuedPage.tsx`, `RevokePage.tsx`, `institution.test.tsx`
- Test: `app/router.test.tsx`

**Interfaces:**
- Consumes: `CertificatesPage`, `IssuePage`, `PeoplePage`, `InstitutionSettingsPage`, `usePopup()`.
- Produces: `ZoneTabs({ items, hrefOf, place }: { items: NavItem[]; hrefOf: (i: NavItem) => string; place: 'top' | 'bottom' })`; `OldPath({ to, tab, keepQ }: { to: string; tab?: string; keepQ?: boolean })`.

- [ ] **Step 1: Write the failing tests** in `router.test.tsx`

Let `renderAt` end with `return router`. Add to the mocks `vi.mock('../services/certificates', async (load) => ({ ...(await load<typeof import('../services/certificates')>()), listAllIssued: vi.fn().mockResolvedValue([]) }))`. Replace the first three navigation tests and the `issue page` test with:

```tsx
  it.each([
    ['owner', ['ภาพรวม', 'เกียรติบัตร', 'สมาชิก', 'ประวัติ', 'ข้อมูลสถาบัน']],
    ['admin', ['ภาพรวม', 'เกียรติบัตร', 'สมาชิก', 'ประวัติ', 'ข้อมูลสถาบัน']],
    ['issuer', ['ภาพรวม', 'เกียรติบัตร']],
    ['member', ['ภาพรวม']],
  ] as const)('an institution %s sees %j', (role, labels) => {
    expect(visibleNav(INSTITUTION_NAV, 'learner', role).map((n) => n.label)).toEqual(labels)
  })
  it('staff keep หน้าหลัก in the menu (D-074)', () => {
    expect(ADMIN_NAV[0]).toMatchObject({ label: 'หน้าหลัก', href: '/' })
  })
```

```tsx
describe('institution zone', () => {
  const member = (member_role: Membership['member_role']): Membership => ({ ...issuerOf('i1'), member_role })

  it.each([
    ['issued?q=ก', '/institution/i1/certificates', '?q=ก'],
    ['issued?page=2', '/institution/i1/certificates', ''],
    ['revoke?q=ก', '/institution/i1/certificates', '?q=ก'],
    ['issue', '/institution/i1/certificates/issue', ''],
    ['jobs', '/institution/i1/certificates/issue', ''],
    ['requests', '/institution/i1/members', '?tab=requests'],
    ['templates', '/institution/i1/info', '?tab=templates'],
  ])('the old address %s goes to %s%s', async (old, pathname, search) => {
    const router = renderAt(`/institution/i1/${old}`, 'learner', [member('owner')])
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe(pathname)
      expect(decodeURIComponent(router.state.location.search)).toBe(search)
    })
  })
  it.each(['requests', 'templates'])('a redirect does not get an issuer past the guard: %s', async (old) => {
    renderAt(`/institution/i1/${old}`, 'educator', [issuerOf('i1')])
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('a plain member cannot open the certificates or issue one', async () => {
    renderAt('/institution/i1/certificates/issue', 'learner', [member('member')])
    expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
  })
  it('issuer opens the issue page; its menu item stays marked', async () => {
    renderAt('/institution/i1/certificates/issue', 'educator', [issuerOf('i1')])
    expect(await screen.findByRole('heading', { level: 1, name: 'ออกเกียรติบัตร' })).toBeInTheDocument()
    const top = screen.getByRole('navigation', { name: 'เมนูสถาบัน' })
    expect(within(top).getByRole('link', { name: 'เกียรติบัตร' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'CertChain หน้าแรก' })).toHaveAttribute('href', '/')
  })
  it('the phone menu shows three items and the rest under เพิ่มเติม', async () => {
    renderAt('/institution/i1/dashboard', 'learner', [member('owner')])
    const bottom = await screen.findByRole('navigation', { name: 'เมนูสถาบันบนมือถือ' })
    expect(within(bottom).getAllByRole('link')).toHaveLength(3)
    await userEvent.setup().click(within(bottom).getByRole('button', { name: 'เพิ่มเติม' }))
    expect(within(bottom).getAllByRole('link').map((a) => a.textContent)).toEqual(['ภาพรวม', 'เกียรติบัตร', 'สมาชิก', 'ประวัติ', 'ข้อมูลสถาบัน'])
  })
  it('an issuer has no เพิ่มเติม', async () => {
    renderAt('/institution/i1/dashboard', 'educator', [issuerOf('i1')])
    const bottom = await screen.findByRole('navigation', { name: 'เมนูสถาบันบนมือถือ' })
    expect(within(bottom).queryByRole('button')).toBeNull()
  })
})
```

Run `vitest run src/app/router.test.tsx`. Expected: FAIL on the menu labels and the redirects.

- [ ] **Step 2: `nav.ts` and `navIcons.tsx`**

```ts
// D-085: five items for the institution instead of eleven; หน้าหลัก is the logo.
export const INSTITUTION_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'certificates', label: 'เกียรติบัตร', memberRoles: ISSUERS },
  { path: 'members', label: 'สมาชิก', memberRoles: INST_ADMINS },
  { path: 'audit', label: 'ประวัติ', memberRoles: INST_ADMINS },
  { path: 'info', label: 'ข้อมูลสถาบัน', memberRoles: INST_ADMINS },
]
```

`BY_PATH.institution`: `{ dashboard: 'dashboard', certificates: 'docCheck', members: 'people', audit: 'history', info: 'building', revoke: 'revoke' }`. `revoke` stays: `InstitutionInfoPage` uses the icon.

- [ ] **Step 3: `OldPath.tsx`**

```tsx
import { Navigate, useParams, useSearchParams } from 'react-router-dom'

/** An institution address from before D-085. Notifications and emails already sent use them. The new page checks the role. */
export function OldPath({ to, tab, keepQ = false }: { to: string; tab?: string; keepQ?: boolean }) {
  const { instId } = useParams()
  const q = useSearchParams()[0].get('q')
  const next = new URLSearchParams()
  if (tab) next.set('tab', tab)
  if (keepQ && q) next.set('q', q)
  return <Navigate replace to={{ pathname: `/institution/${instId}/${to}`, search: next.toString() }} />
}
```

`router.tsx`: `INSTITUTION_PAGES` becomes `{ dashboard, certificates: <CertificatesPage />, members: <PeoplePage />, audit, info: <InstitutionSettingsPage /> }`; remove the separate `certificates` child from Task 6 and the unused lazy imports. After `...zoneChildren(...)`:

```tsx
      { path: 'certificates/issue', element: <RequireMemberRole roles={ISSUERS}><IssuePage /></RequireMemberRole> },
      { path: 'issued', element: <OldPath to="certificates" keepQ /> },
      { path: 'revoke', element: <OldPath to="certificates" keepQ /> },
      { path: 'issue', element: <OldPath to="certificates/issue" /> },
      { path: 'jobs', element: <OldPath to="certificates/issue" /> },
      { path: 'requests', element: <OldPath to="members" tab="requests" /> },
      { path: 'templates', element: <OldPath to="info" tab="templates" /> },
```

- [ ] **Step 4: `ZoneTabs.tsx`**

```tsx
import { NavLink, useLocation } from 'react-router-dom'
import { usePopup } from '../lib/usePopup'
import type { NavItem } from './nav'
import { NavIcon } from './navIcons'

type Props = { items: NavItem[]; hrefOf: (item: NavItem) => string; place: 'top' | 'bottom' }
const TOP = 'inline-flex min-h-11 items-center rounded-full px-4 font-medium transition-colors duration-150 hover:bg-surface aria-[current=page]:bg-primary aria-[current=page]:text-on-primary'
const CELL = 'flex min-h-16 w-full flex-col items-center justify-center gap-0.5 px-1 text-center font-medium leading-snug aria-[current=page]:bg-primary aria-[current=page]:text-on-primary data-on:bg-primary data-on:text-on-primary'

/** The institution menu (D-085): in the top bar on a computer, at the bottom of the screen on a phone. */
export function ZoneTabs({ items, hrefOf, place }: Props) {
  if (place === 'top') {
    return (
      <nav aria-label="เมนูสถาบัน" className="hidden min-w-0 flex-wrap gap-1 md:flex">
        {items.map((i) => <NavLink key={i.path} to={hrefOf(i)} className={TOP}>{i.label}</NavLink>)}
      </nav>
    )
  }
  // More than four do not fit at 16px on a narrow phone: three, and the rest behind เพิ่มเติม.
  const shown = items.length > 4 ? items.slice(0, 3) : items
  const rest = items.slice(shown.length)
  return (
    <nav aria-label="เมนูสถาบันบนมือถือ" data-bottom-bar className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      <ul className="flex">
        {shown.map((i) => (
          <li key={i.path} className="min-w-0 flex-1">
            <NavLink to={hrefOf(i)} className={CELL}><NavIcon zone="institution" path={i.path} />{i.label}</NavLink>
          </li>
        ))}
        {rest.length > 0 && <li className="min-w-0 flex-1"><More items={rest} hrefOf={hrefOf} /></li>}
      </ul>
    </nav>
  )
}

function More({ items, hrefOf }: Omit<Props, 'place'>) {
  const { open, setOpen, root, button, panelId } = usePopup()
  const parts = useLocation().pathname.split('/')
  const here = items.some((i) => parts.includes(i.path))
  return (
    <div ref={root}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} data-on={here || undefined} onClick={() => setOpen((v) => !v)} className={CELL}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-6"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        เพิ่มเติม
      </button>
      {open && (
        <ul id={panelId} className="absolute bottom-[calc(100%+0.5rem)] right-2 flex w-56 flex-col rounded-lg bg-paper p-2 shadow-card">
          {items.map((i) => (
            <li key={i.path}><NavLink to={hrefOf(i)} className={`${TOP} w-full gap-3`}><NavIcon zone="institution" path={i.path} />{i.label}</NavLink></li>
          ))}
        </ul>
      )}
    </div>
  )
}
```

- [ ] **Step 5: `ZoneLayout.tsx`**

Keep the current component for `me` and `admin`. At its top, after `if (!profile) return null`, add `if (zone === 'institution') return <InstitutionShell items={items} hrefOf={hrefOf} title={title} />` (take `hrefOf` from `useZone`), and below it:

```tsx
/** D-085: the institution has its menu in view on every page, so no drawer and no breadcrumbs. */
function InstitutionShell({ items, hrefOf, title }: Pick<ReturnType<typeof useZone>, 'items' | 'hrefOf' | 'title'>) {
  const { pathname } = useLocation()
  const inside = pathname.endsWith('/certificates/issue') // the only page below a menu item
  return (
    <div className="min-h-[calc(100dvh-var(--demo-h))] bg-surface">
      <IdleWatcher />
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">ข้ามไปเนื้อหาหลัก</a>
      <header className="sticky top-[var(--demo-h)] z-20 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rule bg-paper px-4 py-2 md:top-0 md:px-8 print:hidden">
        <Link to="/" aria-label="CertChain หน้าแรก" className="inline-flex min-h-11 items-center gap-2 font-serif text-3xl italic"><BrandMark className="size-8 shrink-0" />CertChain</Link>
        <p className="hidden max-w-56 truncate text-ink-soft xl:block">{title}</p>
        <ZoneTabs items={items} hrefOf={hrefOf} place="top" />
        <div className="relative ml-auto flex items-center gap-2">
          <Link to="/search" aria-label="ค้นหาแฟ้มสะสมผลงานและสถาบัน" className="grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-surface">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </Link>
          <NotificationBell /><ProfileMenu />
        </div>
      </header>
      <main id="main" className="mx-auto min-w-0 max-w-[90rem] p-4 pb-28 md:p-8">
        {inside && <div className="mb-5"><BackButton fallback={hrefOf({ path: 'certificates', label: '' })} /></div>}
        <div key={pathname} className="animate-enter"><Suspense fallback={<PageLoading />}><Outlet /></Suspense></div>
      </main>
      <ZoneTabs items={items} hrefOf={hrefOf} place="bottom" />
    </div>
  )
}
```

The header must fit 375px: logo, search, bell and account are 32+~115+44+44+44 plus gaps, about 330px.

Remove line 107 of `ZoneNav.tsx` (the drawer no longer serves the institution).

- [ ] **Step 6: Things that stick to the bottom**

- `StickyActions.tsx` and `Wizard.tsx:160`: `bottom-0` becomes `bottom-[var(--bar-h,0px)]`. `StickyActions` and the non-bare wizard bar sit in white cards now: `bg-surface` becomes `bg-paper`.
- `Toaster.tsx:9`: replace `+4rem` with `+4rem+var(--bar-h,0px)`.
- `index.css`, so that everything on the page, the toaster included, knows the height of the phone menu:

```css
@media (max-width: 767px) { :root:has([data-bottom-bar]) { --bar-h: calc(4rem + env(safe-area-inset-bottom)); } }
```

- [ ] **Step 7: Remove what is unused**

- `git rm` `IssuedPage.tsx`, `RevokePage.tsx`, `institution.test.tsx` (its cases are in `CertificatesPage.test.tsx` and `IssuePage.test.tsx`).
- `services/certificates.ts`: `listIssued`, `PAGE_SIZE`. `lib/demo.ts`: `listIssued`.
- `DemoPicker.tsx`: `issuer` starts at `/certificates/issue`, `institution_admin` at `/certificates`.
- Run `grep -rnE "listIssued|PAGE_SIZE|IssuedPage|RevokePage|BatchIssuePage" apps/web/src`. Expected: nothing.

- [ ] **Step 8: Check and commit**

Run: `pnpm -C apps/web test && pnpm -C apps/web typecheck && pnpm -C apps/web lint && pnpm -C apps/web build`
Expected: all pass.

```bash
git add -A apps/web && git commit -m "feat(web): five-item institution menu with redirects from the old addresses"
```

---

### Task 11: End-to-end test, browser check and documents

**Files:**
- Modify: `apps/web/e2e/core-flow.spec.ts`, `apps/web/e2e/screenshots.spec.ts`, `DESIGN_SYSTEM.md`, `PROJECT_PLAN.md` §8, `GLOSSARY.md`, `DECISIONS.md`, `PROGRESS.md`

- [ ] **Step 1: `core-flow.spec.ts`**, steps 1 and 4

```ts
  // 1. issuer issues a certificate (system-generated PDF) to the sample learner
  await pickRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await expect(page.getByRole('heading', { level: 1, name: 'ออกเกียรติบัตร' })).toBeVisible()
  await page.getByLabel('ชื่อกิจกรรม').fill(ACTIVITY)
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByLabel('ชื่อ-นามสกุลผู้รับ').fill('สมหญิง ใจดี')
  await page.getByLabel('อีเมลผู้รับ').fill(LEARNER_EMAIL)
  await page.getByRole('button', { name: 'เพิ่มผู้รับ' }).click()
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByRole('button', { name: 'ยืนยันและออกเกียรติบัตร' }).click()
  await expect(page.getByText('สรุปผล')).toBeVisible({ timeout: 15_000 })
  await logout(page)
```

```ts
  // 4. issuer revokes it from the activity
  await pickRole(page, 'ผู้มีสิทธิ์ออกเกียรติบัตร')
  await page.getByRole('navigation', { name: 'เมนูสถาบัน', exact: true }).getByRole('link', { name: 'เกียรติบัตร' }).click()
  await page.getByRole('link', { name: new RegExp(ACTIVITY) }).click()
  await page.getByLabel('เลือก สมหญิง ใจดี').check()
```

The lines after `เพิกถอน (1)` stay. Demo mode has no identity prompt; if `ensure()` shows one, follow what the old test did at the same point. Update the comment in the header.

Run: `pnpm -C apps/web test:e2e`
Expected: PASS (screenshots skipped).

- [ ] **Step 2: `screenshots.spec.ts`**: change the paths, keep the file numbers

| File | Path under `/institution/${INST}` |
|---|---|
| 30 | `/certificates/issue` |
| 32 (rename `32-issuer-album`) | `/certificates?activity=` + encoded first demo activity |
| 33, 41 | `/certificates` |
| 40 | `/info` |
| 43 (rename `43-inst-admin-album`) | the same album as 32 |
| 44 | `/members?tab=requests` |
| 47 (rename `47-inst-admin-issue`) | `/certificates/issue` |
| 48 | `/info?tab=templates` |

If a shot fills in the old issue form (the lines after the `30-issuer-issue` visit), use the steps of Step 1. Do not regenerate the thesis screenshots now (spec §9); try the file with `SCREENSHOT_DIR` set to a temporary folder.

- [ ] **Step 3: Check in the browser** (`web-demo`, port 5176; ผู้ดูแลสถาบัน and ผู้มีสิทธิ์ออกเกียรติบัตร)

For ภาพรวม, เกียรติบัตร, one album, the certificate panel, the revoke dialog, all three issue steps, the progress screen, both tabs of สมาชิก and ข้อมูลสถาบัน, and ประวัติ, at 375px and 1280px, in both themes:

- nothing scrolls sideways: `document.documentElement.scrollWidth <= innerWidth`
- no console errors
- no text over the bottom bar, and the wizard's buttons sit above it
- with the keyboard only: open an album, a certificate, tick, revoke, issue to one person, choose a theme; the focus ring is always visible and returns to the button that opened a dialog
- with `prefers-reduced-motion`, panels and albums only fade

Then look over `/`, `/verify`, `/search`, `/login`, `/s/...`, `/p/...`, `/me/*` and `/admin/*` in both themes for text that cannot be read. Fix colour problems now; layout belongs to sets 2–4. A public page must not show anything it did not show before.

- [ ] **Step 4: Documents** (Thai)

- `DESIGN_SYSTEM.md`: §2 the token table from `index.css`, the rule "ค่าสีอยู่ใน `index.css` ที่เดียว", `ink-soft` and status colours not on `brand`/`picked`, album colours; §3 fonts; shadows, corners, focus ring; the dark theme now exists; §4 the institution shell; §5 `SearchForm`, `Dialog side`, `DataTable pageSize`, `ZoneTabs`, `Button danger`. Mark the Positivus direction as replaced by D-085.
- `PROJECT_PLAN.md` §8: the institution routes and the redirect table.
- `GLOSSARY.md`: `ประวัติ` as the menu word for `ประวัติการทำรายการ`; check every new string of this set against the file.
- `DECISIONS.md` D-085: dark bands use `#F0FDFA` text instead of the spec's `#FFFFFF`; reading oldest first; refusing re-confirmation during a revoke run stops the run.
- `PROGRESS.md`: set 1 done and waiting for approval; still open: migration `0034` not run on a database, sets 2–4, thesis chapter 2 and screenshots after set 4.

- [ ] **Step 5: Final check**

```bash
pnpm test && pnpm typecheck && pnpm -C apps/web lint && pnpm -C apps/web build && pnpm -C apps/web test:e2e
git diff --stat <task-0-commit>..HEAD -- apps/api supabase contracts
```

Expected: all pass; the second command prints nothing. Use the root scripts that exist in `package.json`; `pnpm test` includes the API tests, which must be unchanged.

```bash
git add apps/web/e2e *.md && git commit -m "docs: Teal Mint set 1 design system, routes, glossary and progress"
```

- [ ] **Step 6: Stop.** Show the user the pages (screenshots or the running demo) and wait for approval before set 2. Do not push, merge or release.
