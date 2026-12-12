# Motion pass (D-066) — design

**Status:** approved in chat 2026-12-12 · **Branch:** `redesign/shoppe-motion` (stacked on `redesign/shoppe-w4`, PR #52)

## 1. Goal

The site should move the way two reference sites do (`Setto-TSET/portfolio`, `PharmacyCouncil_Project/digitalX`). Both use expo-out easing, staggered reveals and pointer-tilt cards. We adopt their motion only. Positivus colours, fonts, borders and shadows stay, and so does the D-064 layout.

## 2. Approach

We add no new dependency.

The site already has a motion system:
- CSS keyframes in `index.css`: `enter`, `rise`, `pop-in` and `.stagger`.
- `--ease-out`, which is already the expo-out curve `cubic-bezier(0.16, 1, 0.3, 1)` both references use.
- View Transitions (sidebar pill).
- A `prefers-reduced-motion` block.
- **anime.js v4**, already installed. It drives the home hero (its lines already surface from their mask), the home "how it works" steps (`onScroll`), the `VerifyDemo`, `StatusSeal`, and the `CardGrid` mount stagger.

We reuse all of this, including `prefersReducedMotion()` and `hasFinePointer()` in `lib/motion.ts`.

We rejected the `motion` library because it would add about 35 KB gzip against the Lighthouse ≥ 85 budget.

## 3. Pieces

Already done, so the plan has no task for it:
- The hero headline surfacing.
- Page enter on `PublicShell` and the institution page.

| # | Piece | Where | Behaviour |
|---|---|---|---|
| 1 | Scroll reveal | new `lib/useReveal.ts` | `useReveal<T>(ready)` returns a ref. It animates the element's children `opacity 0→1, y 20→0`, 600 ms, `out(4)`, with a delay of `min(i,6) × 60ms`. It uses anime.js `onScroll` (enter at `bottom-=10% top`, once), the pattern the home steps already use. It runs in `useLayoutEffect`, so without JS nothing is hidden, and under reduced motion it does nothing. It replaces `useStagger` in `CardGrid`, so search grids reveal on scroll instead of on mount. It also applies to the home `SectionHead` and the portfolio certificate and works grids. |
| 2 | Page enter | `SearchPage.tsx` | `<main>` gets `animate-enter`, the only public page without it. |
| 3 | Tilt card | new `lib/tilt.ts` + `.tilt` CSS | `tilt.onPointerMove` and `onPointerLeave` set `--rx/--ry` (max 6°) and `--mx/--my` on the element. They act only when `pointerType === 'mouse'` and motion is not reduced. `.tilt` adds `transform: perspective(900px) rotateX() rotateY()`, which composes with the existing `hover:-translate-y-1` because Tailwind v4 uses the separate `translate` property. A `::after` spotlight uses `color-mix(in oklab, var(--brand) 35%, transparent)`. Applies to `PersonCardLink`, `InstitutionCard` and the portfolio `CertCard`/`ItemCard`. |
| 4 | Count-up | new `components/ui/CountUp.tsx` | `<CountUp to={n} />` renders `n` from React state. When first seen (IntersectionObserver) it animates 0→n over 900 ms with anime.js. Reduced motion, or `n ≤ 0`, shows `n` only. Used on the certificate-count badge of person cards, which is `aria-hidden`; the screen-reader text already has the number. The search tab counts are **not** animated, because they change with every query and counting would distract. |
| 5 | Button ripple | `Button.tsx` | `onPointerDown` appends `<span class="ripple">`, sized to the button's larger side, at the press point. `currentColor` grows from 0 to full scale, with opacity .25→0, over 650 ms, and the span removes itself on `animationend`. The button gets `relative overflow-hidden`. The caller's `onPointerDown` still runs. Reduced motion: no ripple. Every page gets it. |
| 6 | Sliding pill | `PillTabs.tsx` + `SearchPage.tsx` | The selected tab draws its lime fill as an absolute `<span>` with `view-transition-name: <idPrefix>-pill` and `view-transition-class: tab-pill`. `SearchPage` switches tabs with `setParams(fn, { viewTransition: true })`, so the fill glides, as the sidebar pill does through `NavLink viewTransition`. Browsers without View Transitions switch instantly. |

App pages (`/me`, `/institution`, `/admin`) get only #5 and their existing `animate-enter` and `.stagger`.

## 4. Rules

- Animate only `transform`, `opacity` and `clip-path`. Never animate layout properties. CLS must stay < 0.1.
- `prefers-reduced-motion: reduce`: pieces 1 and 2 show no movement (the reveal does not run; page enter is already a plain fade). Pieces 3 and 5 are off, piece 4 shows the final value and piece 6 switches instantly. This differs on purpose from digitalX, which ignores the setting, because DESIGN_SYSTEM requires it.
- Content is never hidden before JS runs: the reveal hides children only inside `useLayoutEffect`.
- No colour hex. Use tokens and `color-mix` on tokens only.
- Keyboard focus rings are unchanged. A tilted card still shows its focus ring.

## 5. Testing

- vitest:
  - `useReveal` calls anime `animate` with an `onScroll` autoplay when motion is allowed, and does nothing under reduced motion.
  - `CountUp` renders the final number in the DOM, and under reduced motion does not start a rAF loop.
  - `Button` appends and removes a ripple span, and appends none under reduced motion.
  - `Tilt` ignores `pointerType: 'touch'`.
  - Existing `PillTabs`, `Carousel` and portfolio tests stay green.
- Manual check in the `web-demo` preview at 375 px and desktop: reveal while scrolling, tilt on cards, ripple, pill slide, no console errors, horizontal overflow 0.

## 6. Out of scope

- 3D mascots and three.js scenes.
- Marquee bands and rotating words.
- A new stats strip (count-up uses existing numbers only).
- Count-up on the search tab counts.
- Tilt and reveal on app pages.

## 7. Docs to update

- DESIGN_SYSTEM.md motion section: the new primitives and the reduced-motion matrix.
- DECISIONS.md: D-066.
- PROGRESS.md: a note.
