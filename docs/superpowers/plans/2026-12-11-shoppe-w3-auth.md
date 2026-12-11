# Shoppe layout W3 — sign-in / sign-up popup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page that uses `AuthCard` (`/login`, `/admin/login`, `/login/forgot`, `/login/otp`, `/register`) gets the Shoppe "Create Account" layout. The popup becomes one narrow column with lime blobs, pill fields and pill buttons. Sign-up wizard steps show as dots.

**Architecture:**
- `AuthCard` drops the illustration column. It becomes a `max-w-md` single column with two decorative SVG blobs behind the content.
- Pill fields and pill buttons are scoped CSS under `.auth-pop` in `index.css`. This touches no call site and leaves the rest of the app unchanged.
- `Button` gets a `data-button` hook so the CSS can find it.
- `Wizard`'s existing `bare` mode (used only by the sign-up popup) swaps the numbered chips for Carousel-style dots.

**Tech Stack:** React 19, TS strict, Tailwind v4 (Positivus tokens), React Router, Vitest + Testing Library.

## Global Constraints

- Colours, fonts, borders and block shadows stay Positivus (D-037, D-061).
- Use token classes or CSS variables only (`bg-paper`, `bg-surface`, `bg-brand`, `fill-brand`, `fill-surface`, `border-ink`, `var(--surface)`). No hex values in components.
- No new dependency.
- Thai UI copy is unchanged. The only new visible word is "ยกเลิก". Code, comments and commits are in English (Conventional Commits), and commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Touch targets are ≥ 44px. Fields are ≥ 48px tall, primary buttons are 56px. Text is ≥ 16px. Keyboard focus stays visible (global `:focus-visible`).
- Labels stay visible; a placeholder never replaces a label. Errors stay under the field (`FormError`).
- Decoration is `aria-hidden` and sits behind the content (`-z-10` inside an `isolate` wrapper). It never covers a field.
- Spec: `docs/superpowers/specs/2026-12-11-shoppe-layout-design.md` §3.3.
- Keep these: the route-based popup behaviour, Esc/close navigating to `/`, the exit animation, the review #16 `aria-label`/`aria-describedby` on role buttons, and the draft-saving wizard.
- TS strict, no `any`.

---

### Task 1: Single-column `AuthCard`, pill fields and buttons, capsule role rows

**Files:**
- Modify: `apps/web/src/features/auth/AuthCard.tsx` (full rewrite below)
- Modify: `apps/web/src/index.css`: remove the `.auth-art` rule and add the `.auth-pop` pill rules
- Modify: `apps/web/src/components/ui/Button.tsx`: add `data-button=""`
- Modify: `apps/web/src/features/auth/LoginPage.tsx`: `RolePicker` button class
- Modify: `apps/web/src/features/auth/DemoPicker.tsx`: role button class
- Delete: `apps/web/src/assets/auth-illustration.jpg` (only `AuthCard` imports it; confirm with grep first)
- Test: `apps/web/src/features/auth/AuthCard.test.tsx` (new)

**Interfaces:**
- `AuthCard({ title, lead, aside, children })`: the signature is unchanged.
- Produces: `.auth-pop [data-button]` and `.auth-pop` text-input pill rules. Task 2's wizard buttons rely on them automatically.

- [ ] **Step 1: Write the failing test** `apps/web/src/features/auth/AuthCard.test.tsx`

```tsx
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthCard } from './AuthCard'

function renderCard() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/" element={<p>หน้าแรก</p>} />
        <Route path="/login" element={<AuthCard title="เข้าสู่ระบบ" lead="บรรทัดรอง"><p>ฟอร์ม</p></AuthCard>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AuthCard (Shoppe layout)', () => {
  it('is one column: title, lead, content, one close button and no picture', () => {
    renderCard()
    expect(screen.getByRole('heading', { level: 1, name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
    expect(screen.getByText('บรรทัดรอง')).toBeInTheDocument()
    expect(screen.getByText('ฟอร์ม')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'ปิด' })).toHaveLength(1)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('the cancel link leaves the popup for the home page', async () => {
    const user = userEvent.setup()
    renderCard()
    await user.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    expect(await screen.findByText('หน้าแรก')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it and expect a FAIL**

Run: `pnpm vitest run src/features/auth/AuthCard.test.tsx`
Expected: FAIL. There are two "ปิด" buttons, an `img` is present, and there is no "ยกเลิก" button.

- [ ] **Step 3: Rewrite `AuthCard.tsx`**

```tsx
import { usePageTitle } from '../../lib/usePageTitle'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaptchaWidget } from '../../components/Turnstile'
import { BrandMark } from '../public/directory'

// The page under the popup is decoration only; unit tests skip it (it needs live queries).
const Backdrop = import.meta.env.MODE === 'test'
  ? null
  : lazy(() => import('../public/HomePage').then((m) => ({ default: m.HomePage })))

/** Organic blob (Shoppe "Create Account", D-064). Decoration only. */
const BLOB = 'M44.7,-58.3C56.6,-47.6,64,-31.8,67.5,-15C71,1.8,70.5,19.6,62.4,33.2C54.2,46.8,38.4,56.2,21.4,62.6C4.4,69,-13.8,72.4,-30.2,66.8C-46.6,61.3,-61.2,46.8,-68.4,29.4C-75.6,12,-75.4,-8.3,-67.6,-24.6C-59.8,-40.9,-44.4,-53.1,-28.6,-62.8C-12.8,-72.5,3.4,-79.6,18.6,-76.4C33.8,-73.2,32.8,-69,44.7,-58.3Z'

/**
 * Sign-in as a popup over the home page (replaces the full login page).
 * The route stays /login, /login/otp or /admin/login so guards, redirects and email links keep working;
 * the page underneath is inert. Native <dialog>: focus trap and Esc come from the browser.
 * Shoppe layout (D-064): one narrow column, lime blobs behind it; fields and buttons are pills (index.css .auth-pop).
 */
export function AuthCard({ title, lead, aside, children }: { title: string; lead?: string; aside?: ReactNode; children: ReactNode }) {
  usePageTitle(title)
  const ref = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const d = ref.current
    if (!d || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '') // jsdom
  }, [])

  const [closing, setClosing] = useState(false)
  // Play the exit (index.css .auth-pop) before leaving; the timer is the fallback when no animation runs.
  const close = () => {
    if (closing) return
    setClosing(true)
    window.setTimeout(() => navigate('/', { replace: true }), 190)
  }

  return (
    <>
      {Backdrop && <div inert aria-hidden="true"><Suspense fallback={null}><Backdrop still /></Suspense></div>}
      <dialog
        ref={ref}
        aria-labelledby="auth-title"
        data-closing={closing || undefined}
        onCancel={(e) => { e.preventDefault(); close() }}
        className="auth-pop m-auto w-[min(28rem,calc(100%-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-x-hidden overflow-y-auto rounded-lg bg-paper p-0 text-ink shadow-card backdrop:bg-ink/55"
      >
        <div className="relative isolate">
          <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -top-20 -right-24 -z-10 w-64 fill-brand">
            <path d={BLOB} transform="translate(100 100)" />
          </svg>
          <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-20 -left-20 -z-10 w-48 fill-surface">
            <path d={BLOB} transform="translate(100 100) rotate(140)" />
          </svg>
          <div className="auth-stagger flex flex-col gap-5 p-6 pb-8 sm:p-10">
            <button
              type="button"
              onClick={close}
              aria-label="ปิด"
              className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full border border-ink bg-paper transition-colors duration-150 hover:bg-brand"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
            </button>
            <p className="inline-flex items-center gap-2 font-display text-2xl font-bold">
              <BrandMark />CertChain
            </p>
            <div className="flex flex-col gap-2">
              <h1 id="auth-title" className="text-[2.5rem] md:text-[3rem]">{title}</h1>
              {lead && <p className="text-ink-soft">{lead}</p>}
              {aside}
            </div>
            <div className="flex flex-col gap-4">
              {children}
              <CaptchaWidget />
              <button type="button" onClick={close} className="min-h-11 self-center px-4 font-medium underline">ยกเลิก</button>
            </div>
          </div>
        </div>
      </dialog>
    </>
  )
}
```

- [ ] **Step 4: `index.css`**

Delete this line:

```css
.auth-pop[open] .auth-art { animation: art-in 700ms cubic-bezier(0.16, 1, 0.3, 1) 60ms both; }
```

Also delete the now-unused `@keyframes art-in …` line. Edit the comment above them to read `/* Inside the popup: the form rises in a short stagger. */`. Add right after the `.auth-stagger` rules:

```css
/* Shoppe layout (D-064): inside the sign-in / sign-up popup, text fields and buttons are pills.
   Unlayered, so it wins over the Tailwind utilities on the shared TextField / Button. OTP digit boxes stay square. */
.auth-pop input:is([type="email"], [type="password"], [type="text"]):not([inputmode="numeric"]) { border-radius: 9999px; background: var(--surface); }
.auth-pop [data-button] { border-radius: 9999px; min-height: 3.5rem; }
```

- [ ] **Step 5: `Button.tsx`.** Add `data-button=""` on the `<button>` right after `{...rest}`:

```tsx
    <button
      {...rest}
      data-button=""
      disabled={disabled || loading}
```

- [ ] **Step 6: Capsule role rows**

`LoginPage.tsx` `RolePicker`: replace the button `className` with:

```tsx
              className="flex w-full items-center gap-3 rounded-[1.75rem] border border-ink bg-paper px-6 py-3 text-left transition-colors duration-150 hover:bg-brand">
```

`DemoPicker.tsx`: replace the button `className` with:

```tsx
              className="flex min-h-11 w-full flex-col items-start rounded-[1.75rem] border border-ink bg-paper px-6 py-3 text-left transition-colors duration-150 hover:bg-brand"
```

(`rounded-[1.75rem]` rather than `rounded-full`: these rows wrap to 2–3 lines on phones, and a full radius would cut into the text.)

- [ ] **Step 7: Delete the illustration**

Run `grep -rn "auth-illustration" apps/web` and expect only the import that was just removed (none left). Then `git rm apps/web/src/assets/auth-illustration.jpg`.

- [ ] **Step 8: Run focused tests, then everything**

Run: `pnpm vitest run src/features/auth`. Expected: PASS. Every LoginPage, Register, Forgot and Otp test still passes, because the copy and roles are unchanged.
Then run `pnpm typecheck`, `pnpm lint` and the full `pnpm vitest run`.

- [ ] **Step 9: Commit**

```bash
git add -A apps/web/src/features/auth apps/web/src/index.css apps/web/src/components/ui/Button.tsx apps/web/src/assets
git commit -m "feat(web): single-column sign-in popup with pill fields (D-064)"
```

---

### Task 2: Sign-up wizard steps as dots (`Wizard` `bare` mode)

**Files:**
- Modify: `apps/web/src/components/wizard/Wizard.tsx`: the step `<ol>` in the non-final return
- Test: `apps/web/src/components/wizard/Wizard.test.tsx`: append one test

**Interfaces:**
- Consumes: the `Wizard` prop `bare?: boolean`, which exists already. Only `RegisterPage` passes it.
- Non-bare wizards (`BatchIssuePage`, `RegisterInstitutionPage`) keep the numbered chips unchanged.

- [ ] **Step 1: Write the failing test.** Append inside `describe('Wizard', …)`:

```tsx
  it('bare mode (sign-up popup) shows steps as dots, not numbers', () => {
    render(<Wizard steps={steps} initial={initial} bare />)
    expect(screen.getByText('ขั้นที่ 1/3: ขั้นแรก')).toBeInTheDocument()
    expect(screen.queryByText('1')).not.toBeInTheDocument()
    expect(screen.getByLabelText('ขั้นที่ 1: ขั้นแรก')).toHaveAttribute('aria-current', 'step')
  })
```

- [ ] **Step 2: Run it and expect a FAIL**

Run: `pnpm vitest run src/components/wizard/Wizard.test.tsx`
Expected: FAIL, because the chip shows "1".

- [ ] **Step 3: Implement.** In `Wizard.tsx`, replace the `<ol>…</ol>` block (the one with the comment "Positivus step chips") with:

```tsx
        {/* Positivus step chips: done = ink, current = lime, ahead = outline. Reachable chips are buttons.
            In the sign-up popup (bare) they are Carousel-style dots instead (Shoppe, D-064): current dot is longer. */}
        <ol className={`flex items-center ${bare ? '' : 'gap-1.5'}`}>
          {steps.map((s, i) => {
            const label = `ขั้นที่ ${i + 1}: ${s.title}`
            if (bare) {
              const dot = `block h-2.5 rounded-full border border-ink transition-[width,background-color] duration-200 ease-out ${i === index ? 'w-8 bg-ink' : i < index ? 'w-2.5 bg-ink' : 'w-2.5 bg-paper'}`
              return (
                <li key={s.id}>
                  {reachable(i) ? (
                    <button type="button" className="grid min-h-11 min-w-11 place-items-center" onClick={() => setIndex(i)} aria-label={label}>
                      <span aria-hidden="true" className={dot} />
                    </button>
                  ) : (
                    <span className="grid min-h-11 min-w-11 place-items-center" aria-current={i === index ? 'step' : undefined} aria-label={label}>
                      <span aria-hidden="true" className={dot} />
                    </span>
                  )}
                </li>
              )
            }
            const look = i === index ? 'bg-brand text-ink' : i < index ? 'bg-ink text-on-dark' : 'bg-paper text-ink-soft'
            const chip = `inline-flex size-9 shrink-0 items-center sm:size-10 justify-center rounded-full border border-ink font-medium tabular ${look}`
            return (
              <li key={s.id} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true" className={`h-px w-3 sm:w-5 ${i <= index ? 'bg-ink' : 'bg-muted'}`} />}
                {reachable(i) ? (
                  <button type="button" className={`${chip} transition-colors duration-150 hover:bg-brand hover:text-ink`} onClick={() => setIndex(i)} aria-label={label}>{i + 1}</button>
                ) : (
                  <span className={chip} aria-current={i === index ? 'step' : undefined} aria-label={label}>{i + 1}</span>
                )}
              </li>
            )
          })}
        </ol>
```

- [ ] **Step 4: Run tests**

Run: `pnpm vitest run src/components/wizard src/features/auth/register`. Expected: PASS.
Then run `pnpm typecheck`, `pnpm lint` and the full `pnpm vitest run`.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/wizard
git commit -m "feat(web): sign-up wizard shows steps as dots (D-064)"
```

---

### Task 3: Verify, demo check, PR (controller)

- Demo (`web-demo`, port 5176) at 375px and at desktop width. Check `/login`, `/register`, `/register?as=institution` and `/login/forgot`:
  - single column
  - blobs sit behind the text
  - fields are pills ≥ 48px, buttons are 56px
  - dots step forward
  - no horizontal scroll
  - Esc, "ปิด" and "ยกเลิก" all return to `/`
  - no console errors
- Add a PROGRESS.md line-79 note, push `redesign/shoppe-w3`, and open a draft PR stacked on #50 (base `redesign/shoppe-w2`).
