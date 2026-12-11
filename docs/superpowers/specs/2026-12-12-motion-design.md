# Motion pass (D-066) — design

**Status:** approved in chat 2026-12-12 · **Branch:** `redesign/shoppe-motion` (stacked on `redesign/shoppe-w4`, PR #52)

## 1. Goal

The site should move the way two reference sites do (`Setto-TSET/portfolio`, `PharmacyCouncil_Project/digitalX`). Both use expo-out easing, staggered reveals and pointer-tilt cards. We adopt their motion only. Positivus colours, fonts, borders and shadows stay, and so does the D-064 layout.

## 2. Approach

We use CSS plus small React hooks and add no new dependency.

The existing system is CSS keyframes in `index.css` (`enter`, `rise`, `pop-in`), View Transitions (sidebar pill) and a `prefers-reduced-motion` block. We extend it.

We rejected two alternatives:
- `motion` costs about 35 KB gzip against the Lighthouse ≥ 85 budget.
- anime.js manipulates the DOM imperatively and does not fit React.

Shared easing token: `--ease-expo: cubic-bezier(0.16, 1, 0.3, 1)`, added next to `--ease-out`.

## 3. Pieces

| # | Piece | Where | Behaviour |
|---|---|---|---|
| 1 | Hero headline surface | `HomePage.tsx` hero h1 | Each of the 3 lines rises 0.45em from below its own baseline, clipped by `clip-path: inset(...)` so it emerges from a line. The lines are staggered by 120 ms. The lead text and buttons follow with `rise`. The whole intro finishes in ≤ 1 s. Pure CSS, using a `.surface` class with `--d` delay. |
| 2 | Scroll reveal | new `hooks/useReveal.ts` + `.reveal` CSS | One shared IntersectionObserver (`rootMargin: 0px 0px -10% 0px`, once). An element starts `opacity:0; translateY(20px)` **only after** `<html>` has the `js-motion` class, which is set in `main.tsx`. Without JS, nothing is hidden. Children of a grid stagger by `--i × 60ms`, capped at index 6. Used on section headings and card grids of home, search, `/p/:slug`, `/verify/*` and the institution page. |
| 3 | Page enter | `PublicShell.tsx` | The public `<main>` keyed by pathname gets `animate-enter` (already used by the app shell), so public pages enter softly too. |
| 4 | Tilt card | new `components/ui/Tilt.tsx` | Wrapper div. When `pointerType === 'mouse'` it sets CSS vars `--rx/--ry` (max 6°) and `--mx/--my`. A `::after` spotlight uses `radial-gradient(... color-mix(in oklab, var(--brand) 25%, transparent) ...)`. It resets on leave. Touch and reduced motion get no tilt. Applied to `PersonCard`, `InstitutionCard`, and `CertCard`/`ItemCard` on `/p/:slug`. Not used in tables, forms or app pages. |
| 5 | Count-up | new `components/ui/CountUp.tsx` | `<CountUp to={n} />` renders `n` in the markup, so screen readers and tests see the final value. When first seen, it animates 0 to n over 900 ms with `requestAnimationFrame` and expo-out. Reduced motion shows `n` at once. Used on the certificate-count badge of person cards and on the tab counts in `/search`. |
| 6 | Button ripple | `Button.tsx` | `onPointerDown` appends a `<span class="ripple">` at the press point. It scales 0→4 and fades .25→0 over 600 ms, then removes itself. The button gets `overflow-hidden` and `isolate`. The ripple colour is `currentColor` at low opacity. Reduced motion: no ripple. Every page gets it. |
| 7 | Sliding pill | `PillTabs.tsx` | The selected lime pill glides to the new tab via `document.startViewTransition` with a `view-transition-name` on the pill, the same pattern as the sidebar pill. Fallback is an instant switch. |

App pages (`/me`, `/institution`, `/admin`) get only #6 and their existing `animate-enter`.

## 4. Rules

- Animate only `transform`, `opacity` and `clip-path`. Never animate layout properties. CLS must stay < 0.1.
- `prefers-reduced-motion: reduce`: pieces 1, 2 and 3 become a plain fade. Pieces 4 and 6 are off, piece 5 jumps to the final value and piece 7 switches instantly. This differs on purpose from digitalX, which ignores the setting, because DESIGN_SYSTEM requires it.
- Content is never hidden before JS runs (`.js-motion` gate). An element the observer never reaches, for example in print, stays visible.
- No colour hex. Use tokens and `color-mix` on tokens only.
- Keyboard focus rings are unchanged. A tilted card still shows its focus ring.

## 5. Testing

- vitest:
  - `useReveal` adds `is-visible` when the mocked IntersectionObserver fires.
  - `CountUp` renders the final number in the DOM, and under reduced motion does not start a rAF loop.
  - `Button` appends and removes a ripple span, and appends none under reduced motion.
  - `Tilt` ignores `pointerType: 'touch'`.
  - Existing `PillTabs`, `Carousel` and portfolio tests stay green.
- Manual check in the `web-demo` preview at 375 px and desktop: hero intro, reveal while scrolling, tilt on cards, ripple, pill slide, no console errors, horizontal overflow 0.

## 6. Out of scope

- 3D mascots and three.js scenes.
- Marquee bands and rotating words.
- A new stats strip (count-up uses existing numbers only).
- Tilt and reveal on app pages.

## 7. Docs to update

- DESIGN_SYSTEM.md motion section: the new primitives and the reduced-motion matrix.
- DECISIONS.md: D-066.
- PROGRESS.md: a note.
