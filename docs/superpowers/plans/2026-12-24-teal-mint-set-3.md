# Teal Mint Redesign, Set 3 (Personal Zone) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner of a folder sees every certificate and upload as the real document, adds files, and shares them, all from one page.

**Architecture:** `/me/documents` (and `/admin/documents`) becomes the one folder page. What is open lives in the address (`?doc=`, `?add=1`), so Back closes it. Certificates and uploads become one `Doc` type with pure functions for title, status, order and search (`docs.ts`). Pictures are drawn in the browser with the PDF queue that the share page already has, moved to `lib/firstPage.ts`. The profile becomes one form that sends only what changed.

**Tech Stack:** React 19, TypeScript strict, Tailwind v4 (`@theme inline`), React Router 7 (data router), TanStack Query 5, vitest 5 + Testing Library, Playwright 1.57 (demo mode).

**Spec:** `docs/superpowers/specs/2026-12-24-teal-mint-set-3-personal-design.md`

## Global Constraints

- No file in `apps/api`, `supabase/` or `contracts/` changes.
- D-080 / D-081: public pages show what they show today. `/p/<slug>` and `/s/<token>` do not change in content. Do not change this without asking the project owner.
- 4 MB for each file, 50 MB for each account, at most 20 documents in one share link. Identity is still confirmed before a security setting changes.
- Files are never sent to another service, and no preview picture is stored on a server.
- `/me/documents`, `/me/institutions`, `/me/upload`, `/admin/upload`, `/verify/...`, `/s/...`, `/p/...`, `/org/...` and `/join/...` keep working. `/me/dashboard` still goes to the home page (D-062).
- An existing `share_slug` never changes. The system never changes who can see the folder by itself.
- Colours only through tokens. No hex and no `dark:` in a component.
- Text contrast ≥ 4.5:1, input borders ≥ 3:1, both themes. Body text ≥ 16px, Thai line-height ≥ 1.65 (headings 1.5). Targets ≥ 44px high. Keyboard focus is always visible, and never lost when a button goes away.
- UI text is Thai and uses `GLOSSARY.md` words only.
- Use demo mode or the local chain only. **Never send a transaction to the Sepolia contract.**
- No new npm dependency. TS strict, no `any`. Components reach Supabase only through `services/`.
- Never commit `.env` or a private key. Never push, merge or release without the user's approval; ask about the version first (`VERSIONING.md`).
- `.impeccable/` in the worktree is not part of this work. Leave it, and never `git add -A`.
- Commits: English Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Before each task: `git fetch`, then `git rev-list --count HEAD..origin/main`. If it is not 0, merge `origin/main` first.

**Run commands** from the worktree root after `export PATH=~/.local/bin:$PATH`:

| What | Command |
|---|---|
| One test file | `pnpm -C apps/web exec vitest run src/<file>` |
| All web tests | three shards at the same time, see Task 6 |
| Types | `pnpm -C apps/web typecheck` |
| Lint | `pnpm -C apps/web lint` |
| Browser tests | `PW_CHANNEL=chrome pnpm -C apps/web exec playwright test --fully-parallel --workers=4` |

**Diff blocks** apply to the file as it is at commit `20f2893`. Each one can be saved and applied with `git apply --recount --ignore-whitespace <file>`, or typed in by hand.

## What has been tried

All code below was written and run in this worktree while the plan was made, then taken out again. In the finished state 677 web tests, types, lint (warnings only), the build and the browser tests (13 passed, 2 skipped) passed. After that run two small changes were made: a refused file has no link, and one line of `router.test.tsx` was made independent of Task 4. Their own test files and types passed again. Tasks 1–5 were also replayed in order: the tests of each failed before its code and passed after it, with types passing after every task, and `core-flow` passed after Task 3.

Looked at in Chrome with demo data and stand-in PDF and image files, at 375px and 1280px, light and dark: the folder, the document panel, selecting and sharing, adding files, the profile, institutions, settings, notifications, and the staff folder and profile. No sideways scrolling and no console errors. Focus after opening, closing, deleting, uploading and selecting was measured with reduced motion on.

**Not tried:** the real API, real files from IPFS, a real share link, sign-in with a second step, the camera on a phone, Safari, and a screen reader. Task 6 covers what can be covered.

**Choices the spec leaves open**, made here and recorded in `DECISIONS.md` by Task 6:

- A new account is "เฉพาะคนที่มีลิงก์" in the database but has no `share_slug`. "แชร์แฟ้ม" then has a button that makes the first link, without changing the level.
- Saving the profile sends only the fields that changed, so a tab left open cannot undo a change of privacy made in another one.
- Errors of the panel are shown in the panel, not behind it.
- The search for an institution is hidden until both lists of memberships are loaded, so nobody asks twice.
- An `education_level` that is not set shows "ไม่ระบุ".
- A refused file is neither read nor opened. An HTML or SVG file opened from the page would run as part of the site. Its picture is therefore not a link.

## File Structure

| File (under `apps/web/src/`) | Responsibility |
|---|---|
| `lib/focus.ts` | Send the focus to a heading when the pressed button goes away |
| `lib/firstPage.ts` | Draw the first page of a PDF, one file at a time |
| `features/me/docs.ts` | `Doc`: title, source, date, status, order, search, link and saving |
| `features/me/Picture.tsx` | The real picture of a file near the screen, or the drawing |
| `features/me/DocPanel.tsx` | One open document and what can be done with it |
| `features/me/AddFiles.tsx` | Chosen files, uploading them, the add card and the add panel |
| `features/me/DocumentsPage.tsx` | The folder: header, filters, cards, selecting |
| `features/me/ShareDialogs.tsx` | All share dialogs: one item, one certificate, several, the folder |
| `features/me/shareSlug.ts` | Save a profile change together with its first link |
| `features/me/ProfilePage.tsx` | One form in four sections |
| `features/institution/MyInstitutionsPage.tsx` | Memberships and waiting requests in one card, and asking to join |

## Tasks

### Task 1: Words and shared pieces

Small changes that later tasks build on, and two leftovers from set 1 and 2: the `preview_failed` text names a button that is gone, and a successful retry on the institution's certificate page loses the focus. The PDF queue moves out of `SharedFilePage` without a change in behaviour. The toast box becomes a popover because a modal `<dialog>` covers every `z-index`.

**Files:**
- Create: `apps/web/src/lib/focus.ts`, `apps/web/src/lib/firstPage.ts`
- Modify: `apps/web/src/components/ui/ui.test.tsx`, `apps/web/src/features/institution/CertificatesPage.test.tsx`, `apps/web/src/features/notifications/notifications.test.tsx`, `GLOSSARY.md`, `apps/web/src/lib/messages.ts`, `apps/web/src/index.css`, `apps/web/src/components/ui/Dialog.tsx`, `apps/web/src/components/ui/Toaster.tsx`, `apps/web/src/components/ui/StickyActions.tsx`, `apps/web/src/components/ui/ImageUploadField.tsx`, `apps/web/src/components/ui/SectionLabel.tsx`, `apps/web/src/components/ui/PageHeader.tsx`, `apps/web/src/components/CertTimeline.tsx`, `apps/web/src/components/LeaveGuard.tsx`, `apps/web/src/features/institution/CertificatesPage.tsx`, `apps/web/src/features/notifications/NotificationList.tsx`, `apps/web/src/features/notifications/NotificationsPage.tsx`, `apps/web/src/features/public/SharedFilePage.tsx`

**Interfaces:**
- Produces: `focusHeading(from?: Element | null): void` (`lib/focus.ts`); `firstPage(from: string | Blob, signal: AbortSignal): Promise<string | null>` (`lib/firstPage.ts`); `Dialog` with `locked` also disables the close button of a `side` panel; `LeaveGuard` prop `uploading?: boolean`; `StickyActions` prop `always?: boolean`; `CertTimeline` prop `heading`; `SectionLabel` prop `tabIndex`; `PageHeader` gives its `h1` `id="page-heading"`; message codes `last_name_required` and `download_incomplete`.

- [ ] **Step 1: Write the tests**

`apps/web/src/components/ui/ui.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/ui.test.tsx
+++ b/apps/web/src/components/ui/ui.test.tsx
@@ -171,4 +171,8 @@ describe('ui primitives', () => {
     expect(screen.queryByRole('button', { name: 'ปิด' })).toBeNull()
   })
+  it('a locked side panel cannot be closed from the top', () => {
+    render(<Dialog open title="แผง" side locked onClose={() => {}}>x</Dialog>)
+    expect(screen.getByRole('button', { name: 'ปิด' })).toBeDisabled()
+  })
   it('EmptyState shows the title, the hint and its one action', () => {
     render(<EmptyState title="ยังไม่มีเอกสาร" action={<Button>อัปโหลด</Button>}>อัปโหลดไฟล์แรกได้เลย</EmptyState>)
````

`apps/web/src/features/institution/CertificatesPage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/CertificatesPage.test.tsx
+++ b/apps/web/src/features/institution/CertificatesPage.test.tsx
@@ -112,5 +112,5 @@ describe('keyboard focus between the list and an album', () => {
 
 describe('when there is nothing to show', () => {
-  it('a failed load offers another try and shows no count', async () => {
+  it('a failed load offers another try, shows no count, and then goes to the heading', async () => {
     vi.mocked(listAllIssued).mockRejectedValueOnce(new Error('down'))
     const user = userEvent.setup()
@@ -120,4 +120,5 @@ describe('when there is nothing to show', () => {
     await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
     expect(await screen.findByRole('link', { name: /ค่ายวิทย์/ })).toBeInTheDocument()
+    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
   })
   it('nothing issued yet: offers to issue', async () => {
````

`apps/web/src/features/notifications/notifications.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/notifications/notifications.test.tsx
+++ b/apps/web/src/features/notifications/notifications.test.tsx
@@ -119,3 +119,11 @@ describe('keyboard focus stays on the page', () => {
     expect(item).toHaveFocus()
   })
+  it('a failed load on the page can be tried again, then goes to the heading', async () => {
+    vi.mocked(listNotifications).mockRejectedValueOnce(new Error('down'))
+    const user = userEvent.setup()
+    show(<NotificationsPage />)
+    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
+    expect(await screen.findByText('ค่ายวิทย์')).toBeInTheDocument()
+    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'การแจ้งเตือน' })).toHaveFocus())
+  })
 })
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/components/ui/ui.test.tsx src/features/institution/CertificatesPage.test.tsx src/features/notifications/notifications.test.tsx
```

Expected: 3 of 81 tests fail: the close button of a locked panel is enabled, the notifications page has no "ลองอีกครั้ง", and the heading of the certificate page has no focus after a retry.

- [ ] **Step 3: Write the code**

`GLOSSARY.md` (edit; diff against the current file):

````diff
--- a/GLOSSARY.md
+++ b/GLOSSARY.md
@@ -174,2 +174,13 @@
 | ปุ่มสลับจากช่องวางไฟล์ไปช่องกรอกรหัส และกลับ | กรอกรหัสแทน / เลือกไฟล์แทน | `mode` | 2026-12-24 |
 | หัวข้อผลเมื่อตรวจหลายไฟล์พร้อมกัน (ไม่ใช้ "ตรวจสอบแล้ว N ไฟล์" เพราะอ่านเป็นผลว่าผ่าน) | ผลการตรวจสอบ N ไฟล์ | `views` | 2026-12-24 |
+| เปิดกล่องลิงก์และคิวอาร์โค้ดของแฟ้มทั้งแฟ้ม (ปุ่มที่หน้าแฟ้ม) | แชร์แฟ้ม | `FolderShareDialog` | 2026-12-25 |
+| เปิดหน้า `/p/<slug>` ของตัวเองในแท็บใหม่ | ดูแบบที่ผู้อื่นเห็น | `folderLink` | 2026-12-25 |
+| ช่องและแผงสำหรับอัปโหลดผลงานในหน้าแฟ้ม (แทนเมนู "อัปโหลดเกียรติบัตร" และ "อัปโหลดไฟล์" ซึ่งเลิกใช้) | เพิ่มไฟล์ | `AddPanel` | 2026-12-25 |
+| เลือกไฟล์อีกในแผงเพิ่มไฟล์ | เลือกไฟล์เพิ่ม | `PickButton` | 2026-12-25 |
+| เข้าโหมดติ๊กเอกสารหลายรายการในหน้าแฟ้ม / แชร์รายการที่ติ๊ก | เลือกหลายรายการ / แชร์ที่เลือก | `BundleShareDialog` | 2026-12-25 |
+| เมนูของหน้าแฟ้มในโซนเจ้าหน้าที่ระบบ (โซนบุคคลใช้ "แฟ้มสะสมผลงาน"; เลิกใช้ชื่อเมนู "ตรวจสอบเอกสาร") | ไฟล์ของฉัน | `documents` | 2026-12-25 |
+| ส่วนตั้งระดับการเปิดเผยแฟ้มในหน้าข้อมูลส่วนตัว | ใครเห็นแฟ้มได้ | `visibility` | 2026-12-25 |
+| ส่วนของฟอร์มข้อมูลส่วนตัว (เจ้าหน้าที่ระบบเห็นส่วนหลังเป็น "ข้อมูลการทำงาน") | ข้อมูลติดต่อ / การศึกษาและทักษะ | `ProfilePage` | 2026-12-25 |
+| ข้อความข้างปุ่มบันทึกเมื่อมีค่าที่เปลี่ยน | มีการแก้ไขที่ยังไม่ได้บันทึก | `dirty` | 2026-12-25 |
+| สถานะของเอกสารในแฟ้ม: เกียรติบัตร | ผ่านการยืนยัน / กำลังบันทึกลงบล็อกเชน / ถูกเพิกถอน | `docStatus` | 2026-12-25 |
+| สถานะของเอกสารในแฟ้ม: ผลงานที่อัปโหลดเอง | ผ่านการยืนยัน / รอตรวจสอบยืนยัน / ไม่ผ่านการตรวจสอบ | `docStatus` | 2026-12-25 |
````

`apps/web/src/lib/focus.ts` (new file):

````ts
/** After a button (`from`) went away with what it changed: its focus goes to the page heading. A person who moved on keeps their place. */
export function focusHeading(from?: Element | null) {
  const at = document.activeElement
  if (!at || at === document.body || at === from) document.getElementById('page-heading')?.focus()
}
````

`apps/web/src/lib/firstPage.ts` (new file):

````ts
let drawing: Promise<unknown> = Promise.resolve()

/** First page of a PDF as a picture, drawn in this browser. One at a time for the whole site: a page can hold 20 of them, and each
 *  needs its own download, worker and large canvases. Null when it cannot be drawn. */
export function firstPage(from: string | Blob, signal: AbortSignal): Promise<string | null> {
  const next = drawing.then(() => draw(from, signal))
  drawing = next.catch(() => undefined)
  return next
}

async function bytesOf(from: string | Blob, signal: AbortSignal): Promise<ArrayBuffer | null> {
  if (typeof from !== 'string') return from.arrayBuffer()
  const res = await fetch(from, { signal })
  return res.ok ? res.arrayBuffer() : null
}

async function draw(from: string | Blob, signal: AbortSignal): Promise<string | null> {
  signal.throwIfAborted() // left the page while waiting in the queue
  try {
    const [bytes, { decode }, { toDataUrl }] = await Promise.all([bytesOf(from, signal), import('../features/public/verify/raster'), import('../features/public/verify/pipeline')])
    if (!bytes) return null
    return toDataUrl((await decode(new Uint8Array(bytes), 'pdf')).image, 800)
  } catch {
    signal.throwIfAborted() // an aborted run must not be cached as "cannot be drawn"
    return null
  }
}
````

`apps/web/src/lib/messages.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/lib/messages.ts
+++ b/apps/web/src/lib/messages.ts
@@ -12,4 +12,5 @@ export const MESSAGES: Record<string, Msg> = {
   consent_required: { title: 'ยังไม่ได้ยอมรับเงื่อนไข', detail: 'การสมัครใช้งานต้องยอมรับเงื่อนไขการใช้งานและนโยบายความเป็นส่วนตัว', action: 'อ่านเงื่อนไข แล้วเลือกช่องยอมรับ' },
   register_role_required: { title: 'ยังไม่ได้เลือกบทบาท', detail: 'ระบบต้องรู้ว่าคุณเป็นผู้ใช้ทั่วไป/นักเรียน หรือสถาบัน', action: 'เลือกบทบาทที่ตรงกับคุณ' },
+  last_name_required: { title: 'ยังไม่ได้กรอกนามสกุล', detail: 'ชื่อและนามสกุลจะแสดงบนเกียรติบัตรที่คุณได้รับ', action: 'กรอกนามสกุล' },
   name_required: { title: 'ยังไม่ได้กรอกชื่อ', detail: 'ชื่อและนามสกุลจะแสดงบนเกียรติบัตรที่คุณได้รับ', action: 'กรอกชื่อและนามสกุลให้ครบ' },
   education_level_required: { title: 'ยังไม่ได้เลือกระดับการศึกษา', detail: 'ระดับการศึกษาช่วยให้สถาบันค้นหาคุณได้ถูกต้อง', action: 'เลือกระดับการศึกษาของคุณ' },
@@ -54,5 +55,5 @@ export const MESSAGES: Record<string, Msg> = {
   institution_not_ready: { title: 'สถาบันยังออกเกียรติบัตรไม่ได้', detail: 'สถาบันนี้ยังไม่ได้รับการอนุมัติ หรือถูกระงับสิทธิ์การออกเกียรติบัตร', action: 'ติดต่อเจ้าหน้าที่ระบบเพื่อตรวจสอบสถานะสถาบัน' },
   idempotency_conflict: { title: 'รายการนี้ถูกส่งไปแล้ว', detail: 'ระบบได้รับคำขอออกเกียรติบัตรรายการนี้แล้ว', action: 'รีเฟรชหน้าเพื่อดูรายการล่าสุด' },
-  preview_failed: { title: 'แสดงตัวอย่างไม่สำเร็จ', detail: 'ระบบสร้างตัวอย่างเกียรติบัตรไม่สำเร็จ', action: 'กด "ดูตัวอย่าง" อีกครั้ง หากยังไม่ได้ให้ออกเกียรติบัตรได้ตามปกติ' },
+  preview_failed: { title: 'แสดงตัวอย่างไม่สำเร็จ', detail: 'ระบบสร้างตัวอย่างเกียรติบัตรไม่สำเร็จ', action: 'ลองอีกครั้งในอีกสักครู่ ตัวอย่างที่ไม่แสดงไม่มีผลต่อการออกเกียรติบัตร' },
   issue_failed: { title: 'ออกเกียรติบัตรไม่สำเร็จ', detail: 'ระบบบันทึกเกียรติบัตรลงบล็อกเชนไม่สำเร็จ ข้อมูลยังเก็บไว้ครบ', action: 'กด "ลองใหม่" ที่รายการเกียรติบัตร' },
   // งานออกเกียรติบัตรหลายใบ (batch CSV, §8.2)
@@ -91,4 +92,5 @@ export const MESSAGES: Record<string, Msg> = {
   signature_too_large: { title: 'ลายเซ็นใหญ่เกินไป', detail: 'ลายเซ็นที่ลบพื้นหลังแล้วต้องมีขนาดไม่เกิน 512 KB', action: 'ถ่ายรูปให้เห็นเฉพาะลายเซ็น ไม่ต้องมีกระดาษรอบ ๆ มาก แล้วลองอีกครั้ง' },
   signature_empty: { title: 'ไม่พบลายเซ็นในรูป', detail: 'ทั้งรูปถูกลบเป็นพื้นหลัง อาจเพราะเส้นจางเกินไปหรือค่าความเข้มต่ำเกินไป', action: 'เลื่อนแถบ "ความเข้มของเส้น" ไปทางขวา หรือถ่ายรูปลายเซ็นด้วยปากกาสีเข้ม' },
+  download_incomplete: { title: 'ดาวน์โหลดได้ไม่ครบ', detail: 'บางไฟล์ดาวน์โหลดไม่ได้', action: 'เปิดเอกสารที่ยังไม่ได้แล้วกดดาวน์โหลดอีกครั้ง' },
   share_selection_required: { title: 'ยังไม่ได้เลือกไฟล์', detail: 'เลือกเอกสารอย่างน้อย 1 รายการ (สูงสุด 20)', action: 'ติ๊กเอกสารที่ต้องการ แล้วกดอีกครั้ง' },
   wallet_missing: { title: 'ไม่พบกระเป๋าในเบราว์เซอร์', detail: 'ต้องมี MetaMask หรือกระเป๋าที่รองรับก่อนจึงโอนได้', action: 'ติดตั้ง MetaMask หรือรับฟรีจาก faucet แทน' },
````

`apps/web/src/index.css` (edit; diff against the current file):

````diff
--- a/apps/web/src/index.css
+++ b/apps/web/src/index.css
@@ -152,4 +152,6 @@ p, li { text-wrap: pretty; }
    nor gap. A control with tabindex -1 (a tab that is not selected) keeps both. Outranks .on-dark :focus-visible above. */
 [tabindex="-1"]:not(a, button, input, select, textarea):focus { outline: none; box-shadow: none; }
+/* A field reached with the keyboard must not end up behind the buttons at the bottom (StickyActions). */
+html:has([data-sticky-actions]) { scroll-padding-bottom: 6rem; }
 ::selection { background: var(--brand); color: var(--ink); }
 body { font-size: 1rem; }
````

`apps/web/src/components/ui/Dialog.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/Dialog.tsx
+++ b/apps/web/src/components/ui/Dialog.tsx
@@ -9,5 +9,5 @@ const show = (d: HTMLDialogElement) => {
 /** Native <dialog>: focus trap, Esc to close and focus return come from the browser (DESIGN_SYSTEM a11y rules).
  *  `side`: a panel on the right, full screen on a phone (certificate details), so it has a close button at the top.
- *  `locked`: Esc does not close it, for work that carries on whether or not the dialog is visible. */
+ *  `locked`: neither Esc nor the button closes it, for work that carries on whether or not the dialog is visible. */
 export function Dialog({ open, title, onClose, children, side = false, locked = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; side?: boolean; locked?: boolean }) {
   const titleId = useId()
@@ -35,6 +35,6 @@ export function Dialog({ open, title, onClose, children, side = false, locked =
             <h2 id={titleId} className="min-w-0 wrap-anywhere font-display text-2xl">{title}</h2>
             {side && (
-              <button type="button" onClick={onClose} aria-label="ปิด"
-                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-field bg-paper transition-colors duration-150 hover:bg-brand">
+              <button type="button" onClick={onClose} disabled={locked} aria-label="ปิด"
+                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-field bg-paper transition-colors duration-150 enabled:hover:bg-brand disabled:opacity-50">
                 <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4l10 10M14 4L4 14" /></svg>
               </button>
````

`apps/web/src/components/ui/Toaster.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/Toaster.tsx
+++ b/apps/web/src/components/ui/Toaster.tsx
@@ -1,4 +1,4 @@
 import { CheckIcon, CrossIcon } from './Icons'
-import { useEffect, useState } from 'react'
+import { useEffect, useRef, useState } from 'react'
 import { dismissToast, subscribeToasts, type Toast } from '../../lib/notify'
 
@@ -6,6 +6,13 @@ export function Toaster() {
   const [items, setItems] = useState<Toast[]>([])
   useEffect(() => subscribeToasts(setItems), [])
+  // A popover, shown again for each change: it then lies above an open dialog instead of behind it.
+  const box = useRef<HTMLDivElement>(null)
+  useEffect(() => {
+    if (!box.current?.showPopover) return
+    box.current.hidePopover()
+    if (items.length > 0) box.current.showPopover()
+  }, [items])
   return (
-    <div aria-live="polite" className="fixed inset-x-4 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4rem+var(--bar-h,0px))] z-50 flex flex-col gap-2 sm:left-auto sm:w-96 md:right-8">
+    <div ref={box} popover={'showPopover' in HTMLElement.prototype ? 'manual' : undefined} aria-live="polite" className="fixed top-auto m-0 w-auto overflow-visible border-0 bg-transparent p-0 text-ink inset-x-4 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4rem+var(--bar-h,0px))] z-50 not-popover-open:[[popover]]:hidden flex flex-col gap-2 sm:left-auto sm:w-96 md:right-8">
       {items.map((t) => (
         <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'}
````

`apps/web/src/components/ui/StickyActions.tsx` (replace the whole file):

````tsx
import type { ReactNode } from 'react'

/**
 * A page's main buttons. On phones they stick to the bottom of the screen so a long form
 * never hides its save button (D-061 R3).
 * From md up they sit inline where the page puts them, or stay at the bottom too (`always`).
 */
export function StickyActions({ children, className = '', always = false }: { children: ReactNode; className?: string; always?: boolean }) {
  return (
    <div data-sticky-actions className={`sticky bottom-[var(--bar-h,0px)] z-20 flex flex-wrap items-center gap-3 border-t border-rule bg-paper py-3 print:hidden ${always ? '' : 'md:static md:border-0 md:bg-transparent md:p-0'} ${className}`}>
      {children}
    </div>
  )
}
````

`apps/web/src/components/ui/ImageUploadField.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/ImageUploadField.tsx
+++ b/apps/web/src/components/ui/ImageUploadField.tsx
@@ -43,5 +43,5 @@ export function ImageUploadField({ target, current, name, label, shape = 'portra
         <p className="font-medium">{label}</p>
         <p className="text-ink-soft">PNG หรือ JPG ไม่เกิน 2 MB แสดงบนหน้าแรกและหน้าสาธารณะ</p>
-        <input ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} />
+        <input ref={input} type="file" accept="image/png,image/jpeg" hidden aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} />
         <div className="flex flex-wrap gap-2">
           <Button type="button" loading={busy} onClick={() => input.current?.click()}>{current ? 'เปลี่ยนรูป' : 'เลือกรูป'}</Button>
````

`apps/web/src/components/ui/SectionLabel.tsx` (replace the whole file):

````tsx
import type { ElementType, ReactNode } from 'react'
import { KeepWords } from './KeepWords'

/**
 * Heading label: the heading itself sits on a brand (or grey/dark) slab with 7px corners.
 * It IS the heading (h1/h2/h3), never a kicker above one. Only the page title (h1) gets the slab by default, so the
 * highlight keeps its weight; section headings are plain unless a tone is passed (design audit, D-061).
 */
const TONE = {
  brand: 'bg-brand text-ink',
  grey: 'bg-surface-sunk text-ink',
  dark: 'bg-primary text-on-primary',
  plain: '!px-0 font-semibold',
} as const

export function SectionLabel({
  as: Tag = 'h2', tone = Tag === 'h1' ? 'brand' : 'plain', className = '', id, tabIndex, children,
}: { as?: ElementType; tone?: keyof typeof TONE; className?: string; id?: string; tabIndex?: number; children: ReactNode }) {
  return (
    <Tag id={id} tabIndex={tabIndex} className={`w-fit max-w-full rounded-sm px-2 box-decoration-clone ${TONE[tone]} ${className}`}>
      <KeepWords>{children}</KeepWords>
    </Tag>
  )
}
````

`apps/web/src/components/ui/PageHeader.tsx` (replace the whole file):

````tsx
import { KeepWords } from './KeepWords'
import type { ReactNode } from 'react'
import { SectionLabel } from './SectionLabel'

/** Zone page heading: a plain bold title (no lime slab: D-077 keeps lime for status and primary actions), an optional lead and actions on the right.
 *  `page-heading` takes the focus when a button goes away (lib/focus.ts). */
export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-3">
        <SectionLabel as="h1" id="page-heading" tabIndex={-1} tone="plain" className="text-[2.25rem] md:text-[2.5rem]">{title}</SectionLabel>
        {lead && <p className="max-w-[60ch] text-ink-soft"><KeepWords>{lead}</KeepWords></p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  )
}
````

`apps/web/src/components/CertTimeline.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/CertTimeline.tsx
+++ b/apps/web/src/components/CertTimeline.tsx
@@ -22,8 +22,8 @@ const ICON = { done: CheckIcon, wait: ClockIcon, bad: CrossIcon } as const
 
 /** For the owner and the institution only, never on a public page (D-080, D-081). */
-export function CertTimeline({ cert }: { cert: TimelineCert }) {
+export function CertTimeline({ cert, heading = true }: { cert: TimelineCert; heading?: boolean }) {
   return (
     <section aria-label="ลำดับเหตุการณ์" className="flex flex-col gap-3">
-      <h3 className="text-xl">ลำดับเหตุการณ์</h3>
+      {heading && <h3 className="text-xl">ลำดับเหตุการณ์</h3>}
       <ol>
         {timelineOf(cert).map((s) => {
````

`apps/web/src/components/LeaveGuard.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/LeaveGuard.tsx
+++ b/apps/web/src/components/LeaveGuard.tsx
@@ -8,10 +8,10 @@ export const IDLE_SIGN_OUT = { idleSignOut: true }
 
 /**
- * Mount only while a run that writes to the blockchain is sending, is `paused` with certificates still to send, or ended with
+ * Mount only while files are `uploading`, or while a run that writes to the blockchain is sending, is `paused` with certificates still to send, or ended with
  * `unknown` outcomes whose idempotency keys would be lost. Reload and tab
  * close get the browser's warning; links, the menu and Back are held. With `canLeave` the person is asked and may leave; without
  * it they stay (the run's own dialog explains why). Needs a data router.
  */
-export function LeaveGuard({ canLeave = false, paused = false, unknown = false }: { canLeave?: boolean; paused?: boolean; unknown?: boolean }) {
+export function LeaveGuard({ canLeave = false, paused = false, unknown = false, uploading = false }: { canLeave?: boolean; paused?: boolean; unknown?: boolean; uploading?: boolean }) {
   // The sign-out state stays on its history entry: only the replace that carries it is let through, not a later Back or Forward to it.
   const blocker = useBlocker(({ currentLocation: a, nextLocation: b, historyAction }) =>
@@ -36,5 +36,5 @@ export function LeaveGuard({ canLeave = false, paused = false, unknown = false }
   if (!canLeave) return null
   return (
-    <LeaveDialog open={blocked} why={unknown ? 'unknown' : paused ? 'paused' : 'sending'} stayId={stayId} onStay={stay}
+    <LeaveDialog open={blocked} why={uploading ? 'uploading' : unknown ? 'unknown' : paused ? 'paused' : 'sending'} stayId={stayId} onStay={stay}
       onLeave={() => { if (blocker.state === 'blocked') blocker.proceed() }} />
   )
@@ -45,4 +45,5 @@ const WHY = {
   paused: ['ยังออกเกียรติบัตรไม่ครบ', 'ตอนนี้ไม่ได้ส่งอะไรอยู่ ถ้าออกจากหน้านี้ ใบที่เหลือจะไม่ถูกออก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'],
   unknown: ['ยังไม่ทราบผลบางใบ', 'ถ้าออกจากหน้านี้ จะลองส่งใบที่ยังไม่ทราบผลอีกครั้งโดยไม่ออกซ้ำไม่ได้อีก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'],
+  uploading: ['กำลังอัปโหลดไฟล์อยู่', 'ถ้าออกจากหน้านี้ ไฟล์ที่กำลังส่งจะทำต่อจนจบ ไฟล์ที่เหลือจะไม่ถูกอัปโหลด'],
 } as const
 
````

`apps/web/src/features/institution/CertificatesPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/CertificatesPage.tsx
+++ b/apps/web/src/features/institution/CertificatesPage.tsx
@@ -9,4 +9,5 @@ import { SkeletonCards } from '../../components/ui/Skeleton'
 import { CERT_STATUS_LABEL } from '../../lib/labels'
 import { thaiDate } from '../../lib/format'
+import { focusHeading } from '../../lib/focus'
 import { useUrlState } from '../../lib/useUrlState'
 import { listAllIssued, type CertStatus } from '../../services/certificates'
@@ -70,5 +71,5 @@ export function CertificatesPage() {
 
       {list.isPending && <SkeletonCards framed aspect="aspect-[1.4]" gridClass={GRID} />}
-      {list.isError && <><FormError code="network_error" /><Button className="w-fit" onClick={() => void list.refetch()}>ลองอีกครั้ง</Button></>}
+      {list.isError && <><FormError code="network_error" /><Button className="w-fit" onClick={(e) => { const button = e.currentTarget; void list.refetch().then((r) => { if (r.isSuccess) focusHeading(button) }) }}>ลองอีกครั้ง</Button></>}
       {list.data && (inActivity.length === 0
         ? activity === null
````

`apps/web/src/features/notifications/NotificationList.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/notifications/NotificationList.tsx
+++ b/apps/web/src/features/notifications/NotificationList.tsx
@@ -10,5 +10,5 @@ export function NotificationList({ items, onOpen }: { items: AppNotification[];
   const linkOf = useNotificationLink()
   return (
-    <ul className="divide-y divide-ink/15">
+    <ul className="divide-y divide-rule">
       {items.map((n) => {
         const link = linkOf(n.link)
````

`apps/web/src/features/notifications/NotificationsPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/notifications/NotificationsPage.tsx
+++ b/apps/web/src/features/notifications/NotificationsPage.tsx
@@ -4,4 +4,5 @@ import { FormError } from '../../components/ui/FormError'
 import { PageHeader } from '../../components/ui/PageHeader'
 import { SkeletonRows } from '../../components/ui/Skeleton'
+import { focusHeading } from '../../lib/focus'
 import { usePageTitle } from '../../lib/usePageTitle'
 import { NOTIFICATION_LIMIT } from '../../services/notifications'
@@ -20,10 +21,14 @@ export function NotificationsPage() {
           actions={unread > 0 && <Button variant="secondary" onClick={(e) => {
             // This button goes away once all are read.
-            const h1 = e.currentTarget.closest('section')?.querySelector('h1')
-            if (h1) { h1.tabIndex = -1; h1.focus() }
+            focusHeading(e.currentTarget)
             void read()
           }}>อ่านแล้วทั้งหมด</Button>} />
         {list.isPending && <SkeletonRows />}
-        {list.isError && !list.data && <FormError code="network_error" />}
+        {list.isError && !list.data && (
+          <div className="flex flex-col gap-3">
+            <FormError code="network_error" />
+            <Button variant="secondary" className="self-start" onClick={(e) => { const button = e.currentTarget; void list.refetch().then((r) => { if (r.isSuccess) focusHeading(button) }) }}>ลองอีกครั้ง</Button>
+          </div>
+        )}
         {list.data?.length === 0 && <EmptyState title="ยังไม่มีการแจ้งเตือน">เมื่อได้รับเกียรติบัตร หรือคำขอของคุณมีผลแล้ว ระบบจะแจ้งที่นี่</EmptyState>}
         {list.data && list.data.length > 0 && (
````

`apps/web/src/features/public/SharedFilePage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/public/SharedFilePage.tsx
+++ b/apps/web/src/features/public/SharedFilePage.tsx
@@ -6,4 +6,5 @@ import { FormError } from '../../components/ui/FormError'
 import { Img } from '../../components/ui/Img'
 import { SkeletonPage } from '../../components/ui/Skeleton'
+import { firstPage } from '../../lib/firstPage'
 import { thaiDate } from '../../lib/format'
 import { usePageTitle } from '../../lib/usePageTitle'
@@ -17,26 +18,4 @@ const PRIMARY = 'inline-flex min-h-12 items-center justify-center rounded-full b
 const SECONDARY = 'inline-flex min-h-12 items-center justify-center rounded-full border border-field px-6 text-center font-medium transition-colors duration-150 hover:bg-surface'
 
-let drawing: Promise<unknown> = Promise.resolve()
-
-/** One PDF at a time: a link can hold 20 of them, and each needs its own download, worker and large canvases. */
-function firstPage(url: string, signal: AbortSignal): Promise<string | null> {
-  const next = drawing.then(() => draw(url, signal))
-  drawing = next.catch(() => undefined)
-  return next
-}
-
-/** First page of a shared PDF, drawn in the browser from the page's own short-lived link. Null when it cannot be drawn. */
-async function draw(url: string, signal: AbortSignal): Promise<string | null> {
-  signal.throwIfAborted() // left the page while waiting in the queue
-  try {
-    const [res, { decode }, { toDataUrl }] = await Promise.all([fetch(url, { signal }), import('./verify/raster'), import('./verify/pipeline')])
-    if (!res.ok) return null
-    return toDataUrl((await decode(new Uint8Array(await res.arrayBuffer()), 'pdf')).image, 800)
-  } catch {
-    signal.throwIfAborted() // an aborted run must not be cached as "cannot be drawn"
-    return null
-  }
-}
-
 function Picture({ url, mime, name }: { url: string | null; mime: string | null; name: string }) {
   const pdf = mime === 'application/pdf'
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/components/ui/ui.test.tsx src/features/institution/CertificatesPage.test.tsx src/features/notifications/notifications.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/ui/ui.test.tsx apps/web/src/features/institution/CertificatesPage.test.tsx apps/web/src/features/notifications/notifications.test.tsx GLOSSARY.md apps/web/src/lib/focus.ts apps/web/src/lib/firstPage.ts apps/web/src/lib/messages.ts apps/web/src/index.css apps/web/src/components/ui/Dialog.tsx apps/web/src/components/ui/Toaster.tsx apps/web/src/components/ui/StickyActions.tsx apps/web/src/components/ui/ImageUploadField.tsx apps/web/src/components/ui/SectionLabel.tsx apps/web/src/components/ui/PageHeader.tsx apps/web/src/components/CertTimeline.tsx apps/web/src/components/LeaveGuard.tsx apps/web/src/features/institution/CertificatesPage.tsx apps/web/src/features/notifications/NotificationList.tsx apps/web/src/features/notifications/NotificationsPage.tsx apps/web/src/features/public/SharedFilePage.tsx
git commit -m "feat(web): shared pieces for the personal zone" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: Documents and their pictures

`docs.ts` turns certificates and uploads into one list; it has no React in it. `Picture` waits until a card is within 300px of the screen, because a file can be 4 MB. jsdom has no `IntersectionObserver`, so `test/setup.ts` gets a stub.

**Files:**
- Create: `apps/web/src/features/me/docs.test.ts`, `apps/web/src/features/me/Picture.test.tsx`, `apps/web/src/features/me/docs.ts`, `apps/web/src/features/me/Picture.tsx`
- Modify: `apps/web/src/test/setup.ts`

**Interfaces:**
- Consumes: `firstPage` (Task 1), `coverOf` from `lib/cover.ts`, `markOf` and `DocMark` from `components/CertThumb.tsx`, `signedUrl` from `services/portfolio.ts`.
- Produces: `type Doc`, `type Sort`, `MAX_SHARE`, `docKey`, `docTitle`, `docSource`, `docDate`, `docMime`, `docMark`, `docStatus`, `anchorOf`, `canPick`, `docsOf(certs, items): Doc[]`, `showDocs(docs, { mark, q, sort }): Doc[]`, `docUrl(d): Promise<Result<string>>`, `saveDoc(d): Promise<Result>`; `Picture({ id, title, mime, source, className? })`, `DocPicture({ doc, className? })`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/me/docs.test.ts` (new file):

````ts
import { describe, expect, it, vi } from 'vitest'
import { signedUrl, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'
import { canPick, docKey, docsOf, docStatus, docUrl, saveDoc, showDocs, type Doc } from './docs'

vi.mock('../../services/portfolio', () => ({ signedUrl: vi.fn() }))

const cert = (id: string, over: Partial<ReceivedCert> = {}) =>
  ({ id, activity_name: `ใบ ${id}`, status: 'verified', issued_at: '2026-10-01T00:00:00Z', institution_name: 'วิทยาลัยตัวอย่าง', ...over }) as ReceivedCert
const item = (id: string, over: Partial<PortfolioItem> = {}) =>
  ({ id, title: `งาน ${id}`, file_url: `u1/${id}.pdf`, mime_type: 'application/pdf', size_bytes: 1, is_public: true, created_at: '2026-10-02T00:00:00Z', ...over }) as PortfolioItem
const all = { mark: '' as const, q: '', sort: 'newest' as const }

describe('docsOf', () => {
  it('shows a verified upload once and hides certificates that failed', () => {
    const docs = docsOf([cert('a'), cert('b', { status: 'failed' }), cert('c')],
      [item('p', { review_status: 'verified', certificate: { id: 'c', status: 'verified' } as PortfolioItem['certificate'] })])
    expect(docs.map(docKey)).toEqual(['cert-a', 'item-p'])
  })
})

describe('showDocs', () => {
  const docs = docsOf(
    [cert('old', { activity_name: 'ขยะ', issued_at: '2026-01-01T00:00:00Z' }), cert('wait', { activity_name: 'กีฬา', status: 'pending', issued_at: null, created_at: '2026-12-01T00:00:00Z' }), cert('gone', { activity_name: 'คณิต', status: 'revoked' })],
    [item('p', { title: 'Robot' })],
  )
  const keys = (o: Partial<Parameters<typeof showDocs>[1]>) => showDocs(docs, { ...all, ...o }).map(docKey)
  it('sorts by issue or upload date, or by Thai name', () => {
    expect(keys({})).toEqual(['cert-wait', 'item-p', 'cert-gone', 'cert-old'])
    expect(keys({ sort: 'oldest' })).toEqual(['cert-old', 'cert-gone', 'item-p', 'cert-wait'])
    expect(keys({ sort: 'name' }).filter((k) => k !== 'item-p')).toEqual(['cert-wait', 'cert-old', 'cert-gone'])
  })
  it('searches title and institution, whatever the case, and filters by status', () => {
    expect(keys({ q: ' robot ' })).toEqual(['item-p'])
    expect(keys({ q: 'วิทยาลัย' })).toHaveLength(3)
    expect(keys({ mark: 'unknown' })).toEqual(['cert-wait', 'item-p'])
    expect(keys({ mark: 'revoked' })).toEqual(['cert-gone'])
  })
})

it('says each status in the words of GLOSSARY.md, and only finished documents can be picked', () => {
  const c = (status: ReceivedCert['status']): Doc => ({ kind: 'cert', cert: cert('x', { status }) })
  const i = (review_status: PortfolioItem['review_status']): Doc => ({ kind: 'item', item: item('x', { review_status }) })
  expect([c('verified'), c('pending'), c('revoked'), i('verified'), i('pending'), i('rejected')].map(docStatus))
    .toEqual(['ผ่านการยืนยัน', 'กำลังบันทึกลงบล็อกเชน', 'ถูกเพิกถอน', 'ผ่านการยืนยัน', 'รอตรวจสอบยืนยัน', 'ไม่ผ่านการตรวจสอบ'])
  expect([c('verified'), c('pending'), c('revoked'), i('pending')].map(canPick)).toEqual([true, false, true, true])
})

describe('files', () => {
  it('uses the IPFS copy when there is one, else asks for a new link each time', async () => {
    vi.mocked(signedUrl).mockResolvedValue({ ok: true, data: 'https://signed/x' })
    expect(await docUrl({ kind: 'cert', cert: cert('a', { ipfs_cid: 'bafy' }) })).toEqual({ ok: true, data: expect.stringMatching(/\/bafy$/) })
    expect(signedUrl).not.toHaveBeenCalled()
    await docUrl({ kind: 'item', item: item('p') })
    await docUrl({ kind: 'item', item: item('p') })
    expect(signedUrl).toHaveBeenCalledTimes(2)
  })
  it('reports a download that did not work', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
    expect(await saveDoc({ kind: 'cert', cert: cert('a', { ipfs_cid: 'bafy' }) })).toEqual({ ok: false, code: 'file_unavailable' })
    expect(await saveDoc({ kind: 'cert', cert: cert('a') })).toEqual({ ok: false, code: 'file_unavailable' })
    vi.unstubAllGlobals()
  })
})
````

`apps/web/src/features/me/Picture.test.tsx` (new file):

````tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { firstPage } from '../../lib/firstPage'
import { Picture } from './Picture'

vi.mock('../../lib/firstPage', () => ({ firstPage: vi.fn() }))

let come: () => void
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(seen: (e: { isIntersecting: boolean }[]) => void) { come = () => seen([{ isIntersecting: true }]) }
    observe() {}
    disconnect() {}
  })
})
afterEach(() => vi.unstubAllGlobals())

const source = vi.fn(async () => ({ ok: true as const, data: 'https://signed/a' }))
function show(mime: string | null) {
  source.mockClear()
  return render(<QueryClientProvider client={new QueryClient()}><Picture id="a" title="ค่ายวิทย์" mime={mime} source={source} /></QueryClientProvider>).container
}

it('loads an image only when it comes near the screen, and draws the glyph when it is broken', async () => {
  const box = show('image/png')
  expect(source).not.toHaveBeenCalled()
  expect(box.querySelector('img')).toBeNull()
  act(() => come())
  await waitFor(() => expect(box.querySelector('img')).toHaveAttribute('src', 'https://signed/a'))
  expect(firstPage).not.toHaveBeenCalled()
  fireEvent.error(box.querySelector('img')!)
  expect(box.querySelector('img')).toBeNull()
  expect(box.querySelector('svg')).not.toBeNull()
})

it('shows the first page of a PDF', async () => {
  vi.mocked(firstPage).mockResolvedValue('data:image/jpeg;base64,cGFnZQ==')
  const box = show('application/pdf')
  act(() => come())
  await waitFor(() => expect(box.querySelector('img')).toHaveAttribute('src', 'data:image/jpeg;base64,cGFnZQ=='))
})

it('keeps the drawing for a PDF that cannot be drawn, and asks for nothing when the type is unknown', async () => {
  vi.mocked(firstPage).mockResolvedValue(null)
  const pdf = show('application/pdf')
  act(() => come())
  await waitFor(() => expect(firstPage).toHaveBeenCalled())
  expect(pdf.querySelector('img')).toBeNull()
  const unknown = show(null)
  act(() => come())
  expect(source).not.toHaveBeenCalled()
  expect(unknown.querySelector('svg')).not.toBeNull()
})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/me/docs.test.ts src/features/me/Picture.test.tsx
```

Expected: both files fail to load, because `docs.ts` and `Picture.tsx` do not exist.

- [ ] **Step 3: Write the code**

`apps/web/src/test/setup.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/test/setup.ts
+++ b/apps/web/src/test/setup.ts
@@ -6,4 +6,7 @@ import { cleanup } from '@testing-library/react'
 vi.mock('../lib/supabase', () => ({ supabase: {} }))
 
+// jsdom has no layout, so nothing comes near the screen; a test of pictures brings its own.
+vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
+
 afterEach(() => {
   cleanup()
````

`apps/web/src/features/me/docs.ts` (new file):

````ts
import { markOf, type DocMark } from '../../components/CertThumb'
import type { Result } from '../auth/session'
import { signedUrl, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'

/** One card of the folder: a certificate from an institution, or a file the person uploaded. */
export type Doc = { kind: 'cert'; cert: ReceivedCert } | { kind: 'item'; item: PortfolioItem }
export type Sort = 'newest' | 'oldest' | 'name'
export const MAX_SHARE = 20 // share-link API limit

/** Also the value of ?doc= in the address. */
export const docKey = (d: Doc) => (d.kind === 'cert' ? `cert-${d.cert.id}` : `item-${d.item.id}`)
export const docTitle = (d: Doc) => (d.kind === 'cert' ? d.cert.activity_name : d.item.title)
export const docSource = (d: Doc) => (d.kind === 'cert' ? d.cert.institution_name : 'อัปโหลดเอง')
export const docDate = (d: Doc) => (d.kind === 'cert' ? d.cert.issued_at ?? d.cert.created_at : d.item.created_at) ?? null
export const docMime = (d: Doc) => (d.kind === 'cert' ? d.cert.mime_type : d.item.mime_type) ?? null

/** Uploaded files are reviewed by platform staff (D-046). */
export function docMark(d: Doc): DocMark {
  if (d.kind === 'cert') return markOf(d.cert.status)
  return d.item.review_status === 'verified' ? 'ok' : d.item.review_status === 'rejected' ? 'revoked' : 'unknown'
}
export function docStatus(d: Doc): string {
  const mark = docMark(d)
  if (mark === 'ok') return 'ผ่านการยืนยัน'
  if (d.kind === 'cert') return mark === 'revoked' ? 'ถูกเพิกถอน' : 'กำลังบันทึกลงบล็อกเชน'
  return mark === 'revoked' ? 'ไม่ผ่านการตรวจสอบ' : 'รอตรวจสอบยืนยัน'
}

/** The on-chain record of an uploaded file, once it is there (D-047). */
export const anchorOf = (d: Doc) => (d.kind === 'item' && d.item.certificate?.status === 'verified' ? d.item.certificate : null)
export const canPick = (d: Doc) => d.kind === 'item' || d.cert.status === 'verified' || d.cert.status === 'revoked'

/** A verified upload is shown once, as the upload; a certificate that failed to reach the blockchain is not shown. */
export function docsOf(certs: ReceivedCert[], items: PortfolioItem[]): Doc[] {
  const anchored = new Set(items.map((i) => i.certificate?.id))
  return [
    ...certs.filter((c) => c.status !== 'failed' && !anchored.has(c.id)).map((cert): Doc => ({ kind: 'cert', cert })),
    ...items.map((item): Doc => ({ kind: 'item', item })),
  ]
}

export function showDocs(docs: Doc[], { mark, q, sort }: { mark: '' | DocMark; q: string; sort: Sort }): Doc[] {
  const text = q.trim().toLowerCase()
  const time = (d: Doc) => Date.parse(docDate(d) ?? '') || 0
  return docs
    .filter((d) => (!mark || docMark(d) === mark) && (!text || `${docTitle(d)} ${docSource(d)}`.toLowerCase().includes(text)))
    .sort((a, b) => (sort === 'name' ? docTitle(a).localeCompare(docTitle(b), 'th') : sort === 'oldest' ? time(a) - time(b) : time(b) - time(a)))
}

/** The IPFS copy where there is one (the exact bytes the verify page accepts), otherwise a new short-lived link to the owner's file. */
export function docUrl(d: Doc): Promise<Result<string>> {
  const cid = d.kind === 'cert' ? d.cert.ipfs_cid : anchorOf(d)?.ipfs_cid
  if (cid) return Promise.resolve({ ok: true, data: `${gateway}/${cid}` })
  return d.kind === 'item' ? signedUrl(d.item.file_url) : Promise.resolve({ ok: false, code: 'file_unavailable' })
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg' }

/** Saves the document under its own name. */
export async function saveDoc(d: Doc): Promise<Result> {
  const url = await docUrl(d)
  if (!url.ok) return url
  try {
    const res = await fetch(url.data)
    if (!res.ok) return { ok: false, code: 'file_unavailable' }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await res.blob())
    a.download = `${docTitle(d)}.${EXT[docMime(d) ?? ''] ?? 'pdf'}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    return { ok: true, data: undefined }
  } catch {
    return { ok: false, code: 'file_unavailable' }
  }
}
````

`apps/web/src/features/me/Picture.tsx` (new file):

````tsx
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { CertGlyph } from '../../components/CertThumb'
import { Img } from '../../components/ui/Img'
import { coverOf } from '../../lib/cover'
import { firstPage } from '../../lib/firstPage'
import type { Result } from '../auth/session'
import { docKey, docMime, docTitle, docUrl, type Doc } from './docs'

/** True once the box has come within 300px of the screen. */
function useNear(box: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near || !box.current) return
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) setNear(true) }, { rootMargin: '300px' })
    io.observe(box.current)
    return () => io.disconnect()
  }, [near, box])
  return near
}

/** The document itself: an image as it is, a PDF as its first page. Loaded only near the screen, because each file is up to 4 MB.
 *  Until then, and when it cannot be shown, a drawing on the document's own colour. */
export function Picture({ id, title, mime, source, className = '' }: { id: string; title: string; mime: string | null; source: () => Promise<Result<string | Blob>>; className?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const near = useNear(box)
  const pdf = mime === 'application/pdf'
  const q = useQuery({
    queryKey: ['doc-picture', id],
    queryFn: async ({ signal }) => {
      const from = await source()
      if (!from.ok) throw new Error(from.code)
      const src = pdf ? await firstPage(from.data, signal) : from.data
      if (typeof src !== 'string') throw new Error('file_unavailable')
      return src
    },
    enabled: near && (pdf || Boolean(mime?.startsWith('image/'))),
    retry: false, gcTime: Infinity, meta: { quiet: true },
    staleTime: pdf ? Infinity : 50 * 60_000, // an image is shown from its own link, which lasts an hour
  })
  const [broken, setBroken] = useState<string>()
  return (
    <span ref={box} className={`grid aspect-[4/3] w-full place-items-center overflow-hidden bg-surface-sunk ${className}`} style={{ background: `var(--album-${coverOf(title)})` }}>
      {q.data && q.data !== broken
        ? <Img src={q.data} alt="" onError={() => setBroken(q.data)} className="size-full bg-surface-sunk object-contain" />
        : <CertGlyph />}
    </span>
  )
}

export const DocPicture = ({ doc, className }: { doc: Doc; className?: string }) =>
  <Picture key={docKey(doc)} id={docKey(doc)} title={docTitle(doc)} mime={docMime(doc)} source={() => docUrl(doc)} className={className} />
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/me/docs.test.ts src/features/me/Picture.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/me/docs.test.ts apps/web/src/features/me/Picture.test.tsx apps/web/src/test/setup.ts apps/web/src/features/me/docs.ts apps/web/src/features/me/Picture.tsx
git commit -m "feat(web): one list of documents with their real pictures" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: The folder page

The upload page goes; its address opens the add panel. Points that are easy to break: closing a panel replaces the history entry and opening one adds an entry, so Back closes it; an answer that comes late must not touch the document opened meanwhile (`live.current`); after a run, files that arrived are not sent again; the page heading takes the focus when the card of the panel is gone. From this task until Task 4, `/me/profile` is the old page and ignores `#privacy`.

**Files:**
- Create: `apps/web/src/features/me/DocumentsPage.test.tsx`, `apps/web/src/features/me/shareSlug.ts`, `apps/web/src/features/me/DocPanel.tsx`, `apps/web/src/features/me/AddFiles.tsx`
- Modify: `apps/web/src/features/me/me.test.tsx`, `apps/web/src/app/router.test.tsx`, `apps/web/e2e/core-flow.spec.ts`, `apps/web/e2e/screenshots.spec.ts`, `apps/web/src/features/me/ShareDialogs.tsx`, `apps/web/src/features/me/DocumentsPage.tsx`, `apps/web/src/app/nav.ts`, `apps/web/src/app/navIcons.tsx`, `apps/web/src/app/router.tsx`
- Delete: `apps/web/src/features/me/UploadPage.tsx`

**Interfaces:**
- Consumes: everything from Tasks 1 and 2; `newShareSlug`, `updateProfile` from `services/profile.ts`.
- Produces: `saveWithNewLink(userId: string, patch: ProfilePatch): Promise<Result>` (`shareSlug.ts`); `folderLink(p: Profile): string | null`, `FolderShareDialog({ open, profile, onClose })`, `BundleShareDialog({ open, docs, onClose })` (`ShareDialogs.tsx`); `DocPanel({ doc, onClose, onDeleted })`, `DocStatus({ doc })`; `useUploads(open, onAll)`, `PickButton`, `AddTile`, `AddPanel` (`AddFiles.tsx`).

- [ ] **Step 1: Write the tests**

`apps/web/src/features/me/DocumentsPage.test.tsx` (new file):

````tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import type { Result } from '../../features/auth/session'
import { deletePortfolioItem, listPortfolio, listReceived, setItemPublic, uploadPortfolioFile, type PortfolioItem, type ReceivedCert } from '../../services/portfolio'
import { updateProfile } from '../../services/profile'
import { createBundleShare } from '../../services/shares'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { DocumentsPage } from './DocumentsPage'
import { saveDoc } from './docs'

vi.mock('../../services/portfolio', async (orig) => ({
  ...(await orig<typeof import('../../services/portfolio')>()),
  deletePortfolioItem: vi.fn(), listPortfolio: vi.fn(), listReceived: vi.fn(), setItemPublic: vi.fn(), signedUrl: vi.fn(), uploadPortfolioFile: vi.fn(),
}))
vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn() }))
vi.mock('../../services/shares', () => ({
  createBundleShare: vi.fn(), createShareLink: vi.fn(), listCertShareLinks: vi.fn(async () => []), listShareLinks: vi.fn(async () => []), revokeShareLink: vi.fn(),
}))
vi.mock('./docs', async (orig) => ({ ...(await orig<typeof import('./docs')>()), saveDoc: vi.fn() }))

const cert = (id: string, activity_name: string, over: Partial<ReceivedCert> = {}) =>
  ({ id, activity_name, status: 'verified', issued_at: '2026-10-01T00:00:00Z', institution_name: 'วิทยาลัยตัวอย่าง', ...over }) as ReceivedCert
const item = (id: string, title: string, over: Partial<PortfolioItem> = {}) =>
  ({ id, title, file_url: `u1/${id}.pdf`, mime_type: 'application/pdf', size_bytes: 2048, is_public: true, created_at: '2026-10-02T00:00:00Z', ...over }) as PortfolioItem

let router: ReturnType<typeof createMemoryRouter>
function show(at = '/me/documents', over: Partial<Profile> = {}) {
  const profile = { id: 'u1', role: 'learner', email: 'a@b.c', first_name: 'สมหญิง', last_name: 'ใจดี', visibility: 'link_only', share_slug: 'abc123xyz0', ...over } as Profile
  router = createMemoryRouter([{ path: '/me/documents', element: <DocumentsPage /> }, { path: '*', element: <p>หน้าอื่น</p> }], { initialEntries: [at] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={{ session: { user: { id: 'u1' } } as Session, profile, memberships: [], otpVerified: true, loading: false } as AuthState}><RouterProvider router={router} /></AuthContext.Provider>
      <Toaster />
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false }) // dropping a file bypasses the accept filter
}
const card = (name: RegExp) => screen.findByRole('button', { name })
const cards = () => within(screen.getByRole('list', { name: 'เอกสารในแฟ้ม' })).getAllByRole('listitem').length - 1 // without the add card
const heading = () => screen.getByRole('heading', { level: 1 })
const pdf = (name: string) => new File(['%PDF-1'], name, { type: 'application/pdf' })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listReceived).mockResolvedValue([cert('c1', 'ค่ายวิทย์'), cert('c2', 'ค่ายกีฬา', { status: 'pending', issued_at: null })])
  vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน')])
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})

describe('folder', () => {
  it('counts each status and filters by it; few documents need no search', async () => {
    const user = show()
    await card(/ค่ายวิทย์/)
    expect(screen.queryByLabelText('ค้นหาในแฟ้ม')).toBeNull()
    expect(screen.getByRole('button', { name: 'ทั้งหมด 3' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'รอตรวจสอบยืนยัน 2' }))
    expect(cards()).toBe(2)
    await user.click(screen.getByRole('button', { name: 'ไม่ผ่าน / ถูกเพิกถอน 0' }))
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(cards()).toBe(3)
    expect(heading()).toHaveFocus()
  })

  it('more than eight documents can be searched and sorted', async () => {
    vi.mocked(listReceived).mockResolvedValue(Array.from({ length: 9 }, (_, i) => cert(`n${i}`, `กิจกรรม ${i}`)))
    const user = show()
    await user.type(await screen.findByLabelText('ค้นหาในแฟ้ม'), 'กิจกรรม 4')
    expect(cards()).toBe(1)
    expect(screen.getByLabelText('เรียงตาม')).toBeInTheDocument()
  })

  it('when one list fails, shows the other and says it is not complete', async () => {
    vi.mocked(listReceived).mockRejectedValueOnce(new Error('down'))
    const user = show()
    expect(await card(/โครงงาน/)).toBeInTheDocument()
    expect(screen.getByText('รายการด้านล่างยังไม่ครบ')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await card(/ค่ายวิทย์/)).toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })

  it('a failed load is never shown as an empty folder; an empty one still has the add card', async () => {
    vi.mocked(listReceived).mockRejectedValueOnce(new Error('down')).mockResolvedValue([])
    vi.mocked(listPortfolio).mockResolvedValue([])
    const user = show()
    await user.click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('ยังไม่มีเอกสาร')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เพิ่มไฟล์' })).toBeInTheDocument()
  })
})

describe('open document', () => {
  it('is in the address: a card opens it and Back closes it', async () => {
    const user = show()
    await user.click(await card(/ค่ายวิทย์/))
    expect(router.state.location.search).toBe('?doc=cert-c1')
    const panel = within(screen.getByRole('dialog', { name: 'ค่ายวิทย์' }))
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c1')
    expect(panel.getByRole('button', { name: 'แชร์' })).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'ลบ' })).toBeNull()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('an unknown one leaves the folder open and says so', async () => {
    show('/me/documents?doc=item-none')
    expect(await screen.findByText('ไม่พบเอกสารนี้ในแฟ้ม')).toBeInTheDocument()
    expect(await card(/ค่ายวิทย์/)).toBeInTheDocument()
  })

  it('a certificate still being recorded cannot be shared or checked yet', async () => {
    show('/me/documents?doc=cert-c2')
    const panel = within(await screen.findByRole('dialog', { name: 'ค่ายกีฬา' }))
    expect(panel.getByText(/กำลังบันทึกเกียรติบัตรนี้/)).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: /แชร์|ดาวน์โหลด/ })).toBeNull()
    expect(panel.queryByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toBeNull()
  })

  it('a revoked certificate can be saved and checked, not shared', async () => {
    vi.mocked(listReceived).mockResolvedValue([cert('c3', 'ค่ายเก่า', { status: 'revoked', ipfs_cid: 'bafy' })])
    show('/me/documents?doc=cert-c3')
    const panel = within(await screen.findByRole('dialog', { name: 'ค่ายเก่า' }))
    expect(panel.getByRole('button', { name: 'ดาวน์โหลด' })).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'แชร์' })).toBeNull()
  })

  it('a verified upload offers the file that can be checked, and its technical details', async () => {
    vi.mocked(listPortfolio).mockResolvedValue([item('p1', 'โครงงาน', { review_status: 'verified', certificate: { id: 'c9', status: 'verified', ipfs_cid: 'bafy', doc_hash: '0xhash', cert_uid: '0xuid', tx_hash_issue: '0xtx' } as PortfolioItem['certificate'] })])
    show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    expect(panel.getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(expect.arrayContaining(['แชร์', 'ดาวน์โหลดไฟล์ที่ตรวจสอบได้', 'เปิดดู', 'ลบ']))
    expect(panel.getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' })).toHaveAttribute('href', '/verify/c9')
    expect(panel.getByRole('link', { name: 'ดูธุรกรรม', hidden: true })).toHaveAttribute('href', expect.stringMatching(/\/tx\/0xtx$/))
  })

  it('a failed switch goes back and says why, in the panel', async () => {
    vi.mocked(setItemPublic).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = show('/me/documents?doc=item-p1')
    const panel = within(await screen.findByRole('dialog', { name: 'โครงงาน' }))
    await user.click(panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' }))
    expect(setItemPublic).toHaveBeenCalledWith('p1', false)
    expect(await panel.findByRole('alert')).toBeInTheDocument()
    expect(panel.getByRole('checkbox', { name: 'แสดงในแฟ้มที่แชร์' })).toBeChecked()
  })

  it('deleting asks first; a failure keeps the panel, success closes it', async () => {
    vi.mocked(deletePortfolioItem).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: true, data: undefined })
    const user = show('/me/documents?doc=item-p1')
    const remove = async () => {
      await user.click(within(await screen.findByRole('dialog', { name: 'โครงงาน' })).getByRole('button', { name: 'ลบ' }))
      await user.click(within(screen.getByRole('dialog', { name: 'ลบผลงาน' })).getByRole('button', { name: 'ลบผลงาน' }))
    }
    await remove()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?doc=item-p1')
    vi.mocked(listPortfolio).mockResolvedValue([])
    await remove()
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.queryByRole('button', { name: /โครงงาน/ })).toBeNull()
    expect(screen.queryByText('ไม่พบเอกสารนี้ในแฟ้ม')).toBeNull()
  })

  it('a late answer does not close the document opened meanwhile', async () => {
    let answer = (_: Result) => {}
    vi.mocked(deletePortfolioItem).mockReturnValue(new Promise((r) => { answer = r }))
    const user = show('/me/documents?doc=item-p1')
    await user.click(within(await screen.findByRole('dialog', { name: 'โครงงาน' })).getByRole('button', { name: 'ลบ' }))
    await user.click(within(screen.getByRole('dialog', { name: 'ลบผลงาน' })).getByRole('button', { name: 'ลบผลงาน' }))
    await act(() => router.navigate('/me/documents?doc=cert-c1'))
    await act(async () => answer({ ok: true, data: undefined }))
    expect(screen.getByRole('dialog', { name: 'ค่ายวิทย์' })).toBeInTheDocument()
  })
})

describe('adding files', () => {
  const choose = async (user: ReturnType<typeof show>, ...files: File[]) => {
    await card(/ค่ายวิทย์/)
    await user.upload(screen.getAllByLabelText('เลือกไฟล์ผลงาน')[0]!, files)
    return within(screen.getByRole('dialog', { name: 'เพิ่มไฟล์' }))
  }

  it('sends each file once, under the name typed; a retry sends only what failed, then the panel closes', async () => {
    vi.mocked(uploadPortfolioFile).mockResolvedValueOnce({ ok: true, data: { id: 'n1', path: 'x' } }).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: true, data: { id: 'n2', path: 'y' } })
    const user = show()
    const panel = await choose(user, pdf('scan_001.pdf'), pdf('b.pdf'), new File(['<svg/>'], 'รูป.svg', { type: 'image/svg+xml' }))
    expect(router.state.location.search).toBe('?add=1')
    expect(panel.getByText('ไม่รองรับไฟล์ชนิดนี้', { exact: false })).toBeInTheDocument()
    expect(panel.getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual(['เปิด scan_001.pdf ในแท็บใหม่', 'เปิด b.pdf ในแท็บใหม่'])
    const name = panel.getAllByLabelText('ชื่อที่จะแสดง')[0]!
    await user.clear(name)
    await user.type(name, 'เกียรติบัตรค่ายภาษา')
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    expect(await screen.findByText('อัปโหลดเสร็จ 1 ไฟล์ รอตรวจสอบยืนยัน')).toBeInTheDocument()
    await user.click(panel.getByRole('button', { name: 'นำ รูป ออก' }))
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' }))
    expect(await screen.findByText('อัปโหลดเสร็จสิ้น รอตรวจสอบยืนยัน')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(vi.mocked(uploadPortfolioFile).mock.calls.map((c) => c[1])).toEqual(['เกียรติบัตรค่ายภาษา', 'b', 'b'])
  })

  it('cannot be closed while sending; leaving stops after the file in flight', async () => {
    let answer = (_: Result<{ id: string; path: string }>) => {}
    vi.mocked(uploadPortfolioFile).mockImplementation((_f, _t, onProgress) => { onProgress?.(40); return new Promise((r) => { answer = r }) })
    const user = show()
    const panel = await choose(user, pdf('a.pdf'), pdf('b.pdf'))
    await user.click(panel.getByRole('button', { name: 'อัปโหลด 2 ไฟล์' }))
    expect(panel.getByRole('progressbar', { name: 'ความคืบหน้า a.pdf' })).toHaveAttribute('aria-valuenow', '40')
    expect(panel.getByRole('button', { name: 'ปิด' })).toBeDisabled()
    await act(() => router.navigate('/me/profile'))
    expect(await screen.findByText(/ไฟล์ที่เหลือจะไม่ถูกอัปโหลด/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me/documents')
    await user.click(screen.getByRole('button', { name: /ออกจากหน้านี้/ }))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    await act(async () => answer({ ok: true, data: { id: 'n', path: 'x' } }))
    expect(uploadPortfolioFile).toHaveBeenCalledTimes(1)
  })

  it('closing before sending keeps the files, and the card says how many wait', async () => {
    const user = show()
    const panel = await choose(user, pdf('a.pdf'))
    await user.click(panel.getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: '1 ไฟล์รออยู่' }))
    expect(screen.getByRole('button', { name: 'อัปโหลด 1 ไฟล์' })).toBeEnabled()
  })
})

describe('selecting', () => {
  const start = async (user: ReturnType<typeof show>) => {
    await card(/ค่ายวิทย์/)
    await user.click(screen.getByRole('button', { name: 'เลือกหลายรายการ' }))
  }

  it('shares only what was picked, keeps it when that fails, and ends once there is a link', async () => {
    vi.mocked(createBundleShare).mockResolvedValueOnce({ ok: false, code: 'network_error' }).mockResolvedValue({ ok: true, data: { id: 'l', url: 'https://app/s/tok', expires_at: null } })
    const user = show()
    await start(user)
    expect(screen.queryByRole('button', { name: 'เพิ่มไฟล์' })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /ค่ายกีฬา/ })).toBeDisabled() // not on the blockchain yet
    await user.click(screen.getByRole('checkbox', { name: /ค่ายวิทย์/ }))
    await user.click(screen.getByRole('button', { name: /รอตรวจสอบยืนยัน 2/ })) // the filter hides it, the selection stays
    await user.click(screen.getByRole('checkbox', { name: /โครงงาน/ }))
    await user.click(screen.getByRole('button', { name: 'แชร์ที่เลือก' }))
    const box = within(screen.getByRole('dialog', { name: 'แชร์ 2 รายการ' }))
    expect(box.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['ค่ายวิทย์', 'โครงงาน'])
    await user.click(box.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(await box.findByRole('alert')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(createBundleShare).toHaveBeenLastCalledWith(['p1'], ['c1'], 7)
    expect(await box.findByDisplayValue('https://app/s/tok')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('checkbox', { name: /ค่ายวิทย์|โครงงาน/ })).toBeNull()
  })

  it('stops at 20 with the reason, and Escape leaves', async () => {
    vi.mocked(listReceived).mockResolvedValue(Array.from({ length: 21 }, (_, i) => cert(`n${i}`, `กิจกรรม ${i}`)))
    vi.mocked(listPortfolio).mockResolvedValue([])
    const user = show()
    await user.click(await screen.findByRole('button', { name: 'เลือกหลายรายการ' }))
    const boxes = screen.getAllByRole('checkbox')
    for (const b of boxes.slice(0, 20)) await user.click(b)
    expect(screen.getByText(/ครบ 20 รายการแล้ว/)).toBeInTheDocument()
    expect(boxes[20]).toBeDisabled()
    expect(boxes[0]).toBeEnabled()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'เลือกหลายรายการ' })).toHaveFocus()
  }, 15_000)

  it('counts what was really downloaded', async () => {
    vi.mocked(saveDoc).mockResolvedValueOnce({ ok: true, data: undefined }).mockResolvedValue({ ok: false, code: 'file_unavailable' })
    const user = show()
    await start(user)
    await user.click(screen.getByRole('checkbox', { name: /ค่ายวิทย์/ }))
    await user.click(screen.getByRole('checkbox', { name: /โครงงาน/ }))
    await user.click(screen.getByRole('button', { name: 'ดาวน์โหลด' }))
    expect(await screen.findByText('สำเร็จ 1 ไฟล์ ไม่สำเร็จ 1 ไฟล์')).toBeInTheDocument()
  })
})

describe('sharing the folder', () => {
  it('gives the link of an open folder', async () => {
    const user = show()
    expect(screen.getByRole('link', { name: 'ดูแบบที่ผู้อื่นเห็น' })).toHaveAttribute('href', expect.stringMatching(/\/p\/abc123xyz0$/))
    await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
    expect(screen.getByDisplayValue(/\/p\/abc123xyz0$/)).toBeInTheDocument()
  })
  it('a private folder gives no link, only the way to the setting', async () => {
    const user = show(undefined, { visibility: 'private' })
    expect(screen.queryByRole('link', { name: 'ดูแบบที่ผู้อื่นเห็น' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
    const box = within(screen.getByRole('dialog', { name: 'แชร์แฟ้ม' }))
    expect(box.queryByRole('textbox')).toBeNull()
    expect(box.getByRole('link', { name: 'เปลี่ยนว่าใครเห็นแฟ้มได้' })).toHaveAttribute('href', '/me/profile#privacy')
  })
  it('a new account makes its first link here, without a change of level', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ok: true, data: undefined })
    const user = show(undefined, { share_slug: null })
    await user.click(screen.getByRole('button', { name: 'แชร์แฟ้ม' }))
    await user.click(screen.getByRole('button', { name: 'สร้างลิงก์แชร์' }))
    expect(updateProfile).toHaveBeenCalledWith('u1', { share_slug: expect.stringMatching(/^[a-z0-9]{10}$/) })
  })
})
````

`apps/web/src/features/me/me.test.tsx` (replace the whole file):

````tsx
import { describe, expect, it } from 'vitest'
import { newShareSlug } from '../../services/profile'
import { parseSkills, precheck } from './skills'

describe('helpers', () => {
  it('parseSkills trims, drops blanks and duplicates, caps at 20', () => {
    expect(parseSkills(' ภาษาอังกฤษ, ,ภาษาอังกฤษ,Python ')).toEqual(['ภาษาอังกฤษ', 'Python'])
    expect(parseSkills(Array.from({ length: 25 }, (_, i) => `s${i}`).join(','))).toHaveLength(20)
  })
  it('precheck mirrors the API limits', () => {
    expect(precheck({ size: 10, name: 'a.pdf' })).toBeNull()
    expect(precheck({ size: 0, name: 'a.pdf' })).toBe('file_empty')
    expect(precheck({ size: 5 * 1024 * 1024, name: 'a.pdf' })).toBe('file_too_large')
    expect(precheck({ size: 10, name: 'a.svg' })).toBe('file_type_not_allowed')
  })
  it('share slugs match the DB format', () => {
    for (let i = 0; i < 20; i++) expect(newShareSlug()).toMatch(/^[a-z0-9]{10}$/)
  })
})
````

`apps/web/src/app/router.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/app/router.test.tsx
+++ b/apps/web/src/app/router.test.tsx
@@ -63,5 +63,5 @@ describe('routes', () => {
   it('learner reaches their zone', async () => {
     renderAt('/me/profile', 'learner')
-    expect(await screen.findByRole('tab', { name: 'ข้อมูลส่วนตัว' })).toBeInTheDocument()
+    expect(await screen.findByRole('textbox', { name: 'ชื่อ' })).toBeInTheDocument()
   })
   it('a signed-in person\'s หน้าหลัก is the public home with the menu in a drawer (D-062)', async () => {
@@ -84,8 +84,12 @@ describe('routes', () => {
     expect(await screen.findByText('คุณไม่มีสิทธิ์เข้าถึงหน้านี้')).toBeInTheDocument()
   })
-  it('staff can edit their own profile and keep files inside the staff zone', async () => {
-    renderAt('/admin/upload', 'platform_admin')
-    expect(await screen.findByRole('heading', { level: 1, name: 'อัปโหลดไฟล์' })).toBeInTheDocument()
-    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).toEqual(expect.arrayContaining(['profile', 'upload', 'documents']))
+  it('staff have their own profile and files inside the staff zone', () => {
+    expect(visibleNav(ADMIN_NAV, 'platform_admin').map((n) => n.path)).toEqual(expect.arrayContaining(['profile', 'documents']))
+  })
+  it.each([['me', 'learner', 'แฟ้มสะสมผลงาน'], ['admin', 'platform_admin', 'ไฟล์ของฉัน']] as const)('the old upload page of /%s opens the add panel of the folder', async (zone, role, title) => {
+    const router = renderAt(`/${zone}/upload`, role)
+    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
+    expect(router.state.location.pathname + router.state.location.search).toBe(`/${zone}/documents?add=1`)
+    expect(screen.getByRole('dialog', { name: 'เพิ่มไฟล์' })).toBeInTheDocument()
   })
   it('issuer is forbidden from members page', async () => {
````

`apps/web/e2e/core-flow.spec.ts` (edit; diff against the current file):

````diff
--- a/apps/web/e2e/core-flow.spec.ts
+++ b/apps/web/e2e/core-flow.spec.ts
@@ -4,5 +4,5 @@ import { expect, test, type Page } from '@playwright/test'
 // Demo data lives in memory, so the flow uses SPA navigation only (a reload would wipe it) and switches roles via logout.
 // Screens: the institution side follows D-085 (ออกเกียรติบัตร in three steps, revoking from the activity);
-// the learner's ตรวจสอบเอกสาร grid follows the thesis book (D-042).
+// the learner has one folder, แฟ้มสะสมผลงาน (D-085).
 const ACTIVITY = `ค่ายทดสอบ e2e ${Date.now()}`
 const LEARNER_EMAIL = 'learner@example.ac.th' // demo rule: this address belongs to the sample learner
@@ -20,7 +20,7 @@ async function logout(page: Page) {
 async function openOwnCertificate(page: Page) {
   await pickRole(page, 'ผู้ใช้ทั่วไป/นักเรียน')
-  await expect(page.getByRole('heading', { level: 1, name: 'ตรวจสอบเอกสาร' })).toBeVisible()
+  await expect(page.getByRole('heading', { level: 1, name: 'แฟ้มสะสมผลงาน' })).toBeVisible()
   await page.getByRole('button', { name: new RegExp(ACTIVITY) }).first().click()
-  await page.getByRole('dialog').getByRole('link', { name: 'ตรวจสอบบนบล็อกเชน' }).click()
+  await page.getByRole('dialog').getByRole('link', { name: 'ตรวจสอบเกียรติบัตร' }).click()
   await expect(page).toHaveURL(/\/verify\/[0-9a-f-]{36}/)
 }
@@ -43,9 +43,10 @@ test('issue → learner sees it → verify ✅ → revoke → verify ❌', async
   await logout(page)
 
-  // 2–3. learner sees it in ตรวจสอบเอกสาร, and its public verify page says verified
+  // 2–3. learner sees it in แฟ้มสะสมผลงาน, and its public verify page says verified
   await openOwnCertificate(page)
   await expect(page.getByRole('heading', { name: 'ตรวจสอบแล้ว' })).toBeVisible({ timeout: 15_000 })
   await expect(page.getByText(ACTIVITY).first()).toBeVisible()
-  await page.goBack()
+  await page.goBack() // to the open certificate (?doc=)
+  await page.getByRole('dialog').getByRole('button', { name: 'ปิด', exact: true }).click()
   await logout(page)
 
````

`apps/web/e2e/screenshots.spec.ts` (edit; diff against the current file):

````diff
--- a/apps/web/e2e/screenshots.spec.ts
+++ b/apps/web/e2e/screenshots.spec.ts
@@ -90,5 +90,5 @@ test('screenshots', async ({ page }) => {
   await asRole(page, 'ผู้ใช้ทั่วไป/นักเรียน')
   await visit(page, '/me/documents', '20-learner-documents', true)
-  await visit(page, '/me/upload', '21-learner-upload')
+  await visit(page, '/me/documents?add=1', '21-learner-upload')
   await visit(page, '/me/profile', '22-learner-profile')
   await visit(page, '/me/institutions', '23-learner-institutions')
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/me/DocumentsPage.test.tsx src/features/me/me.test.tsx src/app/router.test.tsx
```

Expected: all 21 tests of `DocumentsPage.test.tsx` and 2 of `router.test.tsx` (the old upload addresses) fail; `me.test.tsx` passes, it only loses the tests of pages that are replaced here and in Task 4.

- [ ] **Step 3: Write the code**

`apps/web/src/features/me/shareSlug.ts` (new file):

````ts
import type { Result } from '../auth/session'
import { newShareSlug, updateProfile, type ProfilePatch } from '../../services/profile'

/** Saves `patch` with a first link for the folder. Only for a profile without one: links already sent must keep working.
 *  A taken code is tried once more. */
export async function saveWithNewLink(userId: string, patch: ProfilePatch): Promise<Result> {
  const r = await updateProfile(userId, { ...patch, share_slug: newShareSlug() })
  return !r.ok && r.code === 'conflict' ? updateProfile(userId, { ...patch, share_slug: newShareSlug() }) : r
}
````

`apps/web/src/features/me/ShareDialogs.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/ShareDialogs.tsx
+++ b/apps/web/src/features/me/ShareDialogs.tsx
@@ -1,4 +1,5 @@
 import { useQuery, useQueryClient } from '@tanstack/react-query'
 import { useState } from 'react'
+import { Link } from 'react-router-dom'
 import { ShareBox } from '../../components/ShareBox'
 import { Button } from '../../components/ui/Button'
@@ -7,9 +8,23 @@ import { FormError } from '../../components/ui/FormError'
 import { thaiDate } from '../../lib/format'
 import { notifyResult } from '../../lib/notify'
+import type { Profile } from '../auth/session'
 import { createBundleShare, createShareLink, listCertShareLinks, listShareLinks, revokeShareLink, type ShareLink } from '../../services/shares'
+import { docKey, docTitle, type Doc } from './docs'
+import { saveWithNewLink } from './shareSlug'
 
 const EXPIRY: { v: 7 | 30 | null; label: string }[] = [{ v: 7, label: '7 วัน' }, { v: 30, label: '30 วัน' }, { v: null, label: 'ไม่หมดอายุ' }]
 const selectClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'
 
+function ExpirySelect({ days, onChange }: { days: 7 | 30 | null; onChange: (days: 7 | 30 | null) => void }) {
+  return (
+    <label className="flex flex-col gap-1">
+      <span className="font-medium">ลิงก์ใช้ได้นาน</span>
+      <select className={selectClass} value={days ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : (Number(e.target.value) as 7 | 30))}>
+        {EXPIRY.map((x) => <option key={x.label} value={x.v ?? ''}>{x.label}</option>)}
+      </select>
+    </label>
+  )
+}
+
 function linkState(l: ShareLink): { label: string; live: boolean } {
   if (l.revoked_at) return { label: 'ยกเลิกแล้ว', live: false }
@@ -53,10 +68,5 @@ function LinkMaker({ linksKey, title, load, make }: {
       ) : (
         <div className="flex flex-wrap items-end gap-3">
-          <label className="flex flex-col gap-1">
-            <span className="font-medium">ลิงก์ใช้ได้นาน</span>
-            <select className={selectClass} value={days ?? ''} onChange={(e) => setDays(e.target.value === '' ? null : (Number(e.target.value) as 7 | 30))}>
-              {EXPIRY.map((x) => <option key={x.label} value={x.v ?? ''}>{x.label}</option>)}
-            </select>
-          </label>
+          <ExpirySelect days={days} onChange={setDays} />
           <Button loading={busy} onClick={() => void create()}>สร้างลิงก์แชร์</Button>
         </div>
@@ -142,2 +152,80 @@ function CertShare({ cert, owner }: { cert: { id: string; activity_name: string
   )
 }
+
+/** Book fig 31: one link for several documents. A failed try keeps the selection; `onClose(true)` once there is a link. */
+export function BundleShareDialog({ open, docs, onClose }: { open: boolean; docs: Doc[]; onClose: (shared: boolean) => void }) {
+  const [days, setDays] = useState<7 | 30 | null>(7)
+  const [busy, setBusy] = useState(false)
+  const [error, setError] = useState<string | null>(null)
+  const [link, setLink] = useState<string | null>(null)
+  const close = () => { onClose(link !== null); setLink(null); setError(null) }
+  const create = async () => {
+    setError(null)
+    setBusy(true)
+    const r = await createBundleShare(docs.flatMap((d) => (d.kind === 'item' ? [d.item.id] : [])), docs.flatMap((d) => (d.kind === 'cert' ? [d.cert.id] : [])), days)
+    setBusy(false)
+    if (r.ok) setLink(r.data.url)
+    else setError(r.code)
+  }
+  return (
+    <Dialog open={open} locked={busy} title={`แชร์ ${docs.length} รายการ`} onClose={close}>
+      <ul aria-label="เอกสารที่จะแชร์" className="flex max-h-48 list-disc flex-col gap-1 overflow-y-auto pl-5">
+        {docs.map((d) => <li key={docKey(d)} className="wrap-anywhere">{docTitle(d)}</li>)}
+      </ul>
+      {link ? (
+        <>
+          <p className="text-ink-soft">คนที่มีลิงก์เห็นเฉพาะเอกสารเหล่านี้ และดาวน์โหลดได้ ไม่ต้องมีบัญชี</p>
+          <ShareBox url={link} title="เอกสารที่แชร์" />
+          <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center self-start font-medium underline">ดูตัวอย่างที่ผู้อื่นจะเห็น</a>
+        </>
+      ) : (
+        <>
+          <ExpirySelect days={days} onChange={setDays} />
+          <FormError code={error} />
+        </>
+      )}
+      <div className="flex flex-wrap gap-2">
+        {!link && <Button loading={busy} onClick={() => void create()}>สร้างลิงก์แชร์</Button>}
+        <Button variant="secondary" disabled={busy} onClick={close}>{link ? 'ปิด' : 'ยกเลิก'}</Button>
+      </div>
+    </Dialog>
+  )
+}
+
+/** The address of the whole folder, when its owner lets others open it. */
+export const folderLink = (p: Profile) => (p.visibility !== 'private' && p.share_slug ? `${window.location.origin}/p/${p.share_slug}` : null)
+
+/** Share the whole folder. The level is never changed here: a private folder only points to the setting.
+ *  A new account may be opened by link but has no link yet (0001 default): it is made when its owner asks for it. */
+export function FolderShareDialog({ open, profile, onClose }: { open: boolean; profile: Profile; onClose: () => void }) {
+  const qc = useQueryClient()
+  const [busy, setBusy] = useState(false)
+  const [error, setError] = useState<string | null>(null)
+  const link = folderLink(profile)
+  const close = () => { setError(null); onClose() }
+  const make = async () => {
+    setError(null)
+    setBusy(true)
+    const r = await saveWithNewLink(profile.id, {})
+    if (r.ok) await qc.invalidateQueries({ queryKey: ['auth-bundle'] })
+    else setError(r.code)
+    setBusy(false)
+  }
+  return (
+    <Dialog open={open} title="แชร์แฟ้ม" onClose={close}>
+      {profile.visibility === 'private' ? (
+        <>
+          <p>แฟ้มตั้งเป็น "เฉพาะฉัน" อยู่ ยังไม่มีใครเปิดได้ ต้องเปลี่ยนระดับก่อนจึงแชร์ได้</p>
+          <Link to="../profile#privacy" relative="path" className="inline-flex min-h-12 items-center self-start rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">เปลี่ยนว่าใครเห็นแฟ้มได้</Link>
+        </>
+      ) : (
+        <>
+          <p className="text-ink-soft">คนที่เปิดลิงก์เห็นเกียรติบัตรและผลงานที่คุณเปิดให้แสดง ไม่ต้องมีบัญชี</p>
+          {link ? <ShareBox url={link} title="แฟ้มสะสมผลงาน" /> : <Button className="self-start" loading={busy} onClick={() => void make()}>สร้างลิงก์แชร์</Button>}
+          <FormError code={error} />
+        </>
+      )}
+      <Button variant="secondary" onClick={close} className="self-start">ปิด</Button>
+    </Dialog>
+  )
+}
````

`apps/web/src/features/me/DocPanel.tsx` (new file):

````tsx
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { CertTimeline } from '../../components/CertTimeline'
import type { DocMark } from '../../components/CertThumb'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { HashText } from '../../components/ui/HashText'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { deletePortfolioItem, setItemPublic, signedUrl, type PortfolioItem } from '../../services/portfolio'
import { anchorOf, docDate, docKey, docMark, docSource, docStatus, docTitle, saveDoc, type Doc } from './docs'
import { DocPicture } from './Picture'
import { CertShareDialog, ItemShareDialog } from './ShareDialogs'
import { formatBytes } from './skills'

const gateway = import.meta.env.VITE_IPFS_GATEWAY ?? 'https://gateway.pinata.cloud/ipfs'
const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const LOOK: Record<DocMark, { tone: string; Icon: typeof CheckIcon }> = {
  ok: { tone: 'text-seal', Icon: CheckIcon }, unknown: { tone: 'text-amber', Icon: ClockIcon }, revoked: { tone: 'text-void', Icon: CrossIcon },
}

/** Status as a mark and its words, never the colour alone. */
export function DocStatus({ doc }: { doc: Doc }) {
  const { tone, Icon } = LOOK[docMark(doc)]
  return <span className={`inline-flex items-start gap-1.5 font-medium ${tone}`}><Icon size={18} className="mt-1 shrink-0" />{docStatus(doc)}</span>
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="rounded-md border border-field">
      <summary className="min-h-12 cursor-pointer px-4 py-2.5 font-medium">{title}</summary>
      <div className="px-4 pb-4 pt-2">{children}</div>
    </details>
  )
}

/** The open document. `onDeleted`: it is gone, and so is its card. */
export function DocPanel({ doc, onClose, onDeleted }: { doc: Doc | null; onClose: () => void; onDeleted: () => void }) {
  return (
    <Dialog side open={doc !== null} title={doc ? docTitle(doc) : ''} onClose={onClose}>
      {doc && <Body key={docKey(doc)} doc={doc} onDeleted={onDeleted} />}
    </Dialog>
  )
}

function Body({ doc, onDeleted }: { doc: Doc; onDeleted: () => void }) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState<'save' | 'public' | 'delete' | null>(null)
  const [sharing, setSharing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null) // shown here: a toast is out of a screen reader's reach while the panel is open
  // The person may leave this document while a request runs: its answer must not touch the next one.
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const item = doc.kind === 'item' ? doc.item : null
  const anchor = anchorOf(doc)
  const cert = doc.kind === 'cert' ? doc.cert : null
  const checkId = anchor?.id ?? (cert && (cert.status === 'verified' || cert.status === 'revoked') ? cert.id : null)
  const canShare = item !== null || cert?.status === 'verified'
  const canSave = anchor ? Boolean(anchor.ipfs_cid) : Boolean(cert?.ipfs_cid)
  const refresh = () => qc.invalidateQueries({ queryKey: ['portfolio'] })

  const save = async () => {
    setError(null)
    setBusy('save')
    const r = await saveDoc(doc)
    if (r.ok) notifyResult(r, 'ดาวน์โหลดแล้ว')
    else setError(r.code)
    setBusy(null)
  }
  const view = async (i: PortfolioItem) => {
    setError(null)
    // Open the tab at once so pop-up blockers allow it, then point it at a new signed link.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    const r = await signedUrl(i.file_url)
    if (r.ok && tab) tab.location.href = r.data
    else { tab?.close(); setError(r.ok ? 'internal_error' : r.code) }
  }
  const togglePublic = async (i: PortfolioItem) => {
    if (busy) return
    setError(null)
    setBusy('public')
    const show = !i.is_public
    const mark = (is_public: boolean) => qc.setQueriesData<PortfolioItem[]>({ queryKey: ['portfolio'] }, (all) => all?.map((x) => (x.id === i.id ? { ...x, is_public } : x)))
    mark(show)
    const r = await setItemPublic(i.id, show)
    if (r.ok) notifyResult(r, show ? 'แสดงผลงานในแฟ้มที่แชร์แล้ว' : 'ซ่อนผลงานจากแฟ้มที่แชร์แล้ว')
    else { mark(!show); setError(r.code) }
    setBusy(null)
    await refresh()
  }
  const remove = async (i: PortfolioItem) => {
    setError(null)
    setBusy('delete')
    const r = await deletePortfolioItem(i)
    setBusy(null)
    setAsking(false)
    if (!r.ok) return setError(r.code)
    notifyResult(r, 'ลบผลงานแล้ว')
    if (live.current) onDeleted()
    await refresh()
  }

  const codes: [string, ReactNode][] = [
    ...(cert?.cert_uid ? [['Token ID', <HashText value={cert.cert_uid} label=" Token ID " />] as [string, ReactNode]] : []),
    ...(cert?.ipfs_cid ? [['ที่เก็บบน IPFS', <CidLink cid={cert.ipfs_cid} />] as [string, ReactNode]] : []),
    ...(item ? [['ขนาดไฟล์', formatBytes(item.size_bytes)] as [string, ReactNode]] : []),
    ...(item?.certificate ? [
      ['รหัสตรวจสอบ (SHA-256)', <HashText value={item.certificate.doc_hash} label="รหัสตรวจสอบ" />],
      ['ที่เก็บบน IPFS', item.certificate.ipfs_cid ? <CidLink cid={item.certificate.ipfs_cid} /> : 'กำลังเก็บไฟล์…'],
      ['Token ID', <HashText value={item.certificate.cert_uid} label=" Token ID " />],
      ['บันทึกบนบล็อกเชน', <span className="flex flex-wrap items-center gap-2">
        <CertStatusBadge status={item.certificate.status} />
        {item.certificate.tx_hash_issue && <a href={`${explorer}/tx/${item.certificate.tx_hash_issue}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">ดูธุรกรรม</a>}
      </span>],
    ] as [string, ReactNode][] : []),
  ]

  return (
    <div className="flex flex-col gap-5">
      <DocPicture doc={doc} className="rounded-md border border-rule" />
      <div className="flex flex-col gap-1">
        {item?.review_status === 'verified' ? <VerifiedStatus verified by={item.reviewed_by_label} at={item.reviewed_at} /> : <DocStatus doc={doc} />}
        {item?.review_status === 'rejected' && (item.reviewed_by_label || item.review_note) && (
          <p className="wrap-anywhere">{[item.reviewed_by_label && `ตรวจโดย ${item.reviewed_by_label}`, item.review_note && `เหตุผล: ${item.review_note}`].filter(Boolean).join(' · ')}</p>
        )}
        <p className="text-ink-soft">{docSource(doc)} · {thaiDate(docDate(doc))}</p>
        {cert && docMark(doc) === 'unknown' && <p>ระบบกำลังบันทึกเกียรติบัตรนี้ลงบล็อกเชน จะแชร์และตรวจสอบได้เมื่อบันทึกเสร็จ</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {canShare && <Button onClick={() => setSharing(true)}>แชร์</Button>}
        {canSave && <Button variant="secondary" loading={busy === 'save'} onClick={() => void save()}>{anchor ? 'ดาวน์โหลดไฟล์ที่ตรวจสอบได้' : 'ดาวน์โหลด'}</Button>}
        {item && <Button variant="secondary" onClick={() => void view(item)}>เปิดดู</Button>}
        {item && <Button variant="secondary" onClick={() => setAsking(true)}>ลบ</Button>}
        {checkId && <Link to={`/verify/${checkId}`} className="inline-flex min-h-12 items-center px-2 font-medium underline">ตรวจสอบเกียรติบัตร</Link>}
      </div>
      <FormError code={error} />
      {item && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-primary" checked={item.is_public} onChange={() => void togglePublic(item)} />
          <span>แสดงในแฟ้มที่แชร์</span>
        </label>
      )}
      {cert && <Fold title="ลำดับเหตุการณ์"><CertTimeline cert={cert} heading={false} /></Fold>}
      {codes.length > 0 && (
        <Fold title="รายละเอียดทางเทคนิค">
          <dl className="flex flex-col gap-3">
            {codes.map(([name, value]) => <div key={name} className="min-w-0"><dt className="text-ink-soft">{name}</dt><dd className="min-w-0">{value}</dd></div>)}
          </dl>
        </Fold>
      )}

      <CertShareDialog owner cert={sharing && !(item && !anchor) ? { id: anchor?.id ?? cert!.id, activity_name: docTitle(doc) } : null} onClose={() => setSharing(false)} />
      <ItemShareDialog item={sharing && item && !anchor ? { id: item.id, title: item.title } : null} onClose={() => setSharing(false)} />
      <Dialog open={asking} title="ลบผลงาน" locked={busy === 'delete'} onClose={() => setAsking(false)}>
        <p>ลบ <strong className="wrap-anywhere">{docTitle(doc)}</strong> แล้วจะกู้คืนไม่ได้</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" loading={busy === 'delete'} onClick={() => { if (item) void remove(item) }}>ลบผลงาน</Button>
          <Button variant="secondary" disabled={busy === 'delete'} onClick={() => setAsking(false)}>ยกเลิก</Button>
        </div>
      </Dialog>
    </div>
  )
}

const CidLink = ({ cid }: { cid: string }) =>
  <a href={`${gateway}/${cid}`} target="_blank" rel="noreferrer" className="block truncate py-2 font-mono underline">{cid}</a>
````

`apps/web/src/features/me/AddFiles.tsx` (new file):

````tsx
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LeaveGuard } from '../../components/LeaveGuard'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { CheckIcon, CrossIcon } from '../../components/ui/Icons'
import { msgOf } from '../../lib/messages'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { ACCEPT, uploadPortfolioFile } from '../../services/portfolio'
import { Picture } from './Picture'
import { formatBytes, precheck } from './skills'

/** `refused`: the browser already knows the API will not take this file, so it is never sent. */
type Row = { key: string; file: File; title: string; url: string; state: 'waiting' | 'uploading' | 'done' | 'failed' | 'refused'; code?: string; pct: number }
const PICK_ID = 'add-pick'
const titleOf = (name: string) => name.replace(/\.[^.]+$/, '').slice(0, 200) || name.slice(0, 200)
const toSend = (r: Row) => r.state === 'waiting' || r.state === 'failed'

/** The chosen files. They stay while the panel is closed, until the person leaves the page. `onAll`: every one was uploaded. */
export function useUploads(open: boolean, onAll: () => void) {
  const qc = useQueryClient()
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [all, setAll] = useState(false)
  const stop = useRef(false)
  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))

  // Leaving during a run, or going Back out of the panel: the file being sent finishes, the rest are not sent.
  useEffect(() => { if (!open) stop.current = true }, [open])
  useEffect(() => () => { stop.current = true }, [])
  // Uploaded files are in the folder now; they leave the list when the panel closes.
  useEffect(() => { if (!open && !running) setRows((rs) => rs.filter((r) => r.state !== 'done')) }, [open, running])
  // In an effect, so the guard that holds navigation during a run is already gone.
  useEffect(() => { if (all) { setAll(false); onAll() } }, [all]) // eslint-disable-line react-hooks/exhaustive-deps -- once for each finished run

  // Links to the files on this device: released with their row, and all of them on leaving the page.
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const now = new Set(rows.map((r) => r.url))
    for (const u of urls.current) if (!now.has(u)) URL.revokeObjectURL(u)
    urls.current = now
  }, [rows])
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u) }, [])

  const add = (files: FileList) => setRows((rs) => [...rs, ...Array.from(files, (file): Row => {
    const code = precheck(file)
    return { key: crypto.randomUUID(), file, title: titleOf(file.name), url: URL.createObjectURL(file), state: code ? 'refused' : 'waiting', code: code ?? undefined, pct: 0 }
  })])

  const start = async () => {
    stop.current = false
    setRunning(true)
    const todo = rows.filter(toSend)
    let ok = 0
    let failed = rows.filter((r) => r.state === 'refused').length
    let left = todo.length
    // One at a time: keeps each request under the body limit and the per-user rate limit predictable.
    for (const row of todo) {
      if (stop.current) break
      left--
      patch(row.key, { state: 'uploading', code: undefined, pct: 0 })
      const r = await uploadPortfolioFile(row.file, row.title.trim().slice(0, 200) || titleOf(row.file.name), (pct) => patch(row.key, { pct }))
      patch(row.key, r.ok ? { state: 'done', pct: 100 } : { state: 'failed', code: r.code, pct: 0 })
      if (r.ok) ok++
      else failed++
    }
    setRunning(false)
    await qc.invalidateQueries({ queryKey: ['portfolio'] })
    if (ok === 0) return void notifyResult({ ok: false, code: 'upload_all_failed' }, '')
    if (failed + left === 0) {
      notifySuccess('อัปโหลดเสร็จสิ้น รอตรวจสอบยืนยัน', `${ok} ไฟล์ อยู่ในแฟ้มแล้ว เจ้าหน้าที่จะตรวจสอบให้`)
      return setAll(true)
    }
    notifySuccess(`อัปโหลดเสร็จ ${ok} ไฟล์ รอตรวจสอบยืนยัน`,
      [failed && `ไม่สำเร็จ ${failed} ไฟล์ ดูสาเหตุในรายการ`, left && `ยังไม่ได้ส่ง ${left} ไฟล์`].filter(Boolean).join(' · '))
  }

  return {
    rows, running, add, patch, start,
    remove: (key: string) => setRows((rs) => rs.filter((r) => r.key !== key)),
    ready: rows.filter(toSend).length,
    waiting: rows.filter((r) => r.state !== 'done').length,
  }
}
type Uploads = ReturnType<typeof useUploads>

/** A button that opens the file chooser, or the camera. */
export function PickButton({ onFiles, camera = false, disabled, id, className, children }: {
  onFiles: (files: FileList) => void; camera?: boolean; disabled?: boolean; id?: string; className?: string; children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button id={id} type="button" variant="secondary" className={className} disabled={disabled} onClick={() => input.current?.click()}>{children}</Button>
      <input ref={input} type="file" hidden multiple={!camera} accept={camera ? 'image/png,image/jpeg' : ACCEPT} capture={camera ? 'environment' : undefined}
        aria-label={camera ? 'ถ่ายรูปผลงาน' : 'เลือกไฟล์ผลงาน'} onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = '' }} />
    </>
  )
}

/** The first card of the folder: drop files on it, or choose them. */
export function AddTile({ up, onOpen }: { up: Uploads; onOpen: () => void }) {
  const [over, setOver] = useState(false)
  const take = (files: FileList) => { up.add(files); onOpen() }
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!up.running && e.dataTransfer.files.length) take(e.dataTransfer.files) }}
      className={`flex h-full min-h-56 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-field p-3 text-center ${over ? 'bg-picked' : ''}`}>
      <PickButton onFiles={take} disabled={up.running} className="px-4">เพิ่มไฟล์</PickButton>
      <PickButton camera onFiles={take} disabled={up.running} className="px-4 md:hidden">ถ่ายรูป</PickButton>
      {up.waiting > 0
        ? <button type="button" onClick={onOpen} className="min-h-11 font-medium underline">{up.waiting} ไฟล์รออยู่</button>
        : <p className="text-ink-soft">PDF หรือรูป ไม่เกิน 4 MB<span className="hidden md:inline"> ลากมาวางที่นี่ได้</span></p>}
    </div>
  )
}

export function AddPanel({ up, open, onClose }: { up: Uploads; open: boolean; onClose: () => void }) {
  const { rows, running, ready } = up
  return (
    <>
      <Dialog side open={open} locked={running} title="เพิ่มไฟล์" onClose={onClose}>
        <p className="text-ink-soft">รับไฟล์ PDF, PNG และ JPG ไม่เกิน 4 MB ต่อไฟล์ รวมไม่เกิน 50 MB ต่อบัญชี ไฟล์จะขึ้น "รอตรวจสอบยืนยัน" จนกว่าเจ้าหน้าที่จะตรวจ</p>
        {rows.length > 0 && (
          <ul aria-label="ไฟล์ที่เลือก" className="flex flex-col">
            {rows.map((r) => <FileRow key={r.key} r={r} up={up} />)}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {rows.length > 0 && <Button onClick={() => void up.start()} loading={running} disabled={ready === 0}>{ready > 0 ? `อัปโหลด ${ready} ไฟล์` : 'อัปโหลด'}</Button>}
          <PickButton id={PICK_ID} onFiles={up.add} disabled={running}>{rows.length > 0 ? 'เลือกไฟล์เพิ่ม' : 'เลือกไฟล์'}</PickButton>
          <PickButton camera onFiles={up.add} disabled={running} className="md:hidden">ถ่ายรูป</PickButton>
        </div>
      </Dialog>
      {running && <LeaveGuard canLeave uploading />}
    </>
  )
}

function FileRow({ r, up }: { r: Row; up: Uploads }) {
  const error = r.code ? msgOf(r.code) : null
  // A refused file is neither read nor opened: a web page opened from here would run as part of this site.
  const picture = (
    <Picture id={r.key} title={r.title} mime={r.state === 'refused' ? null : r.file.type} source={() => Promise.resolve({ ok: true, data: r.file.type.startsWith('image/') ? r.url : r.file })}
      className="rounded-sm border border-rule" />
  )
  return (
    <li className="flex gap-4 border-b border-rule py-4">
      {r.state === 'refused' ? <span className="w-20 shrink-0 self-start">{picture}</span>
        : <a href={r.url} target="_blank" rel="noreferrer" aria-label={`เปิด ${r.file.name} ในแท็บใหม่`} className="w-20 shrink-0 self-start">{picture}</a>}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {toSend(r) && !up.running ? (
          <label className="flex flex-col gap-1">
            <span className="font-medium">ชื่อที่จะแสดง</span>
            <input value={r.title} maxLength={200} onChange={(e) => up.patch(r.key, { title: e.target.value })} className="min-h-12 w-full rounded-md border border-field bg-paper px-4 text-base" />
          </label>
        ) : <p className="font-medium wrap-anywhere">{r.title}</p>}
        <p className="text-ink-soft wrap-anywhere">{r.file.name} · {formatBytes(r.file.size)}</p>
        {r.state === 'uploading' && (
          <>
            <div role="progressbar" aria-label={`ความคืบหน้า ${r.file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct} className="h-2 overflow-hidden rounded-full bg-surface-sunk">
              <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${r.pct}%` }} />
            </div>
            <p className="tabular">{r.pct >= 100 ? 'กำลังตรวจไฟล์…' : `กำลังอัปโหลด ${r.pct}%`}</p>
          </>
        )}
        {r.state === 'done' && <p className="flex items-center gap-1.5 font-medium text-seal"><CheckIcon size={18} />อัปโหลดแล้ว</p>}
        {error && <p className="flex items-start gap-1.5 text-void"><CrossIcon size={18} className="mt-1 shrink-0" /><span>{error.title} {error.action ?? error.detail}</span></p>}
        {!up.running && r.state !== 'done' && (
          <button type="button" aria-label={`นำ ${r.title} ออก`} className="min-h-11 self-start underline"
            onClick={() => { up.remove(r.key); document.getElementById(PICK_ID)?.focus() }}>นำออก</button>
        )}
      </div>
    </li>
  )
}
````

`apps/web/src/features/me/DocumentsPage.tsx` (replace the whole file):

````tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import type { DocMark } from '../../components/CertThumb'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { SkeletonCards } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listPortfolio, listReceived } from '../../services/portfolio'
import { useAuth } from '../auth/useAuth'
import { AddPanel, AddTile, useUploads } from './AddFiles'
import { DocPanel, DocStatus } from './DocPanel'
import { canPick, docKey, docMark, docSource, docsOf, docTitle, MAX_SHARE, saveDoc, showDocs, type Doc, type Sort } from './docs'
import { DocPicture } from './Picture'
import { BundleShareDialog, FolderShareDialog, folderLink } from './ShareDialogs'

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-4'
const FILTERS: { mark: '' | DocMark; label: string }[] = [
  { mark: '', label: 'ทั้งหมด' }, { mark: 'ok', label: 'ผ่านการยืนยัน' }, { mark: 'unknown', label: 'รอตรวจสอบยืนยัน' }, { mark: 'revoked', label: 'ไม่ผ่าน / ถูกเพิกถอน' },
]
const ON_DARK = 'inline-flex min-h-12 items-center rounded-full border border-on-dark px-6 font-medium disabled:opacity-60'

/** /me/documents and /admin/documents: every certificate and upload in one folder. The open document (?doc=) and the add panel (?add=1)
 *  are in the address, so Back closes them. */
export function DocumentsPage() {
  const { session, profile } = useAuth()
  const uid = session?.user.id ?? ''
  const qc = useQueryClient()
  const certs = useQuery({ queryKey: ['received', uid], queryFn: () => listReceived(uid), enabled: Boolean(uid) })
  const items = useQuery({ queryKey: ['portfolio', uid], queryFn: () => listPortfolio(uid), enabled: Boolean(uid) })
  const [params, setParams] = useSearchParams()
  const staffZone = useLocation().pathname.startsWith('/admin')
  const [mark, setMark] = useState<'' | DocMark>('')
  const [text, setText] = useState('')
  const [order, setOrder] = useState<Sort>('newest')
  const [sharing, setSharing] = useState<'folder' | 'picked' | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null) // null: not selecting
  const [saving, setSaving] = useState(false)

  const go = (to: { doc: string } | { add: '1' } | null) => setParams((p) => {
    const next = new URLSearchParams(p)
    next.delete('doc')
    next.delete('add')
    for (const [k, v] of Object.entries(to ?? {})) next.set(k, v)
    return next
  }, { replace: to === null })
  const clear = () => { setMark(''); setText('') }

  const adding = params.get('add') === '1'
  const up = useUploads(adding, () => { clear(); go(null) })
  const docs = docsOf(certs.data ?? [], items.data ?? [])
  const loading = certs.isPending || items.isPending
  const failed = certs.isError || items.isError
  const wanted = params.get('doc')
  const open = loading ? null : docs.find((d) => docKey(d) === wanted) ?? null

  // Nothing to return to after a panel closes (its card was deleted, or it came with the address): the page heading takes the focus.
  const panel = adding || open !== null
  const was = useRef(panel)
  useEffect(() => {
    if (was.current && !panel) focusHeading()
    was.current = panel
  }, [panel])

  const bar = useRef<HTMLParagraphElement>(null)
  const pickButton = useRef<HTMLButtonElement>(null)
  const selecting = picked !== null
  const wasSelecting = useRef(false)
  useEffect(() => {
    if (selecting) bar.current?.focus()
    else if (wasSelecting.current) pickButton.current?.focus()
    wasSelecting.current = selecting
    if (!selecting) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setPicked(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selecting])

  if (!profile) return null

  const tools = docs.length > 8
  const shown = showDocs(docs, { mark, q: tools ? text : '', sort: tools ? order : 'newest' })
  const chosen = docs.filter((d) => picked?.has(docKey(d)))
  const full = chosen.length >= MAX_SHARE
  const toggle = (d: Doc) => setPicked((was) => { const next = new Set(was); if (!next.delete(docKey(d))) next.add(docKey(d)); return next })
  const link = folderLink(profile)
  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email

  const retry = async (button: Element) => {
    const [a, b] = await Promise.all([certs.isError ? certs.refetch() : certs, items.isError ? items.refetch() : items])
    if (a.isSuccess && b.isSuccess) focusHeading(button)
  }
  const saveAll = async () => {
    setSaving(true)
    let ok = 0
    for (const d of chosen) if ((await saveDoc(d)).ok) ok++
    setSaving(false)
    if (ok === chosen.length) notifyResult({ ok: true, data: undefined }, `ดาวน์โหลดแล้ว ${ok} ไฟล์`)
    else notifyResult({ ok: false, code: 'download_incomplete' }, '', `สำเร็จ ${ok} ไฟล์ ไม่สำเร็จ ${chosen.length - ok} ไฟล์`)
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="relative flex flex-wrap items-center justify-between gap-4 rounded-lg bg-brand px-5 py-5 md:px-8">
        <h1 id="page-heading" tabIndex={-1} className="sr-only">{staffZone ? 'ไฟล์ของฉัน' : 'แฟ้มสะสมผลงาน'}</h1>
        <div className="flex min-w-0 items-center gap-4">
          <span className="size-16 shrink-0 overflow-hidden rounded-full border-2 border-paper md:size-20"><ProfileCover small tone="dark" name={name} image={profile.avatar_url} /></span>
          <div className="min-w-0">
            <p className="wrap-anywhere font-display text-2xl font-medium leading-[var(--leading-heading)]">{name}</p>
            <p>ใครเห็นแฟ้มได้: {VISIBILITY_LABEL[profile.visibility]}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setSharing('folder')}>แชร์แฟ้ม</Button>
          {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-field bg-paper px-6 font-medium transition-colors duration-150 hover:bg-surface">ดูแบบที่ผู้อื่นเห็น</a>}
        </div>
      </header>

      {selecting && (
        <div className="on-dark sticky top-20 z-10 flex flex-wrap items-center gap-3 rounded-lg bg-deep px-5 py-3 text-on-dark">
          <p ref={bar} tabIndex={-1} aria-live="polite" className="mr-auto font-medium">เลือกแล้ว {chosen.length} รายการ{full && ` ครบ ${MAX_SHARE} รายการแล้ว เลือกเพิ่มไม่ได้`}</p>
          <button type="button" disabled={chosen.length === 0} onClick={() => setSharing('picked')} className="inline-flex min-h-12 items-center rounded-full bg-mint px-6 font-medium text-deep disabled:opacity-60">แชร์ที่เลือก</button>
          <button type="button" disabled={chosen.length === 0 || saving} aria-busy={saving || undefined} onClick={() => void saveAll()} className={ON_DARK}>{saving ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด'}</button>
          <button type="button" onClick={() => setPicked(null)} className={ON_DARK}>ยกเลิก</button>
        </div>
      )}

      {failed && !loading && (
        <div className="flex flex-col gap-3">
          <FormError code="network_error" />
          {docs.length > 0 && <p>รายการด้านล่างยังไม่ครบ</p>}
          <Button className="self-start" onClick={(e) => void retry(e.currentTarget)}>ลองอีกครั้ง</Button>
        </div>
      )}
      {wanted && !loading && !failed && !open && (
        <EmptyState title="ไม่พบเอกสารนี้ในแฟ้ม">เอกสารอาจถูกลบไปแล้ว หรือลิงก์ไม่ครบ</EmptyState>
      )}

      {docs.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button key={f.mark} type="button" aria-pressed={mark === f.mark} onClick={() => setMark(f.mark)}
                  className="min-h-11 rounded-full border border-field bg-paper px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">
                  {f.label} <span className="tabular">{docs.filter((d) => !f.mark || docMark(d) === f.mark).length}</span>
                </button>
              ))}
            </div>
            {!selecting && docs.some(canPick) && (
              <button ref={pickButton} type="button" onClick={() => setPicked(new Set())} className="min-h-11 px-2 font-medium underline sm:ml-auto">เลือกหลายรายการ</button>
            )}
          </div>
          {tools && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,28rem)_auto] sm:justify-start">
              <TextField label="ค้นหาในแฟ้ม" type="search" placeholder="ชื่อเอกสาร หรือชื่อสถาบัน" value={text} onChange={(e) => setText(e.target.value)} />
              <label className="flex flex-col gap-1">
                <span className="font-medium">เรียงตาม</span>
                <select value={order} onChange={(e) => setOrder(e.target.value as Sort)} className="min-h-12 rounded-md border border-field bg-paper px-4 text-base">
                  <option value="newest">ล่าสุดก่อน</option><option value="oldest">เก่าก่อน</option><option value="name">ชื่อ ก-ฮ</option>
                </select>
              </label>
            </div>
          )}
        </div>
      )}

      {loading ? <SkeletonCards framed aspect="aspect-[4/3]" gridClass={GRID} /> : (
        <ul aria-label="เอกสารในแฟ้ม" className={GRID}>
          {!selecting && <li><AddTile up={up} onOpen={() => go({ add: '1' })} /></li>}
          {shown.map((d) => (
            <li key={docKey(d)}>
              {picked ? <PickCard doc={d} checked={picked.has(docKey(d))} full={full} onToggle={() => toggle(d)} />
                : (
                  <button type="button" onClick={() => go({ doc: docKey(d) })} className="flex h-full w-full flex-col overflow-hidden rounded-lg bg-paper text-left shadow-card transition-transform duration-150 hover:-translate-y-0.5">
                    <CardBody doc={d} />
                  </button>
                )}
            </li>
          ))}
        </ul>
      )}
      {!loading && !failed && docs.length === 0 && <EmptyState title="ยังไม่มีเอกสาร">เกียรติบัตรที่สถาบันอัปโหลดให้อีเมลของคุณจะแสดงที่นี่</EmptyState>}
      {docs.length > 0 && shown.length === 0 && (
        <EmptyState title="ไม่พบเอกสาร" action={<Button variant="secondary" onClick={() => { clear(); focusHeading(document.activeElement) }}>ล้างการค้นหา</Button>}>ไม่มีเอกสารที่ตรงกับคำค้นหรือสถานะที่เลือก</EmptyState>
      )}

      <DocPanel doc={open} onClose={() => go(null)} onDeleted={() => {
        // Its card leaves the page with it, so the focus must not go back there.
        qc.setQueryData<typeof items.data>(['portfolio', uid], (all) => all?.filter((i) => `item-${i.id}` !== wanted))
        go(null)
      }} />
      <AddPanel up={up} open={adding} onClose={() => go(null)} />
      <FolderShareDialog open={sharing === 'folder'} profile={profile} onClose={() => setSharing(null)} />
      <BundleShareDialog open={sharing === 'picked'} docs={chosen} onClose={(shared) => { setSharing(null); if (shared) setPicked(null) }} />
    </section>
  )
}

function CardBody({ doc }: { doc: Doc }) {
  return (
    <>
      <DocPicture doc={doc} className="border-b border-rule" />
      <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <span className="font-medium leading-snug wrap-anywhere">{docTitle(doc)}</span>
        <span className="text-ink-soft wrap-anywhere">{docSource(doc)}</span>
        <span className="mt-auto pt-1"><DocStatus doc={doc} /></span>
      </span>
    </>
  )
}

function PickCard({ doc, checked, full, onToggle }: { doc: Doc; checked: boolean; full: boolean; onToggle: () => void }) {
  const disabled = !canPick(doc) || (full && !checked)
  return (
    <label className={`relative flex h-full flex-col overflow-hidden rounded-lg bg-paper shadow-card has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus ${checked ? 'ring-3 ring-primary' : ''} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onToggle} className="absolute left-3 top-3 z-1 size-6 accent-primary outline-none" />
      <CardBody doc={doc} />
    </label>
  )
}
````

`apps/web/src/app/nav.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/app/nav.ts
+++ b/apps/web/src/app/nav.ts
@@ -8,5 +8,5 @@ export const ISSUERS: MemberRole[] = ['owner', 'admin', 'issuer']
 
 // Main menus follow the thesis book (บทที่ 2, รูปที่ 15, 24, 36) word for word; `extra` items sit under "เมนูเพิ่มเติม" (D-042).
-// The institution menu is the exception since D-085.
+// D-085 is the exception: the institution menu, and one folder (แฟ้มสะสมผลงาน / ไฟล์ของฉัน) where the book has two pages.
 // D-074: หน้าหลัก is the public home page (a menu item for staff, the logo for an institution); their overview is ภาพรวม.
 const HOME: NavItem = { path: 'home', label: 'หน้าหลัก', href: '/' }
@@ -14,6 +14,5 @@ export const ME_NAV: NavItem[] = [
   { path: 'dashboard', label: 'หน้าหลัก' },
   { path: 'profile', label: 'ข้อมูลส่วนตัว' },
-  { path: 'upload', label: 'อัปโหลดเกียรติบัตร' },
-  { path: 'documents', label: 'ตรวจสอบเอกสาร' },
+  { path: 'documents', label: 'แฟ้มสะสมผลงาน' },
   { path: 'institutions', label: 'สถาบันของฉัน', extra: true },
   { path: 'settings', label: 'ตั้งค่า', extra: true },
@@ -36,5 +35,4 @@ export const ADMIN_NAV: NavItem[] = [
   { path: 'requests', label: 'คำขอยืนยันสถานะ' },
   { path: 'profile', label: 'ข้อมูลส่วนตัว', extra: true },
-  { path: 'upload', label: 'อัปโหลดไฟล์', extra: true },
   { path: 'documents', label: 'ไฟล์ของฉัน', extra: true },
   { path: 'settings', label: 'ตั้งค่า', extra: true },
````

`apps/web/src/app/navIcons.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/app/navIcons.tsx
+++ b/apps/web/src/app/navIcons.tsx
@@ -14,5 +14,4 @@ const DRAWN: Record<string, ReactNode> = {
   home: <><path d="M4 10.5L12 4l8 6.5" /><path d="M6 9v10.5h4.5V14h3v5.5H18V9" /></>,
   person: <><circle cx="12" cy="8" r="3.6" /><path d="M5 20c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6" /></>,
-  upload: <><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4.5 15v3.5a1.5 1.5 0 001.5 1.5h12a1.5 1.5 0 001.5-1.5V15" /></>,
   docCheck: <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /><path d="M9 14l2 2 4-4" /></>,
   building: <><path d="M4 20V9l8-5 8 5v11" /><path d="M2.5 20h19M9 20v-5h6v5M8 11h.01M12 11h.01M16 11h.01" /></>,
@@ -27,7 +26,7 @@ const DRAWN: Record<string, ReactNode> = {
 /** Menu path → icon, per zone (paths repeat across zones with different meanings). */
 const BY_PATH: Record<string, Record<string, string>> = {
-  me: { dashboard: 'home', profile: 'person', upload: 'upload', documents: 'docCheck', institutions: 'building', settings: 'settings' },
+  me: { dashboard: 'home', profile: 'person', documents: 'docCheck', institutions: 'building', settings: 'settings' },
   institution: { dashboard: 'dashboard', certificates: 'docCheck', members: 'people', audit: 'history', info: 'building', revoke: 'revoke', jobs: 'stack' }, // jobs: the skills tile of ProfileHero
-  admin: { home: 'home', profile: 'person', upload: 'upload', documents: 'docCheck', dashboard: 'dashboard', institutions: 'building', users: 'people', requests: 'eventAvailable', logs: 'history', files: 'folder', admins: 'shield', system: 'settings' },
+  admin: { home: 'home', profile: 'person', documents: 'docCheck', dashboard: 'dashboard', institutions: 'building', users: 'people', requests: 'eventAvailable', logs: 'history', files: 'folder', admins: 'shield', system: 'settings' },
 }
 
````

`apps/web/src/app/router.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/app/router.tsx
+++ b/apps/web/src/app/router.tsx
@@ -24,5 +24,4 @@ const DocumentsPage = lazy(() => import('../features/me/DocumentsPage').then((m)
 const ProfilePage = lazy(() => import('../features/me/ProfilePage').then((m) => ({ default: m.ProfilePage })))
 const SettingsPage = lazy(() => import('../features/me/SettingsPage').then((m) => ({ default: m.SettingsPage })))
-const UploadPage = lazy(() => import('../features/me/UploadPage').then((m) => ({ default: m.UploadPage })))
 const MyInstitutionsPage = lazy(() => import('../features/institution/MyInstitutionsPage').then((m) => ({ default: m.MyInstitutionsPage })))
 import { ADMIN_NAV, INSTITUTION_NAV, ISSUERS, ME_NAV, type NavItem } from './nav'
@@ -59,5 +58,4 @@ const ME_PAGES: Pages = {
   dashboard: <Navigate to="/" replace />, // D-062: the public home page is a person's หน้าหลัก
   documents: <DocumentsPage />,
-  upload: <UploadPage />,
   profile: <ProfilePage />,
   institutions: <MyInstitutionsPage />,
@@ -75,5 +73,4 @@ const ADMIN_PAGES: Pages = {
   // Staff keep their own profile and files too (same pages as the learner zone, inside the staff shell).
   profile: <ProfilePage />,
-  upload: <UploadPage />,
   documents: <DocumentsPage />,
   settings: <SettingsPage />,
@@ -87,4 +84,7 @@ const ADMIN_PAGES: Pages = {
 }
 
+/** The upload pages from before D-085: the zone's folder with the add panel open. */
+const OLD_UPLOAD: RouteObject = { path: 'upload', element: <Navigate to="../documents?add=1" relative="path" replace /> }
+
 function zoneChildren(nav: NavItem[], wrap: (item: NavItem, page: ReactNode) => ReactNode, pages: Pages = {}): RouteObject[] {
   return [
@@ -113,5 +113,5 @@ export const routes: RouteObject[] = [
     path: '/me',
     element: <RequireRole roles={ME_ROLES}><ZoneLayout zone="me" /></RequireRole>,
-    children: zoneChildren(ME_NAV, (_item, page) => page, ME_PAGES),
+    children: [...zoneChildren(ME_NAV, (_item, page) => page, ME_PAGES), OLD_UPLOAD],
   },
   // Must come before /institution/:instId, or "register" would be read as an institution id.
@@ -141,7 +141,7 @@ export const routes: RouteObject[] = [
     path: '/admin',
     element: <RequireRole roles={STAFF}><ZoneLayout zone="admin" /></RequireRole>,
-    children: zoneChildren(ADMIN_NAV, (item, page) =>
+    children: [...zoneChildren(ADMIN_NAV, (item, page) =>
       item.platformRoles ? <RequireRole roles={item.platformRoles}>{page}</RequireRole> : page,
-    ADMIN_PAGES),
+    ADMIN_PAGES), OLD_UPLOAD],
   },
   { path: '/notifications', element: <RequireRole roles={[...ME_ROLES, ...STAFF]}><Suspense fallback={<PageLoading />}><NotificationsPage /></Suspense></RequireRole> },
````

Delete:

```bash
git rm apps/web/src/features/me/UploadPage.tsx
```

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/me/DocumentsPage.test.tsx src/features/me/me.test.tsx src/app/router.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

```bash
PW_CHANNEL=chrome pnpm -C apps/web exec playwright test core-flow
```

Expected: 1 passed. Stop a running `web-demo` server first; Vite allows one server per project.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/me/DocumentsPage.test.tsx apps/web/src/features/me/me.test.tsx apps/web/src/app/router.test.tsx apps/web/e2e/core-flow.spec.ts apps/web/e2e/screenshots.spec.ts apps/web/src/features/me/shareSlug.ts apps/web/src/features/me/ShareDialogs.tsx apps/web/src/features/me/DocPanel.tsx apps/web/src/features/me/AddFiles.tsx apps/web/src/features/me/DocumentsPage.tsx apps/web/src/app/nav.ts apps/web/src/app/navIcons.tsx apps/web/src/app/router.tsx
git commit -m "feat(web): one folder page to see, add and share documents" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: Profile as one form

Four tabs become four sections with one save button. The picture still saves at once. Only fields that changed are sent.

**Files:**
- Create: `apps/web/src/features/me/ProfilePage.test.tsx`
- Modify: `apps/web/src/features/me/ProfilePage.tsx`

**Interfaces:**
- Consumes: `saveWithNewLink` (Task 3), `StickyActions` with `always`, `SectionLabel` with `tabIndex`, `last_name_required` (Task 1).
- Produces: `ProfilePage()` with the section `#privacy`, which `FolderShareDialog` links to.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/me/ProfilePage.test.tsx` (new file):

````tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { Toaster } from '../../components/ui/Toaster'
import { updateProfile } from '../../services/profile'
import type { Profile } from '../auth/session'
import { AuthContext, type AuthState } from '../auth/useAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('../../services/profile', async (orig) => ({ ...(await orig<typeof import('../../services/profile')>()), updateProfile: vi.fn() }))

function show(over: Partial<Profile> = {}, at = '/me/profile') {
  const profile = { id: 'u1', role: 'learner', email: 'a@b.c', first_name: 'สมหญิง', last_name: 'ใจดี', visibility: 'private', share_slug: null, skills: [], education_level: 'higher', ...over } as Profile
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={{ session: null, profile, memberships: [], otpVerified: true, loading: false } as AuthState}>
        <MemoryRouter initialEntries={[at]}><ProfilePage /></MemoryRouter>
      </AuthContext.Provider>
      <Toaster />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
const save = () => screen.getByRole('button', { name: 'บันทึก' })
const sent = () => vi.mocked(updateProfile).mock.calls.map((c) => c[1])

beforeEach(() => { vi.mocked(updateProfile).mockReset().mockResolvedValue({ ok: true, data: undefined }) })

it('sends every change of every section in one request, and nothing else', async () => {
  const user = show({ share_slug: 'abc123xyz0' })
  expect(screen.queryByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeNull()
  await user.type(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' }), '0812345678')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: 'เฉพาะคนที่มีลิงก์' }))
  await user.click(screen.getByRole('checkbox', { name: 'ที่อยู่' }))
  await user.click(save())
  // share_slug is not sent: links already given out keep working.
  expect(sent()).toEqual([{ phone: '0812345678', visibility: 'link_only', privacy: { name: true, address: true, phone: false, email: false, education: true } }])
  expect(await screen.findByText('บันทึกข้อมูลส่วนตัวแล้ว')).toBeInTheDocument()
})

it('makes the first link when the folder opens to others, and tries a second code when the first is taken', async () => {
  vi.mocked(updateProfile).mockResolvedValueOnce({ ok: false, code: 'conflict' })
  const user = show()
  await user.click(screen.getByRole('radio', { name: 'เปิดให้ทุกคน' }))
  await user.click(save())
  expect(sent()).toEqual([1, 2].map(() => ({ visibility: 'public', share_slug: expect.stringMatching(/^[a-z0-9]{10}$/) })))
  expect(sent()[0]?.share_slug).not.toBe(sent()[1]?.share_slug)
})

it('says what is wrong at the field and goes to the first one', async () => {
  const user = show()
  await user.clear(screen.getByLabelText('นามสกุล'))
  await user.type(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' }), 'abc')
  await user.click(save())
  expect(screen.getByLabelText('นามสกุล')).toHaveFocus()
  expect(screen.getByLabelText('นามสกุล')).toHaveAccessibleDescription('ยังไม่ได้กรอกนามสกุล')
  expect(screen.getByLabelText(/เบอร์โทรศัพท์/, { selector: 'input[type=tel]' })).toHaveAccessibleDescription('เบอร์โทรศัพท์ไม่ถูกต้อง')
  expect(updateProfile).not.toHaveBeenCalled()
})

it('a failed save keeps what was typed', async () => {
  vi.mocked(updateProfile).mockResolvedValue({ ok: false, code: 'network_error' })
  const user = show()
  await user.type(screen.getByLabelText('ชื่อ'), 'ใหม่')
  await user.click(save())
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByLabelText('ชื่อ')).toHaveValue('สมหญิงใหม่')
  expect(screen.getByText('มีการแก้ไขที่ยังไม่ได้บันทึก')).toBeInTheDocument()
})

it('#privacy goes to that section; staff read "ข้อมูลการทำงาน"', () => {
  show({ role: 'platform_admin' }, '/admin/profile#privacy')
  expect(screen.getByRole('heading', { name: 'ใครเห็นแฟ้มได้' })).toHaveFocus()
  expect(screen.getByRole('heading', { name: 'ข้อมูลการทำงาน' })).toBeInTheDocument()
  expect(screen.queryByText('กำลังศึกษา')).toBeNull()
})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/me/ProfilePage.test.tsx
```

Expected: all 5 tests fail.

- [ ] **Step 3: Write the code**

`apps/web/src/features/me/ProfilePage.tsx` (replace the whole file):

````tsx
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { ImageUploadField } from '../../components/ui/ImageUploadField'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonForm } from '../../components/ui/Skeleton'
import { StickyActions } from '../../components/ui/StickyActions'
import { TextField } from '../../components/ui/TextField'
import { VISIBILITY_LABEL } from '../../lib/labels'
import { notifyResult, notifySuccess } from '../../lib/notify'
import { PRIVACY_FIELDS, privacyOf } from '../../lib/privacy'
import { updateProfile, type ProfilePatch } from '../../services/profile'
import type { Profile } from '../auth/session'
import { useAuth } from '../auth/useAuth'
import { saveWithNewLink } from './shareSlug'
import { parseSkills } from './skills'

const fieldClass = 'min-h-12 rounded-md border border-field bg-paper px-4 text-base'
type FieldErrors = { first_name?: string; last_name?: string; phone?: string }
const FIELD_ID = { first_name: 'profile-first', last_name: 'profile-last', phone: 'profile-phone' } as const

const VISIBILITY_HINT: Record<Profile['visibility'], string> = {
  public: 'สาธารณะ: ใครก็ค้นเจอและเปิดดูผลงานที่คุณเลือกให้แสดงได้',
  link_only: 'จำกัด: เปิดดูได้เฉพาะคนที่คุณส่งลิงก์ให้',
  private: 'ส่วนตัว: มีแค่คุณที่เห็น ลิงก์ที่เคยส่งไปจะเปิดไม่ได้',
}

const isStaff = (p: Profile) => p.role === 'platform_admin' || p.role === 'super_admin'
const valuesOf = (p: Profile) => ({
  first_name: p.first_name ?? '', last_name: p.last_name ?? '', address: p.address ?? '', phone: p.phone ?? '',
  bio: p.bio ?? '', skills: (p.skills ?? []).join(', '), university: p.university ?? '', position: p.position ?? '',
  education_level: (p.education_level ?? '') as NonNullable<Profile['education_level']> | '', visibility: p.visibility, privacy: privacyOf(p.privacy),
})
type Values = ReturnType<typeof valuesOf>

const patchOf = (f: Values, p: Profile): ProfilePatch => ({
  first_name: f.first_name.trim(), last_name: f.last_name.trim(), address: f.address.trim() || null, phone: f.phone.trim() || null,
  bio: f.bio.trim() || null, skills: parseSkills(f.skills), university: f.university.trim() || null,
  ...(p.role === 'learner' ? { education_level: f.education_level || null } : {}),
  ...(p.role === 'educator' || isStaff(p) ? { position: f.position.trim() || null } : {}),
  visibility: f.visibility, privacy: f.privacy,
})
/** Only what differs from the saved profile: saving a name must not bring back an older privacy choice made in another tab. */
function changesOf(f: Values, p: Profile): ProfilePatch {
  const before = patchOf(valuesOf(p), p)
  return Object.fromEntries(Object.entries(patchOf(f, p)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof ProfilePatch])))
}

export function ProfilePage() {
  const { profile } = useAuth()
  if (!profile) return <SkeletonForm />
  return <ProfileForm profile={profile} />
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid scroll-mt-24 grid-cols-1 gap-4 border-b border-rule p-5 last:border-0 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8 md:p-8">
      <h2 id={id} tabIndex={-1} className="scroll-mt-24 text-xl">{title}</h2>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  )
}

/** /me/profile and /admin/profile (book fig 25): one form in four sections, one save. The picture is saved when it is chosen. */
function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const { hash } = useLocation()
  const [f, setF] = useState(() => valuesOf(profile))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0) // D-078: bumps on each successful save to pulse the button
  const staff = isStaff(profile)
  const set = (patch: Partial<Values>) => setF((v) => ({ ...v, ...patch }))
  const refresh = () => qc.invalidateQueries({ queryKey: ['auth-bundle'] })
  const changes = changesOf(f, profile)
  const dirty = Object.keys(changes).length > 0

  // #privacy: the share dialog of the folder sends people here.
  useEffect(() => {
    const at = hash ? document.getElementById(hash.slice(1)) : null
    at?.scrollIntoView?.()
    at?.focus({ preventScroll: true })
  }, [hash])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const bad: FieldErrors = {
      ...(f.first_name.trim() ? {} : { first_name: 'name_required' }),
      ...(f.last_name.trim() ? {} : { last_name: 'last_name_required' }),
      ...(f.phone.trim() && !/^[0-9+\-\s]{6,20}$/.test(f.phone.trim()) ? { phone: 'invalid_phone' } : {}),
    }
    setErrors(bad)
    setError(null)
    const first = (Object.keys(FIELD_ID) as (keyof FieldErrors)[]).find((k) => bad[k])
    if (first) return document.getElementById(FIELD_ID[first])?.focus()
    if (!dirty) return notifySuccess('ข้อมูลเป็นปัจจุบันแล้ว')
    setBusy(true)
    // A folder that others may open needs a link; one that exists is kept, so links already sent keep working.
    const needsLink = changes.visibility && changes.visibility !== 'private' && !profile.share_slug
    const r = needsLink ? await saveWithNewLink(profile.id, changes) : await updateProfile(profile.id, changes)
    if (r.ok) {
      notifyResult(r, 'บันทึกข้อมูลส่วนตัวแล้ว')
      setSaved((n) => n + 1)
      await refresh()
    } else setError(r.code)
    setBusy(false)
  }

  const name = `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || profile.email
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ข้อมูลส่วนตัว" />
      {/* noValidate: the browser's own messages are not in the words of GLOSSARY.md; save() checks instead. */}
      <form noValidate onSubmit={(e) => void save(e)} className="rounded-lg bg-paper shadow-card">
        <Section id="who" title="รูปและชื่อ">
          <VerifiedStatus verified={Boolean(profile.verified_at)} by={profile.verified_by_label} at={profile.verified_at} />
          {/* D-040: photo shown on the home cards and the public portfolio */}
          <ImageUploadField target={{ kind: 'avatar' }} current={profile.avatar_url} name={name} label="รูปโปรไฟล์" onChanged={() => void refresh()} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField id={FIELD_ID.first_name} label="ชื่อ" autoComplete="given-name" value={f.first_name} errorCode={errors.first_name} onChange={(e) => set({ first_name: e.target.value })} required maxLength={100} />
            <TextField id={FIELD_ID.last_name} label="นามสกุล" autoComplete="family-name" value={f.last_name} errorCode={errors.last_name} onChange={(e) => set({ last_name: e.target.value })} required maxLength={100} />
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-medium">ข้อมูลส่วนตัวโดยสรุป (ไม่บังคับ)</span>
            <textarea className={`${fieldClass} py-2`} rows={4} maxLength={1000} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />
          </label>
        </Section>

        <Section id="contact" title="ข้อมูลติดต่อ">
          <TextField label="ที่อยู่ (ไม่บังคับ)" autoComplete="street-address" value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={500} />
          <TextField id={FIELD_ID.phone} label="เบอร์โทรศัพท์ (ไม่บังคับ)" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} errorCode={errors.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={20} />
          <TextField label="อีเมล" type="email" value={profile.email} readOnly hint="ใช้เข้าสู่ระบบ แก้ไขไม่ได้" />
        </Section>

        <Section id="work" title={staff ? 'ข้อมูลการทำงาน' : 'การศึกษาและทักษะ'}>
          <TextField label={staff ? 'หน่วยงาน' : 'สถานศึกษา'} autoComplete="organization" value={f.university} onChange={(e) => set({ university: e.target.value })} maxLength={200} />
          {profile.role === 'learner' && (
            <label className="flex flex-col gap-1">
              <span className="font-medium">กำลังศึกษา</span>
              <select className={fieldClass} value={f.education_level} onChange={(e) => set({ education_level: e.target.value as Values['education_level'] })}>
                {!profile.education_level && <option value="">ไม่ระบุ</option>}
                <option value="secondary">มัธยมศึกษา</option>
                <option value="higher">อุดมศึกษา</option>
                <option value="other">อื่น ๆ</option>
              </select>
            </label>
          )}
          {(profile.role === 'educator' || staff) && (
            <TextField label="ตำแหน่ง" value={f.position} onChange={(e) => set({ position: e.target.value })} maxLength={100} />
          )}
          <TextField label="ทักษะ (ไม่บังคับ)" hint="คั่นแต่ละทักษะด้วยเครื่องหมายจุลภาค เช่น การเขียนโปรแกรม, ภาษาอังกฤษ (สูงสุด 20 ทักษะ)" value={f.skills} onChange={(e) => set({ skills: e.target.value })} />
        </Section>

        <Section id="privacy" title="ใครเห็นแฟ้มได้">
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">ใครเห็นแฟ้มได้</legend>
            {(['public', 'link_only', 'private'] as const).map((v) => (
              <label key={v} className="flex min-h-11 items-start gap-3">
                <input type="radio" name="visibility" className="mt-1 size-5 shrink-0 accent-primary" checked={f.visibility === v} onChange={() => set({ visibility: v })}
                  aria-label={VISIBILITY_LABEL[v]} aria-describedby={`vis-hint-${v}`} />
                <span><strong>{VISIBILITY_LABEL[v]}</strong><br /><span id={`vis-hint-${v}`} className="text-ink-soft">{VISIBILITY_HINT[v]}</span></span>
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">ข้อมูลที่ผู้อื่นเห็น</legend>
            {PRIVACY_FIELDS.map(({ key, label }) => (
              <label key={key} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-5 accent-primary" checked={f.privacy[key]} onChange={(e) => set({ privacy: { ...f.privacy, [key]: e.target.checked } })} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
        </Section>

        {error && <div className="px-5 pb-5 md:px-8"><FormError code={error} /></div>}
        <StickyActions always className="justify-end rounded-b-lg px-5 md:px-8">
          <p role="status" className="mr-auto">{dirty && !busy ? 'มีการแก้ไขที่ยังไม่ได้บันทึก' : ''}</p>
          <Button type="submit" loading={busy} pulse={saved}>บันทึก</Button>
        </StickyActions>
      </form>
    </section>
  )
}
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/me/ProfilePage.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/me/ProfilePage.test.tsx apps/web/src/features/me/ProfilePage.tsx
git commit -m "feat(web): edit the profile in one form" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 5: Institutions, settings and invitations

Waiting requests get the institution's name from the database with the read access that exists already. If the institution was suspended the name cannot be read, and the request can still be cancelled. Text that leaves a settings row must be in its dialog: deleting an account says everything before the confirmation.

**Files:**
- Modify: `apps/web/src/features/institution/join.test.tsx`, `apps/web/src/features/me/SettingsPage.test.tsx`, `apps/web/src/services/members.ts`, `apps/web/src/features/institution/MyInstitutionsPage.tsx`, `apps/web/src/features/me/SettingsPage.tsx`, `apps/web/src/features/me/JoinPage.tsx`

**Interfaces:**
- Consumes: `focusHeading` (Task 1), `H1` from `features/public/PublicChrome.tsx`.
- Produces: `type MyRequest`, `listMyRequests(userId: string): Promise<MyRequest[]>` in `services/members.ts`, which replaces `myMembershipStatus`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/institution/join.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/join.test.tsx
+++ b/apps/web/src/features/institution/join.test.tsx
@@ -5,5 +5,6 @@ import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
 import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
 import type { ReactNode } from 'react'
-import { listJoinRequests, listMemberCertificates, listMembers, manageMember, myMembershipStatus, requestJoin, type JoinRequest } from '../../services/members'
+import { listMyInstitutions } from '../../services/institutions'
+import { listJoinRequests, listMemberCertificates, listMembers, listMyRequests, manageMember, requestJoin, type JoinRequest } from '../../services/members'
 import { MembersPage } from './MembersPage'
 import { listInstitutions } from '../../services/public'
@@ -11,5 +12,5 @@ import { JoinRequestsPage } from './JoinRequestsPage'
 import { MyInstitutionsPage } from './MyInstitutionsPage'
 
-vi.mock('../../services/members', () => ({ listJoinRequests: vi.fn(), manageMember: vi.fn(), myMembershipStatus: vi.fn(), requestJoin: vi.fn(), listMembers: vi.fn(), listInvitations: vi.fn(async () => []), listMemberCertificates: vi.fn(), createInvitation: vi.fn() }))
+vi.mock('../../services/members', () => ({ listJoinRequests: vi.fn(), listMyRequests: vi.fn(async () => []), manageMember: vi.fn(), requestJoin: vi.fn(), listMembers: vi.fn(), listInvitations: vi.fn(async () => []), listMemberCertificates: vi.fn(), createInvitation: vi.fn() }))
 vi.mock('../../services/public', () => ({ listInstitutions: vi.fn() }))
 vi.mock('../../services/institutions', () => ({ listMyInstitutions: vi.fn(async () => []) }))
@@ -91,19 +92,46 @@ describe('สถาบันของฉัน: ขอเข้าร่วม
   beforeEach(() => vi.clearAllMocks())
 
-  it('shows the right button per institution and sends a request', async () => {
-    vi.mocked(listInstitutions).mockResolvedValue([
-      { id: 'a', name: 'มหาวิทยาลัยตัวอย่าง', address: 'กรุงเทพ', contact_email: null, website: null, logo_url: null, approved_at: null },
-      { id: 'b', name: 'วิทยาลัยเทคนิค', address: '', contact_email: null, website: null, logo_url: null, approved_at: null },
-      { id: 'c', name: 'โรงเรียนสาธิต', address: '', contact_email: null, website: null, logo_url: null, approved_at: null },
-    ])
-    vi.mocked(myMembershipStatus).mockResolvedValue({ b: 'pending', c: 'active' })
+  const inst = (id: string, name: string) => ({ id, name, address: '', contact_email: null, website: null, logo_url: null, approved_at: null })
+
+  it('one card for mine and what waits; the search leaves both out and sends a request', async () => {
+    vi.mocked(listMyInstitutions).mockResolvedValue([{ id: 'c', name: 'โรงเรียนสาธิต', status: 'approved', member_role: 'member' }])
+    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'b', name: 'วิทยาลัยเทคนิค' }])
+    vi.mocked(listInstitutions).mockResolvedValue([inst('a', 'มหาวิทยาลัยตัวอย่าง'), inst('b', 'วิทยาลัยเทคนิค'), inst('c', 'โรงเรียนสาธิต')])
     vi.mocked(requestJoin).mockResolvedValue({ ok: true, data: { institution_id: 'a', status: 'pending' } })
     const user = userEvent.setup()
     renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
-    const a = (await screen.findByText('มหาวิทยาลัยตัวอย่าง')).closest('li')!
-    expect(await within(screen.getByText('วิทยาลัยเทคนิค').closest('li')!).findByText('รอสถาบันยืนยัน')).toBeInTheDocument()
-    expect(within(screen.getByText('โรงเรียนสาธิต').closest('li')!).getByText('เป็นสมาชิกแล้ว')).toBeInTheDocument()
-    await user.click(within(a).getByRole('button', { name: 'ส่งคำขอเข้าร่วม' }))
+    const found = within(await screen.findByRole('list', { name: 'ผลการค้นหาสถาบัน' }))
+    expect(found.getAllByRole('listitem')).toHaveLength(1)
+    const mine = within(screen.getByRole('list', { name: 'สถาบันของฉัน' }))
+    expect(mine.getByRole('link', { name: 'เปิดสถาบัน' })).toHaveAttribute('href', '/institution/c/dashboard')
+    expect(mine.getByText('รอสถาบันยืนยัน')).toBeInTheDocument()
+
+    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'b', name: 'วิทยาลัยเทคนิค' }, { institution_id: 'a', name: 'มหาวิทยาลัยตัวอย่าง' }])
+    await user.click(found.getByRole('button', { name: 'ส่งคำขอเข้าร่วม มหาวิทยาลัยตัวอย่าง' }))
     expect(requestJoin).toHaveBeenCalledWith('a', 'request')
+    expect(await mine.findByText('มหาวิทยาลัยตัวอย่าง')).toBeInTheDocument()
+    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
+  })
+
+  it('a request to an institution whose name cannot be read can still be cancelled', async () => {
+    vi.mocked(listMyInstitutions).mockResolvedValue([])
+    vi.mocked(listMyRequests).mockResolvedValue([{ institution_id: 'x', name: null }])
+    vi.mocked(listInstitutions).mockResolvedValue([])
+    vi.mocked(requestJoin).mockResolvedValue({ ok: true, data: { institution_id: 'x', status: 'pending' } })
+    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
+    expect(await screen.findByText('สถาบันที่ไม่เปิดให้เข้าร่วมแล้ว')).toBeInTheDocument()
+    await userEvent.setup().click(screen.getByRole('button', { name: 'ยกเลิกคำขอ' }))
+    expect(requestJoin).toHaveBeenCalledWith('x', 'cancel')
+  })
+
+  it('does not offer to join while it is not known where the person already is', async () => {
+    vi.mocked(listMyInstitutions).mockResolvedValue([])
+    vi.mocked(listMyRequests).mockRejectedValueOnce(new Error('down')).mockResolvedValue([])
+    vi.mocked(listInstitutions).mockResolvedValue([inst('a', 'มหาวิทยาลัยตัวอย่าง')])
+    renderAt('/me/institutions', '/me/institutions', <MyInstitutionsPage />)
+    const again = await screen.findByRole('button', { name: 'ลองอีกครั้ง' })
+    expect(screen.queryByRole('button', { name: /ส่งคำขอเข้าร่วม/ })).toBeNull()
+    await userEvent.setup().click(again)
+    expect(await screen.findByRole('button', { name: /ส่งคำขอเข้าร่วม/ })).toBeInTheDocument()
   })
 })
````

`apps/web/src/features/me/SettingsPage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/SettingsPage.test.tsx
+++ b/apps/web/src/features/me/SettingsPage.test.tsx
@@ -156,4 +156,6 @@ describe('SettingsPage', () => {
     await userEvent.click(screen.getByRole('button', { name: 'ลบบัญชี' }))
     const dlg = screen.getByRole('dialog', { name: 'ต้องการลบบัญชีหรือไม่' })
+    expect(dlg).toHaveTextContent('การลบบัญชีย้อนกลับเองไม่ได้')
+    expect(dlg).toHaveTextContent('เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วยังตรวจสอบได้ตามปกติ')
     const confirm = within(dlg).getByRole('button', { name: 'ลบบัญชี' })
     expect(confirm).toBeDisabled()
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/institution/join.test.tsx src/features/me/SettingsPage.test.tsx
```

Expected: 4 of 24 tests fail: 3 for the institutions page and 1 for the text of the delete dialog.

- [ ] **Step 3: Write the code**

`apps/web/src/services/members.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/members.ts
+++ b/apps/web/src/services/members.ts
@@ -92,10 +92,11 @@ export async function listJoinRequests(instId: string): Promise<JoinRequest[]> {
 }
 
-/** The signed-in user's own membership rows, keyed by institution: what the join button should say. */
-export async function myMembershipStatus(userId: string): Promise<Record<string, MemberStatus>> {
-  if (DEMO) return {}
-  const { data, error } = await supabase.from('institution_members').select('institution_id, status').eq('user_id', userId)
+/** The signed-in user's own requests that wait for an institution. No name: the institution was suspended since, so RLS hides it. */
+export type MyRequest = { institution_id: string; name: string | null }
+export async function listMyRequests(userId: string): Promise<MyRequest[]> {
+  if (DEMO) return []
+  const { data, error } = await supabase.from('institution_members').select('institution_id, institutions(name)').eq('user_id', userId).eq('status', 'pending')
   if (error) throw error
-  return Object.fromEntries(data.map((m) => [m.institution_id, m.status]))
+  return data.map((m) => ({ institution_id: m.institution_id, name: m.institutions?.name ?? null }))
 }
 
````

`apps/web/src/features/institution/MyInstitutionsPage.tsx` (replace the whole file):

````tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ProfileCover } from '../../components/ProfileCover'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { INST_STATUS_LABEL, MEMBER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listMyInstitutions } from '../../services/institutions'
import { listMyRequests, requestJoin } from '../../services/members'
import { listInstitutions } from '../../services/public'
import { useAuth } from '../auth/useAuth'

const card = 'divide-y divide-rule rounded-lg bg-paper shadow-card'
const row = 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 md:px-6'
const GONE = 'สถาบันที่ไม่เปิดให้เข้าร่วมแล้ว'

/**
 * /me/institutions: the institutions I belong to or asked to join, and (D-051) a search over the other approved ones.
 * Until the institution confirms, the account stays a general user.
 */
export function MyInstitutionsPage() {
  const { session, profile } = useAuth()
  const qc = useQueryClient()
  const userId = session?.user.id ?? ''
  const mine = useQuery({ queryKey: ['my-institutions', userId], queryFn: () => listMyInstitutions(userId), enabled: Boolean(userId) })
  const asked = useQuery({ queryKey: ['my-requests', userId], queryFn: () => listMyRequests(userId), enabled: Boolean(userId) })
  const [q, setQ] = useState('')
  const found = useQuery({ queryKey: ['join-search', q.trim()], queryFn: () => listInstitutions(q) })
  const [busy, setBusy] = useState<string | null>(null)
  const ownsActive = mine.data?.some((i) => i.member_role === 'owner' && i.status !== 'suspended') ?? false
  const staff = profile?.role === 'platform_admin' || profile?.role === 'super_admin'
  // Until both lists are here, a search result could offer to join an institution the person is already in.
  const known = mine.isSuccess && asked.isSuccess
  const taken = new Set([...(mine.data ?? []).map((i) => i.id), ...(asked.data ?? []).map((r) => r.institution_id)])
  const others = found.data?.filter((i) => !taken.has(i.id))

  const send = async (button: Element, instId: string, name: string, action: 'request' | 'cancel') => {
    setBusy(instId)
    const r = notifyResult(await requestJoin(instId, action), action === 'request' ? `ส่งคำขอเข้าร่วม ${name} แล้ว รอสถาบันยืนยัน` : `ยกเลิกคำขอเข้าร่วม ${name} แล้ว`)
    if (r.ok) {
      await qc.invalidateQueries({ queryKey: ['my-requests', userId] })
      focusHeading(button) // its row moved to the other list
    }
    setBusy(null)
  }
  const retry = async (button: Element) => {
    const [a, b] = await Promise.all([mine.isError ? mine.refetch() : mine, asked.isError ? asked.refetch() : asked])
    if (a.isSuccess && b.isSuccess) focusHeading(button)
  }

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title="สถาบันของฉัน" />
      <div className="flex flex-col gap-4">
        {(mine.isPending || asked.isPending) && <SkeletonRows />}
        {(mine.isError || asked.isError) && (
          <div className="flex flex-col gap-3">
            <FormError code="network_error" />
            <Button variant="secondary" className="self-start" onClick={(e) => void retry(e.currentTarget)}>ลองอีกครั้ง</Button>
          </div>
        )}
        {known && taken.size === 0 && <p>{staff ? 'คุณยังไม่ได้อยู่ในสถาบันใด' : 'คุณยังไม่ได้อยู่ในสถาบันใด ค้นหาสถาบันด้านล่างแล้วส่งคำขอเข้าร่วม'}</p>}
        {taken.size > 0 && (
          <ul aria-label="สถาบันของฉัน" className={card}>
            {mine.data?.map((i) => (
              <li key={i.id} className={row}>
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{i.name}</p>
                  <p className="text-ink-soft">{MEMBER_ROLE_LABEL[i.member_role]} · {INST_STATUS_LABEL[i.status]}</p>
                </div>
                <Link to={`/institution/${i.id}/dashboard`} className="inline-flex min-h-11 shrink-0 items-center self-start font-medium underline sm:self-auto">เปิดสถาบัน</Link>
              </li>
            ))}
            {asked.data?.map((r) => (
              <li key={r.institution_id} className={row}>
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{r.name ?? GONE}</p>
                  <p className="text-ink-soft">รอสถาบันยืนยัน</p>
                </div>
                <Button variant="secondary" className="shrink-0 self-start sm:self-auto" loading={busy === r.institution_id}
                  onClick={(e) => void send(e.currentTarget, r.institution_id, r.name ?? GONE, 'cancel')}>ยกเลิกคำขอ</Button>
              </li>
            ))}
          </ul>
        )}
        {!ownsActive && mine.isSuccess && (
          <Link to="/institution/register" className="inline-flex min-h-11 w-fit items-center font-medium underline">ลงทะเบียนสถาบัน</Link>
        )}
      </div>

      {!staff && known && (
        <section aria-labelledby="join" className="flex flex-col gap-4">
          <div>
            <h2 id="join" className="text-[1.625rem]">ขอเข้าร่วมสถาบัน</h2>
            <p className="text-ink-soft">เป็นสมาชิกเมื่อสถาบันยืนยันคำขอ</p>
          </div>
          <div className="max-w-xl"><TextField label="ค้นหาสถาบัน" type="search" placeholder="ชื่อสถาบัน" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {found.isPending && <SkeletonRows />}
          {found.isError && <FormError code="network_error" />}
          {others?.length === 0 && <EmptyState title={q.trim() ? `ไม่พบสถาบันอื่นที่ตรงกับ “${q.trim()}”` : 'ยังไม่มีสถาบันอื่นที่เข้าร่วมระบบ'} />}
          {others && others.length > 0 && (
            <ul aria-label="ผลการค้นหาสถาบัน" className={card}>
              {others.map((i) => (
                <li key={i.id} className={row}>
                  <div className="flex min-w-0 items-center gap-4">
                    <span className="size-14 shrink-0 overflow-hidden rounded-md border border-rule"><ProfileCover small name={i.name} image={i.logo_url} fit="contain" /></span>
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">{i.name}</p>
                      {i.address && <p className="line-clamp-2 text-ink-soft">{i.address}</p>}
                    </div>
                  </div>
                  <Button variant="secondary" className="shrink-0 self-start sm:self-auto" loading={busy === i.id} aria-label={`ส่งคำขอเข้าร่วม ${i.name}`}
                    onClick={(e) => void send(e.currentTarget, i.id, i.name, 'request')}>ส่งคำขอเข้าร่วม</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}
````

`apps/web/src/features/me/SettingsPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/SettingsPage.tsx
+++ b/apps/web/src/features/me/SettingsPage.tsx
@@ -6,5 +6,4 @@ import { Dialog } from '../../components/ui/Dialog'
 import { FormError } from '../../components/ui/FormError'
 import { PageHeader } from '../../components/ui/PageHeader'
-import { SectionLabel } from '../../components/ui/SectionLabel'
 import { TextField } from '../../components/ui/TextField'
 import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL } from '../../lib/labels'
@@ -16,6 +15,4 @@ import { useAuth } from '../auth/useAuth'
 import { useReauth } from '../auth/useReauth'
 
-const card = 'flex flex-col gap-4 rounded-lg bg-paper p-5 shadow-card md:p-6'
-
 /** Accessible on/off switch: a real button with role="switch", visible focus from the global outline rule. */
 function Switch({ checked, disabled, busy, label, describedBy, onToggle }: {
@@ -33,10 +30,10 @@ function Switch({ checked, disabled, busy, label, describedBy, onToggle }: {
 function Row({ title, children, control }: { title: string; children: ReactNode; control: ReactNode }) {
   return (
-    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
-      <div className="flex min-w-0 flex-col gap-2">
-        <SectionLabel as="h2" className="text-xl">{title}</SectionLabel>
+    <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 md:px-6">
+      <div className="flex min-w-0 max-w-[60ch] flex-col gap-1">
+        <h2 className="text-xl">{title}</h2>
         {children}
       </div>
-      <div className="shrink-0">{control}</div>
+      <div className="flex shrink-0 items-center gap-3">{control}</div>
     </div>
   )
@@ -62,5 +59,5 @@ export function SettingsPage() {
   const navigate = useNavigate()
   const { ensure, dialog: reauthDialog } = useReauth()
-  const ids = { tfa: useId(), tfaWhy: useId(), mail: useId() }
+  const ids = { tfa: useId(), mail: useId() }
   const [busy, setBusy] = useState<'tfa' | 'mail' | 'export' | 'out' | 'delete' | null>(null)
   const [outOpen, setOutOpen] = useState(false)
@@ -146,58 +143,35 @@ export function SettingsPage() {
   return (
     <section className="flex flex-col gap-6">
-      <PageHeader title="ตั้งค่า" lead="ความปลอดภัยของบัญชี การแจ้งเตือนทางอีเมล และข้อมูลของคุณ" />
-
-      <div className={card}>
-        <Row title="การยืนยัน 2 ขั้นตอน" control={
-          <Switch checked={tfaOn} disabled={forced} busy={busy === 'tfa'} label="การยืนยัน 2 ขั้นตอน"
-            describedBy={`${ids.tfa}${forced ? ` ${ids.tfaWhy}` : ''}`} onToggle={() => void toggleTwoFactor()} />
-        }>
-          <p id={ids.tfa} className="max-w-[60ch] text-ink-soft">
-            เมื่อเปิดไว้ ทุกครั้งที่เข้าสู่ระบบ ระบบจะส่งรหัสยืนยัน 6 หลักไปที่อีเมลของคุณเพิ่มจากรหัสผ่าน
-            การเปิดหรือปิดต้องยืนยันตัวตนอีกครั้ง
-          </p>
-          <p className="font-medium">{tfaOn ? 'เปิดอยู่' : 'ปิดอยู่'}</p>
-          {forced && <p id={ids.tfaWhy} className="max-w-[60ch] rounded-md border border-field bg-paper p-3">{forcedReason(profile, memberships)}</p>}
+      <PageHeader title="ตั้งค่า" lead="ความปลอดภัย การแจ้งเตือน และข้อมูลของคุณ" />
+
+      <div className="divide-y divide-rule rounded-lg bg-paper shadow-card">
+        <Row title="การยืนยัน 2 ขั้นตอน" control={<>
+          <span aria-hidden="true">{tfaOn ? 'เปิดอยู่' : 'ปิดอยู่'}</span>
+          <Switch checked={tfaOn} disabled={forced} busy={busy === 'tfa'} label="การยืนยัน 2 ขั้นตอน" describedBy={ids.tfa} onToggle={() => void toggleTwoFactor()} />
+        </>}>
+          <div id={ids.tfa}>
+            <p className="text-ink-soft">ส่งรหัส 6 หลักไปที่อีเมลทุกครั้งที่เข้าสู่ระบบ</p>
+            {forced && <p>{forcedReason(profile, memberships)}</p>}
+          </div>
         </Row>
-      </div>
-
-      <div className={card}>
-        <Row title="การแจ้งเตือนทางอีเมล" control={
+        <Row title="การแจ้งเตือนทางอีเมล" control={<>
+          <span aria-hidden="true">{profile.notify_email ? 'เปิดอยู่' : 'ปิดอยู่'}</span>
           <Switch checked={profile.notify_email} busy={busy === 'mail'} label="รับอีเมลแจ้งเตือน" describedBy={ids.mail} onToggle={() => void toggleMail()} />
-        }>
-          <div id={ids.mail} className="flex max-w-[60ch] flex-col gap-2 text-ink-soft">
-            <p>รับอีเมลเมื่อมีเรื่องเกี่ยวกับบัญชีของคุณ เช่น ได้รับเกียรติบัตรใหม่ เกียรติบัตรถูกเพิกถอน หรือผลการพิจารณาสถาบัน ถ้าปิดไว้ยังเห็นการแจ้งเตือนได้ในระบบ</p>
-            <p>อีเมลด้านความปลอดภัย เช่น การเข้าสู่ระบบจากอุปกรณ์ใหม่ ระบบส่งเสมอแม้ปิดตัวเลือกนี้</p>
-          </div>
-          <p className="font-medium">{profile.notify_email ? 'เปิดอยู่' : 'ปิดอยู่'}</p>
+        </>}>
+          <p id={ids.mail} className="text-ink-soft">เกียรติบัตรใหม่ การเพิกถอน และผลการพิจารณาสถาบัน อีเมลด้านความปลอดภัยส่งเสมอแม้ปิดไว้</p>
         </Row>
-      </div>
-
-      <div className={card}>
         <Row title="ออกจากระบบทุกอุปกรณ์" control={<Button variant="secondary" loading={busy === 'out'} onClick={() => setOutOpen(true)}>ออกจากระบบทุกอุปกรณ์</Button>}>
-          <p className="max-w-[60ch] text-ink-soft">ใช้เมื่อลืมออกจากระบบบนเครื่องอื่น หรือสงสัยว่ามีคนอื่นใช้บัญชีของคุณ ทุกเครื่องรวมถึงเครื่องนี้ต้องเข้าสู่ระบบใหม่</p>
+          <p className="text-ink-soft">ใช้เมื่อลืมออกจากระบบบนเครื่องอื่น หรือสงสัยว่ามีคนอื่นใช้บัญชีของคุณ</p>
         </Row>
-      </div>
-
-      <div className={card}>
         <Row title="ส่งออกข้อมูลของฉัน" control={<Button variant="secondary" loading={busy === 'export'} onClick={() => void exportData()}>ดาวน์โหลดข้อมูลของฉัน</Button>}>
-          <p className="max-w-[60ch] text-ink-soft">
-            ไฟล์ JSON ที่มีข้อมูลส่วนตัว รายการผลงาน เกียรติบัตรที่ได้รับ สถาบันที่สังกัด และการแจ้งเตือนของคุณ
-            ไม่รวมตัวไฟล์ผลงานและเกียรติบัตร
-          </p>
+          <p className="text-ink-soft">ไฟล์ JSON ของข้อมูลในบัญชี ไม่รวมตัวไฟล์ผลงานและเกียรติบัตร</p>
         </Row>
-      </div>
-
-      <div className={card}>
         <Row title="ลบบัญชี" control={<Button variant="secondary" loading={busy === 'delete'} onClick={() => setDelOpen(true)}>ลบบัญชี</Button>}>
-          <div className="flex max-w-[60ch] flex-col gap-2 text-ink-soft">
-            <p>ระบบจะปิดบัญชีนี้ทันที และคุณจะเข้าสู่ระบบด้วยบัญชีนี้ไม่ได้อีก การลบบัญชีย้อนกลับเองไม่ได้</p>
-            <p>เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วยังตรวจสอบได้ตามปกติ ถ้าต้องการเก็บข้อมูลไว้ ให้ดาวน์โหลดข้อมูลของฉันก่อน</p>
-          </div>
+          <p className="text-ink-soft">ปิดบัญชีทันทีและย้อนกลับเองไม่ได้</p>
         </Row>
       </div>
 
       <Dialog open={outOpen} title="ต้องการออกจากระบบทุกอุปกรณ์หรือไม่" onClose={() => setOutOpen(false)}>
-        <p>ทุกเครื่องที่เข้าสู่ระบบด้วยบัญชีนี้ รวมถึงเครื่องนี้ จะออกจากระบบทันที</p>
+        <p>ทุกเครื่องที่เข้าสู่ระบบด้วยบัญชีนี้ รวมถึงเครื่องนี้ จะออกจากระบบทันที และต้องเข้าสู่ระบบใหม่</p>
         <div className="flex flex-wrap gap-3">
           <Button onClick={() => void signOutAll()}>ออกจากระบบทุกอุปกรณ์</Button>
@@ -207,5 +181,6 @@ export function SettingsPage() {
 
       <Dialog open={delOpen} title="ต้องการลบบัญชีหรือไม่" onClose={closeDelete}>
-        <p>บัญชี <strong className="break-all">{email}</strong> จะถูกปิดและเข้าสู่ระบบไม่ได้อีก</p>
+        <p>บัญชี <strong className="break-all">{email}</strong> จะถูกปิดทันทีและเข้าสู่ระบบไม่ได้อีก การลบบัญชีย้อนกลับเองไม่ได้</p>
+        <p>เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วยังตรวจสอบได้ตามปกติ ถ้าต้องการเก็บข้อมูลไว้ ให้ดาวน์โหลดข้อมูลของฉันก่อน</p>
         <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void deleteAccount() }}>
           <TextField label="พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน" type="email" autoComplete="off" spellCheck={false}
````

`apps/web/src/features/me/JoinPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/JoinPage.tsx
+++ b/apps/web/src/features/me/JoinPage.tsx
@@ -3,8 +3,8 @@ import { Link, Navigate, useParams } from 'react-router-dom'
 import { FullPageLoading } from '../../components/FullPageLoading'
 import { FormError } from '../../components/ui/FormError'
-import { SectionLabel } from '../../components/ui/SectionLabel'
 import { MEMBER_ROLE_LABEL } from '../../lib/labels'
 import { acceptInvitation } from '../../services/members'
 import { useAuth } from '../auth/useAuth'
+import { H1 } from '../public/PublicChrome'
 import { PublicShell } from '../public/PublicShell'
 
@@ -26,5 +26,5 @@ export function JoinPage() {
   return (
     <PublicShell>
-      <SectionLabel as="h1" className="text-[2.25rem] md:text-[2.75rem]">เข้าร่วมสถาบัน</SectionLabel>
+      <h1 className={H1}>เข้าร่วมสถาบัน</h1>
       {q.isPending && <p role="status" className="text-lg">กำลังตรวจสอบรหัสเชิญ…</p>}
       {q.isError && <FormError code="network_error" />}
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/institution/join.test.tsx src/features/me/SettingsPage.test.tsx
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/institution/join.test.tsx apps/web/src/features/me/SettingsPage.test.tsx apps/web/src/services/members.ts apps/web/src/features/institution/MyInstitutionsPage.tsx apps/web/src/features/me/SettingsPage.tsx apps/web/src/features/me/JoinPage.tsx
git commit -m "feat(web): one card for my institutions and one for settings" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 6: Whole-set checks and documents

**Files:**
- Modify: `DESIGN_SYSTEM.md`, `PROJECT_PLAN.md`, `DECISIONS.md`, `docs/user-guide.md`, `docs/api.md`, `docs/demo-script.md`, `PROGRESS.md`

**Interfaces:**
- Consumes: Tasks 1–5 finished and committed.

- [ ] **Step 1: Run everything**

```bash
for i in 1 2 3; do pnpm -C apps/web exec vitest run --maxWorkers=3 --shard=$i/3 > /tmp/v$i 2>&1 & done
pnpm -C apps/web typecheck
pnpm -C apps/web lint
wait
grep -hE "Tests  |FAIL" /tmp/v1 /tmp/v2 /tmp/v3
```

```bash
pnpm -C apps/web build
PW_CHANNEL=chrome pnpm -C apps/web exec playwright test --fully-parallel --workers=4
git diff --stat 20f2893 -- apps/api supabase contracts
```

Expected: 677 web tests pass over the three shards, no type or lint errors, the build works, 13 browser tests pass and 2 are skipped, and the last command prints nothing. Stop a running `web-demo` server before the browser tests; Vite allows one server per project.

- [ ] **Step 2: Look at every page**

Start `web-demo` (`.claude/launch.json`, port 5176). At 375px and 1280px, in both themes:

- As a learner: `/me/documents`, one certificate and one upload open, `?add=1`, selecting two documents and sharing them, `/me/profile`, `/me/institutions`, `/me/settings`, `/notifications`.
- As staff: `/admin/documents`, `/admin/upload`, `/admin/profile`, `/admin/settings`.

Demo data has no real files. Give the pictures a file with Playwright, before the page opens:

```js
const FIX = 'apps/web/e2e/fixtures/verify/'
await context.addInitScript(() => sessionStorage.setItem('certchain-demo-role', 'learner')) // or 'platform_admin'
await context.route('**/src/services/portfolio.ts*', async (r) => {
  const res = await r.fetch()
  const body = (await res.text())
    .replace(/return demo\.signedUrl\(\)/, 'return { ok: true, data: "/fake/" + path }')
    .replace(/return demo\.listReceived\(\)/, 'return (await demo.listReceived()).map((c, i) => ({ ...c, ipfs_cid: "cid" + i, mime_type: "application/pdf" }))')
  await r.fulfill({ response: res, body })
})
await context.route('**/fake/**', (r) => r.fulfill(r.request().url().includes('jpg')
  ? { path: FIX + 'signed.jpg', contentType: 'image/jpeg' } : { path: FIX + 'original.pdf', contentType: 'application/pdf' }))
await context.route('https://gateway.pinata.cloud/**', (r) => r.fulfill({ path: FIX + 'original.pdf', contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' } }))
```

For each page: `document.documentElement.scrollWidth` is not larger than `innerWidth`, the console has no errors, and nothing is cut off. Without these routes, each card shows the drawing instead and everything else still works.

- [ ] **Step 3: Keyboard and reduced motion**

With Tab, Enter, Space and Escape only, and `reducedMotion: 'reduce'`:

- Open a card and press Escape: the focus is back on that card. Open one, press the browser's Back: the panel closes.
- Delete an upload: the focus is on the page heading. Upload two files: the panel closes, the focus is on the page heading, and both files are in the folder.
- While files are being sent, neither Escape nor the close button closes the panel.
- Press "เลือกหลายรายการ", tick a card, press Escape: the focus is back on the button.
- Tab through `/me/profile`: the field in focus is never behind the save bar.
- Open `/me/profile#privacy`: the focus is on "ใครเห็นแฟ้มได้".

Fix what fails with a test that shows it, one commit per problem.

- [ ] **Step 4: Update the documents**

`DESIGN_SYSTEM.md` (edit; diff against the current file):

````diff
--- a/DESIGN_SYSTEM.md
+++ b/DESIGN_SYSTEM.md
@@ -150,5 +150,5 @@
 **สร้างแล้ว (R1, D-061):** `DataTable` (`components/ui/DataTable.tsx` — caption สำหรับ screen reader, เลื่อนข้างในการ์ดบนมือถือ, `compact` สำหรับโซนสถาบัน/เจ้าหน้าที่; เรียงด้วย `sort` ต่อคอลัมน์ และเลือกหลายแถวด้วย `select` (D-084) — `sort` ใช้เฉพาะตารางที่โหลดข้อมูลครบทุกแถว; แบ่งหน้าด้วย `pageSize` (D-085) ซึ่งหน้าต้องโหลดข้อมูลครบทุกแถว), `EmptyState` (หัวข้อ + คำแนะนำ + ปุ่มเดียว), `HashText` + `shortHash` (ย่อ + คัดลอก + tooltip ค่าเต็ม), `SkeletonRows` / `SkeletonPage` (`components/ui/Skeleton.tsx`) — ห้ามเขียน `<table>` หรือข้อความ "กำลังโหลด…" เองในหน้าใหม่
 
-**เพิ่มใน R3–R5 (D-061):** `StickyActions` (`components/ui/StickyActions.tsx` — ปุ่มหลักของหน้าติดล่างจอบนมือถือ เว้นที่ให้ปุ่ม "ย้อนกลับ"; จอ md ขึ้นไปอยู่ตามปกติ) และ `useUrlState` (`lib/useUrlState.ts` — เก็บตัวกรอง/แท็บไว้ใน URL ค่าที่ไม่รู้จักกลับเป็นค่าเริ่มต้น) — หน้าใหม่ที่มีตัวกรองต้องใช้ตัวนี้ ห้ามเก็บตัวกรองใน `useState` อย่างเดียว
+**เพิ่มใน R3–R5 (D-061):** `StickyActions` (`components/ui/StickyActions.tsx` — ปุ่มหลักของหน้าติดล่างจอบนมือถือ เว้นที่ให้ปุ่ม "ย้อนกลับ"; จอ md ขึ้นไปอยู่ตามปกติ หรือติดล่างทุกจอด้วย `always` (D-085 ชุดที่ 3)) และ `useUrlState` (`lib/useUrlState.ts` — เก็บตัวกรอง/แท็บไว้ใน URL ค่าที่ไม่รู้จักกลับเป็นค่าเริ่มต้น) — หน้าใหม่ที่มีตัวกรองต้องใช้ตัวนี้ ห้ามเก็บตัวกรองใน `useState` อย่างเดียว
 
 **เพิ่มใน Shoppe layout (D-064):** `PillTabs` (แท็บแคปซูล WAI-ARIA, ผู้เรียกเก็บค่าใน URL); `Carousel`, `AvatarRail` และ class `.auth-card` ถูกถอดออกใน D-085 ชุดที่ 2
@@ -156,5 +156,5 @@
 **เพิ่มใน D-084:** `NotificationBell` (`features/notifications/`), `CertTimeline` (`components/CertTimeline.tsx` — ใช้ในหน้าของเจ้าของและสถาบันเท่านั้น) และ `usePopup` (`lib/usePopup.ts` — แผงใต้ปุ่มบนแถบหัว ปิดด้วยคลิกข้างนอก, Esc, เปลี่ยนหน้า) — แผงใหม่บนแถบหัวต้องใช้ตัวนี้
 
-**เพิ่มใน D-068:** `ProfileHero` (`components/ProfileHero.tsx` — หัวโปรไฟล์ที่ `/me/profile` และ `/p/:slug` ใช้ร่วมกัน: แถบปก รูปวงกลม ชื่อ แคปซูล ปุ่ม แถวตัวเลข `STAT_ICON` ใช้ไอคอนจาก `NavIcon`) และ `PillTabs side` (แท็บแคปซูลเป็นคอลัมน์ซ้ายตั้งแต่ `lg`, ↑/↓ ใช้ได้) — แผงแท็บใช้ `hidden` ไม่ถอดออกจาก DOM เพื่อให้ค่าที่พิมพ์ในฟอร์มอยู่ครบ; `BrandMark` เป็น SVG ใช้ token (`favicon.svg` เป็นภาพเดียวกันแบบ hex)
+**เพิ่มใน D-068:** `ProfileHero` (`components/ProfileHero.tsx` — หัวโปรไฟล์ของ `/p/:slug`, ข้อมูลสถาบัน และหน้ารายละเอียดของเจ้าหน้าที่; `/me/profile` เลิกใช้ใน D-085 ชุดที่ 3: แถบปก รูปวงกลม ชื่อ แคปซูล ปุ่ม แถวตัวเลข `STAT_ICON` ใช้ไอคอนจาก `NavIcon`) และ `PillTabs side` (แท็บแคปซูลเป็นคอลัมน์ซ้ายตั้งแต่ `lg`, ↑/↓ ใช้ได้) — แผงแท็บใช้ `hidden` ไม่ถอดออกจาก DOM เพื่อให้ค่าที่พิมพ์ในฟอร์มอยู่ครบ; `BrandMark` เป็น SVG ใช้ token (`favicon.svg` เป็นภาพเดียวกันแบบ hex)
 
 **เพิ่มใน D-085 (ชุดที่ 1):**
@@ -177,4 +177,13 @@
 - `coverOf` (`lib/cover.ts`): สีปกคงที่จากชื่อกิจกรรมหรือ slug
 
+**เพิ่มใน D-085 (ชุดที่ 3):**
+- หน้าแฟ้ม (`features/me/DocumentsPage.tsx`): การ์ดภาพจริง ช่อง "เพิ่มไฟล์" อยู่ช่องแรก เอกสารที่เปิดอยู่อยู่ใน URL (`?doc=`) ปุ่มย้อนกลับปิดแผง ไม่มีมุมมองตาราง
+- `Picture` และ `DocPicture` (`features/me/Picture.tsx`): ภาพจริงของไฟล์ โหลดเมื่อใกล้เข้าจอ ระหว่างรอหรือโหลดไม่ได้ใช้รูปวาดบนสีจาก `coverOf`
+- `firstPage` (`lib/firstPage.ts`): วาดหน้าแรกของ PDF ทีละไฟล์ ใช้ร่วมกันระหว่างแฟ้มและลิงก์แชร์
+- `focusHeading` (`lib/focus.ts`): พาโฟกัสไปที่หัวข้อ เมื่อปุ่มที่กดหายไปจากหน้า
+- `Toaster` เป็น popover จึงอยู่เหนือกล่องและแผงที่เปิดอยู่
+- `Dialog side locked`: ปุ่มปิดด้านบนกดไม่ได้ด้วย ใช้ระหว่างอัปโหลด; `LeaveGuard uploading` ถามก่อนออกจากหน้า
+- ฟอร์มที่มี `StickyActions` เว้นที่ด้านล่างให้ช่องที่ได้โฟกัสไม่อยู่หลังแถบปุ่ม
+
 ---
 
````

`PROJECT_PLAN.md` (edit; diff against the current file):

````diff
--- a/PROJECT_PLAN.md
+++ b/PROJECT_PLAN.md
@@ -872,8 +872,9 @@ soft delete: `profiles.deleted_at`, ปิด login (ban ผ่าน `auth.admi
 ### บุคคล — learner / educator (`/me/*`, layout มี sidebar ซ้าย)
 - `dashboard` — สรุปจำนวนเอกสารแยกสถานะ; educator เห็นการ์ด "สถาบันที่ฉันสังกัด" และปุ่มลัดไปออกใบ (ถ้าเป็น issuer)
-- `profile` — ฟอร์มข้อมูลส่วนตัว + รูป + ทักษะ (tag input) + ประวัติย่อ; learner มี education_level/สถานศึกษา, educator มี position; ปุ่มตั้งค่าความเป็นส่วนตัว (modal public/link_only/private); ปุ่มแชร์ → พรีวิวแล้วคัดลอกลิงก์ (toast)
-- `upload` — อัปโหลดหลายไฟล์ (drag&drop) ลง `portfolio_items`, พรีวิว, วันที่อัตโนมัติ
-- `documents` — รายการรวม (portfolio_items + certificates ที่ได้รับ) ไอคอนสถานะ ✅❓❌; แชร์/ดาวน์โหลด (PDF/PNG/JPG); detail แสดง hash, CID, tx, สถานะ, ผู้ออก (สถาบัน + ชื่อครู)
-- `institutions` — สถาบันที่สังกัด + สถานะ (pending/active), ปุ่ม "เข้าร่วมด้วยรหัส" และ "ขอเข้าร่วม"; ปุ่ม "สมัครบัญชีสถาบัน" (ไป `/institution/register`)
+> **D-085 ชุดที่ 3:** เมนูเหลือ แฟ้มสะสมผลงาน, ข้อมูลส่วนตัว, สถาบันของฉัน (และหน้าหลัก, ตั้งค่า) ไม่ตรงกับเมนูในเล่มบทที่ 2 แล้ว
+- `profile` — ฟอร์มหน้าเดียว 4 ส่วน: รูปและชื่อ, ข้อมูลติดต่อ, การศึกษาและทักษะ (learner มี education_level, educator และเจ้าหน้าที่มี position), ใครเห็นแฟ้มได้ (`#privacy`: public/link_only/private และข้อมูลที่ผู้อื่นเห็น); ปุ่มบันทึกเดียว ส่งเฉพาะช่องที่เปลี่ยน
+- `upload` — ไม่ใช่หน้าแล้ว พาไป `documents?add=1`
+- `documents` — แฟ้มเดียวของ portfolio_items + certificates ที่ได้รับ เป็นการ์ดภาพจริง กรองตามสถานะ ค้นหาและเรียงเมื่อเกิน 8 รายการ; ช่อง "เพิ่มไฟล์" (ลากวาง, เลือกไฟล์, ถ่ายรูป) อัปโหลดทีละไฟล์ลง `portfolio_items`; แผงเอกสาร (`?doc=cert-<id>` หรือ `?doc=item-<id>`) มีแชร์ ดาวน์โหลด ลำดับเหตุการณ์ และ hash, CID, tx พับไว้; เลือกแชร์ได้ครั้งละไม่เกิน 20 รายการ; "แชร์แฟ้ม" ให้ลิงก์ `/p/<slug>`
+- `institutions` — การ์ดเดียวรวมสถาบันที่สังกัดกับคำขอที่รอยืนยัน (ยกเลิกคำขอได้) และค้นหาสถาบันเพื่อขอเข้าร่วม; ปุ่ม "เข้าร่วมด้วยรหัส" และ "ขอเข้าร่วม"; ปุ่ม "สมัครบัญชีสถาบัน" (ไป `/institution/register`)
 - `/join/:code` — หน้ารับคำเชิญ (ถ้ายังไม่ login → login ก่อนแล้วกลับมา)
 - `settings` — 2FA, รับอีเมล, logout ทุกอุปกรณ์, ส่งออกข้อมูล, ลบบัญชี (reauth + confirm)
````

`DECISIONS.md` (edit; diff against the current file):

````diff
--- a/DECISIONS.md
+++ b/DECISIONS.md
@@ -164,2 +164,13 @@
 - (a) บัญชีที่รอขั้นยืนยันตัวตนขั้นที่สองเห็นเมนูของผู้เยี่ยมชมในหน้าสาธารณะจนกว่าจะยืนยันเสร็จ ใช้กติกาเดียวกับ `guards.tsx`
 - (b) ตรวจด้วยรหัสหรือคิวอาร์โค้ดได้ ✓ ทั้งที่ตรวจแค่รหัส ใบปลอมที่แปะคิวอาร์โค้ดจริงจึงผ่าน: หน้าผลจึงเพิ่มประโยค "โปรดเทียบข้อมูลนี้กับใบที่คุณถืออยู่" เมื่อไม่ได้ตรวจไฟล์
+
+### D-085: ข้อตัดสินใจของชุดที่ 3 (2026-12-25)
+
+- แฟ้มเดียว: รวมหน้าอัปโหลดกับหน้าตรวจสอบเอกสารเป็น `/me/documents` หน้าเดียว (ผู้ใช้เลือกแบบ A) ที่อยู่เก่า `/me/upload` และ `/admin/upload` พาไปที่แฟ้มพร้อมเปิดแผงเพิ่มไฟล์
+- ตัดมุมมองตารางของแฟ้มที่เพิ่มใน D-084 การเรียงและเลือกหลายรายการอยู่ที่การ์ดแล้ว `DataTable` ยังใช้ในหน้าอื่น
+- ภาพบนการ์ดเป็นไฟล์จริง วาดในเบราว์เซอร์ของเจ้าของ ไม่ส่งไฟล์ไปที่บริการอื่นและไม่เก็บภาพไว้ในเซิร์ฟเวอร์
+- ข้อมูลส่วนตัวเป็นฟอร์มเดียว ส่งเฉพาะช่องที่เปลี่ยน แท็บเก่าที่เปิดค้างไว้จึงไม่ย้อนระดับการเปิดเผยแฟ้มที่เพิ่งเปลี่ยนจากแท็บอื่น
+- บัญชีใหม่เป็น "เฉพาะคนที่มีลิงก์" ตั้งแต่ต้นแต่ยังไม่มี `share_slug` จึงสร้างลิงก์แรกด้วยปุ่มในกล่อง "แชร์แฟ้ม" โดยไม่เปลี่ยนระดับ
+- ข้อผิดพลาดของงานในแผงแสดงในแผง ไม่ใช่หลังแผง
+- ช่องค้นหาสถาบันไม่แสดงจนกว่าจะโหลดทั้งสถาบันที่สังกัดและคำขอที่รออยู่ เพื่อไม่ให้ส่งคำขอซ้ำ
+- `education_level` ที่ยังไม่มีค่าแสดงเป็น "ไม่ระบุ" ไม่เลือกค่าให้เอง
````

`docs/user-guide.md` (edit; diff against the current file):

````diff
--- a/docs/user-guide.md
+++ b/docs/user-guide.md
@@ -101,5 +101,7 @@
 ## 3. นักเรียน/นักศึกษา และครู/อาจารย์: แฟ้มสะสมผลงาน
 
-เมนูอยู่ทางซ้าย บนมือถือเป็นแถบด้านบน มีเมนู แฟ้มสะสมผลงาน · อัปโหลดผลงาน · ข้อมูลส่วนตัว · สถาบันของฉัน
+กดปุ่มเมนูที่มุมซ้ายบน มีเมนู แฟ้มสะสมผลงาน · ข้อมูลส่วนตัว · สถาบันของฉัน
+
+> ภาพหน้าจอในหัวข้อ 3 เป็นหน้าจอเดิม จะถ่ายใหม่หลังปรับหน้าจอครบทุกส่วน
 
 ### 3.1 แฟ้มสะสมผลงาน (`/me/documents`)
@@ -107,14 +109,16 @@
 ![แฟ้มสะสมผลงาน](screenshots/20-learner-documents.jpg)
 
-- **ใบรับรองที่ได้รับ:** ใบที่สถาบันออกให้ พร้อมสถานะ และลิงก์ "ตรวจสอบใบรับรอง"
-- **ผลงาน:** ไฟล์ที่อัปโหลดเอง
-  - ติ๊ก "แสดงในแฟ้มที่แชร์" เพื่อให้คนที่เปิดแฟ้มเห็นผลงานนั้น
-  - กด "เปิดดู" เพื่อเปิดไฟล์
-  - กด "ลบ" เพื่อลบผลงาน
+เกียรติบัตรที่สถาบันออกให้และผลงานที่อัปโหลดเองอยู่รวมกัน กรองตามสถานะได้ เมื่อมีเกิน 8 รายการจะมีช่องค้นหาและการเรียงลำดับ
+
+- **เปิดเอกสาร:** กดที่การ์ดเพื่อดูภาพใหญ่ สถานะ และปุ่ม แชร์ ดาวน์โหลด หรือตรวจสอบเกียรติบัตร
+- **ผลงานที่อัปโหลดเอง:** ติ๊ก "แสดงในแฟ้มที่แชร์" เพื่อให้คนที่เปิดแฟ้มเห็น กด "ลบ" เพื่อลบ (กู้คืนไม่ได้)
+- **เลือกหลายรายการ:** ติ๊กได้ไม่เกิน 20 รายการ แล้วกด "แชร์ที่เลือก" หรือ "ดาวน์โหลด"
+- **แชร์แฟ้ม:** ได้ลิงก์ `/p/...` และคิวอาร์โค้ดของแฟ้มทั้งแฟ้ม กด "ดูแบบที่ผู้อื่นเห็น" เพื่อดูหน้าที่ผู้รับจะเห็น
 
-### 3.2 อัปโหลดผลงาน (`/me/upload`)
+### 3.2 เพิ่มไฟล์
+- ลากไฟล์มาวางที่ช่อง "เพิ่มไฟล์" ในแฟ้ม หรือกดเพื่อเลือกไฟล์ บนมือถือถ่ายรูปได้ ตั้งชื่อที่จะแสดง แล้วกด "อัปโหลด"
 - รับไฟล์ PDF, PNG และ JPG ขนาดไม่เกิน 4 MB ต่อไฟล์ พื้นที่รวม 50 MB ต่อบัญชี
 - ระบบตรวจชนิดไฟล์จากเนื้อไฟล์จริง ไฟล์อันตรายที่เปลี่ยนนามสกุลมาจะถูกปฏิเสธ
-- ผลงานไม่ได้ขึ้นบล็อกเชน มีเฉพาะใบรับรองที่สถาบันออกให้เท่านั้นที่ขึ้นบล็อกเชน
+- ไฟล์ใหม่มีสถานะ "รอตรวจสอบยืนยัน" จนกว่าเจ้าหน้าที่จะตรวจ
 
 ![อัปโหลดผลงาน](screenshots/21-learner-upload.jpg)
@@ -124,12 +128,13 @@
 ![ข้อมูลส่วนตัว](screenshots/22-learner-profile.jpg)
 
-1. แก้ชื่อ ทักษะ สถานศึกษา และที่อยู่
-2. กด **"ตั้งค่าความเป็นส่วนตัว"** แล้วเลือกการมองเห็นแฟ้ม:
+1. แก้ชื่อ ข้อมูลติดต่อ สถานศึกษา และทักษะ
+2. ในส่วน **"ใครเห็นแฟ้มได้"** เลือกการมองเห็นแฟ้ม:
    - **เปิดให้ทุกคน:** แสดงในหน้าแรก และค้นหาเจอ
    - **เฉพาะคนที่มีลิงก์:** ไม่แสดงในรายชื่อ แต่ใครมีลิงก์ก็เปิดได้
    - **เฉพาะฉัน:** ไม่มีใครเปิดได้
-3. กด **"คัดลอกลิงก์"** แล้วส่งลิงก์ `/p/...` ให้คนที่ต้องการดูแฟ้ม เช่น ผู้พิจารณารับเข้าทำงานหรือศึกษาต่อ
+3. ติ๊กข้อมูลที่ผู้อื่นเห็น แล้วกด **"บันทึก"** ปุ่มเดียวบันทึกทุกส่วน (รูปโปรไฟล์บันทึกทันทีที่เลือก)
+4. กด **"แชร์แฟ้ม"** ที่หน้าแฟ้ม แล้วส่งลิงก์ให้คนที่ต้องการดู เช่น ผู้พิจารณารับเข้าทำงานหรือศึกษาต่อ
 
-ในแฟ้มที่แชร์ อีเมล ที่อยู่ และผลงานที่ไม่ได้ติ๊กแสดง จะไม่ถูกเปิดเผย
+ข้อมูลที่ไม่ได้ติ๊ก และผลงานที่ไม่ได้ติ๊กแสดง จะไม่ถูกเปิดเผยในแฟ้มที่แชร์
 
 ### 3.4 สถาบันของฉัน และลงทะเบียนสถาบัน
````

`docs/api.md` (edit; diff against the current file):

````diff
--- a/docs/api.md
+++ b/docs/api.md
@@ -278,4 +278,4 @@ $$);
 - staff (`platform_admin`, `super_admin`): `{ action: 'list' }` → `{ items[{ id, title, mime_type, size_bytes, created_at, owner_id, owner_name, owner_avatar, url (signed 10 นาที) }] }` คิวไฟล์ที่ผู้ใช้อัปโหลดเองและยังไม่ได้ตรวจ (เก่าก่อน, สูงสุด 100)
 - `{ action: 'decide', id, approve, note? }` → `review_status` = `verified|rejected` + `reviewed_by_label` ("เจ้าหน้าที่ระบบ · ชื่อ"); ปฏิเสธต้องมี `note` (`400 reject_reason_required`); ตรวจไฟล์ตัวเองไม่ได้ (`409 review_own_file`); ตัดสินซ้ำ → `409 already_reviewed` (compare-and-set บน `pending`) → audit `file.verify` / `file.reject`
-- เจ้าของเห็นผลในหน้า ตรวจสอบเอกสาร: รอตรวจสอบ (?) / ผ่านการตรวจสอบ (✓ + ผู้ตรวจ) / ไม่ผ่าน (✕ + เหตุผล)
+- เจ้าของเห็นผลในแฟ้มสะสมผลงาน: รอตรวจสอบยืนยัน / ผ่านการยืนยัน (+ ผู้ตรวจ) / ไม่ผ่านการตรวจสอบ (+ ผู้ตรวจและเหตุผล)
 
````

`docs/demo-script.md` (edit; diff against the current file):

````diff
--- a/docs/demo-script.md
+++ b/docs/demo-script.md
@@ -63,5 +63,5 @@
 ### ง. ซ้อมบน prod 1 รอบเต็ม (👤, หลังทำข้อ ข–ค)
 - [ ] ออกใบรับรองใหม่ 1 ใบ **ใบที่ออกหลัง 2026-11-06 เท่านั้นที่มี QR รุ่นใหม่** (ใหญ่ขึ้น มีขอบว่าง อ่านจากรูปถ่ายได้) อย่าใช้ใบเก่าโชว์การตรวจจากรูป
-- [ ] ดาวน์โหลด PDF ต้นฉบับของใบนั้นจากบัญชีเจ้าของ (หน้า "ตรวจสอบเอกสาร") หรือลิงก์แชร์ เก็บเป็น `cert.pdf`
+- [ ] ดาวน์โหลด PDF ต้นฉบับของใบนั้นจากบัญชีเจ้าของ (หน้า "แฟ้มสะสมผลงาน") หรือลิงก์แชร์ เก็บเป็น `cert.pdf`
 - [ ] **ลองตรวจรูปถ่ายของใบนั้นที่ `/verify`** (ถ่ายจากจอหรือพิมพ์แล้วถ่าย) ต้องได้ "ใกล้เคียงต้นฉบับ NN%" พร้อมกรอบจุดที่ต่าง
   - ถ้าได้ "เทียบกับต้นฉบับไม่ได้" แปลว่าเบราว์เซอร์ดึงต้นฉบับจาก IPFS gateway ไม่ได้ แจ้ง Claude เพื่อตั้ง dedicated gateway ของ Pinata (`VITE_IPFS_GATEWAY` + CSP) **ข้อนี้ยังไม่เคยลองบน prod เลย**
````

`PROGRESS.md`: change "อัปเดตล่าสุด" to the day of the work. In the "Redesign Teal Mint (D-085)" item, say that set 3 is built and waits for the user to look at it. List what was checked and what was not, using the real results of Steps 1–3. Set the next job to "ผู้ใช้ดูชุดที่ 3 แล้วยืนยัน จากนั้นออกแบบชุดที่ 4 (เจ้าหน้าที่ระบบ)". Do not write that the user has accepted anything.

- [ ] **Step 5: Commit**

```bash
git add DESIGN_SYSTEM.md PROJECT_PLAN.md DECISIONS.md docs/user-guide.md docs/api.md docs/demo-script.md PROGRESS.md
git commit -m "docs: record redesign set 3, the personal zone" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

- [ ] **Step 6: Show the user and wait**

Send pictures of the folder, an open document, adding files, sharing a selection, the profile and institutions, at both widths. Set 4 starts only after the user accepts set 3. Do not push or merge.
