# Teal Mint Redesign, Set 4 (Staff Zone) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff answer everything that waits in one page, longest waiting first, and find any member, institution, file or log entry in a table.

**Architecture:** `/admin/requests` becomes a list with the open request beside it. Its logic is in `features/admin/requests.ts`, apart from the screen: one hook that reads the three kinds of requests, one function that answers a request, and one that answers several in turn. The other lists are the one `DataTable` with a side panel, and what is open or filtered is in the address. Numbers come from counts, and whole lists are read in rounds of 1,000 rows. The API and the database do not change.

**Tech Stack:** React 19, TypeScript strict, Tailwind v4 (`@theme inline`), React Router 7 (data router), TanStack Query 5, vitest 5 + Testing Library, Playwright 1.57 (demo mode).

**Spec:** `docs/superpowers/specs/2026-12-25-teal-mint-set-4-staff-design.md`

## Global Constraints

- No file in `apps/api`, `supabase/` or `contracts/` changes. Who may see and do what does not change.
- D-080 / D-081: public pages show what they show today. Do not change this without asking the project owner.
- D-021: the identity check by e-mail stays before every action that has it today, and every answer that needs a reason today still needs one.
- Every address under `/admin/*`, and the links in notifications and e-mails, keep working. `?tab=`, `?range=` and `?view=` keep their values.
- A number that is not known is never shown as 0. A list that is not complete never says it is empty.
- Colours only through tokens. No hex and no `dark:` in a component.
- Text contrast ≥ 4.5:1, input borders ≥ 3:1, both themes. Body text ≥ 16px, Thai line-height ≥ 1.65 (headings 1.5). Targets ≥ 44px high. Keyboard focus is always visible, and never lost when a button goes away. A status has words and an icon, not only a colour.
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
| All web tests | three shards at the same time, see Task 8 |
| Types | `pnpm -C apps/web typecheck` |
| Lint | `pnpm -C apps/web lint` |
| Browser tests | `PW_CHANNEL=chrome pnpm -C apps/web exec playwright test --fully-parallel --workers=4` |

**Diff blocks** apply to the file as it is when the task starts: at commit `d16cdaf` with the earlier tasks of this plan done. Each one can be saved and applied with `git apply --recount --ignore-whitespace <file>`, or typed in by hand. "Replace the whole file" means that the block is the complete new content.

## What has been tried

All code below was written and run in this worktree while the plan was made, then taken out again. In the finished state types, lint (warnings only), the build and the browser tests (26 passed, 2 skipped) passed, and so did all 804 web tests, though not all in one run (see below). Tasks 1–7 were also replayed in order: the tests of each failed before its code and passed after it, with types passing after every task.

Looked at in Chrome with demo data: every page of the zone at 375px and 1280px, light and dark, as a platform admin and as the super admin. The menu, the panels, one answer, several answers, a document that did not reach the blockchain, a file in the trash, and the questions before deleting a member and removing staff were looked at in light at 1280px and in dark at 375px. No sideways scrolling and no console errors. One answer and opening a member were also done with the keyboard only at 1280px, with reduced motion on. `e2e/screenshots.spec.ts` took all of its pictures.

The full test run needs a computer that is not busy. In the last full run of the finished state, with other heavy programs open, 13 of the 804 tests failed because their waits ran out, in six files outside `features/admin`. Those six files passed when they ran on their own (191 tests). Do the same before looking for a fault in the code.

The colours changed after this plan was written (D-086, 2026-12-27). That work added 8 web tests, so add 8 to every total of the web suite named below (746 is 754, 804 is 812). Use `--seal` only for a document status or a task that worked, never as decoration.

**Not tried:** the real API and database (paging of members, counts, `PGRST103` past the last page, the identity check that runs out during a run), a real document going on chain, MetaMask, Safari, a phone, and a screen reader. Task 8 lists them for `PROGRESS.md`.

**Choices the spec leaves open**, made here and recorded in `DECISIONS.md` by Task 8:

- Before it answers an institution or a member, the page reads their state again. The API lets a second answer replace the first, and refusing an institution that a colleague has just approved would take away its right on chain. A small gap between the check and the answer remains; closing it needs a change in the API.
- When the reply to a document is lost, the page reads the queue. If the document has left it, the answer was saved, and only the recording on the blockchain may be missing, so it goes to the strip with "ลองอีกครั้ง".
- The number in the menu is read when the menu opens, and is kept for 5 minutes.
- All tables of the site say "หน้า 1 จาก 52 · 1,290 คน", also those of the institution. With one page they say only how many.
- The search of members waits 300 ms after the last key, and every word must be in the name or the e-mail. `%`, `_`, `*` and other characters with a meaning in a filter are left out.
- "ใช้งานล่าสุด" uses the browser's own Thai words ("2 ชั่วโมงที่ผ่านมา") and a date after a week.
- Demo mode has a "ผู้ดูแลระบบสูงสุด", so that the pages only that role sees can be opened without the real system.
- On a phone a row of the logs has no headings, so a bare number gets its word there ("ค่าแก๊ส", "ลอง").
- "ตั้งค่า" in the staff menu had the icon of a folder. It gets the one for settings.

## File Structure

| File (under `apps/web/src/`) | Responsibility |
|---|---|
| `services/readAll.ts` | Read a whole list in rounds |
| `lib/memberStatus.ts` | Where an account stands, and when it was last used |
| `lib/demoStaff.ts` | Sample data of the staff pages, in memory |
| `lib/useUrlState.ts`, `lib/useWide.ts` | What is open or filtered, in the address; whether two columns fit |
| `components/ui/DataTable.tsx` | The one table, its short rows on a phone, and `Pager` |
| `components/ui/FilterChips.tsx`, `SelectField.tsx`, `StatusPill.tsx`, `LoadError.tsx` | Filters with counts, a labelled select, a status, a part that did not load |
| `components/LeaveGuard.tsx` | Ask before leaving, with the reason |
| `features/admin/requests.ts` | What waits, and sending answers. No screen |
| `features/admin/RequestsPage.tsx` | The list, the filters, and which request is open |
| `features/admin/RequestDetail.tsx`, `RequestBatch.tsx`, `RequestThumb.tsx` | One request; several; the picture of one |
| `features/admin/Question.tsx` | The question before an action, inside the panel |
| `features/admin/parts.tsx` | A face or emblem, a list of facts, a link to another site |
| `features/admin/UsersPage.tsx`, `UserPanel.tsx`, `MemberPill.tsx` | Members |
| `features/admin/InstitutionsPage.tsx`, `InstitutionPanel.tsx`, `InstitutionPill.tsx` | Institutions |
| `features/admin/AdminDashboardPage.tsx`, `WaitingCount.tsx`, `systemStatus.ts` | Overview; the number in the menu; the wallet, blockchain and IPFS |
| `features/admin/FilesPage.tsx`, `LogsPage.tsx` | File library; logs and reports |
| `features/admin/AdminsPage.tsx`, `SystemPage.tsx`, `GasTopUp.tsx` | Staff accounts; system settings; topping up the wallet |

Gone at the end: `components/Donut.tsx`, `components/FileTypeTiles.tsx`, `features/admin/ReviewDialog.tsx`, `features/admin/admin.test.tsx`.

## Tasks

### Task 1: Words and shared pieces

Everything later tasks build on. The words go into `GLOSSARY.md` before any page uses them. The loop that reads a whole list past the 1,000 rows of a PostgREST answer moves out of `listAllIssued` without a change in behaviour. The table learns to be a list on a phone, to open a row, and to say how much there is. `LeaveGuard` takes the reason as one prop instead of three flags.

Two older tests go on waiting for the page's guard to come off before they leave the page. The guard comes off a moment after the screen has changed, and on a busy computer both tests failed now and then in a full run. The cause was seen for the test of issuing and is inferred for the test of the folder.

**Files:**
- Create: `apps/web/src/services/readAll.ts`
- Modify: `GLOSSARY.md`, `apps/web/src/services/certificates.ts`, `apps/web/src/components/ui/DataTable.tsx`, `apps/web/src/components/LeaveGuard.tsx`, `apps/web/src/features/institution/IssueRun.tsx`, `apps/web/src/features/me/AddFiles.tsx`
- Test: `apps/web/src/services/readAll.test.ts`, `apps/web/src/features/me/DocumentsPage.test.tsx`, `apps/web/src/components/LeaveGuard.test.tsx`, `apps/web/src/components/ui/ui.test.tsx`, `apps/web/src/features/institution/CertificatesPage.test.tsx`, `apps/web/src/features/institution/IssuePage.test.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>): Promise<T[]>` (`services/readAll.ts`): every row; the query must ask for `count: 'exact'` and have a fixed order. Throws rather than return part of a list.
  - `Column<T>` has `lead?: boolean`; `DataTable` has `stack?: boolean | 'brief' | 'mark'`, `unit?: string`, `opens?: boolean`.
  - `Pager({ caption, at, pages, total, unit, onPage })` from `components/ui/DataTable.tsx`; `at` counts from 0.
  - `LeaveGuard({ canLeave?: boolean; why?: 'sending' | 'paused' | 'unknown' | 'uploading' | 'reviewing' | 'unrecorded' })`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/me/DocumentsPage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/DocumentsPage.test.tsx
+++ b/apps/web/src/features/me/DocumentsPage.test.tsx
@@ -47,4 +47,6 @@ function show(at: string | string[] = '/me/documents', over: Partial<Profile> =
 }
 const card = (name: RegExp) => screen.findByRole('button', { name })
+/** Whether closing the tab is held. The page's guard comes and goes in the same step, a moment after what the screen shows. */
+const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
 const cards = () => within(screen.getByRole('list', { name: 'เอกสารในแฟ้ม' })).getAllByRole('listitem').length - 1 // without the add card
 const heading = () => screen.getByRole('heading', { level: 1 })
@@ -138,4 +140,5 @@ describe('folder', () => {
     expect(screen.queryByRole('dialog')).toBeNull()
     expect(cards()).toBe(11)
+    await waitFor(() => expect(leaving()).toBe(false))
     await act(() => router.navigate(-1))
     expect(screen.getByText('หน้าอื่น')).toBeInTheDocument()
````

`apps/web/src/components/LeaveGuard.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/LeaveGuard.test.tsx
+++ b/apps/web/src/components/LeaveGuard.test.tsx
@@ -1,4 +1,4 @@
 import { expect, it } from 'vitest'
-import { act, render } from '@testing-library/react'
+import { act, fireEvent, render, screen, within } from '@testing-library/react'
 import { createMemoryRouter, RouterProvider } from 'react-router-dom'
 import { IDLE_SIGN_OUT, LeaveGuard } from './LeaveGuard'
@@ -16,2 +16,13 @@ it('lets the idle sign-out through, but not a later visit to the history entry i
   expect(router.state.location.pathname).toBe('/')
 })
+
+it('with a document still to be recorded, the filters of the page stay free and leaving it asks', async () => {
+  const router = createMemoryRouter([{ path: '/requests', element: <LeaveGuard canLeave why="unrecorded" /> }, { path: '*', element: null }], { initialEntries: ['/requests'] })
+  render(<RouterProvider router={router} />)
+  await act(() => router.navigate('/requests?tab=doc'))
+  expect(router.state.location.search).toBe('?tab=doc')
+  await act(() => router.navigate('/home'))
+  expect(router.state.location.pathname).toBe('/requests')
+  fireEvent.click(within(screen.getByRole('dialog', { name: 'มีเอกสารที่ยังบันทึกลงบล็อกเชนไม่สำเร็จ' })).getByRole('button', { name: 'ออกจากหน้านี้' }))
+  expect(router.state.location.pathname).toBe('/home')
+})
````

`apps/web/src/services/readAll.test.ts` (new file):

````ts
import { expect, it } from 'vitest'
import { readAll } from './readAll'

const server = (total: number, cap = 1000, count: number | null = total) => async (from: number, to: number) =>
  ({ data: Array.from({ length: Math.max(0, Math.min(to + 1, from + cap, total) - from) }, (_, i) => from + i), error: null, count })

it('reads past 1,000 rows, each once and in order', async () => {
  expect(await readAll(server(2345))).toEqual(Array.from({ length: 2345 }, (_, i) => i))
  expect(await readAll(server(900, 400))).toHaveLength(900) // a server that sends smaller rounds
  expect(await readAll(server(0))).toEqual([])
})

it('throws rather than return part of a list', async () => {
  await expect(readAll(server(1, 1000, 5))).rejects.toThrow('incomplete')
  await expect(readAll(server(1, 1000, null))).rejects.toThrow('incomplete')
  await expect(readAll(async () => ({ data: null, error: new Error('down'), count: null }))).rejects.toThrow('down')
})
````

`apps/web/src/components/ui/ui.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/ui.test.tsx
+++ b/apps/web/src/components/ui/ui.test.tsx
@@ -179,5 +179,17 @@ describe('ui primitives', () => {
     await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
     expect(cells()).toEqual(['c'])
-    expect(screen.getByText('หน้า 2 / 2')).toBeInTheDocument()
+    expect(screen.getByText('หน้า 2 จาก 2')).toBeInTheDocument()
+  })
+  it('DataTable opens: a press on a row presses its first button, a press on a link in it does not', async () => {
+    const user = userEvent.setup()
+    const open = vi.fn()
+    render(<DataTable opens stack="brief" unit="คน" caption="คน" rows={[{ id: 'a' }]} rowKey={(r) => r.id} columns={[
+      { head: 'อีเมล', cell: (r) => <a href="#x">{r.id}@x.th</a> }, { head: 'ชื่อ', lead: true, cell: (r) => <button type="button" onClick={() => open(r.id)}>{r.id}</button> }, { head: 'บทบาท', cell: () => 'ครู' }]} />)
+    await user.click(screen.getByText('ครู'))
+    expect(open).toHaveBeenCalledExactlyOnceWith('a')
+    expect(screen.getByRole('button', { name: 'a' })).toHaveFocus() // a panel that closes gives the focus back to it
+    await user.click(screen.getByRole('link', { name: 'a@x.th' }))
+    expect(open).toHaveBeenCalledTimes(1)
+    expect(screen.getByRole('navigation', { name: 'เลื่อนหน้า คน' })).toHaveTextContent(/^1 คน$/) // one page: how many, and no buttons
   })
   it('DataTable marks ticked rows', () => {
````

`apps/web/src/features/institution/CertificatesPage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/CertificatesPage.test.tsx
+++ b/apps/web/src/features/institution/CertificatesPage.test.tsx
@@ -210,11 +210,11 @@ describe('across a change of the list', () => {
     renderAt('?activity=ค่ายวิทย์')
     await user.click(await screen.findByRole('button', { name: 'ถัดไป' }))
-    expect(screen.getByText('หน้า 2 / 3')).toBeInTheDocument()
+    expect(screen.getByText('หน้า 2 จาก 3')).toBeInTheDocument()
     await user.type(screen.getByLabelText('ค้นหาเกียรติบัตร'), 'คน')
     await user.click(screen.getByRole('button', { name: 'ค้นหา' }))
-    expect(await screen.findByText('หน้า 1 / 3')).toBeInTheDocument()
+    expect(await screen.findByText('หน้า 1 จาก 3')).toBeInTheDocument()
     await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
     await user.selectOptions(screen.getByLabelText('สถานะ'), 'verified')
-    expect(await screen.findByText('หน้า 1 / 3')).toBeInTheDocument()
+    expect(await screen.findByText('หน้า 1 จาก 3')).toBeInTheDocument()
   })
   it('the result of trying again stays when the certificate leaves the filtered list', async () => {
````

`apps/web/src/features/institution/IssuePage.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/IssuePage.test.tsx
+++ b/apps/web/src/features/institution/IssuePage.test.tsx
@@ -618,5 +618,5 @@ describe('leaving while sending', () => {
     await send(user)
     await screen.findByText('สรุปผล')
-    expect(leaving()).toBe(false)
+    await vi.waitFor(() => expect(leaving()).toBe(false))
     await act(() => router.navigate('/before'))
     expect(path()).toBe('/before')
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/services/readAll.test.ts src/components/ui/ui.test.tsx src/components/LeaveGuard.test.tsx src/features/institution/CertificatesPage.test.tsx
```

Expected: `readAll.test.ts` cannot find `./readAll`, and 4 of the other 82 tests fail: the words of the pager (twice), the row that opens, and the guard that leaves the filters of its page free. The two tests that only wait longer pass before and after.

- [ ] **Step 3: Write the code**

`GLOSSARY.md` (edit; diff against the current file):

````diff
--- a/GLOSSARY.md
+++ b/GLOSSARY.md
@@ -121,5 +121,5 @@
 | การส่งคำขอเปิดบัญชีสถาบัน | ลงทะเบียนสถาบัน | `register_institution` | 2026-10-17 |
 | ชื่อเรื่องของเกียรติบัตร (activity_name) | ชื่อกิจกรรม/หลักสูตร | `activity_name` | 2026-10-17 |
-| กลุ่มเมนูรองในแถบเมนูซ้ายของโซนที่ต้องเข้าสู่ระบบ (เมนูที่ทำเกินเล่ม) | เมนูเพิ่มเติม | `extra` (nav.ts) | 2026-11-27 |
+| กลุ่มเมนูรองในแถบเมนูซ้ายของโซนบุคคล (เมนูที่ทำเกินเล่ม) | เมนูเพิ่มเติม | `group` (nav.ts) | 2026-11-27 |
 | การยืนยันด้วยรหัสทางอีเมลอีกครั้งก่อนทำรายการสำคัญ | ยืนยันตัวตนอีกครั้ง | `reauthenticate` | 2026-10-17 |
 | ความเป็นส่วนตัวของแฟ้ม: ใครก็ค้นเจอและเปิดดูได้ | เปิดให้ทุกคน | `public` (visibility) | 2026-10-18 |
@@ -143,5 +143,5 @@
 | บันทึกการเข้าสู่ระบบแต่ละครั้ง (login event) | ประวัติการเข้าสู่ระบบ | `login_events` | 2026-11-27 |
 | รายการส่งข้อมูลขึ้นบล็อกเชน (transaction) ในหน้าเจ้าหน้าที่ระบบ | ธุรกรรมบล็อกเชน | `chain_txs` | 2026-11-27 |
-| ผลการพิจารณาคำขอสถาบันที่ไม่ผ่าน (ปุ่ม: ไม่อนุมัติสถาบัน) | ไม่อนุมัติ | `rejected` (แสดงผล; DB = `suspended` ที่ไม่เคยอนุมัติ) | 2026-10-20 |
+| ผลการพิจารณาที่ไม่ผ่าน ของสถาบันและของสมาชิก | ไม่อนุมัติ | `rejected` (แสดงผล; สถาบันใน DB = `suspended` ที่ไม่เคยอนุมัติ, สมาชิก = `verification_rejected_at`) | 2026-10-20 |
 | หยุดสิทธิ์สถาบันที่อนุมัติแล้ว (ปุ่ม) | ระงับสถาบัน | `suspend_institution` | 2026-10-20 |
 | ช่องค้นหาคนและสถาบันในหน้าแรก | ค้นหาแฟ้มสะสมผลงานหรือสถาบัน | `search` | 2026-10-20 |
@@ -185,2 +185,17 @@
 | สถานะของเอกสารในแฟ้ม: เกียรติบัตร | ผ่านการยืนยัน / กำลังบันทึกลงบล็อกเชน / ถูกเพิกถอน | `docStatus` | 2026-12-25 |
 | สถานะของเอกสารในแฟ้ม: ผลงานที่อัปโหลดเอง | ผ่านการยืนยัน / รอตรวจสอบยืนยัน / ไม่ผ่านการตรวจสอบ | `docStatus` | 2026-12-25 |
+| จำนวนคำขอที่รอเจ้าหน้าที่ตรวจ ในเมนูและภาพรวม (เลขเกินที่อ่านได้ลงท้าย "+") | รอตรวจ N รายการ (ปุ่ม "เริ่มตรวจ") | `useRequests` | 2026-12-25 |
+| ระยะเวลาที่คำขอรออยู่ นับเป็นวันตามปฏิทิน | รอ N วัน / วันนี้ / รอนานที่สุด N วัน | `daysSince` | 2026-12-25 |
+| กลุ่มเมนูของเจ้าหน้าที่ระบบ | เฉพาะผู้ดูแลระบบสูงสุด / บัญชีของฉัน | `group` (nav.ts) | 2026-12-25 |
+| กลับจากคำขอที่เปิดอยู่ไปยังรายการ (มือถือ) | รายการทั้งหมด (คู่กับ "1 จาก 13") | `RequestsPage` | 2026-12-25 |
+| ตอบคำขอหลายรายการพร้อมกัน | เลือกหลายรายการ / ยกเลิกการเลือก / ตรวจรายการที่เลือก / ยืนยันทั้งหมด / ปฏิเสธทั้งหมด | `RequestBatch` | 2026-12-25 |
+| ความคืบหน้าและปุ่มปิดผลของการตอบหลายรายการ | กำลังดำเนินการ x/y / เรียบร้อย | `RequestBatch` | 2026-12-25 |
+| เอกสารที่เจ้าหน้าที่ยืนยันแล้วแต่ธุรกรรมไม่สำเร็จ (แถบเหนือรายการคำขอ) | บันทึกลงบล็อกเชนไม่สำเร็จ (ปุ่ม "ลองอีกครั้ง") | `anchor_error` | 2026-12-25 |
+| แสดงแถวต่อจากที่เห็นอยู่ในรายการยาว | แสดงเพิ่ม | `more` | 2026-12-25 |
+| เวลาที่บัญชีถูกใช้ครั้งล่าสุด | ใช้งานล่าสุด (ออนไลน์ / 2 ชั่วโมงที่ผ่านมา / ยังไม่เคยใช้งาน) | `last_seen_at` | 2026-12-25 |
+| ตัวเลือกแรกของตัวกรองที่ไม่กรองอะไร | ทุกบทบาท / ทุกสถานะ / ทุกชนิดไฟล์ / ทุกแหล่งเก็บ | `''` | 2026-12-25 |
+| กลับจากถังขยะ | กลับไปคลังไฟล์ | `?view=` | 2026-12-25 |
+| กลุ่มของหมวดในประวัติการทำรายการและรายงาน | ทุกรายการ / ผู้ใช้และการเข้าถึง / เกียรติบัตรและเอกสาร / บล็อกเชน | `GROUPS` (LogsPage) | 2026-12-25 |
+| เอาสิทธิ์เจ้าหน้าที่ระบบออกจากบัญชี (บัญชียังอยู่) | ถอด (ในแถว) / ถอดเจ้าหน้าที่ระบบ (ในกล่องถาม) | `managePlatformAdmin` | 2026-12-25 |
+| วัดการเชื่อมต่อและยอดค่าแก๊สใหม่ | ตรวจอีกครั้ง (คู่กับ "ตรวจล่าสุด 18:28 น.") | `getSystemStatus` | 2026-12-25 |
+| รับเหรียญทดสอบเข้ากระเป๋าระบบ | เติมค่าแก๊ส / คัดลอกที่อยู่กระเป๋า / แสดงคิวอาร์โค้ด | `GasTopUp` | 2026-12-25 |
````

`apps/web/src/services/readAll.ts` (new file):

````ts
/** PostgREST returns at most 1,000 rows a call (supabase/config.toml max_rows). */
const READ_ROWS = 1000

/**
 * Every row of a list, read in rounds. `page` needs `{ count: 'exact' }` and an order that never ties, oldest first: a row added
 * meanwhile then lands at the end and shifts no round. Throws rather than return part of the list.
 */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + READ_ROWS - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (count !== null && rows.length >= count) return rows
    if (count === null || !data?.length) throw new Error('list incomplete')
  }
}
````

`apps/web/src/services/certificates.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/certificates.ts
+++ b/apps/web/src/services/certificates.ts
@@ -4,4 +4,5 @@ import type { Database } from '../types/database'
 import type { Result } from '../features/auth/session'
 import { callApi, callApiBlob, callApiForm } from './api'
+import { readAll } from './readAll'
 
 export type CertStatus = Database['public']['Enums']['cert_status']
@@ -34,23 +35,13 @@ function toIssued({ metadata, ...r }: Omit<IssuedCert, 'recipient_name'> & { met
 }
 
-/** PostgREST returns at most 1,000 rows a call (supabase/config.toml max_rows). */
-const READ_ROWS = 1000
-
 /**
  * Every certificate of the institution this person may see (RLS: issuers only their own), newest first.
- * Reads oldest first so a certificate issued meanwhile lands at the end and shifts no page. Throws rather than return part of the list.
  * ponytail: fine for a few thousand per institution; group in the database beyond that (spec §5.1).
  */
 export async function listAllIssued(institutionId: string): Promise<IssuedCert[]> {
   if (DEMO) return demo.listAllIssued()
-  const rows: IssuedCert[] = []
-  for (;;) {
-    const { data, error, count } = await supabase.from('certificates').select(ISSUED_FIELDS, { count: 'exact' }).eq('institution_id', institutionId)
-      .order('created_at', { ascending: true }).order('id', { ascending: true }).range(rows.length, rows.length + READ_ROWS - 1)
-    if (error) throw error
-    rows.push(...data.map(toIssued))
-    if (count !== null && rows.length >= count) return rows.reverse()
-    if (count === null || data.length === 0) throw new Error('issued list incomplete')
-  }
+  const rows = await readAll((from, to) => supabase.from('certificates').select(ISSUED_FIELDS, { count: 'exact' }).eq('institution_id', institutionId)
+    .order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to))
+  return rows.map(toIssued).reverse()
 }
 
````

`apps/web/src/components/ui/DataTable.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/DataTable.tsx
+++ b/apps/web/src/components/ui/DataTable.tsx
@@ -1,3 +1,3 @@
-import { useId, useState, type CSSProperties, type ReactNode } from 'react'
+import { useId, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
 import { Button } from './Button'
 
@@ -9,4 +9,6 @@ export type Column<T> = {
   /** Makes the heading a sort button (string heads only). Sorts the rows given, so use it only when the page holds the whole list, not one page of it. */
   sort?: (row: T) => string | number | null | undefined
+  /** The headline of a `brief` row on a phone; the first column unless one says so. */
+  lead?: boolean
 }
 /** Row checkboxes with one for every row shown. The page keeps the keys (`rowKey`), so a selection survives filtering. */
@@ -28,10 +30,16 @@ export function sortRows<T>(rows: T[], by: Column<T>['sort'], desc: boolean): T[
  * `compact` is for institution and staff pages (D-061): rows 20% shorter, no switch.
  * `stack` turns each row into a card of "head: value" lines below md, so nothing is cut off on a phone (string heads only).
+ * `stack="brief"`: there a row is its headline with the other cells in a line below, without their heads. `stack="mark"`: the same for a
+ * headline that starts with a 44px picture; the line below then starts under the words.
+ * `opens`: a press anywhere on a row is a press on the first button in it. That button is what a keyboard reaches, so it must exist.
  * Empty and loading states stay with the page (EmptyState / SkeletonRows) so each can say what to do next.
  */
-export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey, minWidth = '44rem', compact = false, stack = false, select, pageSize }: {
-  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, i: number) => string; minWidth?: string; compact?: boolean; stack?: boolean; select?: Selection<T>
+export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey, minWidth = '44rem', compact = false, stack = false, select, pageSize, unit, opens = false }: {
+  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, i: number) => string; minWidth?: string; compact?: boolean; stack?: boolean | 'brief' | 'mark'; select?: Selection<T>
   /** Shows this many rows at a time. The page must hold the whole list. */
   pageSize?: number
+  /** What a row is ("คน", "ไฟล์"): the total is then shown too. */
+  unit?: string
+  opens?: boolean
 }) {
   const [sort, setSort] = useState<Sort>(null)
@@ -65,13 +73,14 @@ export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey,
   })
   const pad = compact ? 'px-4 py-3' : 'p-4'
-  const mark = (r: T, i: number) => (select?.picked.has(rowKey(r, i)) ? { 'data-picked': '' } : {})
-  const pager = pages > 1 && (
-    <nav aria-label={`เลื่อนหน้า ${caption}`} className="flex flex-wrap items-center gap-3">
-      <Button variant="secondary" aria-disabled={at === 0} onClick={() => setPage(Math.max(0, at - 1))}>ก่อนหน้า</Button>
-      <span aria-live="polite" className="tabular">หน้า {at + 1} / {pages}</span>
-      <Button variant="secondary" aria-disabled={at + 1 >= pages} onClick={() => setPage(Math.min(pages - 1, at + 1))}>ถัดไป</Button>
-    </nav>
-  )
+  const mark = (r: T, i: number) => ({ ...(select?.picked.has(rowKey(r, i)) ? { 'data-picked': '' } : {}), ...(opens ? { onClick: pressRow } : {}) })
+  const opening = opens ? 'cursor-pointer transition-colors duration-150 hover:bg-surface' : ''
+  const pager = <Pager caption={caption} at={at} pages={pages} total={unsorted.length} unit={unit} onPage={setPage} />
   if (stack) {
+    const brief = stack !== true
+    const lead = Math.max(0, columns.findIndex((c) => c.lead))
+    const cellLook = (j: number) => (!brief ? 'max-md:grid max-md:grid-cols-[6rem_minmax(0,1fr)] max-md:gap-3 max-md:py-1 max-md:before:text-ink-soft max-md:before:content-[attr(data-label)]'
+      : j !== lead ? 'max-md:text-ink-soft'
+        : stack === 'mark' ? 'max-md:order-first max-md:-ml-14 max-md:basis-[calc(100%+3.5rem)]' : 'max-md:order-first max-md:basis-full')
+    const rowLook = !brief ? 'max-md:block max-md:px-4' : `max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:pr-4 ${stack === 'mark' ? 'max-md:pl-[4.5rem]' : 'max-md:pl-4'}`
     // Explicit roles: display: block/grid would otherwise drop the table semantics for screen readers.
     return (
@@ -85,11 +94,14 @@ export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey,
             <tbody role="rowgroup" className="max-md:block">
               {rows.map((r, i) => (
-                <tr key={rowKey(r, i)} role="row" {...mark(r, i)} className="border-t border-rule data-picked:bg-picked max-md:block max-md:px-4 max-md:py-3 max-md:first:border-t-0">
-                  {columns.map((c, j) => (
-                    <td key={j} role="cell" data-label={typeof c.head === 'string' ? c.head : undefined}
-                      className={`${compact ? 'md:px-4 md:py-3' : 'md:p-4'} align-top max-md:grid max-md:grid-cols-[6rem_minmax(0,1fr)] max-md:gap-3 max-md:py-1 max-md:before:text-ink-soft max-md:before:content-[attr(data-label)] ${c.className ?? ''}`}>
-                      <div className="wrap-anywhere">{c.cell(r)}</div>
-                    </td>
-                  ))}
+                <tr key={rowKey(r, i)} role="row" {...mark(r, i)} className={`border-t border-rule data-picked:bg-picked max-md:py-3 max-md:first:border-t-0 ${rowLook} ${opening}`}>
+                  {columns.map((c, j) => {
+                    const value = c.cell(r)
+                    return (
+                      <td key={j} role="cell" data-label={typeof c.head === 'string' ? c.head : undefined}
+                        className={`${compact ? 'md:px-4 md:py-3' : 'md:p-4'} align-top ${cellLook(j)} ${brief && value === '—' ? 'max-md:hidden' : ''} ${c.className ?? ''}`}>
+                        <div className="wrap-anywhere">{value}</div>
+                      </td>
+                    )
+                  })}
                 </tr>
               ))}
@@ -112,5 +124,5 @@ export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey,
           <tbody>
             {rows.map((r, i) => (
-              <tr key={rowKey(r, i)} {...mark(r, i)} className="border-t border-rule data-picked:bg-picked">
+              <tr key={rowKey(r, i)} {...mark(r, i)} className={`border-t border-rule data-picked:bg-picked ${opening}`}>
                 {columns.map((c, j) => <td key={j} className={`${pad} align-top ${c.className ?? ''}`}>{c.cell(r)}</td>)}
               </tr>
@@ -125,4 +137,29 @@ export function DataTable<T>({ caption, columns: given, rows: unsorted, rowKey,
 }
 
+/** A press on a row that is not on one of its own controls, and is not the end of selecting text. */
+function pressRow(e: MouseEvent<HTMLTableRowElement>) {
+  if ((e.target as Element).closest('a, button, input, label') || window.getSelection()?.toString()) return
+  const button = e.currentTarget.querySelector('button')
+  button?.focus() // a panel that closes gives the focus back to it
+  button?.click()
+}
+
+/** Where a paged table is, and how much there is. A page that reads its rows from the database one page at a time puts it under the table itself. */
+export function Pager({ caption, at, pages, total, unit, onPage }: { caption: string; at: number; pages: number; total: number; unit?: string; onPage: (at: number) => void }) {
+  if (pages <= 1 && !unit) return null
+  const text = [pages > 1 && `หน้า ${at + 1} จาก ${pages.toLocaleString('th-TH')}`, unit && `${total.toLocaleString('th-TH')} ${unit}`].filter(Boolean).join(' · ')
+  return (
+    <nav aria-label={`เลื่อนหน้า ${caption}`} className="flex min-h-12 flex-wrap items-center justify-between gap-3">
+      <p aria-live="polite" className="tabular">{text}</p>
+      {pages > 1 && (
+        <div className="flex gap-2">
+          <Button variant="secondary" aria-disabled={at === 0} onClick={() => onPage(Math.max(0, at - 1))}>ก่อนหน้า</Button>
+          <Button variant="secondary" aria-disabled={at + 1 >= pages} onClick={() => onPage(Math.min(pages - 1, at + 1))}>ถัดไป</Button>
+        </div>
+      )}
+    </nav>
+  )
+}
+
 function selectColumn<T>({ picked, onChange, label, disabled }: Selection<T>, rows: T[], rowKey: (row: T, i: number) => string, full: boolean, capId: string): Column<T> {
   const keys = rows.flatMap((r, i) => (disabled?.(r) ? [] : [rowKey(r, i)]))
````

`apps/web/src/components/LeaveGuard.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/LeaveGuard.tsx
+++ b/apps/web/src/components/LeaveGuard.tsx
@@ -8,14 +8,14 @@ export const IDLE_SIGN_OUT = { idleSignOut: true }
 
 /**
- * Mount only while files are `uploading`, or while a run that writes to the blockchain is sending, is `paused` with certificates still to send, or ended with
- * `unknown` outcomes whose idempotency keys would be lost. Reload and tab
+ * Mount only while leaving would lose something; `why` says what. Reload and tab
  * close get the browser's warning; links, the menu and Back are held. With `canLeave` the person is asked and may leave; without
- * it they stay (the run's own dialog explains why). Needs a data router.
+ * it they stay (the run's own dialog explains why). Needs a data router, and only one can be mounted at a time.
  */
-export function LeaveGuard({ canLeave = false, paused = false, unknown = false, uploading = false }: { canLeave?: boolean; paused?: boolean; unknown?: boolean; uploading?: boolean }) {
+export function LeaveGuard({ canLeave = false, why = 'sending' }: { canLeave?: boolean; why?: keyof typeof WHY }) {
+  const inPage = why === 'unrecorded' // nothing runs: only the page itself holds something, so its own filters and items stay free
   // The sign-out state stays on its history entry: only the replace that carries it is let through, not a later Back or Forward to it.
   const blocker = useBlocker(({ currentLocation: a, nextLocation: b, historyAction }) =>
     !(historyAction === 'REPLACE' && (b.state as Partial<typeof IDLE_SIGN_OUT> | null)?.idleSignOut)
-    && (a.pathname !== b.pathname || a.search !== b.search))
+    && (a.pathname !== b.pathname || (!inPage && a.search !== b.search)))
   const blocked = blocker.state === 'blocked'
   const stayId = useId()
@@ -36,5 +36,5 @@ export function LeaveGuard({ canLeave = false, paused = false, unknown = false,
   if (!canLeave) return null
   return (
-    <LeaveDialog open={blocked} why={uploading ? 'uploading' : unknown ? 'unknown' : paused ? 'paused' : 'sending'} stayId={stayId} onStay={stay}
+    <LeaveDialog open={blocked} why={why} stayId={stayId} onStay={stay}
       onLeave={() => { if (blocker.state === 'blocked') blocker.proceed() }} />
   )
@@ -42,8 +42,12 @@ export function LeaveGuard({ canLeave = false, paused = false, unknown = false,
 
 const WHY = {
+  // Issuing certificates. paused: some are still to be sent. unknown: outcomes whose idempotency keys would be lost.
   sending: ['กำลังออกเกียรติบัตรอยู่', 'ถ้าออกจากหน้านี้ ระบบจะหยุดส่งหลังจากใบที่กำลังบันทึกเสร็จ ใบที่เหลือจะยังไม่ได้ออก'],
   paused: ['ยังออกเกียรติบัตรไม่ครบ', 'ตอนนี้ไม่ได้ส่งอะไรอยู่ ถ้าออกจากหน้านี้ ใบที่เหลือจะไม่ถูกออก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'],
   unknown: ['ยังไม่ทราบผลบางใบ', 'ถ้าออกจากหน้านี้ จะลองส่งใบที่ยังไม่ทราบผลอีกครั้งโดยไม่ออกซ้ำไม่ได้อีก ก่อนออกเกียรติบัตรอีกครั้ง ให้ตรวจที่หน้าเกียรติบัตรก่อน'],
   uploading: ['กำลังอัปโหลดไฟล์อยู่', 'ถ้าออกจากหน้านี้ ไฟล์ที่กำลังส่งจะทำต่อจนจบ ไฟล์ที่เหลือจะไม่ถูกอัปโหลด'],
+  // Staff answering requests. unrecorded: documents that passed but are not on the blockchain; only this page can try them again.
+  reviewing: ['กำลังส่งคำตอบอยู่', 'ถ้าออกจากหน้านี้ รายการที่กำลังส่งจะทำต่อจนจบ รายการที่เหลือยังรออยู่ แต่ถ้าบันทึกเอกสารลงบล็อกเชนไม่สำเร็จ จะลองอีกครั้งไม่ได้'],
+  unrecorded: ['มีเอกสารที่ยังบันทึกลงบล็อกเชนไม่สำเร็จ', 'เอกสารผ่านการตรวจสอบแล้ว แต่ลองบันทึกอีกครั้งได้จากหน้านี้เท่านั้น'],
 } as const
 
````

`apps/web/src/features/institution/IssueRun.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/IssueRun.tsx
+++ b/apps/web/src/features/institution/IssueRun.tsx
@@ -137,5 +137,5 @@ export function IssueRun({ instId, data, ensure, onAgain }: { instId: string; da
       {/* A paused run, or one with unknown outcomes, still holds the idempotency keys that make a resend safe: leaving loses them. */}
       {!dropped && (busy || (phase === 'paused' && resume.length > 0) || (phase === 'done' && unknown > 0))
-        && <LeaveGuard canLeave paused={phase === 'paused'} unknown={phase === 'done'} />}
+        && <LeaveGuard canLeave why={phase === 'paused' ? 'paused' : phase === 'done' ? 'unknown' : 'sending'} />}
       <LeaveDialog open={asking} why="unknown" onStay={() => setAsking(false)}
         onLeave={() => { flushSync(() => { setAsking(false); setDropped(true) }); onAgain() }} />
````

`apps/web/src/features/me/AddFiles.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/AddFiles.tsx
+++ b/apps/web/src/features/me/AddFiles.tsx
@@ -161,5 +161,5 @@ export function AddPanel({ up, open, onClose }: { up: Uploads; open: boolean; on
       </Dialog>
       {/* Only while the panel is open: once it is left the rest are not sent, and a held close button would stay dead (DocumentsPage `go`). */}
-      {running && open && <LeaveGuard canLeave uploading />}
+      {running && open && <LeaveGuard canLeave why="uploading" />}
     </>
   )
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/services src/components src/features/institution src/features/me
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 746 after this task.

- [ ] **Step 5: Commit**

```bash
git add GLOSSARY.md apps/web/src/features/me/DocumentsPage.test.tsx apps/web/src/components/LeaveGuard.test.tsx apps/web/src/services/readAll.ts apps/web/src/services/readAll.test.ts apps/web/src/services/certificates.ts apps/web/src/components/ui/DataTable.tsx apps/web/src/components/ui/ui.test.tsx apps/web/src/features/institution/CertificatesPage.test.tsx apps/web/src/features/institution/IssuePage.test.tsx apps/web/src/components/LeaveGuard.tsx apps/web/src/features/institution/IssueRun.tsx apps/web/src/features/me/AddFiles.tsx
git commit -m "feat(web): shared pieces for the staff zone" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: What waits, and sending an answer

The logic of the request page without a screen, and the sample data that the whole zone shows in demo mode. The old pages keep working on it.

- Institutions and members that wait are read to the end, longest waiting first. Until now members came newest first and stopped at 60, so those who waited longest never came up.
- `answer` looks at an institution or member again right before it answers, because the API lets a second answer replace the first. After a lost reply to a document it reads the queue to learn whether the answer was saved.
- `answerAll` does one request after the other. When the identity check runs out on the way (5 minutes) it asks once more and carries on with the request that was refused.
- `chain_pending` in the catalogue of messages is about certificates, so for an institution it becomes `issuer_tx_pending`.

**Files:**
- Create: `apps/web/src/lib/memberStatus.ts`, `apps/web/src/lib/demoStaff.ts`, `apps/web/src/features/admin/requests.ts`
- Modify: `apps/web/src/lib/demo.ts`, `apps/web/src/lib/messages.ts`, `apps/web/src/features/auth/DemoPicker.tsx`, `apps/web/src/services/admin.ts`
- Test: `apps/web/src/features/admin/requests.test.ts`

**Interfaces:**
- Consumes: `readAll` from Task 1.
- Produces:
  - `lib/memberStatus.ts`: `MemberStatus`, `MEMBER_STATUS_LABEL`, `CHECKED_ROLES`, `memberStatus(user): MemberStatus | null`, `ONLINE_WINDOW_MS`, `lastSeen(iso, now?)`.
  - `services/admin.ts`: `stillWaiting(kind: 'inst' | 'member', id): Promise<boolean>`, `REVIEW_LIMIT = 100`; `listInstitutionsForAdmin` and `listVerifyQueue` return every row.
  - `features/admin/requests.ts`: `Req`, `Kind`, `Tab`, `KINDS`, `TABS`, `KIND_LABEL`, `idOf`, `nameOf`, `sinceOf`, `daysSince`, `waited`, `siteOf`, `Count`, `countText`, `useRequests(enabled?)` → `{ reqs, missing, count(tab), loading, forbidden, retry, settle(ids) }`, `freshUrl(qc, id)`, `answer(req, approve, reason): Promise<Answered>`, `inOrder(reqs)`, `answerAll(list, approve, reason, { ensure, stopped, onStep }): Promise<BatchEnd>`.
  - `lib/demoStaff.ts`: `demoStaff`, the sample data of the staff pages; `DemoRole` has `'super_admin'`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/admin/requests.test.ts` (new file):

````ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listReviewQueue, manageUser, reviewFile, setInstitutionApproval, stillWaiting, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { answer, answerAll, daysSince, inOrder, siteOf, type Req } from './requests'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listReviewQueue: vi.fn(), stillWaiting: vi.fn(), setInstitutionApproval: vi.fn(), manageUser: vi.fn(), reviewFile: vi.fn(),
}))

const member = (id: string): Req => ({ kind: 'member', user: { id } as AdminUser })
const inst: Req = { kind: 'inst', inst: { id: 'i1' } as AdminInstitution }
const doc = (id: string): Extract<Req, { kind: 'doc' }> => ({ kind: 'doc', doc: { id } as ReviewItem })
const run = { stopped: () => false, onStep: () => {} }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(listReviewQueue).mockResolvedValue([])
  vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'm1' } })
})

describe('one answer', () => {
  it('a request somebody answered in the meantime is not answered again', async () => {
    vi.mocked(stillWaiting).mockResolvedValue(false)
    expect(await answer(member('m1'), false, '')).toEqual({ ok: false, code: 'already_reviewed' })
    expect(await answer(inst, false, 'เหตุผล')).toEqual({ ok: false, code: 'already_reviewed' })
    expect(manageUser).not.toHaveBeenCalled()
    expect(setInstitutionApproval).not.toHaveBeenCalled()
  })

  it('a document that passed but is not on the blockchain is not a plain success', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor_error: 'chain_unavailable' } })
    expect(await answer(doc('d1'), true, '')).toEqual({ ok: true, data: { unrecorded: 'chain_unavailable' } })
  })

  it('the reply was lost: the queue says whether the answer was saved', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    vi.mocked(listReviewQueue).mockResolvedValue([doc('d2').doc])
    expect(await answer(doc('d2'), true, '')).toEqual({ ok: false, code: 'network_error' })
    expect(await answer(doc('d3'), true, '')).toEqual({ ok: true, data: { unrecorded: 'anchor_failed' } })
  })
})

describe('several answers', () => {
  const three = ['m1', 'm2', 'm3'].map(member)

  it('documents come last: they need no identity check, so they cannot outlive one', () => {
    expect(inOrder([doc('d1'), inst, member('m1')]).map((r) => r.kind)).toEqual(['member', 'inst', 'doc'])
  })

  it('the code runs out on the way: asked for once more, and the run carries on', async () => {
    vi.mocked(manageUser).mockResolvedValueOnce({ ok: true, data: { user_id: 'm1' } }).mockResolvedValueOnce({ ok: false, code: 'reauth_required' })
    const ensure = vi.fn(async () => true)
    expect(await answerAll(three, true, '', { ...run, ensure })).toMatchObject({ done: 3, failed: [], waiting: [] })
    expect(ensure).toHaveBeenCalledTimes(1)
  })

  it('no new code: the rest is not sent, and is said to be waiting, not failed', async () => {
    vi.mocked(manageUser).mockResolvedValueOnce({ ok: true, data: { user_id: 'm1' } }).mockResolvedValue({ ok: false, code: 'reauth_required' })
    expect(await answerAll(three, true, '', { ...run, ensure: async () => false })).toMatchObject({ done: 1, failed: [], waiting: three.slice(1) })
    expect(manageUser).toHaveBeenCalledTimes(2)
  })
})

describe('helpers', () => {
  it('counts calendar days', () => {
    const now = new Date(2026, 11, 25, 0, 30)
    expect(daysSince(new Date(2026, 11, 24, 23, 50).toISOString(), now)).toBe(1)
    expect(daysSince(new Date(2026, 11, 25, 0, 10).toISOString(), now)).toBe(0)
  })
  it('opens only web addresses', () => {
    expect(siteOf('school.example/about')).toEqual({ href: 'https://school.example/about', host: 'school.example' })
    for (const none of ['ไม่มี เว็บไซต์', 'javascript:alert(1)', null]) expect(siteOf(none)).toBeNull()
  })
})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/admin/requests.test.ts
```

Expected: the file cannot find `./requests`.

- [ ] **Step 3: Write the code**

`apps/web/src/lib/memberStatus.ts` (new file):

````ts
import type { Database } from '../types/database'
import { thaiDate } from './format'

/** Where an account stands with staff (GLOSSARY §7). */
export type MemberStatus = 'suspended' | 'verified' | 'rejected' | 'pending'
export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = { verified: 'ผ่านการยืนยัน', pending: 'รอการยืนยัน', rejected: 'ไม่อนุมัติ', suspended: 'ถูกระงับ' }

/** The roles staff confirm. */
export const CHECKED_ROLES = ['learner', 'educator'] as const satisfies readonly Database['public']['Enums']['user_role'][]

/** The first that fits; `listUsers` filters by the same rules. Null: a role staff do not check, and nobody confirmed the account. */
export function memberStatus(u: { is_active: boolean; role: string; verified_at?: string | null; verification_rejected_at?: string | null }): MemberStatus | null {
  if (!u.is_active) return 'suspended'
  if (u.verified_at) return 'verified'
  if (!(CHECKED_ROLES as readonly string[]).includes(u.role)) return null
  return u.verification_rejected_at ? 'rejected' : 'pending'
}

export const ONLINE_WINDOW_MS = 5 * 60_000
const ago = new Intl.RelativeTimeFormat('th', { numeric: 'auto' })
/** When an account was last used: exact enough to act on, a date once it is more than a week ago. */
export function lastSeen(iso: string | null, now = Date.now()): string {
  if (!iso) return 'ยังไม่เคยใช้งาน'
  const ms = now - new Date(iso).getTime()
  if (ms < ONLINE_WINDOW_MS) return 'ออนไลน์'
  if (ms < 3_600_000) return ago.format(-Math.floor(ms / 60_000), 'minute')
  if (ms < 86_400_000) return ago.format(-Math.floor(ms / 3_600_000), 'hour')
  return ms < 7 * 86_400_000 ? ago.format(-Math.floor(ms / 86_400_000), 'day') : thaiDate(iso)
}
````

`apps/web/src/lib/demo.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/lib/demo.ts
+++ b/apps/web/src/lib/demo.ts
@@ -18,5 +18,5 @@ import type { VerifyBatchResult, VerifyQuery, VerifyResult } from '../services/v
 export const DEMO = import.meta.env.VITE_DEMO_MODE === 'true' && import.meta.env.VITE_VERCEL_ENV !== 'production'
 
-export type DemoRole = 'learner' | 'issuer' | 'institution_admin' | 'platform_admin'
+export type DemoRole = 'learner' | 'issuer' | 'institution_admin' | 'platform_admin' | 'super_admin'
 export const DEMO_ROLES: { role: DemoRole; label: string; hint: string }[] = [
   { role: 'learner', label: 'ผู้ใช้ทั่วไป/นักเรียน', hint: 'แฟ้มสะสมผลงาน เกียรติบัตรที่ได้รับ อัปโหลดผลงาน' },
@@ -24,4 +24,5 @@ export const DEMO_ROLES: { role: DemoRole; label: string; hint: string }[] = [
   { role: 'institution_admin', label: 'ผู้ดูแลสถาบัน', hint: 'ข้อมูลสถาบัน ออกเกียรติบัตร เกียรติบัตรที่ออกแล้ว' },
   { role: 'platform_admin', label: 'เจ้าหน้าที่ระบบ', hint: 'หน้าของเจ้าหน้าที่ระบบ' },
+  { role: 'super_admin', label: 'ผู้ดูแลระบบสูงสุด', hint: 'ทุกหน้า รวมค่าแก๊สและประวัติทุกหมวด' },
 ]
 
@@ -73,8 +74,9 @@ const profiles: Record<DemoRole, Profile> = {
   institution_admin: profile('institution_admin', 'วิภาวดี', 'แสงทอง', {}),
   platform_admin: profile('platform_admin', 'ปกรณ์', 'ศรีสุข', {}),
+  super_admin: profile('super_admin', 'อรทัย', 'มั่นคง', {}),
 }
 function profile(role: UserRole, first: string, last: string, over: Partial<Profile>): Profile {
   return {
-    id: `00000000-0000-4000-8000-00000000000${['learner', 'educator', 'institution_admin', 'platform_admin'].indexOf(role) + 1}`,
+    id: `00000000-0000-4000-8000-00000000000${['learner', 'educator', 'institution_admin', 'platform_admin', 'super_admin'].indexOf(role) + 1}`,
     role, email: `${role}@example.ac.th`, first_name: first, last_name: last, avatar_url: null, address: null, bio: null, skills: [],
     university: null, education_level: null, position: null, visibility: 'link_only', share_slug: null, is_active: true,
@@ -88,4 +90,5 @@ const memberships: Record<DemoRole, Membership[]> = {
   institution_admin: [{ institution_id: INST_ID, member_role: 'owner', institution_name: institution.name }],
   platform_admin: [],
+  super_admin: [],
 }
 
@@ -112,4 +115,5 @@ const notifications: Record<DemoRole, AppNotification[]> = {
   institution_admin: [note('n3', 'มีคำขอเข้าร่วมสถาบันใหม่', institution.name, `/institution/${INST_ID}/requests`, 1)],
   platform_admin: [note('n4', 'คำขออนุมัติสถาบันใหม่', 'ศูนย์ฝึกอบรมทักษะดิจิทัลตัวอย่าง', '/admin/requests', 1), note('n5', 'คำขออนุมัติสถาบันใหม่', 'โรงเรียนมัธยมตัวอย่างวิทยา', '/admin/requests', 2)],
+  super_admin: [],
 }
 
@@ -121,5 +125,5 @@ let portfolio: PortfolioItem[] = [
 // Institutions waiting for staff (admin pages)
 let adminInstitutions: AdminInstitution[] = [
-  { ...institution, created_at: days(60), approved_at: days(58), request: null },
+  { ...institution, created_at: days(60), approved_at: days(58), request: null, wallet_address: '0xdemo' },
   {
     id: '00000000-0000-4000-8000-0000000000d2', name: 'โรงเรียนมัธยมตัวอย่างวิทยา', address: '12 ถนนมิตรภาพ ตำบลในเมือง อำเภอเมือง จังหวัดขอนแก่น 40000',
@@ -132,4 +136,16 @@ let adminInstitutions: AdminInstitution[] = [
     request: { id: 'r3', created_at: days(1) },
   },
+  {
+    id: '00000000-0000-4000-8000-0000000000d6', name: 'วิทยาลัยการอาชีพตัวอย่าง', address: '7 ถนนเพชรเกษม ตำบลหาดใหญ่ อำเภอหาดใหญ่ จังหวัดสงขลา 90110',
+    contact_email: 'info@college.example.ac.th', website: 'https://college.example.ac.th', status: 'approved', created_at: days(33), approved_at: days(31), request: null, wallet_address: null,
+  },
+  {
+    id: '00000000-0000-4000-8000-0000000000d7', name: 'ศูนย์ภาษาตัวอย่าง', address: '101 ถนนสีลม แขวงสีลม เขตบางรัก กรุงเทพฯ 10500',
+    contact_email: 'hello@language.example.com', website: 'https://language.example.com', status: 'suspended', created_at: days(90), approved_at: days(88), request: null, wallet_address: '0xdemo',
+  },
+  {
+    id: '00000000-0000-4000-8000-0000000000d8', name: 'ชมรมถ่ายภาพตัวอย่าง', address: '3 ถนนราชดำเนิน ตำบลในเมือง อำเภอเมือง จังหวัดนครราชสีมา 30000',
+    contact_email: 'club@photo.example.com', website: null, status: 'suspended', created_at: days(20), approved_at: null, request: null,
+  },
 ]
 
@@ -323,7 +339,11 @@ export const demo = {
     await wait(1200)
     const status = approve ? 'approved' : 'suspended'
-    adminInstitutions = adminInstitutions.map((i) => (i.id === id ? { ...i, status, approved_at: approve ? now() : i.approved_at, request: null } : i))
+    adminInstitutions = adminInstitutions.map((i) => (i.id === id ? { ...i, status, approved_at: approve ? now() : i.approved_at, request: null, wallet_address: approve ? '0xdemo' : i.wallet_address } : i))
     return ok({ id, status, tx_hash: '0xdemo' })
   },
+  async institutionCounts(id: string): Promise<{ certificates: number; members: number }> {
+    await wait(300)
+    return id === INST_ID ? { certificates: issued.filter((c) => c.issued_at).length, members: Object.values(memberships).filter((m) => m.length > 0).length } : { certificates: 0, members: 0 }
+  },
   async addShareSlug(slug: string): Promise<Result> {
     await wait()
````

`apps/web/src/lib/demoStaff.ts` (new file):

````ts
import type { Result } from '../features/auth/session'
import type { AdminUser, ReviewItem, ReviewOutcome } from '../services/admin'
import type { AuditRow } from '../services/audit'
import type { LibraryFile } from '../services/files'
import type { CertLogRow, LoginRow, SiteLogRow, SystemStatus, TxRow, WalletHistory } from '../services/logs'
import { DEMO_ORIGINAL_URL, demo, demoFixtures, demoRole } from './demo'
import { memberStatus } from './memberStatus'

// Sample data of the staff pages in demo mode (D-028). In memory like lib/demo.ts, which holds the institutions.
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms))
const ok = <T>(data: T): Result<T> => ({ ok: true, data })
const no = (code: string): { ok: false; code: string } => ({ ok: false, code })
const hours = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString()
const days = (n: number) => hours(n * 24)
const uid = (group: number, n: number) => `00000000-0000-4000-8000-${String(group).padStart(4, '0')}${String(n).padStart(8, '0')}`

const FIRST = ['กานต์', 'ขวัญใจ', 'จิราพร', 'ชยพล', 'ณิชา', 'ธนภัทร', 'นภัส', 'ปิยะ', 'พิมพ์ชนก', 'ภาณุ', 'มนัส', 'ศิริวรรณ']
const LAST = ['แก้วมณี', 'จันทร์เพ็ญ', 'ชูศรี', 'ทองสุข', 'บุญเรือง']
const SCHOOLS = ['วิทยาลัยเทคโนโลยีตัวอย่าง', 'โรงเรียนมัธยมตัวอย่างวิทยา', null]

let people: AdminUser[] = [
  ...demoFixtures.people().map(({ profile: p, joined_at }): AdminUser => ({
    id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, role: p.role, is_active: p.is_active, created_at: joined_at, last_seen_at: hours(1),
    avatar_url: null, university: p.university, verified_at: joined_at, verified_by_label: 'เจ้าหน้าที่ระบบ ปกรณ์ ศรีสุข',
  })),
  ...Array.from({ length: 60 }, (_, i): AdminUser => {
    const waiting = i % 12 === 5, rejected = i === 8, suspended = i === 14
    return {
      id: uid(1, i + 1), name: `${FIRST[i % FIRST.length]} ${LAST[i % LAST.length]}`, email: `member${i + 1}@example.com`, role: i % 9 === 4 ? 'educator' : 'learner',
      is_active: !suspended, created_at: days(i * 1.5), last_seen_at: i % 7 === 3 ? null : hours(i * 5 + 2), avatar_url: null, university: SCHOOLS[i % SCHOOLS.length]!,
      verified_at: waiting || rejected ? null : days(i), verification_rejected_at: rejected ? days(1) : null, verified_by_label: waiting || rejected ? null : 'เจ้าหน้าที่ระบบ ปกรณ์ ศรีสุข',
    }
  }),
]
const change = (id: string, over: Partial<AdminUser>) => { people = people.map((u) => (u.id === id ? { ...u, ...over } : u)) }

const SCAN = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 850"><path fill="ivory" d="M0 0h1200v850H0z"/><g fill="none" stroke="teal" stroke-width="10"><path d="M50 50h1100v750H50z"/><path d="M350 260h500M250 400h700M400 500h400M700 650h250"/></g><circle cx="280" cy="640" r="65" fill="teal"/></svg>')}`
const DOCS: [title: string, owner: string, daysAgo: number, mime: string, url: string | null][] = [
  ['เกียรติบัตรอบรมปฐมพยาบาล', 'กานต์ แก้วมณี', 9, 'application/pdf', DEMO_ORIGINAL_URL],
  ['ผลสอบ TOEIC', 'ณิชา บุญเรือง', 6, 'image/png', SCAN],
  ['ใบรับรองการฝึกงาน', 'ธนภัทร แก้วมณี', 4, 'application/pdf', null],
  ['รางวัลชนะเลิศแข่งขันหุ่นยนต์', 'ปิยะ ทองสุข', 3, 'image/png', SCAN],
  ['เกียรติบัตรวิทยากร', 'ปกรณ์ ศรีสุข', 1, 'application/pdf', DEMO_ORIGINAL_URL], // the sample staff member's own file
  ['ค่ายภาษาอังกฤษฤดูร้อน', 'นภัส จันทร์เพ็ญ', 0, 'image/png', SCAN],
]
const idOf = (name: string) => people.find((u) => u.name === name)?.id ?? uid(9, 9)
let docs: ReviewItem[] = DOCS.map(([title, owner_name, ago, mime_type, url], i) => ({
  id: uid(2, i + 1), title, owner_name, owner_id: idOf(owner_name), owner_avatar: null, mime_type, url, size_bytes: 240_000 + i * 310_000, created_at: days(ago),
}))
/** This one passes but does not reach the blockchain on the first try, so that step can be seen. */
const FAILS_FIRST = uid(2, 4)
const anchored = (id: string): ReviewOutcome =>
  ({ id, review_status: 'verified', anchor: { certificate_id: uid(3, 1), status: 'verified', tx_hash: '0xdemo', cid: 'demo', doc_hash: '0f892808f16688ea8e98e5b0ff80042a' } })

const file = (n: number, over: Partial<LibraryFile>): LibraryFile => ({
  id: uid(4, n), source: 'storage', name: 'ผลงาน.pdf', kind: 'pdf', mime: 'application/pdf', size_bytes: 180_000 + n * 97_000, owner: 'กานต์ แก้วมณี', institution: null,
  cert_status: null, created_at: days(n), deleted_at: null, purge_at: null, deletable: true, ...over,
})
let files: LibraryFile[] = [
  file(1, { name: 'ผลสอบ TOEIC', kind: 'image', mime: 'image/png', owner: 'ณิชา บุญเรือง' }),
  ...demoFixtures.issued().filter((c) => c.issued_at).map((c, i) => file(i + 2, {
    source: 'ipfs', name: c.activity_name, owner: c.recipient_name || (c.student_email ?? '—'), institution: 'วิทยาลัยเทคโนโลยีตัวอย่าง', cert_status: c.status, deletable: c.status === 'revoked', created_at: c.issued_at,
  })),
  ...Array.from({ length: 18 }, (_, i) => file(i + 30, { name: `ผลงานชิ้นที่ ${i + 1}`, kind: i % 5 === 4 ? 'other' : i % 2 ? 'image' : 'pdf', mime: null, owner: `${FIRST[i % FIRST.length]} ${LAST[i % LAST.length]}` })),
  file(60, { name: 'ภาพกิจกรรมเก่า', kind: 'image', mime: 'image/png', deleted_at: days(4), purge_at: days(-26) }),
  file(61, { name: 'สำเนาเกียรติบัตรซ้ำ', deleted_at: days(12), purge_at: days(-18) }),
]

const SITE: [source: string, who: string | null, action: string, target: string | null, status: string | null, meta: Record<string, unknown>][] = [
  ['login', 'member4@example.com', 'login', null, 'failed', { ip: '203.0.113.7', device: 'Chrome' }],
  ['audit', 'ปกรณ์ ศรีสุข', 'file.verify', 'ผลสอบ TOEIC', null, {}],
  ['chain', null, 'issue', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'confirmed', { tx_hash: '0xdemo' }],
  ['share', 'ธนกร ใจดี', 'share.create', null, 'active', { views: 3, expires_at: null }],
  ['verify', null, 'verify.code', 'ค่ายพัฒนาทักษะการเขียนโปรแกรม รุ่นที่ 5', 'verified', { institution: 'วิทยาลัยเทคโนโลยีตัวอย่าง' }],
  ['upload', 'นภัส จันทร์เพ็ญ', 'upload', 'ค่ายภาษาอังกฤษฤดูร้อน', 'pending', { mime: 'image/png', bytes: 412_000 }],
  ['request', 'โรงเรียนมัธยมตัวอย่างวิทยา', 'request', null, 'pending', {}],
]
const times = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i))

export const demoStaff = {
  async staff(): Promise<AdminUser[]> { await wait(); return people.filter((u) => u.role === 'super_admin' || u.role === 'platform_admin').sort((a, b) => b.role.localeCompare(a.role)) },
  async verifyQueue(): Promise<AdminUser[]> { await wait(); return people.filter((u) => memberStatus(u) === 'pending').sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '')) },
  async stillWaiting(kind: 'inst' | 'member', id: string): Promise<boolean> {
    if (kind === 'inst') return (await demo.adminInstitutions('pending')).some((i) => i.id === id)
    return people.some((u) => u.id === id && memberStatus(u) === 'pending')
  },
  async manageUser(input: { action: 'delete'; user_id: string } | { action: 'verify'; user_id: string; approve: boolean }): Promise<Result<{ user_id: string }>> {
    await wait(700)
    if (input.action === 'delete') people = people.filter((u) => u.id !== input.user_id)
    else change(input.user_id, input.approve ? { verified_at: days(0), verified_by_label: 'เจ้าหน้าที่ระบบ' } : { verification_rejected_at: days(0) })
    return ok({ user_id: input.user_id })
  },
  async setSuspended(user_id: string, suspend: boolean): Promise<Result<{ user_id: string; is_active: boolean }>> {
    await wait(700)
    change(user_id, { is_active: !suspend })
    return ok({ user_id, is_active: !suspend })
  },
  async managePlatformAdmin(action: 'add' | 'remove', email: string): Promise<Result<{ user_id: string; role: AdminUser['role']; invited: boolean }>> {
    await wait(700)
    const role = action === 'add' ? 'platform_admin' : 'learner'
    const found = people.find((u) => u.email.toLowerCase() === email.toLowerCase())
    if (found) { change(found.id, { role }); return ok({ user_id: found.id, role, invited: false }) }
    if (action === 'remove') return no('not_found')
    const id = uid(5, people.length)
    people = [...people, { id, name: email, email, role, is_active: true, created_at: days(0), last_seen_at: null }]
    return ok({ user_id: id, role, invited: true })
  },
  async reviewQueue(): Promise<ReviewItem[]> { await wait(); return docs.map((d) => ({ ...d })) },
  async reviewFile(id: string, approve: boolean): Promise<Result<ReviewOutcome>> {
    await wait(approve ? 1500 : 500)
    const doc = docs.find((d) => d.id === id)
    if (!doc) return no('already_reviewed')
    if (demoRole() === 'platform_admin' && doc.owner_name === 'ปกรณ์ ศรีสุข') return no('review_own_file')
    docs = docs.filter((d) => d.id !== id)
    if (!approve) return ok({ id, review_status: 'rejected' })
    return ok(id === FAILS_FIRST ? { id, review_status: 'verified', anchor_error: 'anchor_failed' } : anchored(id))
  },
  async anchorFile(id: string): Promise<Result<ReviewOutcome>> { await wait(1200); return ok(anchored(id)) },

  async library(view: 'active' | 'trash'): Promise<LibraryFile[]> {
    await wait()
    return files.filter((f) => (f.deleted_at !== null) === (view === 'trash')).sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
  },
  async manageFile(id: string, action: 'delete' | 'restore' | 'open'): Promise<Result<{ id: string; action: string; url?: string }>> {
    await wait(500)
    if (action === 'open') return ok({ id, action, url: DEMO_ORIGINAL_URL })
    files = files.map((f) => (f.id === id ? { ...f, deleted_at: action === 'delete' ? days(0) : null, purge_at: action === 'delete' ? days(-30) : null } : f))
    return ok({ id, action })
  },

  siteLog: (source: string): SiteLogRow[] => times(132, (i) => ({ i, row: SITE[i % SITE.length]! })).filter(({ row }) => source === 'all' || row[0] === source)
    .map(({ i, row: [from, who, action, target, status, meta] }) => ({ id: `s${i}`, at: hours(i), source: from, who, action, target, status, meta })),
  audit: (): AuditRow[] => times(64, (i) => ({ id: i + 1, created_at: hours(i * 3), action: i % 3 ? 'file.verify' : 'institution.approve', actor_id: null, actor_name: 'ปกรณ์ ศรีสุข', target_type: null, target_id: null, target_label: i % 3 ? 'ผลสอบ TOEIC' : 'วิทยาลัยเทคโนโลยีตัวอย่าง', meta: null })),
  logins: (): LoginRow[] => times(40, (i) => ({ id: i + 1, created_at: hours(i * 2), email: `member${(i % 9) + 1}@example.com`, success: i % 6 !== 5, ip: '203.0.113.7', user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0' })),
  chainTxs: (): TxRow[] => times(12, (i) => ({ id: `t${i}`, created_at: days(i), kind: i % 4 === 3 ? 'revoke' : 'issue', tx_hash: `0x${String(i).padStart(64, 'a')}`, status: i === 5 ? 'failed' : 'confirmed', gas_used: 148_000 + i * 900, attempts: 1, confirmed_at: days(i) })),
  certLog: (): CertLogRow[] => demoFixtures.issued().map((c) => ({ id: c.id, created_at: c.created_at, institution: 'วิทยาลัยเทคโนโลยีตัวอย่าง', issuer: 'สุดารัตน์ วงศ์ศรี', activity_name: c.activity_name, status: c.status })),
  /** Fewer than 20 certificates left, so the low-gas warning can be seen. */
  async systemStatus(): Promise<Result<SystemStatus>> {
    await wait(700)
    return ok({ network: 'sepolia', contract_address: `0x${'c0de'.repeat(10)}`, wallet_address: `0x${'ab12'.repeat(10)}`, balance_eth: '0.0041', issues_left: 14, block: 9_412_077, chain: { ok: true, ms: 212 }, ipfs: { ok: true, ms: 640 }, checked_at: new Date().toISOString() })
  },
  async walletHistory(): Promise<WalletHistory> {
    await wait()
    return {
      address: `0x${'ab12'.repeat(10)}`, balance_eth: '0.0041', in_eth: '0.05', out_eth: '0.0459', fees_eth: '0.0459', source_ok: true,
      entries: times(8, (i) => ({ hash: `0x${String(i).padStart(64, 'b')}`, at: days(i), direction: i === 7 ? 'in' : 'out', counterparty: `0x${'c0de'.repeat(10)}`, value_eth: i === 7 ? '0.05' : '0', fee_eth: i === 7 ? '0' : '0.0021', ok: i !== 2, purpose: i === 7 ? 'deposit' : 'issue' })),
    }
  },
  people: () => people,
}
````

`apps/web/src/lib/messages.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/lib/messages.ts
+++ b/apps/web/src/lib/messages.ts
@@ -45,5 +45,7 @@ export const MESSAGES: Record<string, Msg> = {
   upload_all_failed: { title: 'อัปโหลดไม่สำเร็จ', detail: 'ทุกไฟล์ในรอบนี้อัปโหลดไม่ได้', action: 'ดูสาเหตุของแต่ละไฟล์ในรายการ แก้แล้วกดอัปโหลดอีกครั้ง' },
   review_own_file: { title: 'ตรวจไฟล์ของตัวเองไม่ได้', detail: 'ไฟล์ที่คุณอัปโหลดต้องให้เจ้าหน้าที่คนอื่นตรวจ', action: 'ให้เจ้าหน้าที่ระบบคนอื่นตรวจไฟล์นี้' },
-  already_reviewed: { title: 'เอกสารนี้ถูกตรวจไปแล้ว', detail: 'มีเจ้าหน้าที่ตรวจเอกสารนี้ก่อนหน้า', action: 'รีเฟรชรายการคำขอ' },
+  already_reviewed: { title: 'รายการนี้ถูกตรวจไปแล้ว', detail: 'มีเจ้าหน้าที่ตรวจรายการนี้ก่อนหน้า ระบบโหลดรายการใหม่ให้แล้ว' },
+  issuer_tx_pending: { title: 'ธุรกรรมเดิมของสถาบันนี้ยังไม่เสร็จ', detail: 'ระบบยังไม่ได้เปลี่ยนสถานะ รายการนี้ยังอยู่', action: 'ลองใหม่ในอีกสักครู่' },
+  not_verified: { title: 'เอกสารนี้ไม่ผ่านการตรวจสอบ', detail: 'บันทึกลงบล็อกเชนได้เฉพาะเอกสารที่ผ่านการตรวจสอบ' },
   anchor_failed: { title: 'บันทึกลงบล็อกเชนไม่สำเร็จ', detail: 'เอกสารผ่านการตรวจสอบแล้ว แต่การเก็บไฟล์หรือบันทึกบนบล็อกเชนยังไม่เสร็จ อาจเพราะเครือข่ายช้าหรือค่าแก๊สไม่พอ', action: 'กดลองอีกครั้ง หรือตรวจยอดค่าแก๊สที่หน้าตั้งค่าระบบ' },
   file_changed: { title: 'ไฟล์ไม่ตรงกับที่อัปโหลด', detail: 'ลายนิ้วมือของไฟล์ไม่ตรงกับตอนอัปโหลด จึงบันทึกลงบล็อกเชนไม่ได้', action: 'ให้เจ้าของอัปโหลดไฟล์ใหม่' },
````

`apps/web/src/features/auth/DemoPicker.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/auth/DemoPicker.tsx
+++ b/apps/web/src/features/auth/DemoPicker.tsx
@@ -7,4 +7,5 @@ const START: Record<DemoRole, string> = {
   institution_admin: `/institution/${DEMO_INST_ID}/certificates`,
   platform_admin: '/admin/dashboard',
+  super_admin: '/admin/dashboard',
 }
 
@@ -12,5 +13,5 @@ const START: Record<DemoRole, string> = {
 export function DemoPicker({ staffOnly = false }: { staffOnly?: boolean }) {
   const navigate = useNavigate()
-  const roles = DEMO_ROLES.filter((r) => (staffOnly ? r.role === 'platform_admin' : r.role !== 'platform_admin'))
+  const roles = DEMO_ROLES.filter((r) => START[r.role].startsWith('/admin/') === staffOnly)
   return (
     <div className="flex flex-col gap-4">
````

`apps/web/src/services/admin.ts` (replace the whole file):

````ts
import { DEMO, demo, demoFixtures } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import { CHECKED_ROLES } from '../lib/memberStatus'
import { supabase } from '../lib/supabase'
import type { Result } from '../features/auth/session'
import type { Database } from '../types/database'
import { callApi } from './api'
import type { InstStatus } from './institutions'
import { readAll } from './readAll'

export type AdminInstitution = {
  id: string; name: string; address: string; contact_email: string | null; website: string | null
  status: InstStatus; created_at: string | null; approved_at: string | null; logo_url?: string | null
  /** null = never registered as an issuer on chain (e.g. seeded straight to approved); issuing fails until approved again. */
  wallet_address?: string | null
  /** The open verification request, if any (0001 verification_requests). */
  request: { id: string; created_at: string | null } | null
}
export type ApprovalResult = { id: string; status: 'approved' | 'suspended'; tx_hash: string | null }

/** Every institution, newest first. Staff read institutions and verification_requests through RLS "staff read" (0001); writes go through the API. */
export async function listInstitutionsForAdmin(status?: InstStatus): Promise<AdminInstitution[]> {
  if (DEMO) return demo.adminInstitutions(status)
  const rows = await readAll((from, to) => {
    const q = supabase.from('institutions')
      .select('id, name, address, contact_email, website, status, created_at, approved_at, logo_url, wallet_address, verification_requests(id, status, created_at)', { count: 'exact' })
    return (status ? q.eq('status', status) : q).order('created_at').order('id').range(from, to)
  })
  return rows.map(({ verification_requests, ...i }) => {
    const open = verification_requests.find((r) => r.status === 'pending')
    return { ...i, request: open ? { id: open.id, created_at: open.created_at } : null }
  }).reverse()
}

/** approve-institution (docs/api.md): approve = false stops the institution (0001 has no "rejected" status, D-030). */
export async function setInstitutionApproval(institution_id: string, approve: boolean, reason?: string): Promise<Result<ApprovalResult>> {
  if (DEMO) return demo.setInstitutionApproval(institution_id, approve)
  const r = await callApi<ApprovalResult>('approve-institution', reason ? { institution_id, approve, reason } : { institution_id, approve })
  // The catalogue's chain_pending is about certificates.
  return !r.ok && r.code === 'chain_pending' ? { ok: false, code: 'issuer_tx_pending' } : r
}

// ===== /admin/users and /admin/admins (D-037) — staff read profiles through RLS "staff read"; writes go through the API =====

type UserRole = Database['public']['Enums']['user_role']
export type AdminUser = {
  id: string; name: string; email: string; role: UserRole; is_active: boolean; created_at: string | null; last_seen_at: string | null
  avatar_url?: string | null; verified_at?: string | null; verification_rejected_at?: string | null; university?: string | null; verified_by_label?: string | null
}
const USER_COLS = 'id, first_name, last_name, email, role, is_active, created_at, last_seen_at, avatar_url, verified_at, verification_rejected_at, university, verified_by_label'
const toUser = <T extends { first_name: string | null; last_name: string | null; email: string }>({ first_name, last_name, ...u }: T) =>
  ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email })

export async function listUsers(opts: { search?: string; role?: UserRole } = {}): Promise<AdminUser[]> {
  if (DEMO) return demoFixtures.people().map(({ profile: p, joined_at }) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, role: p.role, is_active: p.is_active, created_at: joined_at, last_seen_at: null })).filter((u) => (!opts.role || u.role === opts.role) && (!opts.search || `${u.name} ${u.email}`.includes(opts.search.trim())))
  let q = supabase
    .from('profiles')
    .select('id, first_name, last_name, email, role, is_active, created_at, last_seen_at, avatar_url, verified_at, university, verified_by_label')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(300)
  if (opts.role) q = q.eq('role', opts.role)
  const s = opts.search?.trim().replace(/[%_,()]/g, ' ')
  if (s) q = q.or(`email.ilike.%${s}%,first_name.ilike.%${s}%,last_name.ilike.%${s}%`)
  const { data, error } = await q
  if (error) throw error
  return data.map(({ first_name, last_name, ...u }) => ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email }))
}

export async function listStaff(): Promise<AdminUser[]> {
  if (DEMO) return demoStaff.staff()
  const { data, error } = await supabase
    .from('profiles')
    .select(USER_COLS)
    .in('role', ['platform_admin', 'super_admin'])
    .is('deleted_at', null)
    .order('role', { ascending: false })
    .order('created_at')
  if (error) throw error
  return data.map(toUser)
}

/** Book figs 45–48: every member waiting for staff verification (not yet verified, not rejected, still active), longest waiting first. */
export async function listVerifyQueue(): Promise<AdminUser[]> {
  if (DEMO) return demoStaff.verifyQueue()
  const rows = await readAll((from, to) => supabase.from('profiles').select(USER_COLS, { count: 'exact' })
    .in('role', CHECKED_ROLES).is('verified_at', null).is('verification_rejected_at', null).is('deleted_at', null).eq('is_active', true)
    .order('created_at').order('id').range(from, to))
  return rows.map(toUser)
}

/**
 * Whether nobody has answered this request yet. The API takes a second answer to a member or an institution and replaces the first,
 * and rejecting an institution that was approved meanwhile stops it and revokes its right on chain. So look right before answering.
 */
export async function stillWaiting(kind: 'inst' | 'member', id: string): Promise<boolean> {
  if (DEMO) return demoStaff.stillWaiting(kind, id)
  if (kind === 'inst') {
    const { data, error } = await supabase.from('institutions').select('status').eq('id', id).maybeSingle()
    if (error) throw error
    return data?.status === 'pending'
  }
  const { data, error } = await supabase.from('profiles').select('verified_at, verification_rejected_at').eq('id', id).is('deleted_at', null).maybeSingle()
  if (error) throw error
  return data !== null && !data.verified_at && !data.verification_rejected_at
}

/** manage-user (D-042): soft-delete an account, or answer a member's verification request. */
export function manageUser(input: { action: 'delete'; user_id: string } | { action: 'verify'; user_id: string; approve: boolean }): Promise<Result<{ user_id: string }>> {
  if (DEMO) return demoStaff.manageUser(input)
  return callApi('manage-user', input)
}

/** Short display id from the book's cards ("ID : S001"): last 6 hex digits of the uuid. */
export const shortId = (id: string) => id.replace(/-/g, '').slice(-6).toUpperCase()

export function setUserSuspended(user_id: string, suspend: boolean, reason?: string): Promise<Result<{ user_id: string; is_active: boolean }>> {
  if (DEMO) return demoStaff.setSuspended(user_id, suspend)
  return callApi('suspend-user', reason ? { user_id, suspend, reason } : { user_id, suspend })
}

export function managePlatformAdmin(action: 'add' | 'remove', email: string): Promise<Result<{ user_id: string; role: UserRole; invited: boolean }>> {
  if (DEMO) return demoStaff.managePlatformAdmin(action, email)
  return callApi('manage-platform-admin', { action, email })
}

// ===== D-046 document review (uploaded files) =====
export type ReviewItem = {
  id: string; title: string | null; mime_type: string | null; size_bytes: number; created_at: string | null
  owner_id: string; owner_name: string; owner_avatar: string | null; url: string | null
}
/** The API sends at most this many, longest waiting first; a full list may have more behind it. */
export const REVIEW_LIMIT = 100
export async function listReviewQueue(): Promise<ReviewItem[]> {
  if (DEMO) return demoStaff.reviewQueue()
  const r = await callApi<{ items: ReviewItem[] }>('review-file', { action: 'list' })
  if (!r.ok) throw new Error(r.code)
  return r.data.items
}
export type AnchorOutcome = { certificate_id: string; status: string; tx_hash: string | null; cid: string | null; doc_hash: string }
export type ReviewOutcome = { id: string; review_status: 'verified' | 'rejected'; anchor?: AnchorOutcome; anchor_error?: string }
/** D-047: retry putting a verified file on chain. */
export function anchorFile(id: string): Promise<Result<ReviewOutcome>> {
  if (DEMO) return demoStaff.anchorFile(id)
  return callApi('review-file', { action: 'anchor', id })
}
export function reviewFile(id: string, approve: boolean, note?: string): Promise<Result<ReviewOutcome>> {
  if (DEMO) return demoStaff.reviewFile(id, approve)
  return callApi('review-file', note ? { action: 'decide', id, approve, note } : { action: 'decide', id, approve })
}
````

`apps/web/src/features/admin/requests.ts` (new file):

````ts
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { Result } from '../auth/session'
import {
  listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, REVIEW_LIMIT, reviewFile, setInstitutionApproval, stillWaiting,
  type AdminInstitution, type AdminUser, type ReviewItem,
} from '../../services/admin'

/** Something staff have to answer: an uploaded document, an institution, or a member nobody has checked yet. */
export type Req = { kind: 'doc'; doc: ReviewItem } | { kind: 'inst'; inst: AdminInstitution } | { kind: 'member'; user: AdminUser }
export type Kind = Req['kind']
export type Tab = 'all' | Kind
export const KINDS: Kind[] = ['doc', 'inst', 'member']
export const TABS: Tab[] = ['all', ...KINDS]
export const KIND_LABEL: Record<Kind, string> = { doc: 'เอกสาร', inst: 'สถาบัน', member: 'สมาชิก' }

export const idOf = (r: Req) => (r.kind === 'doc' ? r.doc.id : r.kind === 'inst' ? r.inst.id : r.user.id)
export const nameOf = (r: Req) => (r.kind === 'doc' ? r.doc.title || 'ไฟล์ไม่มีชื่อ' : r.kind === 'inst' ? r.inst.name : r.user.name)
export const sinceOf = (r: Req) => (r.kind === 'doc' ? r.doc.created_at : r.kind === 'inst' ? r.inst.request?.created_at ?? r.inst.created_at : r.user.created_at)

/** Calendar days since then. */
export function daysSince(iso: string | null, now = new Date()): number {
  if (!iso) return 0
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.max(0, Math.round((midnight(now) - midnight(new Date(iso))) / 86_400_000))
}
export const waited = (r: Req) => { const n = daysSince(sinceOf(r)); return n === 0 ? 'วันนี้' : `รอ ${n.toLocaleString('th-TH')} วัน` }

/** An address staff can open. Null for anything that is not a web address. */
export function siteOf(website: string | null): { href: string; host: string } | null {
  if (!website) return null
  try {
    const { href, host } = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`)
    return { href, host }
  } catch {
    return null
  }
}

// The documents come with links that last 10 minutes, so every read asks the API for all of them again.
const EVERY = 5 * 60_000
const LINK_LIFE = 9 * 60_000
const keyFor = (kind: Kind) => ['admin-requests', kind]
const docQuery = { queryKey: keyFor('doc'), queryFn: async () => (await listReviewQueue()).map((doc): Req => ({ kind: 'doc', doc })) }

export type Count = { n: number; more: boolean }
/** Null, so that nothing is shown, while a total is not known: a zero would say there is no work. */
export const countText = (c: Count | null) => (c ? `${c.n.toLocaleString('th-TH')}${c.more ? '+' : ''}` : null)

/** Everything that waits, longest first. The menu, ภาพรวม and the page itself share what was loaded. */
export function useRequests(enabled = true) {
  const qc = useQueryClient()
  const often = { enabled, staleTime: EVERY, refetchInterval: EVERY, refetchOnWindowFocus: true }
  const parts = {
    doc: useQuery({ ...docQuery, ...often }),
    inst: useQuery({ queryKey: keyFor('inst'), queryFn: async () => (await listInstitutionsForAdmin('pending')).map((inst): Req => ({ kind: 'inst', inst })), ...often }),
    member: useQuery({ queryKey: keyFor('member'), queryFn: async () => (await listVerifyQueue()).map((user): Req => ({ kind: 'member', user })), ...often }),
  }
  const reqs = KINDS.flatMap((k) => parts[k].data ?? []).sort((a, b) => (sinceOf(a) ?? '').localeCompare(sinceOf(b) ?? ''))
  /** Not loaded, and nothing older to show instead. */
  const missing = KINDS.filter((k) => parts[k].isLoadingError)
  const count = (tab: Tab): Count | null => {
    if (KINDS.some((k) => (tab === 'all' || tab === k) && !parts[k].data)) return null
    return { n: reqs.filter((r) => tab === 'all' || r.kind === tab).length, more: tab !== 'inst' && tab !== 'member' && (parts.doc.data?.length ?? 0) >= REVIEW_LIMIT }
  }
  return {
    reqs, missing, count,
    loading: KINDS.some((k) => parts[k].isPending),
    forbidden: missing.some((k) => parts[k].error?.message === 'forbidden'),
    retry: () => Promise.all(missing.map((k) => parts[k].refetch())),
    /** Takes answered requests out at once, then reads the lists again. */
    settle: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: ['admin-requests'] })
      qc.setQueriesData<Req[]>({ queryKey: ['admin-requests'] }, (all) => all?.filter((r) => !ids.includes(idOf(r))))
      void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    },
  }
}

/** The link to a waiting document's file, asked for again when it is about to run out. */
export async function freshUrl(qc: QueryClient, id: string): Promise<Result<string>> {
  const all = await qc.fetchQuery({ ...docQuery, staleTime: LINK_LIFE })
  const url = all.find((r) => idOf(r) === id)
  return url?.kind === 'doc' && url.doc.url ? { ok: true, data: url.doc.url } : { ok: false, code: 'file_unavailable' }
}

/** `unrecorded`: the document passed, but is not on the blockchain (the code says why). It has left the queue, so only this page can try again. */
export type Answered = Result<{ unrecorded: string | null }>
const LOST = new Set(['network_error', 'internal_error'])
/** Documents this person passed without hearing back. Answered already, on the next try, then means by them. */
const unsure = new Set<string>()

/** Sends one answer. Never throws. */
export async function answer(r: Req, approve: boolean, reason: string): Promise<Answered> {
  const id = idOf(r)
  try {
    if (r.kind === 'doc') {
      const res = await reviewFile(id, approve, approve ? undefined : reason)
      if (res.ok) return { ok: true, data: { unrecorded: approve && !res.data.anchor ? res.data.anchor_error ?? 'anchor_failed' : null } }
      // The reply was lost, but the answer may be saved. Then the document has left the queue, and trying the second half again is safe.
      if (approve && LOST.has(res.code)) unsure.add(id)
      else if (!(approve && res.code === 'already_reviewed')) return res
      const saved = unsure.has(id) && (res.code === 'already_reviewed' || !(await listReviewQueue()).some((d) => d.id === id))
      return saved ? { ok: true, data: { unrecorded: 'anchor_failed' } } : res
    }
    if (!(await stillWaiting(r.kind, id))) return { ok: false, code: 'already_reviewed' }
    const res = r.kind === 'inst' ? await setInstitutionApproval(id, approve, approve ? undefined : reason) : await manageUser({ action: 'verify', user_id: id, approve })
    return res.ok ? { ok: true, data: { unrecorded: null } } : res
  } catch {
    return { ok: false, code: 'network_error' }
  }
}

export type BatchEnd = { done: number; failed: { req: Req; code: string }[]; unrecorded: { req: Req; code: string }[]; waiting: Req[] }
const ORDER: Record<Kind, number> = { member: 0, inst: 1, doc: 2 }
/** Documents last: they need no identity check, so they cannot outlive one. */
export const inOrder = (list: Req[]) => [...list].sort((a, b) => ORDER[a.kind] - ORDER[b.kind])

/** Answers one request after the other. Call it with the identity confirmed; when that runs out on the way it is asked for again. */
export async function answerAll(list: Req[], approve: boolean, reason: string, io: { ensure: () => Promise<boolean>; stopped: () => boolean; onStep: (n: number, r: Req) => void }): Promise<BatchEnd> {
  const end: BatchEnd = { done: 0, failed: [], unrecorded: [], waiting: [] }
  for (const [i, req] of list.entries()) {
    if (io.stopped()) return { ...end, waiting: list.slice(i) }
    io.onStep(i + 1, req)
    let res = await answer(req, approve, reason)
    if (!res.ok && res.code === 'reauth_required') {
      if (!(await io.ensure().catch(() => false)) || io.stopped()) return { ...end, waiting: list.slice(i) }
      res = await answer(req, approve, reason)
      if (!res.ok && res.code === 'reauth_required') return { ...end, waiting: list.slice(i) } // not accepted a second time: the rest would only ask again
    }
    if (!res.ok) end.failed.push({ req, code: res.code })
    else {
      end.done += 1
      if (res.data.unrecorded) end.unrecorded.push({ req, code: res.data.unrecorded })
    }
  }
  return end
}
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/admin src/services src/features/auth
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 754 after this task.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/memberStatus.ts apps/web/src/lib/demo.ts apps/web/src/lib/demoStaff.ts apps/web/src/lib/messages.ts apps/web/src/features/auth/DemoPicker.tsx apps/web/src/services/admin.ts apps/web/src/features/admin/requests.ts apps/web/src/features/admin/requests.test.ts
git commit -m "feat(web): read everything that waits for staff, and answer it one after the other" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: The request page

The list on the left, the open request on the right (spec §4). On a phone the open request has the whole screen, and Back returns to the same place in the list. What is open is in the address (`?tab=`, `?id=`). The question before an answer is in the same panel; only the identity check is a dialog.

A document that passed but did not reach the blockchain stays in a strip above the list until it is recorded or the page is left. No other page can try it again, so leaving asks first.

`Question`, `useAsk`, `Face`, `Facts` and `Outside` are used again by the panels of Task 4. `ReviewDialog.tsx` stays until then, because the old institution page still opens it.

**Files:**
- Create: `apps/web/src/lib/useWide.ts`, `apps/web/src/components/ui/FilterChips.tsx`, `apps/web/src/components/ui/LoadError.tsx`, `apps/web/src/features/admin/parts.tsx`, `apps/web/src/features/admin/Question.tsx`, `apps/web/src/features/admin/RequestThumb.tsx`, `apps/web/src/features/admin/RequestDetail.tsx`, `apps/web/src/features/admin/RequestBatch.tsx`
- Modify: `apps/web/src/lib/messages.ts`, `apps/web/src/features/me/Picture.tsx`, `apps/web/src/features/admin/RequestsPage.tsx`
- Test: `apps/web/src/features/admin/RequestsPage.test.tsx`, `apps/web/src/features/admin/admin.test.tsx`

**Interfaces:**
- Consumes: everything `features/admin/requests.ts` exports (Task 2); `LeaveGuard why` (Task 1); `focusHeading` (`lib/focus.ts`), `StickyActions`, `Picture`.
- Produces:
  - `lib/useWide.ts`: `useWide(): boolean`, true from `lg` up.
  - `components/ui/FilterChips.tsx`: `FilterChips<T>({ label, value, chips: { id, label, count }[], onChange, disabled? })`, `CountMark`.
  - `components/ui/LoadError.tsx`: `LoadError({ code?, onRetry })`.
  - `features/admin/Question.tsx`: `useAsk<K>()` → `{ ask, close, opener(kind) }`, `Question({ title, children?, yes, danger?, doing?, reason?, onYes, onNo })`; `onYes` resolves to a message code, or null when it is done.
  - `features/admin/parts.tsx`: `Face({ user? | inst?, className? })`, `Facts({ rows })`, `Outside({ href, children })`.
  - `features/admin/RequestDetail.tsx`: `RequestDetail`, and `TEXT[kind]['approve' | 'reject']` = `{ title, note?, reason?, doing }`.
  - `Picture` has `failed?: ReactNode` and `linkLife?: number`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/admin/RequestsPage.test.tsx` (new file):

````tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { anchorFile, listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, stillWaiting, type AdminInstitution, type AdminUser, type ReviewItem } from '../../services/admin'
import { Toaster } from '../../components/ui/Toaster'
import { RequestsPage } from './RequestsPage'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), listReviewQueue: vi.fn(), listVerifyQueue: vi.fn(), stillWaiting: vi.fn(),
  setInstitutionApproval: vi.fn(), manageUser: vi.fn(), reviewFile: vi.fn(), anchorFile: vi.fn(),
}))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
const inst = (over: Partial<AdminInstitution> = {}): AdminInstitution => ({
  id: 'i1', name: 'โรงเรียนตัวอย่างวิทยา', address: 'ขอนแก่น', contact_email: 'a@school.example', website: 'https://school.example/about',
  status: 'pending', created_at: ago(9), approved_at: null, request: { id: 'r1', created_at: ago(2) }, ...over,
})
const member = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'm1', name: 'นภัสสร บุญมา', email: 'n@x.th', role: 'learner', is_active: true, created_at: ago(1), last_seen_at: null, avatar_url: null, verified_at: null, university: null, ...over,
})
const doc = (over: Partial<ReviewItem> = {}): ReviewItem => ({
  id: 'd1', title: 'ค่ายภาษา', mime_type: 'image/png', size_bytes: 2048, created_at: ago(3), owner_id: 'u1', owner_name: 'ธนกร ใจดี', owner_avatar: null, url: 'https://files.example/d1', ...over,
})

function wrap(at = '/admin/requests') {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role: 'platform_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  const router = createMemoryRouter([{ path: '/admin/requests', element: <><RequestsPage /><Toaster /></> }, { path: '/admin', element: <p>หน้าอื่น</p> }], { initialEntries: ['/admin', at], initialIndex: 1 })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return router
}
const list = () => screen.findByRole('list', { name: 'คำขอที่รอตรวจ' })
const press = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) => screen.findByRole('button', { name }).then((b) => user.click(b))
/** Whether closing the tab is held. The page's guard comes and goes in the same step, a moment after what the screen shows. */
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
/** A phone: `lg` does not match. */
const phone = () => vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', undefined) // wide
  ensure.mockResolvedValue(true)
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(listReviewQueue).mockResolvedValue([doc()])
  vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
  vi.mocked(listVerifyQueue).mockResolvedValue([member()])
  vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'm1' } })
  vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
  vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: { tx_hash: '0x2' } } } as Awaited<ReturnType<typeof reviewFile>>)
})

describe('คำขอยืนยันสถานะ: the list', () => {
  it('puts the longest wait first, opens it, and says which one is open', async () => {
    const router = wrap()
    const rows = within(await list()).getAllByRole('button')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('ค่ายภาษา'), expect.stringContaining('โรงเรียนตัวอย่างวิทยา'), expect.stringContaining('นภัสสร บุญมา')])
    expect(rows[0]).toHaveTextContent('รอ 3 วัน')
    expect(rows[1]).toHaveTextContent('school.example') // the host only
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toBeInTheDocument()
    expect(rows[0]).toHaveAttribute('aria-current', 'true')
    expect(router.state.location.search).toBe('?id=d1')
  })

  it('the filter has a count for each kind, and stays in the address', async () => {
    const user = userEvent.setup()
    const router = wrap()
    await list()
    const chips = within(screen.getByRole('group', { name: 'ประเภทคำขอ' }))
    expect(chips.getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด3', 'เอกสาร1', 'สถาบัน1', 'สมาชิก1'])
    await user.click(chips.getByRole('button', { name: /สมาชิก/ }))
    expect(within(await list()).getAllByRole('button')).toHaveLength(1)
    await waitFor(() => expect(router.state.location.search).toBe('?tab=member&id=m1'))
  })

  it('shows every waiting member, 50 at a time', async () => {
    vi.mocked(listVerifyQueue).mockResolvedValue(Array.from({ length: 75 }, (_, i) => member({ id: `m${i}`, name: `สมาชิก ${i}`, created_at: ago(100 - i) })))
    const user = userEvent.setup()
    wrap('/admin/requests?tab=member')
    expect(within(await list()).getAllByRole('button')).toHaveLength(50)
    await press(user, 'แสดงเพิ่ม')
    expect(within(await list()).getAllByRole('button')).toHaveLength(75)
    expect(screen.queryByRole('button', { name: 'แสดงเพิ่ม' })).toBeNull()
  })

  it('"100+" when the API sent as many documents as it can', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue(Array.from({ length: 100 }, (_, i) => doc({ id: `d${i}` })))
    wrap()
    await list()
    expect(within(screen.getByRole('group', { name: 'ประเภทคำขอ' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด102+', 'เอกสาร100+', 'สถาบัน1', 'สมาชิก1'])
  })

  it('a kind that did not load: says which, gives no total, keeps the rest and tries only that kind again', async () => {
    vi.mocked(listInstitutionsForAdmin).mockRejectedValueOnce(new Error('network_error'))
    const user = userEvent.setup()
    wrap()
    expect(await screen.findByText(/โหลดคำขอประเภทสถาบันไม่ได้/)).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'ประเภทคำขอ' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด', 'เอกสาร1', 'สถาบัน', 'สมาชิก1'])
    expect(screen.getByRole('button', { name: /นภัสสร/ })).toBeInTheDocument()
    await press(user, 'ลองอีกครั้ง')
    expect(await screen.findByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ })).toBeInTheDocument()
    expect(listReviewQueue).toHaveBeenCalledTimes(1)
  })

  it('never says there is nothing to do while a kind is missing', async () => {
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    wrap()
    expect(await screen.findByText(/โหลดคำขอประเภทเอกสารไม่ได้/)).toBeInTheDocument()
    expect(screen.queryByText('ไม่มีคำขอที่รอการยืนยัน')).toBeNull()
  })

  it('an address of a request that is no longer waiting says so', async () => {
    const user = userEvent.setup()
    wrap('/admin/requests?id=gone')
    expect(await screen.findByText('ไม่พบคำขอนี้ในรายการที่รอ')).toBeInTheDocument()
    await press(user, 'เปิดรายการแรก')
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toBeInTheDocument()
  })
})

describe('คำขอยืนยันสถานะ: one answer', () => {
  it('passing a document asks in the panel, then opens the next request with the focus on its name', async () => {
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    const ask = screen.getByRole('heading', { name: 'ยืนยันเอกสารนี้หรือไม่' })
    expect(ask).toHaveFocus()
    expect(screen.getByText(/บันทึกแล้วย้อนกลับไม่ได้/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(reviewFile).toHaveBeenCalledWith('d1', true, undefined)
    expect(ensure).not.toHaveBeenCalled() // the API asks for no identity check here
    const next = await screen.findByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })
    expect(next).toHaveFocus()
    expect(within(await list()).queryByText('ค่ายภาษา')).toBeNull()
    expect(router.state.location.search).toBe('?id=i1')
    expect(screen.getByText(/ยืนยัน "ค่ายภาษา" แล้ว/)).toBeInTheDocument()
  })

  it('closing the question gives the focus back to the button that opened it', async () => {
    const user = userEvent.setup()
    wrap()
    await press(user, 'ปฏิเสธ ค่ายภาษา')
    await press(user, 'ยกเลิก')
    expect(screen.getByRole('button', { name: 'ปฏิเสธ ค่ายภาษา' })).toHaveFocus()
  })

  it('refusing an institution needs a reason, and the reason stays with its request', async () => {
    const user = userEvent.setup()
    wrap('/admin/requests?id=i1')
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    await press(user, 'ปฏิเสธ')
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    await user.type(screen.getByLabelText('เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)'), 'ข้อมูลติดต่อไม่ครบ')
    await press(user, /^ค่ายภาษา|ค่ายภาษา.*รอ/) // another request, and back
    await user.click(within(await list()).getByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ }))
    await press(user, 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา')
    expect(screen.getByLabelText('เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)')).toHaveValue('ข้อมูลติดต่อไม่ครบ')
    await press(user, 'ปฏิเสธ')
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ข้อมูลติดต่อไม่ครบ')
  })

  it('identity not confirmed: nothing is sent, and the question stays', async () => {
    ensure.mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
    expect(manageUser).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'ยืนยันสถานะสมาชิกนี้หรือไม่' })).toBeInTheDocument()
  })

  it('a member somebody answered in the meantime is not answered again', async () => {
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/requests?tab=member&id=m1')
    await press(user, 'ปฏิเสธ นภัสสร บุญมา')
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    await press(user, 'ปฏิเสธ')
    expect(await screen.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(manageUser).not.toHaveBeenCalled()
    expect(await screen.findByText('ไม่มีคำขอประเภทสมาชิกที่รอการยืนยัน')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('while it is sent the other requests cannot be opened, and leaving asks first', async () => {
    let done = (_: Awaited<ReturnType<typeof manageUser>>) => {}
    vi.mocked(manageUser).mockReturnValue(new Promise((r) => { done = r }))
    const user = userEvent.setup()
    const router = wrap('/admin/requests?id=m1')
    await press(user, 'ยืนยัน นภัสสร บุญมา')
    await press(user, 'ยืนยัน')
    for (const row of within(await list()).getAllByRole('button')) expect(row).toBeDisabled()
    await waitFor(() => expect(leaving()).toBe(true))
    act(() => { void router.navigate('/admin') })
    expect(await screen.findByRole('dialog', { name: 'กำลังส่งคำตอบอยู่' })).toBeInTheDocument()
    await press(user, 'อยู่หน้านี้ต่อ')
    await act(async () => done({ ok: true, data: { user_id: 'm1' } }))
    expect(await screen.findByRole('heading', { level: 2, name: 'ค่ายภาษา' })).toHaveFocus()
  })

  it('nobody passes a document of their own', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue([doc({ owner_id: 'staff' })])
    const user = userEvent.setup()
    wrap()
    expect(await screen.findByText('คุณอัปโหลดเอกสารนี้เอง ต้องให้เจ้าหน้าที่คนอื่นตรวจ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ยืนยัน/ })).toBeNull()
    await press(user, 'เลือกหลายรายการ')
    expect(within(await list()).getByRole('checkbox', { name: /ค่ายภาษา/ })).toBeDisabled()
  })
})

describe('a document that passed but is not on the blockchain', () => {
  const passed = { ok: true, data: { id: 'd1', review_status: 'verified', anchor: null, anchor_error: 'chain_unavailable' } } as unknown as Awaited<ReturnType<typeof reviewFile>>
  it('stays above the list until it is recorded, and leaving asks first', async () => {
    vi.mocked(reviewFile).mockResolvedValue(passed)
    vi.mocked(anchorFile).mockResolvedValueOnce({ ok: false, code: 'chain_unavailable' }).mockResolvedValueOnce({ ok: true, data: { tx_hash: '0x3' } } as unknown as Awaited<ReturnType<typeof anchorFile>>)
    const user = userEvent.setup()
    const router = wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    await press(user, 'ยืนยัน')
    const strip = within(await screen.findByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' }))
    await user.click(within(await list()).getByRole('button', { name: /นภัสสร/ })) // other requests stay open to use
    act(() => { void router.navigate('/admin') })
    await press(user, 'อยู่หน้านี้ต่อ')
    await user.click(strip.getByRole('button', { name: 'ลองอีกครั้ง ค่ายภาษา' }))
    expect(strip.getByText('ค่ายภาษา')).toBeInTheDocument()
    await user.click(strip.getByRole('button', { name: 'ลองอีกครั้ง ค่ายภาษา' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toBeNull())
    await waitFor(() => expect(leaving()).toBe(false))
    await act(() => router.navigate('/admin'))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
  })

  it('a lost reply is not a refusal: the document has left the queue, so only the recording is left', async () => {
    vi.mocked(reviewFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap()
    await press(user, 'ยืนยัน ค่ายภาษา')
    vi.mocked(listReviewQueue).mockResolvedValue([])
    await press(user, 'ยืนยัน')
    expect(await screen.findByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toHaveTextContent('ค่ายภาษา')
  })
})

describe('on a phone', () => {
  it('a request has the screen, and Back returns to its place in the list', async () => {
    phone()
    const user = userEvent.setup()
    const router = wrap()
    expect(await list()).toBeInTheDocument()
    expect(router.state.location.search).toBe('') // nothing opens by itself
    await user.click(screen.getByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'โรงเรียนตัวอย่างวิทยา' })).toHaveFocus()
    expect(screen.getByText('2 จาก 3')).toBeInTheDocument()
    await press(user, 'รายการทั้งหมด')
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.getByRole('button', { name: /โรงเรียนตัวอย่างวิทยา/ })).toHaveFocus()
  })
})

describe('เลือกหลายรายการ', () => {
  const pick = async (user: ReturnType<typeof userEvent.setup>, ...names: RegExp[]) => {
    await press(user, 'เลือกหลายรายการ')
    for (const n of names) await user.click(within(await list()).getByRole('checkbox', { name: n }))
  }

  it('one identity check, then members, institutions and documents in turn, and a summary of what came of it', async () => {
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: false, code: 'issuer_tx_pending' })
    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'd1', review_status: 'verified', anchor: null, anchor_error: 'chain_unavailable' } } as unknown as Awaited<ReturnType<typeof reviewFile>>)
    const user = userEvent.setup()
    wrap()
    await pick(user, /ค่ายภาษา/, /โรงเรียน/, /นภัสสร/)
    expect(screen.getByRole('heading', { name: 'เลือกแล้ว 3 รายการ' })).toBeInTheDocument()
    await press(user, 'ยืนยันทั้งหมด')
    await press(user, 'ยืนยันทั้งหมด')
    const end = await screen.findByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ ไม่สำเร็จ 1 รายการ' })
    expect(end).toHaveFocus()
    expect(screen.getByText('โรงเรียนตัวอย่างวิทยา: ธุรกรรมเดิมของสถาบันนี้ยังไม่เสร็จ')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })).toHaveTextContent('ค่ายภาษา')
    expect(ensure).toHaveBeenCalledTimes(1)
    const order = [manageUser, setInstitutionApproval, reviewFile].map((f) => vi.mocked(f as typeof manageUser).mock.invocationCallOrder[0])
    expect(order).toEqual([...order].sort((a, b) => a - b))
    await press(user, 'เรียบร้อย')
    expect(screen.getByRole('checkbox', { name: /โรงเรียน/ })).toBeChecked() // what failed stays ticked
  })

  it('the ticks survive another filter, and the summary counts them all', async () => {
    const user = userEvent.setup()
    wrap()
    await pick(user, /ค่ายภาษา/)
    await user.click(within(screen.getByRole('group', { name: 'ประเภทคำขอ' })).getByRole('button', { name: /สมาชิก/ }))
    await user.click(await screen.findByRole('checkbox', { name: /นภัสสร/ }))
    expect(screen.getByRole('heading', { name: 'เลือกแล้ว 2 รายการ' })).toBeInTheDocument()
  })

  it('refusing members only needs no reason; with a document among them one reason is asked for', async () => {
    const user = userEvent.setup()
    wrap()
    await pick(user, /นภัสสร/)
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.queryByRole('textbox')).toBeNull()
    await press(user, 'ยกเลิก')
    await user.click(screen.getByRole('checkbox', { name: /ค่ายภาษา/ }))
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByText('ใช้เหตุผลเดียวกันทุกรายการ')).toBeInTheDocument()
    await press(user, 'ปฏิเสธทั้งหมด')
    expect(screen.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    expect(manageUser).not.toHaveBeenCalled()
  })
})
````

`apps/web/src/features/admin/admin.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/admin/admin.test.tsx
+++ b/apps/web/src/features/admin/admin.test.tsx
@@ -8,5 +8,5 @@ import type { Session } from '@supabase/supabase-js'
 import { AuthContext, type AuthState } from '../auth/useAuth'
 import type { Profile } from '../auth/session'
-import { listInstitutionsForAdmin, listReviewQueue, listUsers, listVerifyQueue, manageUser, reviewFile, setInstitutionApproval, type AdminInstitution, type AdminUser } from '../../services/admin'
+import { listInstitutionsForAdmin, listUsers, manageUser, setInstitutionApproval, type AdminInstitution, type AdminUser } from '../../services/admin'
 import { listLibrary, manageLibraryFile, type LibraryFile } from '../../services/files'
 import { msgOf } from '../../lib/messages'
@@ -14,11 +14,9 @@ import { FilesPage } from './FilesPage'
 import { UsersPage } from './UsersPage'
 import { InstitutionsPage } from './InstitutionsPage'
-import { RequestsPage } from './RequestsPage'
 import { adminStatusLabel } from './status'
 
 vi.mock('../../services/admin', async (orig) => ({
   ...(await orig<typeof import('../../services/admin')>()),
-  listInstitutionsForAdmin: vi.fn(), setInstitutionApproval: vi.fn(), listVerifyQueue: vi.fn(), manageUser: vi.fn(), listUsers: vi.fn(), setUserSuspended: vi.fn(),
-  listReviewQueue: vi.fn(), reviewFile: vi.fn(),
+  listInstitutionsForAdmin: vi.fn(), setInstitutionApproval: vi.fn(), manageUser: vi.fn(), listUsers: vi.fn(), setUserSuspended: vi.fn(),
 }))
 vi.mock('../../services/files', () => ({ listLibrary: vi.fn(), manageLibraryFile: vi.fn() }))
@@ -48,6 +46,4 @@ beforeEach(() => {
   vi.clearAllMocks()
   ensure.mockResolvedValue(true)
-  vi.mocked(listVerifyQueue).mockResolvedValue([])
-  vi.mocked(listReviewQueue).mockResolvedValue([])
 })
 
@@ -60,100 +56,4 @@ describe('adminStatusLabel', () => {
 })
 
-describe('/admin/requests (book figs 45–48)', () => {
-  it('lists members and institutions waiting for verification', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
-    vi.mocked(listVerifyQueue).mockResolvedValue([member()])
-    wrap(<RequestsPage />)
-    expect(await screen.findByText('โรงเรียนตัวอย่างวิทยา')).toBeInTheDocument()
-    expect(await screen.findByText('ธนกร ศรีวัฒน์')).toBeInTheDocument()
-    expect(listInstitutionsForAdmin).toHaveBeenCalledWith('pending')
-  })
-
-  it('confirms an institution after reauth and shows the book result popup', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
-    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
-    const user = userEvent.setup()
-    wrap(<RequestsPage />)
-    await user.click(await screen.findByRole('button', { name: 'ยืนยัน โรงเรียนตัวอย่างวิทยา' }))
-    const dialog = screen.getByRole('dialog', { name: 'ยืนยันสถานะสถาบัน' })
-    await user.click(within(dialog).getByRole('button', { name: 'ยืนยัน' }))
-    expect(ensure).toHaveBeenCalled()
-    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
-    const done = await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })
-    expect(within(done).getByRole('button', { name: 'เรียบร้อย' })).toBeInTheDocument()
-  })
-
-  it('rejecting an institution needs a reason', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
-    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: null } })
-    const user = userEvent.setup()
-    wrap(<RequestsPage />)
-    await user.click(await screen.findByRole('button', { name: 'ปฏิเสธ โรงเรียนตัวอย่างวิทยา' }))
-    const dialog = screen.getByRole('dialog', { name: 'ปฏิเสธคำขอยืนยันสถานะ' })
-    await user.click(within(dialog).getByRole('button', { name: 'ปฏิเสธ' }))
-    expect(within(dialog).getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
-    expect(setInstitutionApproval).not.toHaveBeenCalled()
-    await user.type(within(dialog).getByLabelText('เหตุผล'), 'ข้อมูลติดต่อไม่ครบ')
-    await user.click(within(dialog).getByRole('button', { name: 'ปฏิเสธ' }))
-    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ข้อมูลติดต่อไม่ครบ')
-  })
-
-  it('stops when reauth is cancelled', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
-    ensure.mockResolvedValue(false)
-    const user = userEvent.setup()
-    wrap(<RequestsPage />)
-    await user.click(await screen.findByRole('button', { name: 'ยืนยัน โรงเรียนตัวอย่างวิทยา' }))
-    const dialog = screen.getByRole('dialog', { name: 'ยืนยันสถานะสถาบัน' })
-    await user.click(within(dialog).getByRole('button', { name: 'ยืนยัน' }))
-    expect(setInstitutionApproval).not.toHaveBeenCalled()
-    expect(within(dialog).getByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
-  })
-
-  it('เลือกหลายรายการ: one summary and one reauth, then each request in turn', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
-    vi.mocked(listVerifyQueue).mockResolvedValue([member()])
-    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x1' } })
-    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: 'x' } })
-    const user = userEvent.setup()
-    wrap(<RequestsPage />)
-    await user.click(await screen.findByRole('button', { name: 'เลือกหลายรายการ' }))
-    await user.click(screen.getByLabelText('เลือก โรงเรียนตัวอย่างวิทยา'))
-    await user.click(screen.getByLabelText('เลือก ธนกร ศรีวัฒน์'))
-    await user.click(screen.getByRole('button', { name: 'เสร็จสิ้น (2)' }))
-    await user.click(within(screen.getByRole('dialog', { name: 'สรุปรายการที่เลือก 2 รายการ' })).getByRole('button', { name: 'ยืนยันทั้งหมด' }))
-    expect(await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })).toBeInTheDocument()
-    expect(ensure).toHaveBeenCalledTimes(1)
-    expect(manageUser).toHaveBeenCalledWith({ action: 'verify', user_id: member().id, approve: true })
-    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
-  })
-
-  it('เอกสาร tab (D-046): preview, reject needs a reason, then the file leaves the queue', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst()])
-    vi.mocked(listReviewQueue).mockResolvedValue([{ id: 'f1', title: 'เกียรติบัตรค่ายภาษา', mime_type: 'image/png', size_bytes: 2048, created_at: '2026-11-28T00:00:00Z', owner_id: 'u1', owner_name: 'ธนกร ใจดี', owner_avatar: null, url: 'https://signed/x.png' }])
-    vi.mocked(reviewFile).mockResolvedValue({ ok: true, data: { id: 'f1', review_status: 'rejected' } })
-    const user = userEvent.setup()
-    wrap(<RequestsPage />)
-    await user.click(await screen.findByRole('tab', { name: /เอกสาร/ }))
-    expect(screen.queryByText('โรงเรียนตัวอย่างวิทยา')).toBeNull()
-    await user.click(screen.getByRole('button', { name: 'ดูไฟล์ เกียรติบัตรค่ายภาษา' }))
-    expect(screen.getByText(/อัปโหลดโดย ธนกร ใจดี/, { selector: 'p' })).toBeInTheDocument()
-    await user.click(within(screen.getByRole('dialog', { name: 'เกียรติบัตรค่ายภาษา' })).getByRole('button', { name: 'ปฏิเสธ' }))
-    const dlg = screen.getByRole('dialog', { name: 'ต้องการปฏิเสธเอกสารนี้หรือไม่' })
-    await user.click(within(dlg).getByRole('button', { name: 'ยืนยัน' }))
-    expect(within(dlg).getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
-    await user.type(within(dlg).getByLabelText('เหตุผล'), 'ภาพไม่ชัด')
-    await user.click(within(dlg).getByRole('button', { name: 'ยืนยัน' }))
-    expect(reviewFile).toHaveBeenCalledWith('f1', false, 'ภาพไม่ชัด')
-    expect(await screen.findByRole('dialog', { name: 'ทำการเปลี่ยนสถานะเรียบร้อย' })).toBeInTheDocument()
-  })
-
-  it('empty list says so', async () => {
-    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
-    wrap(<RequestsPage />)
-    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
-  })
-})
-
 describe('/admin/institutions (book figs 37–40)', () => {
   it('shows cards with ID and filters by status', async () => {
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/admin/RequestsPage.test.tsx
```

Expected: all 20 tests fail; the old page has cards and dialogs.

- [ ] **Step 3: Write the code**

`apps/web/src/lib/messages.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/lib/messages.ts
+++ b/apps/web/src/lib/messages.ts
@@ -38,5 +38,4 @@ export const MESSAGES: Record<string, Msg> = {
   activity_name_required: { title: 'ยังไม่ได้กรอกชื่อกิจกรรม', detail: 'ชื่อนี้จะพิมพ์บนเกียรติบัตร', action: 'กรอกชื่อกิจกรรม/หลักสูตรแล้วกดถัดไป' },
   recipient_name_required: { title: 'ยังไม่ได้กรอกชื่อผู้รับ', detail: 'ชื่อผู้รับจะพิมพ์บนเกียรติบัตร', action: 'กรอกชื่อ-นามสกุลผู้รับแล้วกดถัดไป' },
-  request_selection_required: { title: 'ยังไม่ได้เลือกรายการ', detail: 'เลือกคำขออย่างน้อย 1 รายการก่อนกดเสร็จสิ้น', action: 'ติ๊กช่องบนการ์ดที่ต้องการ' },
   batch_partial: { title: 'ดำเนินการได้ไม่ครบทุกรายการ', detail: 'บางรายการบันทึกไม่สำเร็จ รายการเหล่านั้นยังอยู่ในคำขอ', action: 'เลือกรายการที่เหลือแล้วลองอีกครั้ง' },
   not_verifiable: { title: 'บัญชีนี้ไม่ต้องยืนยันสถานะ', detail: 'บัญชีเจ้าหน้าที่ระบบไม่มีการยืนยันสถานะสมาชิก', action: 'เลือกบัญชีผู้ใช้ทั่วไป/นักเรียนแทน' },
````

`apps/web/src/lib/useWide.ts` (new file):

````ts
import { useSyncExternalStore } from 'react'

// matchMedia is missing in jsdom: tests see the wide layout unless they define it.
const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 64rem)') : null)
const subscribe = (changed: () => void) => {
  const q = query()
  q?.addEventListener('change', changed)
  return () => q?.removeEventListener('change', changed)
}

/** Tailwind's `lg` and up, for a page that behaves differently there and does not only look different. */
export const useWide = () => useSyncExternalStore(subscribe, () => query()?.matches ?? true)
````

`apps/web/src/features/me/Picture.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/me/Picture.tsx
+++ b/apps/web/src/features/me/Picture.tsx
@@ -1,4 +1,4 @@
 import { useQuery } from '@tanstack/react-query'
-import { useEffect, useRef, useState, type RefObject } from 'react'
+import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
 import { CertGlyph } from '../../components/CertThumb'
 import { Img } from '../../components/ui/Img'
@@ -21,6 +21,9 @@ function useNear(box: RefObject<HTMLElement | null>) {
 
 /** The document itself: an image as it is, a PDF as its first page. Loaded only near the screen, because each file is up to 4 MB.
- *  Until then, and when it cannot be shown, a drawing on the document's own colour. */
-export function Picture({ id, title, mime, source, className = '' }: { id: string; title: string; mime: string | null; source: () => Promise<Result<string | Blob>>; className?: string }) {
+ *  Until then, and when it cannot be shown, a drawing on the document's own colour, or `failed` where a person has to know.
+ *  `linkLife`: how long the link of `source` lasts. */
+export function Picture({ id, title, mime, source, className = '', failed, linkLife = 50 * 60_000 }: {
+  id: string; title: string; mime: string | null; source: () => Promise<Result<string | Blob>>; className?: string; failed?: ReactNode; linkLife?: number
+}) {
   const box = useRef<HTMLSpanElement>(null)
   const near = useNear(box)
@@ -37,5 +40,5 @@ export function Picture({ id, title, mime, source, className = '' }: { id: strin
     enabled: near && (pdf || Boolean(mime?.startsWith('image/'))),
     retry: false, gcTime: Infinity, meta: { quiet: true },
-    staleTime: pdf ? Infinity : 50 * 60_000, // an image is shown from its own link, which lasts an hour
+    staleTime: pdf ? Infinity : linkLife, // an image is shown from its own link
   })
   const [broken, setBroken] = useState<string>()
@@ -44,5 +47,5 @@ export function Picture({ id, title, mime, source, className = '' }: { id: strin
       {q.data && q.data !== broken
         ? <Img src={q.data} alt="" onError={() => setBroken(q.data)} className="size-full bg-surface-sunk object-contain" />
-        : <CertGlyph />}
+        : (q.isError || q.data) && failed ? failed : <CertGlyph />}
     </span>
   )
````

`apps/web/src/components/ui/FilterChips.tsx` (new file):

````tsx
/** One choice among a few filters, each with how many rows it shows. `count` null: not known, so nothing is said about it. */
export function FilterChips<T extends string>({ label, value, chips, onChange, disabled = false }: {
  label: string; value: T; chips: { id: T; label: string; count: number | string | null }[]; onChange: (id: T) => void; disabled?: boolean
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {chips.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} disabled={disabled} onClick={() => onChange(c.id)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-field bg-paper px-4 font-medium transition-colors duration-150 enabled:hover:bg-surface disabled:cursor-not-allowed aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:enabled:hover:bg-primary-hover">
          {c.label}
          {c.count !== null && <CountMark>{typeof c.count === 'number' ? c.count.toLocaleString('th-TH') : c.count}</CountMark>}
        </button>
      ))}
    </div>
  )
}

/** A number on mint, readable on every ground of both themes. */
export const CountMark = ({ children }: { children: string }) => <span className="rounded-sm bg-mint px-2 leading-relaxed text-deep tabular">{children}</span>
````

`apps/web/src/components/ui/LoadError.tsx` (new file):

````tsx
import { focusHeading } from '../../lib/focus'
import { Button } from './Button'
import { FormError } from './FormError'

/** A part of a page that could not be loaded: what went wrong, and one button that tries only that part again. */
export function LoadError({ code = 'network_error', onRetry }: { code?: string; onRetry: () => Promise<unknown> }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <FormError code={code} />
      {/* forbidden stays forbidden however often it is tried */}
      {code !== 'forbidden' && <Button variant="secondary" onClick={(e) => { const b = e.currentTarget; void onRetry().then(() => focusHeading(b)) }}>ลองอีกครั้ง</Button>}
    </div>
  )
}
````

`apps/web/src/features/admin/parts.tsx` (new file):

````tsx
import { Fragment, type ReactNode } from 'react'
import { ProfileCover } from '../../components/ProfileCover'
import type { AdminInstitution, AdminUser } from '../../services/admin'

/** The picture of a person, or the logo of an institution, in the staff lists and panels. */
export function Face({ user, inst, className = 'size-11' }: { user?: Pick<AdminUser, 'name' | 'avatar_url'>; inst?: Pick<AdminInstitution, 'name' | 'logo_url'>; className?: string }) {
  return (
    <span className={`block shrink-0 overflow-hidden rounded-md border border-rule ${className}`}>
      {inst ? <ProfileCover small name={inst.name} image={inst.logo_url} fit="contain" tone="dark" /> : user && <ProfileCover small name={user.name} image={user.avatar_url} />}
    </span>
  )
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
      {rows.map(([label, value]) => <Fragment key={label}><dt className="text-ink-soft">{label}</dt><dd className="wrap-anywhere">{value}</dd></Fragment>)}
    </dl>
  )
}

/** A link to somebody else's page. */
export const Outside = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="-my-2 inline-flex min-h-11 items-center wrap-anywhere underline">{children}</a>
)
````

`apps/web/src/features/admin/Question.tsx` (new file):

````tsx
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'

/** Which question is open in a panel. Closing it unanswered gives the focus back to the button that opened it (`autoFocus`). */
export function useAsk<K extends string>() {
  const [ask, setAsk] = useState<K | null>(null)
  const [last, setLast] = useState<K | null>(null)
  return {
    ask, close: () => setAsk(null),
    opener: (k: K) => ({ autoFocus: last === k, onClick: () => { setLast(k); setAsk(k) } }),
  }
}

type Reason = { label: string; value: string; onChange: (v: string) => void; required?: boolean }

/** A question in the page or panel it is about, with no dialog on top. Its heading takes the focus; `onYes` answers with the code of what went wrong. */
export function Question({ title, children, yes, danger = false, doing, reason, onYes, onNo }: {
  title: string; children?: ReactNode; yes: string; danger?: boolean; doing?: string; reason?: Reason; onYes: () => Promise<string | null>; onNo: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const live = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { live.current = true; heading.current?.focus(); return () => { live.current = false } }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (reason?.required && !reason.value.trim()) return setError('reject_reason_required')
    setError(null)
    setBusy(true)
    const code = await onYes().catch(() => 'internal_error')
    if (!live.current) return // answered: the question is gone
    setBusy(false)
    setError(code)
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3 rounded-lg bg-surface-sunk p-4 sm:p-5">
      <h3 ref={heading} tabIndex={-1} className="text-lg">{title}</h3>
      {children}
      {reason && (
        <label className="flex flex-col gap-1">
          <span>{reason.label}</span>
          <textarea rows={3} maxLength={500} value={reason.value} readOnly={busy} aria-required={reason.required} onChange={(e) => reason.onChange(e.target.value)}
            className="rounded-md border border-field bg-paper px-4 py-2 text-base" />
        </label>
      )}
      <p role="status" className="font-medium empty:hidden">{busy && doing}</p>
      <FormError code={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>{yes}</Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={onNo}>ยกเลิก</Button>
      </div>
    </form>
  )
}
````

`apps/web/src/features/admin/RequestThumb.tsx` (new file):

````tsx
import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ReviewItem } from '../../services/admin'
import { Picture } from '../me/Picture'
import { Face } from './parts'
import { freshUrl, type Req } from './requests'

/** The file as the owner uploaded it. Its links last 10 minutes. */
export function DocFile({ doc, className, failed }: { doc: ReviewItem; className?: string; failed?: ReactNode }) {
  const qc = useQueryClient()
  return <Picture id={`review-${doc.id}`} title={doc.title ?? ''} mime={doc.mime_type} source={() => freshUrl(qc, doc.id)} linkLife={9 * 60_000} className={className} failed={failed} />
}

export function RequestThumb({ req }: { req: Req }) {
  if (req.kind === 'inst') return <Face inst={req.inst} className="size-13" />
  if (req.kind === 'member') return <Face user={req.user} className="size-13" />
  return <span className="block size-13 shrink-0 overflow-hidden rounded-md border border-rule"><DocFile doc={req.doc} className="h-full" /></span>
}
````

`apps/web/src/features/admin/RequestDetail.tsx` (new file):

````tsx
import type { ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { formatBytes } from '../me/skills'
import { Face, Facts, Outside } from './parts'
import { Question, useAsk } from './Question'
import { nameOf, siteOf, type Kind, type Req } from './requests'
import { DocFile } from './RequestThumb'

/** What each answer does. Also asked from the member list and the institution list. */
export const TEXT: Record<Kind, Record<'approve' | 'reject', { title: string; note?: string; reason?: string; doing: string }>> = {
  doc: {
    approve: { title: 'ยืนยันเอกสารนี้หรือไม่', note: 'ระบบจะเก็บไฟล์บน IPFS และบันทึกลงบล็อกเชน บันทึกแล้วย้อนกลับไม่ได้ ใช้เวลาไม่เกินประมาณ 1 นาที', doing: 'กำลังเก็บไฟล์และบันทึกลงบล็อกเชน…' },
    reject: { title: 'ปฏิเสธเอกสารนี้หรือไม่', reason: 'เหตุผล (เจ้าของจะเห็นข้อความนี้)', doing: 'กำลังบันทึก…' },
  },
  inst: {
    approve: { title: 'ยืนยันสถานะสถาบันนี้หรือไม่', note: 'สถาบันจะออกเกียรติบัตรได้ทันที ระบบจะบันทึกสิทธิ์ลงบล็อกเชน ใช้เวลาประมาณ 15–40 วินาที', doing: 'กำลังบันทึกสิทธิ์ลงบล็อกเชน…' },
    reject: { title: 'ปฏิเสธสถาบันนี้หรือไม่', reason: 'เหตุผล (ส่งให้ผู้ดูแลสถาบันทางอีเมล)', doing: 'กำลังบันทึก…' },
  },
  member: {
    approve: { title: 'ยืนยันสถานะสมาชิกนี้หรือไม่', note: 'สมาชิกจะมีเครื่องหมายผ่านการยืนยัน', doing: 'กำลังบันทึก…' },
    reject: { title: 'ปฏิเสธสมาชิกนี้หรือไม่', note: 'ยืนยันภายหลังได้จากรายชื่อสมาชิก', doing: 'กำลังบันทึก…' },
  },
}

function facts(r: Req): [string, ReactNode][] {
  if (r.kind === 'doc') return [['เจ้าของ', r.doc.owner_name], ['อัปโหลดเมื่อ', thaiDate(r.doc.created_at)], ['ไฟล์', `${r.doc.mime_type?.split('/')[1]?.toUpperCase() ?? 'ไม่ทราบชนิด'} · ${formatBytes(r.doc.size_bytes)}`]]
  if (r.kind === 'member') return [['อีเมล', r.user.email], ['บทบาท', USER_ROLE_LABEL[r.user.role]], ['สถานศึกษา', r.user.university || '—'], ['สมัครเมื่อ', thaiDate(r.user.created_at)]]
  const site = siteOf(r.inst.website)
  return [
    ['ที่อยู่', r.inst.address], ['เว็บไซต์', site ? <Outside href={site.href}>{site.host}</Outside> : r.inst.website || 'ไม่มีเว็บไซต์'],
    ['อีเมล', r.inst.contact_email ?? '—'], ['ส่งคำขอเมื่อ', thaiDate(r.inst.request?.created_at ?? r.inst.created_at)],
  ]
}

/** One request with everything there is to judge it by, and the answer below it. Mount it with a `key` for each request. */
export function RequestDetail({ req, own, reason, onReason, sending, onSend }: {
  req: Req; own: boolean; reason: string; onReason: (v: string) => void; sending: boolean; onSend: (approve: boolean) => Promise<string | null>
}) {
  const { ask, close, opener } = useAsk<'approve' | 'reject'>()
  const name = nameOf(req)
  const text = ask && TEXT[req.kind][ask]
  return (
    <>
      {req.kind === 'doc' && (
        <DocFile doc={req.doc} className="rounded-t-lg border-b border-rule lg:max-h-[26rem]" failed={<span className="max-w-[24ch] rounded-md bg-paper p-4 text-center">เปิดไฟล์ไม่ได้ ไฟล์อาจถูกลบไปแล้ว</span>} />
      )}
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          {req.kind === 'inst' && <Face inst={req.inst} className="size-16" />}
          {req.kind === 'member' && <Face user={req.user} className="size-16" />}
          <h2 id="request-name" tabIndex={-1} className="min-w-0 wrap-anywhere text-xl">{name}</h2>
        </div>
        <Facts rows={facts(req)} />
        {req.kind === 'doc' && req.doc.url && <p><Outside href={req.doc.url}>เปิดในแท็บใหม่</Outside></p>}
        {req.kind === 'inst' && <p className="text-ink-soft">เปิดเว็บไซต์และตรวจที่อยู่ก่อนยืนยันว่าสถาบันมีอยู่จริง</p>}

        {own ? <p className="rounded-md bg-surface-sunk p-4">คุณอัปโหลดเอกสารนี้เอง ต้องให้เจ้าหน้าที่คนอื่นตรวจ</p>
          : text ? (
            <Question key={ask} title={text.title} yes={ask === 'approve' ? 'ยืนยัน' : 'ปฏิเสธ'} doing={sending ? text.doing : undefined} onNo={close} onYes={() => onSend(ask === 'approve')}
              reason={text.reason ? { label: text.reason, value: reason, onChange: onReason, required: true } : undefined}>
              {text.note && <p>{text.note}</p>}
            </Question>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button {...opener('approve')} aria-label={`ยืนยัน ${name}`}>ยืนยัน</Button>
              <Button variant="secondary" {...opener('reject')} aria-label={`ปฏิเสธ ${name}`}>ปฏิเสธ</Button>
            </div>
          )}
      </div>
    </>
  )
}
````

`apps/web/src/features/admin/RequestBatch.tsx` (new file):

````tsx
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { msgOf } from '../../lib/messages'
import { Question, useAsk } from './Question'
import { answerAll, idOf, inOrder, KIND_LABEL, nameOf, type BatchEnd, type Req } from './requests'
import { RequestThumb } from './RequestThumb'

const names = (list: Req[]) => list.map(nameOf).join(', ')

/** The ticked requests, one answer for all of them, and what came of it. It keeps the list it was started on; the page may change its own. */
export function RequestBatch({ chosen, reason, onReason, ensure, onBusy, onEnd, onClose }: {
  chosen: Req[]; reason: string; onReason: (v: string) => void; ensure: () => Promise<boolean>; onBusy: (busy: boolean) => void; onEnd: (end: BatchEnd) => void; onClose: () => void
}) {
  const { ask, close, opener } = useAsk<'approve' | 'reject'>()
  const [run, setRun] = useState<{ list: Req[]; n: number } | null>(null)
  const [end, setEnd] = useState<{ approve: boolean; end: BatchEnd } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Leaving the page stops after the request that is being sent.
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  useEffect(() => { if (end) heading.current?.focus() }, [end])
  // A run outlives the render it was started in, and a new code gives a new `ensure`.
  const latest = useRef(ensure)
  useEffect(() => { latest.current = ensure }, [ensure])

  const list = run?.list ?? chosen
  /** Documents and institutions: their owners are told why, and passing them is a blockchain transaction. */
  const heavy = list.some((r) => r.kind !== 'member')
  const start = async (approve: boolean) => {
    const order = inOrder(chosen)
    if (order.some((r) => r.kind !== 'doc') && !(await ensure())) return 'reauth_required'
    if (!live.current) return null
    setRun({ list: order, n: 1 })
    onBusy(true)
    const got = await answerAll(order, approve, reason.trim(), { ensure: () => latest.current(), stopped: () => !live.current, onStep: (n) => setRun({ list: order, n }) })
    if (!live.current) return null
    onBusy(false)
    setRun(null)
    close()
    setEnd({ approve, end: got })
    onEnd(got)
    return null
  }

  if (end) {
    const { done, failed, unrecorded, waiting } = end.end
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <h2 ref={heading} tabIndex={-1} className="text-xl">{end.approve ? 'ยืนยัน' : 'ปฏิเสธ'}แล้ว {done} รายการ{failed.length > 0 && ` ไม่สำเร็จ ${failed.length} รายการ`}</h2>
        {failed.length > 0 && (
          <div>
            <p className="font-medium">ไม่สำเร็จ</p>
            <ul className="list-disc pl-6">{failed.map(({ req, code }) => <li key={idOf(req)} className="wrap-anywhere">{nameOf(req)}: {msgOf(code).title}</li>)}</ul>
          </div>
        )}
        {unrecorded.length > 0 && <p className="wrap-anywhere"><strong className="font-medium">ผ่านแล้ว แต่บันทึกลงบล็อกเชนไม่สำเร็จ:</strong> {names(unrecorded.map((u) => u.req))} ลองอีกครั้งได้จากแถบเหนือรายการ</p>}
        {waiting.length > 0 && <p className="wrap-anywhere"><strong className="font-medium">ยังไม่ได้ทำ {waiting.length} รายการ:</strong> {names(waiting)} รายการเหล่านี้ยังรออยู่</p>}
        <Button className="self-start" onClick={() => { setEnd(null); onClose() }}>เรียบร้อย</Button>
      </div>
    )
  }
  if (list.length === 0) return <p className="p-4 text-ink-soft sm:p-6">ติ๊กรายการที่ต้องการตรวจ แล้วตอบพร้อมกันได้ที่นี่</p>
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <h2 id="request-name" tabIndex={-1} className="text-xl">เลือกแล้ว {list.length} รายการ</h2>
      <ul className="flex flex-col">
        {list.map((r) => (
          <li key={idOf(r)} className="flex items-center gap-3 border-b border-rule py-3">
            <RequestThumb req={r} />
            <span className="min-w-0"><span className="block wrap-anywhere font-medium">{nameOf(r)}</span><span className="block text-ink-soft">{KIND_LABEL[r.kind]}{r.kind === 'doc' && ` · ${r.doc.owner_name}`}</span></span>
          </li>
        ))}
      </ul>
      {heavy && <p className="text-ink-soft">ระบบทำทีละรายการ เอกสารและสถาบันใช้เวลารายการละไม่เกินประมาณ 1 นาที อย่าปิดหน้านี้จนกว่าจะเสร็จ</p>}
      {ask ? (
        <Question key={ask} title={`${ask === 'approve' ? 'ยืนยัน' : 'ปฏิเสธ'}ทั้ง ${list.length} รายการหรือไม่`} yes={ask === 'approve' ? 'ยืนยันทั้งหมด' : 'ปฏิเสธทั้งหมด'}
          doing={run ? `กำลังดำเนินการ ${run.n}/${run.list.length}` : undefined} onNo={close} onYes={() => start(ask === 'approve')}
          reason={ask === 'reject' && heavy ? { label: 'เหตุผล (เจ้าของเอกสารและผู้ดูแลสถาบันจะเห็นข้อความนี้)', value: reason, onChange: onReason, required: true } : undefined}>
          {ask === 'approve' && heavy && <p>เอกสารและสิทธิ์ของสถาบันจะบันทึกลงบล็อกเชน เอกสารที่บันทึกแล้วย้อนกลับไม่ได้</p>}
          {ask === 'reject' && heavy && <p>ใช้เหตุผลเดียวกันทุกรายการ</p>}
        </Question>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button {...opener('approve')}>ยืนยันทั้งหมด</Button>
          <Button variant="secondary" {...opener('reject')}>ปฏิเสธทั้งหมด</Button>
        </div>
      )}
    </div>
  )
}
````

`apps/web/src/features/admin/RequestsPage.tsx` (replace the whole file):

````tsx
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { LeaveGuard } from '../../components/LeaveGuard'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterChips } from '../../components/ui/FilterChips'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { StickyActions } from '../../components/ui/StickyActions'
import { focusHeading } from '../../lib/focus'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { useWide } from '../../lib/useWide'
import { anchorFile } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { answer, countText, idOf, KIND_LABEL, nameOf, siteOf, TABS, useRequests, waited, type BatchEnd, type Req, type Tab } from './requests'
import { RequestBatch } from './RequestBatch'
import { RequestDetail } from './RequestDetail'
import { RequestThumb } from './RequestThumb'

const ROWS = 50
type Unrecorded = { id: string; name: string }
const PANE = 'min-w-0 rounded-lg bg-paper shadow-card'

/** /admin/requests — book figs 45–48: what waits for staff on the left, longest first, and the open request on the right (its own screen on a phone). */
export function RequestsPage() {
  const q = useRequests()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const wide = useWide()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState(ROWS)
  /** Typed reasons stay with their request until it is answered. */
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false)
  const [unrecorded, setUnrecorded] = useState<Unrecorded[]>([])
  const [recording, setRecording] = useState<string | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)
  const live = useRef(false)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const tab = TABS.find((t) => t === params.get('tab')) ?? 'all'
  const wanted = params.get('id')
  const shown = q.reqs.filter((r) => tab === 'all' || r.kind === tab)
  const open = q.loading ? null : q.reqs.find((r) => idOf(r) === wanted) ?? null
  const isOwn = (r: Req) => r.kind === 'doc' && r.doc.owner_id === profile?.id
  const chosen = q.reqs.filter((r) => picked?.has(idOf(r)))
  const empty = shown.length === 0 && !picked && !open
  /** On a phone: the list is out of view, because one request (or the ticked ones) has the screen. */
  const over = !wide && !empty && (picked ? params.get('view') === 'picked' : wanted !== null)

  type Where = { id?: string | null; tab?: Tab; view?: 'picked' | null }
  const go = (to: Where, how: { replace: boolean; state?: unknown; flushSync?: boolean }) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(to)) if (v && v !== 'all') next.set(k, v); else next.delete(k)
    return next
  }, how)

  // The first request opens by itself where there is room beside the list. Its id goes in the address, so a list that is read again does not change it.
  const first = shown[0]
  useEffect(() => {
    if (wide && !wanted && !picked && !q.loading && first) go({ id: idOf(first) }, { replace: true, state: location.state })
  }) // `go` changes nothing once an id is there

  // Where the focus goes after the page has changed: the opened request, or on a phone back to its row.
  const toDetail = useRef(false)
  const list = useRef({ top: 0, row: '' })
  const pane = useRef<HTMLDivElement>(null)
  const wasOver = useRef(false)
  useLayoutEffect(() => {
    if (toDetail.current && document.getElementById('request-name')) {
      toDetail.current = false
      document.getElementById('request-name')?.focus({ preventScroll: true })
      if (!wide) pane.current?.scrollIntoView?.({ block: 'start' })
    }
    if (wasOver.current && !over) {
      window.scrollTo?.(0, list.current.top)
      const row = document.getElementById(`row-${list.current.row}`)
      if (row) row.focus({ preventScroll: true }); else focusHeading()
    }
    wasOver.current = over
  }, [over, open, wide])

  const show = (r: Req) => {
    if (!wide) list.current = { top: window.scrollY, row: idOf(r) }
    toDetail.current = true
    if (r === open) document.getElementById('request-name')?.focus()
    else go({ id: idOf(r) }, { replace: wide, state: wide ? location.state : { list: true } })
  }
  const showPicked = () => {
    list.current = { top: window.scrollY, row: '' }
    toDetail.current = true
    go({ view: 'picked' }, { replace: false, state: { list: true } })
  }
  const back = () => ((location.state as { list?: boolean } | null)?.list ? navigate(-1) : go({ id: null, view: null }, { replace: true }))
  const turnTo = (next: Tab) => { setRows(ROWS); go({ tab: next, id: null }, { replace: true, state: location.state }) }

  const send = async (r: Req, approve: boolean): Promise<string | null> => {
    const id = idOf(r)
    const name = nameOf(r)
    if (r.kind !== 'doc' && !(await ensure())) return 'reauth_required'
    setSending(true)
    const res = await answer(r, approve, (reasons[id] ?? '').trim())
    if (!live.current) return null
    // The guard has to be gone before the address changes.
    flushSync(() => setSending(false))
    if (!res.ok && res.code !== 'already_reviewed') return res.code
    if (!res.ok) notifyResult(res, '')
    else if (res.data.unrecorded) {
      setUnrecorded((u) => [...u, { id, name }])
      notifyResult({ ok: false, code: res.data.unrecorded }, '')
    } else notifyResult(res, approve ? `ยืนยัน "${name}" แล้ว${r.kind === 'doc' ? ' และบันทึกลงบล็อกเชนแล้ว' : ''}` : `ปฏิเสธ "${name}" แล้ว`)
    const at = shown.indexOf(r)
    const rest = shown.filter((x) => x !== r)
    const next = rest[Math.max(0, at)] ?? rest[0]
    toDetail.current = next !== undefined
    // At once: until the address has changed, the answered request is the open one.
    go({ id: next ? idOf(next) : null }, { replace: true, state: location.state, flushSync: true })
    if (next) list.current.row = idOf(next)
    setReasons(({ [id]: _, ...others }) => others)
    await q.settle([id])
    if (!next) focusHeading()
    return null
  }

  const endBatch = (end: BatchEnd) => {
    const still = [...end.waiting, ...end.failed.filter((f) => f.code !== 'already_reviewed').map((f) => f.req)].map(idOf)
    setPicked(new Set(still))
    setUnrecorded((u) => [...u, ...end.unrecorded.map(({ req }) => ({ id: idOf(req), name: nameOf(req) }))])
    void q.settle(chosen.map(idOf).filter((id) => !still.includes(id)))
  }
  const closeBatch = () => {
    if (chosen.length === 0) setPicked(null)
    if (over) back()
    else focusHeading(document.activeElement)
  }

  const record = async (u: Unrecorded) => {
    setRecording(u.id)
    const r = await anchorFile(u.id).catch(() => ({ ok: false as const, code: 'network_error' }))
    if (!live.current) return
    setRecording(null)
    notifyResult(r, `บันทึก "${u.name}" ลงบล็อกเชนแล้ว`)
    // These two say there is nothing left to record.
    if (r.ok || r.code === 'not_found' || r.code === 'not_verified') { setUnrecorded((all) => all.filter((x) => x.id !== u.id)); focusHeading(document.activeElement) }
  }

  const hide = over ? 'hidden' : ''
  return (
    <section className="flex flex-col gap-5">
      <div className={`flex flex-col gap-5 ${hide}`}>
        <PageHeader title="คำขอยืนยันสถานะ" actions={(picked || q.reqs.length > 0) && (
          <Button variant="secondary" disabled={sending} onClick={() => setPicked(picked ? null : new Set())}>{picked ? 'ยกเลิกการเลือก' : 'เลือกหลายรายการ'}</Button>
        )} />
        <FilterChips label="ประเภทคำขอ" value={tab} onChange={turnTo} disabled={sending} chips={TABS.map((t) => ({ id: t, label: t === 'all' ? 'ทั้งหมด' : KIND_LABEL[t], count: countText(q.count(t)) }))} />
        {q.missing.length > 0 && (
          <div className="flex flex-col gap-2">
            {!q.forbidden && <p className="font-medium">โหลดคำขอประเภท{q.missing.map((k) => KIND_LABEL[k]).join('และ')}ไม่ได้ {q.reqs.length > 0 && 'รายการด้านล่างจึงยังไม่ครบ'}</p>}
            <LoadError code={q.forbidden ? 'forbidden' : 'network_error'} onRetry={q.retry} />
          </div>
        )}
        {unrecorded.length > 0 && (
          <section aria-labelledby="unrecorded" className="rounded-lg border-2 border-amber bg-paper p-4">
            <h2 id="unrecorded" className="text-lg">บันทึกลงบล็อกเชนไม่สำเร็จ</h2>
            <p className="text-ink-soft">เอกสารผ่านการตรวจสอบแล้ว ลองบันทึกอีกครั้งก่อนออกจากหน้านี้</p>
            <ul>
              {unrecorded.map((u) => (
                <li key={u.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
                  <span className="min-w-0 wrap-anywhere font-medium">{u.name}</span>
                  <Button variant="secondary" loading={recording === u.id} disabled={sending || recording !== null} onClick={() => void record(u)} aria-label={`ลองอีกครั้ง ${u.name}`}>ลองอีกครั้ง</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {q.loading ? <SkeletonRows /> : empty ? (
        q.missing.length === 0 && <EmptyState title={tab === 'all' ? 'ไม่มีคำขอที่รอการยืนยัน' : `ไม่มีคำขอประเภท${KIND_LABEL[tab]}ที่รอการยืนยัน`} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
          <div className={`flex min-w-0 flex-col gap-4 ${hide}`}>
            <ul aria-label="คำขอที่รอตรวจ" className={`${PANE} overflow-hidden`}>
              {shown.slice(0, rows).map((r) => <li key={idOf(r)} className="border-t border-rule first:border-t-0">{picked
                ? <PickRow req={r} own={isOwn(r)} checked={picked.has(idOf(r))} disabled={sending} onToggle={() => setPicked((was) => { const next = new Set(was); if (!next.delete(idOf(r))) next.add(idOf(r)); return next })} />
                : (
                  <button id={`row-${idOf(r)}`} type="button" aria-current={r === open || undefined} disabled={sending} onClick={() => show(r)}
                    className="flex w-full items-center gap-3 p-4 text-left transition-colors duration-150 enabled:hover:bg-surface aria-current:bg-picked aria-current:enabled:hover:bg-picked focus-visible:-outline-offset-3">
                    <RowBody req={r} />
                  </button>
                )}</li>)}
            </ul>
            {shown.length > rows && <Button variant="secondary" className="self-center" onClick={() => setRows(rows + ROWS)}>แสดงเพิ่ม</Button>}
            {picked && (
              <StickyActions always className="-mx-4 px-4 lg:hidden">
                <p aria-live="polite" className="w-full">เลือกแล้ว {chosen.length} รายการ</p>
                <Button className="w-full" disabled={chosen.length === 0} onClick={showPicked}>ตรวจรายการที่เลือก</Button>
              </StickyActions>
            )}
          </div>

          {(wide || over) && (
            <div ref={pane} className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24">
              {!wide && (
                <div className="flex items-center justify-between gap-3">
                  <button type="button" disabled={sending} onClick={back} className="inline-flex min-h-11 items-center font-medium underline">รายการทั้งหมด</button>
                  {!picked && open && shown.includes(open) && <span className="tabular text-ink-soft">{shown.indexOf(open) + 1} จาก {countText(q.count(tab)) ?? shown.length}</span>}
                </div>
              )}
              <div key={picked ? 'picked' : open ? idOf(open) : 'none'} className={`${PANE} lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto`}>
                {picked ? <RequestBatch chosen={chosen} reason={reasons.batch ?? ''} onReason={(v) => setReasons((all) => ({ ...all, batch: v }))} ensure={ensure} onBusy={(b) => flushSync(() => setSending(b))} onEnd={endBatch} onClose={closeBatch} />
                  : open ? <RequestDetail req={open} own={isOwn(open)} reason={reasons[idOf(open)] ?? ''} onReason={(v) => setReasons((all) => ({ ...all, [idOf(open)]: v }))} sending={sending} onSend={(approve) => send(open, approve)} />
                    : (
                      <div role="status" className="flex flex-col items-start gap-3 p-6">
                        <p className="font-display text-xl">ไม่พบคำขอนี้ในรายการที่รอ</p>
                        <p className="text-ink-soft">อาจมีเจ้าหน้าที่ตอบไปแล้ว หรือลิงก์ไม่ครบ</p>
                        {first && <Button variant="secondary" onClick={() => show(first)}>เปิดรายการแรก</Button>}
                      </div>
                    )}
              </div>
            </div>
          )}
        </div>
      )}
      {(sending || unrecorded.length > 0) && <LeaveGuard canLeave why={sending ? 'reviewing' : 'unrecorded'} />}
      {dialog}
    </section>
  )
}

function RowBody({ req, note }: { req: Req; note?: string }) {
  const about = req.kind === 'doc' ? req.doc.owner_name : req.kind === 'inst' ? siteOf(req.inst.website)?.host ?? req.inst.website ?? 'ไม่มีเว็บไซต์' : USER_ROLE_LABEL[req.user.role]
  return (
    <>
      <RequestThumb req={req} />
      <span className="min-w-0 flex-1 leading-relaxed">
        <span className="block wrap-anywhere font-medium">{nameOf(req)}</span>
        <span className="block wrap-anywhere">{KIND_LABEL[req.kind]} · {about}</span>
        <span className="block">{note ?? waited(req)}</span>
      </span>
    </>
  )
}

function PickRow({ req, own, checked, disabled, onToggle }: { req: Req; own: boolean; checked: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <label className={`flex items-center gap-3 p-4 has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-focus ${own ? '' : 'cursor-pointer hover:bg-surface'} ${checked ? 'bg-picked hover:bg-picked' : ''}`}>
      <input type="checkbox" checked={checked} disabled={own || disabled} onChange={onToggle} className="size-6 shrink-0 accent-primary outline-none" />
      <RowBody req={req} note={own ? 'คุณอัปโหลดเอง ต้องให้เจ้าหน้าที่คนอื่นตรวจ' : undefined} />
    </label>
  )
}
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/admin src/features/me src/lib
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 767 after this task.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/messages.ts apps/web/src/lib/useWide.ts apps/web/src/features/me/Picture.tsx apps/web/src/components/ui/FilterChips.tsx apps/web/src/components/ui/LoadError.tsx apps/web/src/features/admin/parts.tsx apps/web/src/features/admin/Question.tsx apps/web/src/features/admin/RequestThumb.tsx apps/web/src/features/admin/RequestDetail.tsx apps/web/src/features/admin/RequestBatch.tsx apps/web/src/features/admin/RequestsPage.tsx apps/web/src/features/admin/RequestsPage.test.tsx apps/web/src/features/admin/admin.test.tsx
git commit -m "feat(web): answer requests in one page, one by one or several at once" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: Members and institutions as tables

Both lists become tables, 25 rows a page, with everything asked for in the address and the open row in `?id=` (spec §5 and §6). Members are paged by the database; the search waits 300 ms and every word must match, so a first and last name typed together are found. Institutions are read once and then counted, searched and paged in the browser.

`useUrlState` keeps its behaviour for the pages that have it. New are the keys it clears when its own value changes, `useSettled` and `useOpenId`. The question before an action is in the panel, with the words it has today.

**Files:**
- Create: `apps/web/src/components/ui/SelectField.tsx`, `apps/web/src/components/ui/StatusPill.tsx`, `apps/web/src/features/admin/MemberPill.tsx`, `apps/web/src/features/admin/UserPanel.tsx`, `apps/web/src/features/admin/InstitutionPill.tsx`, `apps/web/src/features/admin/InstitutionPanel.tsx`
- Modify: `apps/web/src/services/admin.ts`, `apps/web/src/lib/demoStaff.ts`, `apps/web/src/lib/useUrlState.ts`, `apps/web/src/components/ui/StatCard.tsx`, `apps/web/src/features/admin/UsersPage.tsx`, `apps/web/src/features/admin/InstitutionsPage.tsx`
- Delete: `apps/web/src/features/admin/ReviewDialog.tsx`
- Test: `apps/web/src/features/admin/lists.test.tsx`, `apps/web/src/features/admin/admin.test.tsx`

**Interfaces:**
- Consumes: `Question`, `useAsk`, `Face`, `Facts`, `Outside`, `TEXT`, `FilterChips`, `LoadError` (Task 3); `memberStatus` (Task 2); `DataTable opens`, `Pager` (Task 1).
- Produces:
  - `services/admin.ts`: `USERS_PER_PAGE = 25`, `UserFilter = { search, role, status, page }`, `UserPage = { rows, total, page }`, `listUsers(filter): Promise<UserPage>`, `getUser(id): Promise<AdminUser | null>`, `institutionCounts(id): Promise<{ certificates, members }>`.
  - `lib/useUrlState.ts`: `useUrlState(key, fallback, allowed?, resets?)`, `useSettled(value, ms = 300)`, `useOpenId()`.
  - `components/ui/SelectField.tsx`: `SelectField({ label, className?, ...select })`; `components/ui/StatusPill.tsx`: `StatusPill({ mark, children })`, `StatusMark`.
  - `StatCard` has `unit?: string`, and `label` may be a node.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/admin/lists.test.tsx` (new file):

````tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { Toaster } from '../../components/ui/Toaster'
import { lastSeen, memberStatus } from '../../lib/memberStatus'
import { getUser, institutionCounts, listInstitutionsForAdmin, listUsers, manageUser, setInstitutionApproval, setUserSuspended, stillWaiting, type AdminInstitution, type AdminUser } from '../../services/admin'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { InstitutionsPage } from './InstitutionsPage'
import { adminStatusLabel } from './status'
import { UsersPage } from './UsersPage'

vi.mock('../../services/admin', async (orig) => ({
  ...(await orig<typeof import('../../services/admin')>()),
  listInstitutionsForAdmin: vi.fn(), institutionCounts: vi.fn(), setInstitutionApproval: vi.fn(), stillWaiting: vi.fn(),
  listUsers: vi.fn(), getUser: vi.fn(), manageUser: vi.fn(), setUserSuspended: vi.fn(),
}))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const member = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'abcdef12-0000-4000-8000-000000000001', name: 'ธนกร ศรีวัฒน์', email: 't@x.th', role: 'learner', is_active: true,
  created_at: '2026-11-01T00:00:00Z', last_seen_at: null, avatar_url: null, verified_at: null, university: 'ม.ตัวอย่าง', ...over,
})
const inst = (over: Partial<AdminInstitution> = {}): AdminInstitution => ({
  id: 'i1', name: 'โรงเรียนตัวอย่างวิทยา', address: 'ขอนแก่น', contact_email: 'a@school.example', website: 'https://school.example',
  status: 'approved', created_at: '2026-10-18T00:00:00Z', approved_at: '2026-10-20T00:00:00Z', wallet_address: '0x1', request: null, ...over,
})

function wrap(at: string, role: Profile['role'] = 'platform_admin') {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role } as Profile, memberships: [], otpVerified: true, loading: false }
  const router = createMemoryRouter([
    { path: '/admin/users', element: <><UsersPage /><Toaster /></> }, { path: '/admin/institutions', element: <><InstitutionsPage /><Toaster /></> }, { path: '/admin/requests', element: <p>คำขอ</p> },
  ], { initialEntries: [at] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><RouterProvider router={router} /></AuthContext.Provider>
    </QueryClientProvider>,
  )
  return router
}
type User = ReturnType<typeof userEvent.setup>
const press = (user: User, name: string | RegExp) => screen.findByRole('button', { name }).then((b) => user.click(b))
const panel = (name: string) => screen.findByRole('dialog', { name }).then((d) => within(d))
/** The list and the panel read the same accounts. */
const people = (...rows: AdminUser[]) => {
  vi.mocked(listUsers).mockImplementation(async ({ page }) => ({ rows, total: rows.length, page }))
  vi.mocked(getUser).mockImplementation(async (id) => rows.find((u) => u.id === id) ?? null)
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(stillWaiting).mockResolvedValue(true)
  vi.mocked(institutionCounts).mockResolvedValue({ certificates: 182, members: 64 })
})

describe('where an account stands', () => {
  it('the first rule that fits', () => {
    expect(memberStatus({ is_active: false, role: 'learner', verified_at: 'x' })).toBe('suspended')
    expect(memberStatus({ is_active: true, role: 'educator', verified_at: 'x', verification_rejected_at: 'x' })).toBe('verified')
    expect(memberStatus({ is_active: true, role: 'learner', verification_rejected_at: 'x' })).toBe('rejected')
    expect(memberStatus({ is_active: true, role: 'learner' })).toBe('pending')
    expect(memberStatus({ is_active: true, role: 'institution_admin' })).toBeNull()
  })
  it('when it was last used', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(lastSeen(null, now)).toBe('ยังไม่เคยใช้งาน')
    expect(lastSeen('2026-12-25T11:58:00Z', now)).toBe('ออนไลน์')
    expect(lastSeen('2026-12-25T10:00:00Z', now)).toContain('2 ชั่วโมง')
    expect(lastSeen('2026-12-24T11:00:00Z', now)).toBe('เมื่อวาน')
    expect(lastSeen('2026-12-10T11:00:00Z', now)).toContain('2569')
  })
  it('an institution that was refused at the start is not one whose status was taken away', () => {
    expect(adminStatusLabel({ status: 'suspended', approved_at: null })).toBe('ไม่อนุมัติ')
    expect(adminStatusLabel({ status: 'suspended', approved_at: '2026-10-01T00:00:00Z' })).toBe('ยกเลิกสถานะแล้ว')
  })
})

describe('/admin/users (book figs 41–44)', () => {
  it('reads one page from the database, by what the address says', async () => {
    vi.mocked(listUsers).mockImplementation(async ({ page }) => ({ rows: [member()], total: 1290, page }))
    const user = userEvent.setup()
    const router = wrap('/admin/users?q=ธนกร&role=learner&status=pending&page=3')
    expect(await screen.findByText('หน้า 3 จาก 52 · 1,290 คน')).toBeInTheDocument()
    expect(listUsers).toHaveBeenCalledWith({ search: 'ธนกร', role: 'learner', status: 'pending', page: 2 })
    await press(user, 'ถัดไป')
    expect(await screen.findByText('หน้า 4 จาก 52 · 1,290 คน')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('สถานะ'), 'ผ่านการยืนยัน')
    expect(await screen.findByText('หน้า 1 จาก 52 · 1,290 คน')).toBeInTheDocument() // another list starts at its first page
    expect(new URLSearchParams(router.state.location.search).get('page')).toBeNull()
  })

  it('waits for the end of the word before it asks the database', async () => {
    people(member())
    const user = userEvent.setup()
    wrap('/admin/users')
    await screen.findByRole('table')
    await user.type(screen.getByLabelText('ค้นหา'), 'ธนกร')
    await waitFor(() => expect(listUsers).toHaveBeenLastCalledWith({ search: 'ธนกร', role: '', status: '', page: 0 }))
    expect(listUsers).toHaveBeenCalledTimes(2)
  })

  it('nothing found is not an empty system, and one press clears what was asked', async () => {
    vi.mocked(listUsers).mockImplementation(async ({ search }) => (search ? { rows: [], total: 0, page: 0 } : { rows: [member()], total: 1, page: 0 }))
    const user = userEvent.setup()
    wrap('/admin/users?q=xyz')
    expect(await screen.findByText('ไม่พบสมาชิกที่ตรงกับเงื่อนไข')).toBeInTheDocument()
    await press(user, 'ล้างการค้นหา')
    expect(await screen.findByRole('button', { name: 'ธนกร ศรีวัฒน์' })).toBeInTheDocument()
  })

  it('a list that did not load can be tried again', async () => {
    vi.mocked(listUsers).mockRejectedValueOnce(new Error('network_error')).mockResolvedValue({ rows: [member()], total: 1, page: 0 })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ลองอีกครั้ง')
    expect(await screen.findByRole('button', { name: 'ธนกร ศรีวัฒน์' })).toBeInTheDocument()
  })

  it('confirms a member in the panel, which then shows the new state', async () => {
    const m = member()
    people(m)
    vi.mocked(manageUser).mockImplementation(async () => { m.verified_at = '2026-12-25T00:00:00Z'; m.verified_by_label = 'ปกรณ์'; people({ ...m }); return { ok: true, data: { user_id: m.id } } })
    const user = userEvent.setup()
    wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    expect(box.getByText('000001')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(manageUser).toHaveBeenCalledWith({ action: 'verify', user_id: m.id, approve: true })
    expect(await box.findByText(/ยืนยันโดย ปกรณ์/)).toBeInTheDocument()
    expect(box.queryByRole('button', { name: 'ยืนยันสถานะ' })).toBeNull()
  })

  it('ระงับบัญชี sends the reason; without identity nothing is sent', async () => {
    people(member())
    vi.mocked(setUserSuspended).mockResolvedValue({ ok: true, data: { user_id: member().id, is_active: false } })
    ensure.mockResolvedValueOnce(false)
    const user = userEvent.setup()
    wrap(`/admin/users?id=${member().id}`)
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ระงับบัญชี' }))
    await user.type(box.getByLabelText('เหตุผล (ไม่บังคับ)'), 'บัญชีซ้ำ')
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    expect(await box.findByRole('alert')).toHaveTextContent('กรุณายืนยันตัวตนอีกครั้ง')
    expect(setUserSuspended).not.toHaveBeenCalled()
    await user.click(box.getByRole('button', { name: 'ระงับบัญชี' }))
    expect(setUserSuspended).toHaveBeenCalledWith(member().id, true, 'บัญชีซ้ำ')
  })

  it('ลบบัญชี: the panel closes and the focus goes to the page heading', async () => {
    people(member())
    vi.mocked(manageUser).mockResolvedValue({ ok: true, data: { user_id: member().id } })
    const user = userEvent.setup()
    const router = wrap('/admin/users')
    await press(user, 'ธนกร ศรีวัฒน์')
    const box = await panel('ธนกร ศรีวัฒน์')
    await user.click(await box.findByRole('button', { name: 'ลบบัญชี' }))
    expect(box.getByText(/บัญชีจะเข้าสู่ระบบไม่ได้อีก/)).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ลบบัญชี' }))
    expect(manageUser).toHaveBeenCalledWith({ action: 'delete', user_id: member().id })
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never offers to suspend or delete yourself, a super admin, or (to staff) other staff', async () => {
    const rows = [member({ id: 'staff', name: 'ตัวฉัน', role: 'platform_admin' }), member({ id: 's2', name: 'ผู้ดูแลสูงสุด', role: 'super_admin' }), member({ id: 's3', name: 'เจ้าหน้าที่อีกคน', role: 'platform_admin' })]
    people(...rows)
    const router = wrap('/admin/users?id=staff')
    for (const u of rows) {
      await router.navigate(`/admin/users?id=${u.id}`)
      const box = await panel(u.name)
      expect(await box.findByText('ยังไม่ผ่านการยืนยัน')).toBeInTheDocument()
      expect(box.queryByRole('button', { name: /ลบบัญชี|ระงับบัญชี/ })).toBeNull()
    }
  })

  it('an address of an account that is not there says so', async () => {
    people(member())
    wrap('/admin/users?id=gone')
    expect(await (await panel('ข้อมูลสมาชิก')).findByText(/ไม่พบบัญชีนี้/)).toBeInTheDocument()
  })
})

describe('/admin/institutions (book figs 37–40)', () => {
  const all = [
    inst(), inst({ id: 'i2', name: 'ศูนย์ฝึกอบรม', website: null, contact_email: 'info@train.example', status: 'pending', approved_at: null, wallet_address: null, request: { id: 'r2', created_at: '2026-12-20T00:00:00Z' } }),
    inst({ id: 'i3', name: 'สถาบันภาษา', status: 'suspended', approved_at: null }), inst({ id: 'i4', name: 'สถาบันอาชีพ', status: 'suspended' }),
  ]
  it('reads them once; the filter and the search work on all of them, with counts', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    const user = userEvent.setup()
    const router = wrap('/admin/institutions')
    expect(await screen.findByText('4 แห่ง')).toBeInTheDocument()
    const chips = within(screen.getByRole('group', { name: 'กรองตามสถานะ' }))
    expect(chips.getAllByRole('button').map((b) => b.textContent)).toEqual(['ทั้งหมด4', 'ผ่านการยืนยัน1', 'รอการยืนยัน1', 'ยกเลิกสถานะแล้ว2'])
    await user.click(chips.getByRole('button', { name: /ยกเลิกสถานะแล้ว/ }))
    expect(within(screen.getByRole('table')).getByText('ไม่อนุมัติ')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?status=suspended')
    await user.click(chips.getByRole('button', { name: /ทั้งหมด/ }))
    await user.type(screen.getByLabelText('ค้นหา'), 'train.example')
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2) // the heads, and the one that fits
    expect(listInstitutionsForAdmin).toHaveBeenCalledTimes(1)
  })

  it('ยกเลิกสถานะ says what it does to the certificates, needs a reason and sends approve: false', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'suspended', tx_hash: '0x2' } })
    const user = userEvent.setup()
    wrap('/admin/institutions')
    await press(user, 'โรงเรียนตัวอย่างวิทยา')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    expect(await box.findByText('182')).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(box.getByText(/จะแสดงเป็น "ถูกเพิกถอน"/)).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(box.getByRole('alert')).toHaveTextContent('ยังไม่ได้กรอกเหตุผล')
    await user.type(box.getByLabelText('เหตุผล'), 'ออกเกียรติบัตรไม่ตรงความจริง')
    await user.click(box.getByRole('button', { name: 'ยกเลิกสถานะ' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', false, 'ออกเกียรติบัตรไม่ตรงความจริง')
  })

  it('one that never got its right on the blockchain is confirmed again', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue([inst({ wallet_address: null })])
    vi.mocked(setInstitutionApproval).mockResolvedValue({ ok: true, data: { id: 'i1', status: 'approved', tx_hash: '0x3' } })
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i1')
    const box = await panel('โรงเรียนตัวอย่างวิทยา')
    expect(box.getByText(/ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน/)).toBeInTheDocument()
    expect(box.getByRole('button', { name: 'ยกเลิกสถานะ' })).toBeInTheDocument()
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(setInstitutionApproval).toHaveBeenCalledWith('i1', true, undefined)
  })

  it('one that waits can be confirmed here unless somebody answered; refusing is done on its request', async () => {
    vi.mocked(listInstitutionsForAdmin).mockResolvedValue(all)
    vi.mocked(stillWaiting).mockResolvedValue(false)
    const user = userEvent.setup()
    wrap('/admin/institutions?id=i2')
    const box = await panel('ศูนย์ฝึกอบรม')
    expect(box.getByRole('link', { name: 'เปิดคำขอของสถาบันนี้' })).toHaveAttribute('href', '/admin/requests?tab=inst&id=i2')
    await user.click(box.getByRole('button', { name: 'ยืนยันสถานะ' }))
    await user.click(box.getByRole('button', { name: 'ยืนยัน' }))
    expect(await box.findByText('รายการนี้ถูกตรวจไปแล้ว')).toBeInTheDocument()
    expect(setInstitutionApproval).not.toHaveBeenCalled()
  })
})
````

`apps/web/src/features/admin/admin.test.tsx` (replace the whole file):

````tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { listLibrary, manageLibraryFile, type LibraryFile } from '../../services/files'
import { msgOf } from '../../lib/messages'
import { FilesPage } from './FilesPage'

vi.mock('../../services/files', () => ({ listLibrary: vi.fn(), manageLibraryFile: vi.fn() }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

function wrap(el: ReactNode) {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role: 'platform_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
})

describe('/admin/files', () => {
  it('a file that could not be moved to the trash: the dialog says why, once', async () => {
    vi.mocked(listLibrary).mockImplementation(async ({ view }) => (view === 'trash' ? [] : [{ id: 'f1', source: 'storage', name: 'ผลงาน.pdf', kind: 'pdf', mime: 'application/pdf', size_bytes: 1, owner: 'ธนกร', institution: null, cert_status: null, created_at: '2026-11-01T00:00:00Z', deleted_at: null, purge_at: null, deletable: true } satisfies LibraryFile]))
    vi.mocked(manageLibraryFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap(<FilesPage />)
    await user.click(await screen.findByRole('button', { name: 'ย้ายไปถังขยะ' }))
    const box = within(screen.getByRole('dialog', { name: 'ย้ายไฟล์ไปถังขยะ' }))
    await user.click(box.getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    expect(await box.findAllByText(msgOf('network_error').title)).toHaveLength(1) // no message over the dialog's own
  })
})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/admin/lists.test.tsx
```

Expected: 13 of 16 tests fail. The three about the words of a status pass, because Task 2 has them already.

- [ ] **Step 3: Write the code**

`apps/web/src/services/admin.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/admin.ts
+++ b/apps/web/src/services/admin.ts
@@ -1,5 +1,5 @@
-import { DEMO, demo, demoFixtures } from '../lib/demo'
+import { DEMO, demo } from '../lib/demo'
 import { demoStaff } from '../lib/demoStaff'
-import { CHECKED_ROLES } from '../lib/memberStatus'
+import { CHECKED_ROLES, type MemberStatus } from '../lib/memberStatus'
 import { supabase } from '../lib/supabase'
 import type { Result } from '../features/auth/session'
@@ -33,4 +33,15 @@ export async function listInstitutionsForAdmin(status?: InstStatus): Promise<Adm
 }
 
+/** Certificates it issued (also those revoked later) and its active members, for the staff panel. */
+export async function institutionCounts(id: string): Promise<{ certificates: number; members: number }> {
+  if (DEMO) return demo.institutionCounts(id)
+  const [certs, members] = await Promise.all([
+    supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('institution_id', id).not('issued_at', 'is', null),
+    supabase.from('institution_members').select('user_id', { count: 'exact', head: true }).eq('institution_id', id).eq('status', 'active'),
+  ])
+  for (const r of [certs, members]) if (r.error) throw r.error
+  return { certificates: certs.count ?? 0, members: members.count ?? 0 }
+}
+
 /** approve-institution (docs/api.md): approve = false stops the institution (0001 has no "rejected" status, D-030). */
 export async function setInstitutionApproval(institution_id: string, approve: boolean, reason?: string): Promise<Result<ApprovalResult>> {
@@ -52,18 +63,43 @@ const toUser = <T extends { first_name: string | null; last_name: string | null;
   ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email })
 
-export async function listUsers(opts: { search?: string; role?: UserRole } = {}): Promise<AdminUser[]> {
-  if (DEMO) return demoFixtures.people().map(({ profile: p, joined_at }) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, email: p.email, role: p.role, is_active: p.is_active, created_at: joined_at, last_seen_at: null })).filter((u) => (!opts.role || u.role === opts.role) && (!opts.search || `${u.name} ${u.email}`.includes(opts.search.trim())))
-  let q = supabase
-    .from('profiles')
-    .select('id, first_name, last_name, email, role, is_active, created_at, last_seen_at, avatar_url, verified_at, university, verified_by_label')
-    .is('deleted_at', null)
-    .order('created_at', { ascending: false })
-    .limit(300)
-  if (opts.role) q = q.eq('role', opts.role)
-  const s = opts.search?.trim().replace(/[%_,()]/g, ' ')
-  if (s) q = q.or(`email.ilike.%${s}%,first_name.ilike.%${s}%,last_name.ilike.%${s}%`)
-  const { data, error } = await q
-  if (error) throw error
-  return data.map(({ first_name, last_name, ...u }) => ({ ...u, name: [first_name, last_name].filter(Boolean).join(' ') || u.email }))
+export const USERS_PER_PAGE = 25
+export type UserFilter = { search: string; role: UserRole | ''; status: MemberStatus | ''; page: number }
+/** `page` counts from 0 and is the one that was read: the last there is, when the one asked for is past the end. */
+export type UserPage = { rows: AdminUser[]; total: number; page: number }
+
+/** One page of accounts, newest first. Every word of the search must be in the name or the email. */
+export async function listUsers({ search, role, status, page }: UserFilter): Promise<UserPage> {
+  if (DEMO) return demoStaff.users({ search, role, status, page })
+  const read = (at: number) => {
+    let q = supabase.from('profiles').select(USER_COLS, { count: 'exact' }).is('deleted_at', null)
+    if (role) q = q.eq('role', role)
+    if (status) q = q.eq('is_active', status !== 'suspended')
+    if (status === 'verified') q = q.not('verified_at', 'is', null)
+    if (status === 'rejected' || status === 'pending') {
+      q = q.in('role', CHECKED_ROLES).is('verified_at', null)
+      q = status === 'pending' ? q.is('verification_rejected_at', null) : q.not('verification_rejected_at', 'is', null)
+    }
+    // Characters with a meaning in a filter or a pattern are left out.
+    for (const w of search.replace(/[%_*,()"\\]/g, ' ').split(/\s+/).filter(Boolean)) q = q.or(`email.ilike.%${w}%,first_name.ilike.%${w}%,last_name.ilike.%${w}%`)
+    return q.order('created_at', { ascending: false }).order('id').range(at * USERS_PER_PAGE, (at + 1) * USERS_PER_PAGE - 1)
+  }
+  let at = page
+  let r = await read(at)
+  if (at > 0 && (r.error ? r.error.code === 'PGRST103' : r.data.length === 0)) { // PGRST103: PostgREST's answer to a range past the end
+    const first = await read(0)
+    if (first.error) throw first.error
+    at = Math.max(0, Math.ceil((first.count ?? 0) / USERS_PER_PAGE) - 1)
+    r = at === 0 ? first : await read(at)
+  }
+  if (r.error) throw r.error
+  return { rows: r.data.map(toUser), total: r.count ?? 0, page: at }
+}
+
+/** One account whichever page it is on; null when there is none (or it was deleted, or the id is not an id). */
+export async function getUser(id: string): Promise<AdminUser | null> {
+  if (DEMO) return demoStaff.user(id)
+  const { data, error } = await supabase.from('profiles').select(USER_COLS).eq('id', id).is('deleted_at', null).maybeSingle()
+  if (error && error.code !== '22P02') throw error
+  return data && toUser(data)
 }
 
````

`apps/web/src/lib/demoStaff.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/lib/demoStaff.ts
+++ b/apps/web/src/lib/demoStaff.ts
@@ -1,4 +1,4 @@
 import type { Result } from '../features/auth/session'
-import type { AdminUser, ReviewItem, ReviewOutcome } from '../services/admin'
+import type { AdminUser, ReviewItem, ReviewOutcome, UserFilter, UserPage } from '../services/admin'
 import type { AuditRow } from '../services/audit'
 import type { LibraryFile } from '../services/files'
@@ -79,4 +79,13 @@ const times = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n
 
 export const demoStaff = {
+  async users({ search, role, status, page }: UserFilter): Promise<UserPage> {
+    await wait()
+    const words = search.toLowerCase().split(/\s+/).filter(Boolean)
+    const rows = people.filter((u) => (!role || u.role === role) && (!status || memberStatus(u) === status) && words.every((w) => `${u.name} ${u.email}`.toLowerCase().includes(w)))
+      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
+    const at = Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1))
+    return { rows: rows.slice(at * 25, at * 25 + 25), total: rows.length, page: at }
+  },
+  async user(id: string): Promise<AdminUser | null> { await wait(); return people.find((u) => u.id === id) ?? null },
   async staff(): Promise<AdminUser[]> { await wait(); return people.filter((u) => u.role === 'super_admin' || u.role === 'platform_admin').sort((a, b) => b.role.localeCompare(a.role)) },
   async verifyQueue(): Promise<AdminUser[]> { await wait(); return people.filter((u) => memberStatus(u) === 'pending').sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '')) },
````

`apps/web/src/lib/useUrlState.ts` (replace the whole file):

````ts
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/**
 * A filter value kept in the URL (`?key=value`) so a filtered list survives reload, back and a shared link (D-061).
 * The default is left out of the URL. Pass `allowed` for a fixed set of values: anything else typed into the URL reads as the default.
 * `resets`: another key that a change takes out with it, such as the page number of a list that is now a different one.
 */
export function useUrlState<T extends string>(key: string, fallback: T, allowed?: readonly T[], resets?: string): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get(key)
  const value = raw !== null && (!allowed || (allowed as readonly string[]).includes(raw)) ? (raw as T) : fallback
  // flushSync: the router would change the address in a transition, too late for a text box, which then loses letters.
  const set = (v: T) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (v === fallback || v === '') next.delete(key); else next.set(key, v)
    if (resets) next.delete(resets)
    return next
  }, { replace: true, flushSync: true })
  return [value, set]
}

/** `value` once it has not changed for a moment: a search that asks the server waits for the end of the word. */
export function useSettled<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return settled
}

/**
 * The item whose panel is open, kept as `?id=`. Opening adds a history entry, so Back closes the panel; closing goes back over that entry,
 * and a panel that came with the address is closed in place.
 */
export function useOpenId() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const id = params.get('id')
  // A second close (a double press, the dialog's own close event) must not go back twice.
  const leaving = useRef(false)
  useEffect(() => { leaving.current = false }, [id])
  const put = (next: string | null) => (p: URLSearchParams) => {
    const n = new URLSearchParams(p)
    if (next) n.set('id', next); else n.delete('id')
    return n
  }
  return {
    id,
    open: (next: string) => setParams(put(next), { state: { panel: true } }),
    close: () => {
      if (!id || leaving.current) return
      leaving.current = true
      if ((location.state as { panel?: boolean } | null)?.panel) navigate(-1)
      else setParams(put(null), { replace: true })
    },
  }
}
````

`apps/web/src/components/ui/SelectField.tsx` (new file):

````tsx
import type { SelectHTMLAttributes } from 'react'

/** A native select under its label, as tall as a TextField beside it. */
export function SelectField({ label, className = '', ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="font-medium">{label}</span>
      <select {...rest} className={`min-h-12 w-full rounded-md border border-field bg-paper px-4 text-base ${className}`} />
    </label>
  )
}
````

`apps/web/src/components/ui/StatusPill.tsx` (new file):

````tsx
import type { ReactNode } from 'react'
import { CheckIcon, ClockIcon, CrossIcon } from './Icons'

const LOOK = {
  ok: { tone: 'border-field bg-surface-sunk text-ink', Icon: CheckIcon },
  wait: { tone: 'border-field bg-paper text-ink', Icon: ClockIcon },
  bad: { tone: 'border-void bg-paper text-void', Icon: CrossIcon },
  none: { tone: 'border-field bg-paper text-ink', Icon: null },
} as const
export type StatusMark = keyof typeof LOOK

/** A status in a table or panel: always its words, with an icon and a colour beside them. */
export function StatusPill({ mark, children }: { mark: StatusMark; children: ReactNode }) {
  const { tone, Icon } = LOOK[mark]
  return <span className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 ${tone}`}>{Icon && <Icon size={16} className="shrink-0" />}{children}</span>
}
````

`apps/web/src/components/ui/StatCard.tsx` (replace the whole file):

````tsx
import type { ReactNode } from 'react'

/** Number tile. `tone` picks the field: white card (default), brand for the headline figure, dark for contrast. */
const TONE = { grey: 'bg-paper text-ink', brand: 'bg-brand text-ink', dark: 'on-dark bg-deep text-on-dark' } as const

/** The figure is in the display serif; its `unit` follows in plain small letters, and marks a string (`0.0412`, `+1.5`) as a figure too. */
export function StatCard({ label, value, unit, note, tone = 'grey' }: { label: ReactNode; value: number | string; unit?: string; note?: ReactNode; tone?: keyof typeof TONE }) {
  const figure = typeof value === 'number' || unit !== undefined
  return (
    <div className={`flex flex-col gap-1 rounded-lg p-6 shadow-card ${TONE[tone]}`}>
      <p className="font-medium">{label}</p>
      <p className={`text-[2.5rem] leading-tight tabular ${figure ? 'font-serif italic' : 'font-display'}`}>
        {typeof value === 'number' ? value.toLocaleString('th-TH') : value}{unit && <> <span className="font-sans text-xl not-italic">{unit}</span></>}
      </p>
      {note && <p className={tone === 'dark' ? 'text-on-dark/80' : tone === 'brand' ? 'text-ink' : 'text-ink-soft'}>{note}</p>}
    </div>
  )
}
````

`apps/web/src/features/admin/MemberPill.tsx` (new file):

````tsx
import { StatusPill, type StatusMark } from '../../components/ui/StatusPill'
import { MEMBER_STATUS_LABEL, memberStatus, type MemberStatus } from '../../lib/memberStatus'
import type { AdminUser } from '../../services/admin'

const MARK: Record<MemberStatus, StatusMark> = { verified: 'ok', pending: 'wait', rejected: 'bad', suspended: 'bad' }

export function MemberPill({ user }: { user: AdminUser }) {
  const status = memberStatus(user)
  return status ? <StatusPill mark={MARK[status]}>{MEMBER_STATUS_LABEL[status]}</StatusPill> : <StatusPill mark="none">ยังไม่ผ่านการยืนยัน</StatusPill>
}
````

`apps/web/src/features/admin/UserPanel.tsx` (new file):

````tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { VerifiedStatus } from '../../components/VerifiedStatus'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { LoadError } from '../../components/ui/LoadError'
import { SkeletonPage } from '../../components/ui/Skeleton'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { lastSeen } from '../../lib/memberStatus'
import { notifyResult } from '../../lib/notify'
import { getUser, manageUser, setUserSuspended, shortId, type AdminUser } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { MemberPill } from './MemberPill'
import { Face, Facts } from './parts'
import { Question, useAsk } from './Question'
import { TEXT } from './RequestDetail'

type Act = 'verify' | 'suspend' | 'delete'

/** One account, also one that is not on the page of the list that is shown (`row`: the one that is). */
export function UserPanel({ id, row, ensure, onClose, onDeleted }: {
  id: string | null; row?: AdminUser; ensure: () => Promise<boolean>; onClose: () => void; onDeleted: () => void
}) {
  const q = useQuery({ queryKey: ['admin-users', 'one', id], queryFn: () => getUser(id!), enabled: id !== null, placeholderData: row })
  return (
    <Dialog side open={id !== null} title={q.data?.name ?? 'ข้อมูลสมาชิก'} onClose={onClose}>
      {q.data ? <Account key={q.data.id} user={q.data} ensure={ensure} onDeleted={onDeleted} />
        : q.isPending ? <SkeletonPage />
          : q.isError ? <LoadError onRetry={q.refetch} />
            : <p role="status">ไม่พบบัญชีนี้ บัญชีอาจถูกลบไปแล้ว หรือลิงก์ไม่ครบ</p>}
    </Dialog>
  )
}

function Account({ user, ensure, onDeleted }: { user: AdminUser; ensure: () => Promise<boolean>; onDeleted: () => void }) {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ask, close, opener } = useAsk<Act>()
  const [reason, setReason] = useState('')
  // Same rule as the API: never yourself or a super_admin; other staff only by a super_admin.
  const canTouch = user.id !== profile?.id && user.role !== 'super_admin' && (user.role !== 'platform_admin' || profile?.role === 'super_admin')
  const canVerify = (user.role === 'learner' || user.role === 'educator') && !user.verified_at
  const active = user.is_active

  const send = async (act: Act) => {
    if (!(await ensure())) return 'reauth_required'
    const r = act === 'suspend' ? await setUserSuspended(user.id, active, reason.trim() || undefined)
      : await manageUser(act === 'delete' ? { action: 'delete', user_id: user.id } : { action: 'verify', user_id: user.id, approve: true })
    if (!r.ok) return r.code
    notifyResult(r, { verify: 'ยืนยันสถานะสมาชิกแล้ว', suspend: active ? 'ระงับบัญชีแล้ว' : 'คืนสถานะบัญชีแล้ว', delete: 'ลบบัญชีแล้ว' }[act])
    void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    if (act === 'delete') { onDeleted(); void qc.invalidateQueries({ queryKey: ['admin-users', 'page'] }); return null }
    // Awaited, so the panel never shows the old state with its buttons again.
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
    setReason('')
    close()
    return null
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <Face user={user} className="size-16" />
        <div className="flex min-w-0 flex-col items-start gap-1.5"><span>{USER_ROLE_LABEL[user.role]}</span><MemberPill user={user} /></div>
      </div>
      <Facts rows={[
        ...(user.verified_at ? [['การยืนยัน', <VerifiedStatus verified by={user.verified_by_label} at={user.verified_at} />] as [string, ReactNode]] : []),
        ['อีเมล', user.email], ['สถานศึกษา', user.university || '—'], ['สมัครเมื่อ', thaiDate(user.created_at)],
        ['ใช้งานล่าสุด', lastSeen(user.last_seen_at)], ['ID', shortId(user.id)],
      ]} />
      {ask === 'verify' ? (
        <Question key={ask} title={TEXT.member.approve.title} yes="ยืนยัน" onNo={close} onYes={() => send('verify')}><p>{TEXT.member.approve.note}</p></Question>
      ) : ask === 'delete' ? (
        <Question key={ask} title="ต้องการลบบัญชีหรือไม่" yes="ลบบัญชี" danger onNo={close} onYes={() => send('delete')}>
          <p>บัญชีจะเข้าสู่ระบบไม่ได้อีกและหายจากรายชื่อ เกียรติบัตรที่สถาบันออกไปแล้วยังตรวจสอบได้ตามเดิม</p>
        </Question>
      ) : ask === 'suspend' ? (
        <Question key={ask} title={active ? 'ต้องการระงับบัญชีหรือไม่' : 'ต้องการคืนสถานะบัญชีหรือไม่'} yes={active ? 'ระงับบัญชี' : 'คืนสถานะ'} onNo={close} onYes={() => send('suspend')}
          reason={active ? { label: 'เหตุผล (ไม่บังคับ)', value: reason, onChange: setReason } : undefined}>
          <p>{active ? 'บัญชีจะเข้าสู่ระบบไม่ได้จนกว่าจะคืนสถานะ ข้อมูลยังอยู่ครบ' : 'บัญชีจะกลับมาเข้าสู่ระบบได้ตามปกติ'}</p>
        </Question>
      ) : (
        <div className="flex flex-col gap-3">
          {canVerify && <Button {...opener('verify')}>ยืนยันสถานะ</Button>}
          {canVerify && canTouch && <hr className="my-1 border-rule" />}
          {canTouch && <Button variant="secondary" {...opener('suspend')}>{active ? 'ระงับบัญชี' : 'คืนสถานะ'}</Button>}
          {canTouch && <Button variant="secondary" className="border-void text-void" {...opener('delete')}>ลบบัญชี</Button>}
        </div>
      )}
    </>
  )
}
````

`apps/web/src/features/admin/UsersPage.tsx` (replace the whole file):

````tsx
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useLayoutEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable, Pager, type Column } from '../../components/ui/DataTable'
import { EmptyState } from '../../components/ui/EmptyState'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SelectField } from '../../components/ui/SelectField'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { lastSeen, MEMBER_STATUS_LABEL, type MemberStatus } from '../../lib/memberStatus'
import { useOpenId, useSettled, useUrlState } from '../../lib/useUrlState'
import { listUsers, USERS_PER_PAGE, type AdminUser } from '../../services/admin'
import { useReauth } from '../auth/useReauth'
import { MemberPill } from './MemberPill'
import { Face } from './parts'
import { UserPanel } from './UserPanel'

type Role = AdminUser['role']
const ROLES = Object.keys(USER_ROLE_LABEL) as Role[]
const STATUSES = Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]
const TITLE = 'รายชื่อสมาชิก'

/** /admin/users — book figs 41–44: every account, one page at a time from the database, and a panel for the open one. */
export function UsersPage() {
  const [text, setText] = useUrlState<string>('q', '', undefined, 'page')
  const [role, setRole] = useUrlState<Role | ''>('role', '', ['', ...ROLES], 'page')
  const [status, setStatus] = useUrlState<MemberStatus | ''>('status', '', ['', ...STATUSES], 'page')
  const [page, setPage] = useUrlState<string>('page', '1')
  const [, setParams] = useSearchParams()
  const panel = useOpenId()
  const { ensure, dialog } = useReauth()
  const search = useSettled(text.trim())
  const at = Math.max(1, Math.floor(Number(page)) || 1) - 1
  const q = useQuery({ queryKey: ['admin-users', 'page', search, role, status, at], queryFn: () => listUsers({ search, role, status, page: at }), placeholderData: keepPreviousData })
  const filtered = Boolean(text.trim() || role || status)

  // The panel of a deleted account leaves nothing to return to: its row goes too.
  const deleted = useRef(false)
  useLayoutEffect(() => {
    if (panel.id || !deleted.current) return
    deleted.current = false
    document.getElementById('page-heading')?.focus()
  }, [panel.id])

  const columns: Column<AdminUser>[] = [
    { head: 'ชื่อ', lead: true, cell: (u) => (
      <span className="flex items-center gap-3">
        <Face user={u} />
        <span className="min-w-0">
          <button type="button" onClick={() => panel.open(u.id)} className="block text-left font-medium hover:underline">{u.name}</button>
          <span className="block text-ink-soft max-md:hidden">{u.email}</span>
        </span>
      </span>
    ) },
    { head: 'บทบาท', cell: (u) => USER_ROLE_LABEL[u.role] },
    { head: 'สถานะ', cell: (u) => <MemberPill user={u} /> },
    { head: 'ใช้งานล่าสุด', className: 'md:whitespace-nowrap', cell: (u) => lastSeen(u.last_seen_at) },
  ]

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={TITLE} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="col-span-2 md:col-span-1"><TextField label="ค้นหา" type="search" placeholder="ชื่อ นามสกุล หรืออีเมล" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <SelectField label="บทบาท" value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
          <option value="">ทุกบทบาท</option>
          {ROLES.map((r) => <option key={r} value={r}>{USER_ROLE_LABEL[r]}</option>)}
        </SelectField>
        <SelectField label="สถานะ" value={status} onChange={(e) => setStatus(e.target.value as MemberStatus | '')}>
          <option value="">ทุกสถานะ</option>
          {STATUSES.map((s) => <option key={s} value={s}>{MEMBER_STATUS_LABEL[s]}</option>)}
        </SelectField>
      </div>

      {q.isPending ? <SkeletonRows />
        : q.isError ? <LoadError onRetry={q.refetch} />
          : q.data.total === 0 ? (
            <EmptyState title={filtered ? 'ไม่พบสมาชิกที่ตรงกับเงื่อนไข' : 'ยังไม่มีสมาชิกในระบบ'}
              action={filtered && <Button variant="secondary" onClick={(e) => { setParams({}, { replace: true, flushSync: true }); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
          ) : (
            // The page before stays, faded, until the next one is here.
            <div aria-busy={q.isPlaceholderData || undefined} className={`flex flex-col gap-4 transition-opacity duration-150 ${q.isPlaceholderData ? 'opacity-60' : ''}`}>
              <DataTable caption={TITLE} columns={columns} rows={q.data.rows} rowKey={(u) => u.id} compact stack="mark" opens />
              <Pager caption={TITLE} at={q.data.page} pages={Math.ceil(q.data.total / USERS_PER_PAGE)} total={q.data.total} unit="คน" onPage={(n) => setPage(String(n + 1))} />
            </div>
          )}
      <UserPanel id={panel.id} row={q.data?.rows.find((u) => u.id === panel.id)} ensure={ensure} onClose={panel.close} onDeleted={() => { deleted.current = true; panel.close() }} />
      {dialog}
    </section>
  )
}
````

`apps/web/src/features/admin/InstitutionPill.tsx` (new file):

````tsx
import { StatusPill } from '../../components/ui/StatusPill'
import type { AdminInstitution } from '../../services/admin'
import { adminStatusLabel } from './status'

const MARK = { approved: 'ok', pending: 'wait', suspended: 'bad' } as const
export const InstitutionPill = ({ inst }: { inst: AdminInstitution }) => <StatusPill mark={MARK[inst.status]}>{adminStatusLabel(inst)}</StatusPill>
````

`apps/web/src/features/admin/InstitutionPanel.tsx` (new file):

````tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { LoadError } from '../../components/ui/LoadError'
import { StatCard } from '../../components/ui/StatCard'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { institutionCounts, setInstitutionApproval, shortId, type AdminInstitution } from '../../services/admin'
import { InstitutionPill } from './InstitutionPill'
import { Face, Facts, Outside } from './parts'
import { Question, useAsk } from './Question'
import { TEXT } from './RequestDetail'
import { answer, siteOf } from './requests'

/** Everything about one institution, and its status. Mount it with a `key` for each institution. */
export function InstitutionPanel({ inst, ensure }: { inst: AdminInstitution; ensure: () => Promise<boolean> }) {
  const qc = useQueryClient()
  const { ask, close, opener } = useAsk<'approve' | 'suspend'>()
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const counts = useQuery({ queryKey: ['admin-institutions', 'counts', inst.id], queryFn: () => institutionCounts(inst.id) })
  const site = siteOf(inst.website)
  /** Confirmed in the database, but never on the blockchain: confirming again sets the address and gives the right there. */
  const noRight = inst.status === 'approved' && inst.wallet_address === null

  const send = async (approve: boolean) => {
    if (!(await ensure())) return 'reauth_required'
    setSending(true)
    // A request is answered as on its own page, so an answer somebody gave in the meantime is not written over.
    const r = inst.status === 'pending' ? await answer({ kind: 'inst', inst }, approve, '') : await setInstitutionApproval(inst.id, approve, approve ? undefined : reason.trim())
    setSending(false)
    if (r.ok) notifyResult({ ok: true, data: undefined }, approve ? 'ยืนยันสถานะสถาบันแล้ว' : 'ยกเลิกสถานะสถาบันแล้ว')
    else if (r.code !== 'already_reviewed') return r.code
    else notifyResult(r, '')
    void qc.invalidateQueries({ queryKey: ['admin-requests'] })
    // Awaited, so the panel never shows the old state with its buttons again.
    await qc.invalidateQueries({ queryKey: ['admin-institutions'] })
    setReason('')
    close()
    return null
  }

  return (
    <>
      <div className="flex items-center gap-3"><Face inst={inst} className="size-16" /><InstitutionPill inst={inst} /></div>
      {counts.isError ? <LoadError onRetry={counts.refetch} /> : (
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="เกียรติบัตร" value={counts.data?.certificates ?? '…'} />
          <StatCard label="สมาชิก" value={counts.data?.members ?? '…'} />
        </div>
      )}
      <Facts rows={[
        ['ที่อยู่', inst.address], ['เว็บไซต์', site ? <Outside href={site.href}>{site.host}</Outside> : inst.website || 'ไม่มีเว็บไซต์'],
        ['อีเมล', inst.contact_email ?? '—'], ['ลงทะเบียนเมื่อ', thaiDate(inst.created_at)], ['ID', shortId(inst.id)],
      ]} />
      {noRight && <p role="status" className="rounded-md border border-field p-4">สถาบันนี้ยังไม่ได้รับสิทธิ์ออกเกียรติบัตรบนบล็อกเชน จึงออกเกียรติบัตรไม่ได้ กด "ยืนยันสถานะ" เพื่อให้สิทธิ์</p>}
      {ask === 'approve' ? (
        <Question key={ask} title={TEXT.inst.approve.title} yes="ยืนยัน" doing={sending ? TEXT.inst.approve.doing : undefined} onNo={close} onYes={() => send(true)}><p>{TEXT.inst.approve.note}</p></Question>
      ) : ask === 'suspend' ? (
        <Question key={ask} title="ต้องการยกเลิกสถานะหรือไม่" yes="ยกเลิกสถานะ" danger doing={sending ? 'กำลังยกเลิกสิทธิ์บนบล็อกเชน…' : undefined} onNo={close} onYes={() => send(false)}
          reason={{ label: 'เหตุผล', value: reason, onChange: setReason, required: true }}>
          <p>ระบบจะยกเลิกสิทธิ์ของสถาบันบนบล็อกเชน เกียรติบัตรที่ออกไปแล้วจะแสดงเป็น "ถูกเพิกถอน" จนกว่าจะยืนยันสถานะอีกครั้ง</p>
        </Question>
      ) : (
        <div className="flex flex-col gap-3">
          {(inst.status !== 'approved' || noRight) && <Button {...opener('approve')}>ยืนยันสถานะ</Button>}
          {inst.status === 'pending' && <p>ถ้าต้องการปฏิเสธ <Link to={`/admin/requests?tab=inst&id=${inst.id}`} className="inline-flex min-h-11 items-center font-medium underline">เปิดคำขอของสถาบันนี้</Link></p>}
          {noRight && <hr className="my-1 border-rule" />}
          {inst.status === 'approved' && <Button variant="secondary" className="border-void text-void" {...opener('suspend')}>ยกเลิกสถานะ</Button>}
        </div>
      )}
    </>
  )
}
````

`apps/web/src/features/admin/InstitutionsPage.tsx` (replace the whole file):

````tsx
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { Dialog } from '../../components/ui/Dialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { FilterChips } from '../../components/ui/FilterChips'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { thaiDate } from '../../lib/format'
import { INST_STATUS_LABEL } from '../../lib/labels'
import { useOpenId, useUrlState } from '../../lib/useUrlState'
import { listInstitutionsForAdmin, type AdminInstitution } from '../../services/admin'
import type { InstStatus } from '../../services/institutions'
import { useReauth } from '../auth/useReauth'
import { InstitutionPanel } from './InstitutionPanel'
import { InstitutionPill } from './InstitutionPill'
import { Face } from './parts'
import { siteOf } from './requests'

const FILTERS: (InstStatus | 'all')[] = ['all', 'approved', 'pending', 'suspended']
const TITLE = 'รายชื่อสถาบัน'
const websiteOf = (i: AdminInstitution) => siteOf(i.website)?.host ?? i.website ?? 'ไม่มีเว็บไซต์'

/** /admin/institutions — book figs 37–40: every institution in one table, and a panel for the open one. */
export function InstitutionsPage() {
  const [text, setText] = useUrlState<string>('q', '')
  const [status, setStatus] = useUrlState<InstStatus | 'all'>('status', 'all', FILTERS)
  const [, setParams] = useSearchParams()
  const panel = useOpenId()
  const { ensure, dialog } = useReauth()
  const q = useQuery({ queryKey: ['admin-institutions'], queryFn: () => listInstitutionsForAdmin() })
  const all = q.data ?? []
  const open = all.find((i) => i.id === panel.id)

  const words = text.trim().toLocaleLowerCase('th').split(/\s+/)
  const found = all.filter((i) => { const own = `${i.name} ${i.website ?? ''} ${i.contact_email ?? ''}`.toLocaleLowerCase('th'); return words.every((w) => own.includes(w)) })
  const inStatus = (s: InstStatus | 'all') => found.filter((i) => s === 'all' || i.status === s)
  const shown = inStatus(status)

  const columns: Column<AdminInstitution>[] = [
    { head: 'สถาบัน', lead: true, cell: (i) => (
      <span className="flex items-center gap-3">
        <Face inst={i} />
        <span className="min-w-0">
          <button type="button" onClick={() => panel.open(i.id)} className="block text-left font-medium hover:underline">{i.name}</button>
          <span className="block text-ink-soft max-md:hidden">{websiteOf(i)}</span>
        </span>
      </span>
    ) },
    { head: 'สถานะ', cell: (i) => <InstitutionPill inst={i} /> },
    { head: 'ลงทะเบียนเมื่อ', className: 'md:whitespace-nowrap', cell: (i) => thaiDate(i.created_at) },
  ]

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={TITLE} />
      <TextField label="ค้นหา" type="search" placeholder="ชื่อสถาบัน เว็บไซต์ หรืออีเมล" value={text} onChange={(e) => setText(e.target.value)} />
      <FilterChips label="กรองตามสถานะ" value={status} onChange={setStatus} chips={FILTERS.map((s) => ({ id: s, label: s === 'all' ? 'ทั้งหมด' : INST_STATUS_LABEL[s], count: q.data ? inStatus(s).length : null }))} />
      {q.isPending ? <SkeletonRows />
        : q.isLoadingError ? <LoadError onRetry={q.refetch} />
          : shown.length === 0 ? (
            <EmptyState title={all.length === 0 ? 'ยังไม่มีสถาบันในระบบ' : 'ไม่พบสถาบันที่ตรงกับเงื่อนไข'}
              action={all.length > 0 && <Button variant="secondary" onClick={(e) => { setParams({}, { replace: true, flushSync: true }); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
          ) : <DataTable key={`${status} ${text}`} caption={TITLE} columns={columns} rows={shown} rowKey={(i) => i.id} pageSize={25} unit="แห่ง" compact stack="mark" opens minWidth="36rem" />}

      <Dialog side open={panel.id !== null && !q.isPending && !q.isLoadingError} title={open?.name ?? 'ข้อมูลสถาบัน'} onClose={panel.close}>
        {open ? <InstitutionPanel key={open.id} inst={open} ensure={ensure} /> : <p role="status">ไม่พบสถาบันนี้ ลิงก์อาจไม่ครบ</p>}
      </Dialog>
      {dialog}
    </section>
  )
}
````

Delete `apps/web/src/features/admin/ReviewDialog.tsx`.

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/admin src/lib src/components src/features/me
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 777 after this task.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/services/admin.ts apps/web/src/lib/demoStaff.ts apps/web/src/lib/useUrlState.ts apps/web/src/components/ui/SelectField.tsx apps/web/src/components/ui/StatusPill.tsx apps/web/src/components/ui/StatCard.tsx apps/web/src/features/admin/MemberPill.tsx apps/web/src/features/admin/UserPanel.tsx apps/web/src/features/admin/UsersPage.tsx apps/web/src/features/admin/InstitutionPill.tsx apps/web/src/features/admin/InstitutionPanel.tsx apps/web/src/features/admin/InstitutionsPage.tsx apps/web/src/features/admin/lists.test.tsx apps/web/src/features/admin/admin.test.tsx apps/web/src/features/admin/ReviewDialog.tsx
git commit -m "feat(web): members and institutions as tables with a panel" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 5: Overview and the staff menu

The overview starts with the work: how many requests wait, of which kind, and for how long (spec §3). Each part loads on its own, and only the part that failed offers another try. Numbers come from counts instead of rows, because an answer stops at 1,000 rows without saying so.

The menu has the work first, then what only the super admin sees, then the person's own account (spec §2). The number beside "คำขอยืนยันสถานะ" is read when the menu opens, not on every page: the list of documents has to come from the API, with a link to every file.

**Files:**
- Create: `apps/web/src/features/admin/systemStatus.ts`, `apps/web/src/features/admin/WaitingCount.tsx`
- Modify: `apps/web/src/services/dashboard.ts`, `apps/web/src/services/logs.ts`, `apps/web/src/features/admin/AdminDashboardPage.tsx`, `apps/web/src/app/nav.ts`, `apps/web/src/app/ZoneNav.tsx`, `apps/web/src/app/navIcons.tsx`, `apps/web/src/components/ui/Skeleton.tsx`
- Delete: `apps/web/src/components/Donut.tsx`
- Test: `apps/web/src/features/admin/overview.test.tsx`, `apps/web/src/components/ui/ui.test.tsx`

**Interfaces:**
- Consumes: `useRequests`, `countText`, `daysSince` (Task 2); `CountMark`, `LoadError` (Task 3); `StatCard` (Task 4).
- Produces:
  - `services/dashboard.ts`: `StaffNumbers`, `getStaffNumbers(now?)`, `getRoleCounts()`, `getMonthBars(now?)`; `getAdminDashboard` is gone.
  - `features/admin/systemStatus.ts`: `LOW_ISSUES = 20`, `useSystemStatus(enabled?)`, query key `['system-status']`.
  - `NavItem` has `group?: string` (the heading it stands under) instead of `extra`.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/admin/overview.test.tsx` (new file):

````tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { ZoneNav } from '../../app/ZoneNav'
import { listInstitutionsForAdmin, listReviewQueue, listVerifyQueue, type AdminUser, type ReviewItem } from '../../services/admin'
import { getMonthBars, getRoleCounts, getStaffNumbers } from '../../services/dashboard'
import { getSystemStatus, type SystemStatus } from '../../services/logs'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { AdminDashboardPage } from './AdminDashboardPage'

vi.mock('../../services/admin', async (orig) => ({ ...(await orig<typeof import('../../services/admin')>()), listReviewQueue: vi.fn(), listInstitutionsForAdmin: vi.fn(), listVerifyQueue: vi.fn() }))
vi.mock('../../services/dashboard', () => ({ getStaffNumbers: vi.fn(), getMonthBars: vi.fn(), getRoleCounts: vi.fn() }))
vi.mock('../../services/logs', () => ({ getSystemStatus: vi.fn() }))

const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()
const doc = (id: string, days: number): ReviewItem => ({ id, title: id, mime_type: 'application/pdf', size_bytes: 1, created_at: ago(days), owner_id: 'o', owner_name: 'ธนกร', owner_avatar: null, url: null })
const member = (id: string, days: number): AdminUser => ({ id, name: id, email: 't@x.th', role: 'learner', is_active: true, created_at: ago(days), last_seen_at: null, avatar_url: null, verified_at: null, university: null })
const status = (issues_left: number | null): SystemStatus => ({ network: 'sepolia', contract_address: '0xc', wallet_address: '0xw', balance_eth: '0.004', issues_left, block: 1, chain: { ok: true, ms: 1 }, ipfs: { ok: true, ms: 1 }, checked_at: ago(0) })

function wrap(role: Profile['role'], el = <AdminDashboardPage />) {
  const auth: AuthState = { session: { user: { id: 'staff' } } as Session, profile: { id: 'staff', role, email: 's@x.th' } as Profile, memberships: [], otpVerified: true, loading: false }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={['/admin/dashboard']}>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listReviewQueue).mockResolvedValue([doc('d1', 6), doc('d2', 1)])
  vi.mocked(listInstitutionsForAdmin).mockResolvedValue([])
  vi.mocked(listVerifyQueue).mockResolvedValue([member('m1', 0)])
  vi.mocked(getStaffNumbers).mockResolvedValue({ members: 1290, online: 3, institutions: 12, issued: 4500 })
  vi.mocked(getMonthBars).mockResolvedValue([{ month: '2026-11', issued: 4, revoked: 1 }, { month: '2026-12', issued: 2, revoked: 0 }])
  vi.mocked(getRoleCounts).mockResolvedValue([{ role: 'learner', count: 1200 }, { role: 'educator', count: 0 }])
  vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status(14) })
})

describe('/admin/dashboard', () => {
  it('starts with the work: how many wait, of which kind, and for how long', async () => {
    wrap('platform_admin')
    const work = within(await screen.findByRole('region', { name: 'รอตรวจ 3 รายการ' }))
    expect(work.getByRole('link', { name: 'เริ่มตรวจ' })).toHaveAttribute('href', '/admin/requests')
    expect(work.getByRole('link', { name: /เอกสาร/ })).toHaveTextContent('เอกสาร2รอนานที่สุด 6 วัน')
    expect(work.getByRole('link', { name: /เอกสาร/ })).toHaveAttribute('href', '/admin/requests?tab=doc')
    expect(work.getByRole('link', { name: /สถาบัน/ })).toHaveTextContent('สถาบัน0ไม่มีรายการรอ')
    expect(work.getByRole('link', { name: /สมาชิก/ })).toHaveTextContent('สมาชิก1เข้ามาวันนี้')
  })

  it('nothing waits: it says so, and offers no work', async () => {
    vi.mocked(listReviewQueue).mockResolvedValue([])
    vi.mocked(listVerifyQueue).mockResolvedValue([])
    wrap('platform_admin')
    expect(await screen.findByText('ไม่มีคำขอที่รอการยืนยัน')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'เริ่มตรวจ' })).not.toBeInTheDocument()
  })

  it('a kind that did not load is not counted as zero, and can be tried again', async () => {
    vi.mocked(listReviewQueue).mockRejectedValueOnce(new Error('network_error'))
    wrap('platform_admin')
    const work = within(await screen.findByRole('region', { name: 'รอตรวจ' }))
    expect(work.getByRole('link', { name: /เอกสาร/ })).toHaveTextContent('เอกสารโหลดไม่ได้')
    await userEvent.setup().click(work.getByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByRole('region', { name: 'รอตรวจ 3 รายการ' })).toBeInTheDocument()
  })

  it('one part that fails leaves the others standing', async () => {
    vi.mocked(getMonthBars).mockRejectedValue(new Error('x'))
    wrap('platform_admin')
    expect(await screen.findByText('1,290')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'ผู้ใช้แยกตามบทบาท' })).getByText('1,200')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'เกียรติบัตรรายเดือน' })).getByRole('button', { name: 'ลองอีกครั้ง' })).toBeInTheDocument()
  })

  it('warns the super admin about the gas while it is below 20 certificates', async () => {
    wrap('super_admin')
    expect(await screen.findByText('ค่าแก๊สเหลือพอออกเกียรติบัตรอีกประมาณ 14 ใบ')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'เติมค่าแก๊ส' })).toHaveAttribute('href', '/admin/system#gas')
  })

  it.each([20, null])('says nothing about the gas at %s', async (left) => {
    vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status(left) })
    wrap('super_admin')
    await screen.findByText('1,290')
    expect(screen.queryByText(/ค่าแก๊สเหลือ/)).not.toBeInTheDocument()
  })

  it('does not ask for the wallet as a platform admin', async () => {
    wrap('platform_admin')
    await screen.findByText('1,290')
    expect(getSystemStatus).not.toHaveBeenCalled()
  })
})

describe('the staff menu', () => {
  const menu = (open = true) => <ZoneNav zone="admin" open={open} onClose={() => undefined} />
  const names = (nav: string) => within(screen.getByRole('navigation', { name: nav })).getAllByRole('link').map((a) => a.textContent)

  it('has the work first, then what only the super admin sees, then their own account', async () => {
    wrap('super_admin', menu())
    expect(await screen.findByText('3')).toBeInTheDocument()
    expect(names('เมนูหลัก')).toEqual(['หน้าหลัก', 'ภาพรวม', 'คำขอยืนยันสถานะ3 รายการรอตรวจ', 'รายชื่อสมาชิก', 'รายชื่อสถาบัน', 'คลังไฟล์', 'ประวัติการทำรายการ'])
    expect(names('เฉพาะผู้ดูแลระบบสูงสุด')).toEqual(['เจ้าหน้าที่ระบบ', 'ตั้งค่าระบบ'])
    expect(names('บัญชีของฉัน')).toEqual(['ข้อมูลส่วนตัว', 'ไฟล์ของฉัน', 'ตั้งค่า'])
  })

  it('a platform admin has no such group', () => {
    wrap('platform_admin', menu())
    expect(screen.queryByRole('navigation', { name: 'เฉพาะผู้ดูแลระบบสูงสุด' })).not.toBeInTheDocument()
  })

  it('shows no number while it is not known, and reads nothing while it is closed', async () => {
    vi.mocked(listReviewQueue).mockRejectedValue(new Error('network_error'))
    wrap('platform_admin', menu())
    await vi.waitFor(() => expect(listVerifyQueue).toHaveBeenCalled())
    expect(names('เมนูหลัก')).toContain('คำขอยืนยันสถานะ')
    vi.clearAllMocks()
    wrap('platform_admin', menu(false))
    expect(listVerifyQueue).not.toHaveBeenCalled()
  })
})
````

`apps/web/src/components/ui/ui.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/ui.test.tsx
+++ b/apps/web/src/components/ui/ui.test.tsx
@@ -285,5 +285,5 @@ describe('ui primitives', () => {
   })
   it('shaped skeletons are labelled busy and hide their blocks', () => {
-    for (const el of [<SkeletonProfile key="p" />, <SkeletonProfile key="l" logo />, <SkeletonDashboard key="d" />, <SkeletonDashboard key="c" charts />, <SkeletonForm key="f" />]) {
+    for (const el of [<SkeletonProfile key="p" />, <SkeletonProfile key="l" logo />, <SkeletonDashboard key="d" />, <SkeletonForm key="f" />]) {
       const { unmount } = render(el)
       const s = screen.getByLabelText('กำลังโหลด')
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/admin/overview.test.tsx
```

Expected: 10 of 11 tests fail.

- [ ] **Step 3: Write the code**

`apps/web/src/services/dashboard.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/dashboard.ts
+++ b/apps/web/src/services/dashboard.ts
@@ -1,6 +1,9 @@
-import { DEMO, demoFixtures } from '../lib/demo'
+import { DEMO, demo, demoFixtures } from '../lib/demo'
+import { demoStaff } from '../lib/demoStaff'
+import { CHECKED_ROLES, ONLINE_WINDOW_MS } from '../lib/memberStatus'
 import { supabase } from '../lib/supabase'
 import type { Database } from '../types/database'
 import type { InstStatus } from './institutions'
+import { readAll } from './readAll'
 
 type CertStatus = Database['public']['Enums']['cert_status']
@@ -83,14 +86,7 @@ export async function getInstitutionDashboard(instId: string): Promise<Instituti
 
 export type MonthBar = { month: string; issued: number; revoked: number }
-export type AdminDashboard = {
-  users: Record<UserRole, number>
-  online: number
-  institutions: Record<InstStatus, number>
-  certs: CertCounts
-  months: MonthBar[]
-}
-const ZERO_ROLES: Record<UserRole, number> = { learner: 0, educator: 0, institution_admin: 0, platform_admin: 0, super_admin: 0 }
-const ZERO_INST: Record<InstStatus, number> = { pending: 0, approved: 0, suspended: 0 }
-export const ONLINE_WINDOW_MS = 5 * 60_000
+/** `members`: learners and educators. `issued`: every certificate issued, also those revoked later. */
+export type StaffNumbers = { members: number; online: number; institutions: number; issued: number }
+const ROLES: UserRole[] = ['learner', 'educator', 'institution_admin', 'platform_admin', 'super_admin']
 
 /** The last `n` calendar months as YYYY-MM keys, oldest first. */
@@ -111,33 +107,43 @@ export function monthBars(rows: { issued_at: string | null; revoked_at: string |
 }
 
-export async function getAdminDashboard(now = new Date()): Promise<AdminDashboard> {
-  const months = lastMonths(12, now)
+type Counted = PromiseLike<{ count: number | null; error: unknown }>
+/** The total of a query with `head: true`. No total is an error, not a zero. */
+async function total(q: Counted): Promise<number> {
+  const { count, error } = await q
+  if (error) throw error
+  if (count === null) throw new Error('count missing')
+  return count
+}
+const accounts = () => supabase.from('profiles').select('id', { count: 'exact', head: true }).is('deleted_at', null)
+
+export async function getStaffNumbers(now = new Date()): Promise<StaffNumbers> {
   if (DEMO) {
-    const certs = demoFixtures.issued()
-    const inst = demoFixtures.institution()
+    const people = demoStaff.people()
     return {
-      users: countBy(demoFixtures.people().map((p) => p.profile), 'role', ZERO_ROLES),
-      online: 1,
-      institutions: { ...ZERO_INST, [inst.status]: 1 },
-      certs: countBy(certs, 'status', ZERO_CERTS),
-      months: monthBars(certs.map((c) => ({ issued_at: c.issued_at, revoked_at: c.status === 'revoked' ? c.issued_at : null })), months),
+      members: people.filter((u) => u.role === 'learner' || u.role === 'educator').length,
+      online: people.filter((u) => u.last_seen_at !== null && now.getTime() - new Date(u.last_seen_at).getTime() < ONLINE_WINDOW_MS).length,
+      institutions: (await demo.adminInstitutions('approved')).length, issued: demoFixtures.issued().filter((c) => c.issued_at).length,
     }
   }
-  const since = `${months[0]}-01T00:00:00Z`
-  const onlineSince = new Date(now.getTime() - ONLINE_WINDOW_MS).toISOString()
-  const [users, online, insts, certs, dated] = await Promise.all([
-    supabase.from('profiles').select('role').is('deleted_at', null).limit(20000),
-    supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('last_seen_at', onlineSince),
-    supabase.from('institutions').select('status').limit(10000),
-    supabase.from('certificates').select('status').limit(50000),
-    supabase.from('certificates').select('issued_at, revoked_at').or(`issued_at.gte.${since},revoked_at.gte.${since}`).limit(50000),
+  const [members, online, institutions, issued] = await Promise.all([
+    total(accounts().in('role', CHECKED_ROLES)),
+    total(accounts().gte('last_seen_at', new Date(now.getTime() - ONLINE_WINDOW_MS).toISOString())),
+    total(supabase.from('institutions').select('id', { count: 'exact', head: true }).eq('status', 'approved')),
+    total(supabase.from('certificates').select('id', { count: 'exact', head: true }).not('issued_at', 'is', null)),
   ])
-  for (const r of [users, online, insts, certs, dated]) if (r.error) throw r.error
-  return {
-    users: countBy(users.data ?? [], 'role', ZERO_ROLES),
-    online: online.count ?? 0,
-    institutions: countBy(insts.data ?? [], 'status', ZERO_INST),
-    certs: countBy(certs.data ?? [], 'status', ZERO_CERTS),
-    months: monthBars(dated.data ?? [], months),
-  }
+  return { members, online, institutions, issued }
+}
+
+export async function getRoleCounts(): Promise<{ role: UserRole; count: number }[]> {
+  if (DEMO) return ROLES.map((role) => ({ role, count: demoStaff.people().filter((u) => u.role === role).length }))
+  return Promise.all(ROLES.map(async (role) => ({ role, count: await total(accounts().eq('role', role)) })))
+}
+
+/** Certificates issued and revoked in each of the last 12 months. */
+export async function getMonthBars(now = new Date()): Promise<MonthBar[]> {
+  const months = lastMonths(12, now)
+  if (DEMO) return monthBars(demoFixtures.issued().map((c) => ({ issued_at: c.issued_at, revoked_at: c.revoked_at ?? null })), months)
+  const since = `${months[0]}-01T00:00:00Z`
+  return monthBars(await readAll((from, to) => supabase.from('certificates').select('issued_at, revoked_at', { count: 'exact' })
+    .or(`issued_at.gte.${since},revoked_at.gte.${since}`).order('created_at').order('id').range(from, to)), months)
 }
````

`apps/web/src/services/logs.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/logs.ts
+++ b/apps/web/src/services/logs.ts
@@ -1,3 +1,4 @@
 import { DEMO } from '../lib/demo'
+import { demoStaff } from '../lib/demoStaff'
 import { supabase } from '../lib/supabase'
 import type { Database } from '../types/database'
@@ -95,4 +96,5 @@ export type SystemStatus = {
 }
 export function getSystemStatus(): Promise<Result<SystemStatus>> {
+  if (DEMO) return demoStaff.systemStatus()
   return callApi('system-status', {})
 }
````

`apps/web/src/features/admin/systemStatus.ts` (new file):

````ts
import { useQuery } from '@tanstack/react-query'
import { getSystemStatus } from '../../services/logs'

/** Below this many certificates left, the wallet has to be topped up. */
export const LOW_ISSUES = 20

/** The state of the wallet, the blockchain and IPFS. The API answers the super admin only. */
export function useSystemStatus(enabled = true) {
  return useQuery({
    queryKey: ['system-status'], enabled, staleTime: 60_000,
    queryFn: async () => { const r = await getSystemStatus(); if (!r.ok) throw new Error(r.code); return r.data },
  })
}
````

`apps/web/src/features/admin/WaitingCount.tsx` (new file):

````tsx
import { CountMark } from '../../components/ui/FilterChips'
import { countText, useRequests } from './requests'

/** How many requests wait, beside คำขอยืนยันสถานะ in the menu. Nothing when there are none, or the number is not known. */
export default function WaitingCount() {
  const text = countText(useRequests().count('all'))
  if (text === null || text === '0') return null
  return <span className="relative ml-auto"><CountMark>{text}</CountMark><span className="sr-only"> รายการรอตรวจ</span></span>
}
````

`apps/web/src/features/admin/AdminDashboardPage.tsx` (replace the whole file):

````tsx
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ClockIcon } from '../../components/ui/Icons'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { getMonthBars, getRoleCounts, getStaffNumbers, type MonthBar } from '../../services/dashboard'
import { useAuth } from '../auth/useAuth'
import { countText, daysSince, KIND_LABEL, KINDS, sinceOf, useRequests } from './requests'
import { LOW_ISSUES, useSystemStatus } from './systemStatus'

const EVERY = 60_000
const n = (v: number) => v.toLocaleString('th-TH')

/** /admin/dashboard — book fig 36: what waits for staff first, then how much the system is used. Each part loads, and fails, by itself. */
export function AdminDashboardPage() {
  const numbers = useQuery({ queryKey: ['admin-dashboard', 'numbers'], queryFn: () => getStaffNumbers(), refetchInterval: EVERY })
  const months = useQuery({ queryKey: ['admin-dashboard', 'months'], queryFn: () => getMonthBars(), refetchInterval: EVERY })
  const roles = useQuery({ queryKey: ['admin-dashboard', 'roles'], queryFn: getRoleCounts, refetchInterval: EVERY })
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ภาพรวม" />
      <Waiting />
      <LowGas />
      <Part of={numbers} height="h-32">{(d) => (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          <StatCard label="สมาชิก" value={d.members} />
          <StatCard label="กำลังออนไลน์" value={d.online} />
          <StatCard label="สถาบันที่ผ่านการยืนยัน" value={d.institutions} />
          <StatCard label="เกียรติบัตรที่ออกแล้ว" value={d.issued} />
        </div>
      )}</Part>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card id="monthly" title="เกียรติบัตรรายเดือน"><Part of={months} height="h-64">{(bars) => <MonthChart bars={bars} />}</Part></Card>
        <Card id="by-role" title="ผู้ใช้แยกตามบทบาท"><Part of={roles} height="h-64">{(rows) => <RoleBars rows={rows} />}</Part></Card>
      </div>
    </section>
  )
}

const Card = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg bg-paper p-5 shadow-card md:p-6"><h2 id={id} className="text-xl">{title}</h2>{children}</section>
)

/** A block of the right height until its data is here. A refresh that failed keeps what was shown. */
function Part<T>({ of: q, height, children }: { of: { data: T | undefined; isError: boolean; refetch: () => Promise<unknown> }; height: string; children: (d: T) => ReactNode }) {
  if (q.data !== undefined) return children(q.data)
  return q.isError ? <LoadError onRetry={q.refetch} /> : <div aria-busy="true" aria-label="กำลังโหลด" className={`skeleton skel-block w-full rounded-lg ${height}`} />
}

/** How much waits, and for how long. The same lists as the request page, so an answer there counts here at once. */
function Waiting() {
  const q = useRequests()
  if (q.loading) return <div aria-busy="true" aria-label="กำลังโหลด" className="skeleton skel-block h-48 w-full rounded-lg" />
  const total = countText(q.count('all'))
  if (total === '0') return <p role="status" className="rounded-lg bg-paper p-5 font-medium shadow-card">ไม่มีคำขอที่รอการยืนยัน</p>
  return (
    <section aria-labelledby="waiting" className="flex flex-col gap-4 rounded-lg bg-brand p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="waiting" className="text-2xl">{total ? `รอตรวจ ${total} รายการ` : 'รอตรวจ'}</h2>
        {q.reqs.length > 0 && <Link to="/admin/requests" className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-on-primary transition-colors duration-150 hover:bg-primary-hover">เริ่มตรวจ</Link>}
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {KINDS.map((k) => {
          const count = countText(q.count(k))
          const first = q.reqs.find((r) => r.kind === k) // the longest wait comes first
          const days = first && daysSince(sinceOf(first))
          return (
            <li key={k}>
              <Link to={`/admin/requests?tab=${k}`} className="flex h-full flex-col gap-1 rounded-md bg-paper p-4 transition-colors duration-150 hover:bg-surface">
                <span className="flex items-baseline justify-between gap-3"><span className="font-medium">{KIND_LABEL[k]}</span>{count && <span className="font-serif text-4xl leading-tight italic tabular">{count}</span>}</span>
                <span className="text-ink-soft">{!count ? 'โหลดไม่ได้' : days === undefined ? 'ไม่มีรายการรอ' : days === 0 ? 'เข้ามาวันนี้' : `รอนานที่สุด ${n(days)} วัน`}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      {q.missing.length > 0 && <div className="rounded-md bg-paper p-4"><LoadError code={q.forbidden ? 'forbidden' : 'network_error'} onRetry={q.retry} /></div>}
    </section>
  )
}

/** Only the super admin can read the wallet; warn here before issuing starts to fail. */
function LowGas() {
  const { profile } = useAuth()
  const left = useSystemStatus(profile?.role === 'super_admin').data?.issues_left
  if (left == null || left >= LOW_ISSUES) return null
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-field bg-paper p-4">
      <ClockIcon className="shrink-0 text-amber" />
      <span className="min-w-0 flex-1 basis-56 font-medium">ค่าแก๊สเหลือพอออกเกียรติบัตรอีกประมาณ {n(left)} ใบ</span>
      <Link to="/admin/system#gas" className="inline-flex min-h-11 items-center font-medium underline">เติมค่าแก๊ส</Link>
    </p>
  )
}

const MONTH = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('th-TH', { month: 'short' })

/** Monthly issued / revoked bars, drawn with plain elements (no chart library) and a table for screen readers. */
function MonthChart({ bars }: { bars: MonthBar[] }) {
  const max = Math.max(1, ...bars.map((b) => Math.max(b.issued, b.revoked)))
  if (bars.every((b) => b.issued === 0 && b.revoked === 0)) {
    return <p className="rounded-md bg-surface p-6 text-ink-soft">ยังไม่มีการออกหรือเพิกถอนเกียรติบัตรใน 12 เดือนนี้</p>
  }
  return (
    <figure className="flex flex-col gap-4">
      <div aria-hidden="true" className="flex h-48 items-end gap-1 border-b border-field sm:gap-2">
        {bars.map((b) => (
          <div key={b.month} className="flex h-full flex-1 items-end justify-center gap-0.5 sm:gap-1">
            {b.issued > 0 && <span className="w-1/2 max-w-5 rounded-t-sm border border-field bg-brand" style={{ height: `${(b.issued / max) * 100}%` }} title={n(b.issued)} />}
            {b.revoked > 0 && <span className="w-1/2 max-w-5 rounded-t-sm bg-ink" style={{ height: `${(b.revoked / max) * 100}%` }} title={n(b.revoked)} />}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-1 text-center text-ink-soft sm:gap-2 max-sm:[&>span:not(:nth-child(3n))]:invisible">
        {bars.map((b) => <span key={b.month} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{MONTH(b.month)}</span>)}
      </div>
      <figcaption className="flex flex-wrap gap-5">
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm border border-field bg-brand" />ออกเกียรติบัตร</span>
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-ink" />เพิกถอน</span>
      </figcaption>
      <table className="sr-only">
        <caption>เกียรติบัตรรายเดือน 12 เดือนล่าสุด</caption>
        <thead><tr><th>เดือน</th><th>ออกเกียรติบัตร</th><th>เพิกถอน</th></tr></thead>
        <tbody>{bars.map((b) => <tr key={b.month}><td>{MONTH(b.month)}</td><td>{b.issued}</td><td>{b.revoked}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/** Every role, also one with nobody in it. The bar compares; the number beside it is the fact. */
function RoleBars({ rows }: { rows: Awaited<ReturnType<typeof getRoleCounts>> }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <dl className="flex flex-col gap-4">
      {rows.map((r) => (
        <div key={r.role} className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-4"><dt>{USER_ROLE_LABEL[r.role]}</dt><dd className="font-medium tabular">{n(r.count)}</dd></div>
          {r.count > 0 && <span aria-hidden="true" className="h-2.5 min-w-1 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />}
        </div>
      ))}
    </dl>
  )
}
````

`apps/web/src/app/nav.ts` (replace the whole file):

````ts
import type { MemberRole, UserRole } from '../features/auth/session'

/** href: a link out of the zone (no route of its own), e.g. หน้าหลัก = the public home page (D-074). */
export type NavItem = { path: string; label: string; href?: string; memberRoles?: MemberRole[]; platformRoles?: UserRole[]; group?: string; title?: string; tabs?: Record<string, string> }

const INST_ADMINS: MemberRole[] = ['owner', 'admin']
export const ISSUERS: MemberRole[] = ['owner', 'admin', 'issuer']

// Main menus follow the thesis book (บทที่ 2, รูปที่ 15, 24, 36) word for word; items with a `group` follow under that heading (D-042).
// The staff menu keeps the words of the book, in the order of the work and in three groups (D-085).
// D-085 is the exception: the institution menu, and one folder (แฟ้มสะสมผลงาน / ไฟล์ของฉัน) where the book has two pages.
// D-074: หน้าหลัก is the public home page (a menu item for staff, the logo for an institution); their overview is ภาพรวม.
const MORE = 'เมนูเพิ่มเติม'
const TOP_ONLY = 'เฉพาะผู้ดูแลระบบสูงสุด'
const MINE = 'บัญชีของฉัน'
const HOME: NavItem = { path: 'home', label: 'หน้าหลัก', href: '/' }
export const ME_NAV: NavItem[] = [
  { path: 'dashboard', label: 'หน้าหลัก' },
  { path: 'profile', label: 'ข้อมูลส่วนตัว' },
  { path: 'documents', label: 'แฟ้มสะสมผลงาน' },
  { path: 'institutions', label: 'สถาบันของฉัน', group: MORE },
  { path: 'settings', label: 'ตั้งค่า', group: MORE },
]

// D-085: five items for the institution instead of eleven; หน้าหลัก is the logo.
export const INSTITUTION_NAV: NavItem[] = [
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'certificates', label: 'เกียรติบัตร', memberRoles: ISSUERS },
  { path: 'members', label: 'สมาชิก', memberRoles: INST_ADMINS, tabs: { requests: 'คำขอเข้าร่วมสถาบัน' } },
  { path: 'audit', label: 'ประวัติ', title: 'ประวัติการทำรายการ', memberRoles: INST_ADMINS },
  { path: 'info', label: 'ข้อมูลสถาบัน', memberRoles: INST_ADMINS, tabs: { templates: 'แม่แบบเกียรติบัตร' } },
]

export const ADMIN_NAV: NavItem[] = [
  HOME,
  { path: 'dashboard', label: 'ภาพรวม' },
  { path: 'requests', label: 'คำขอยืนยันสถานะ' },
  { path: 'users', label: 'รายชื่อสมาชิก' },
  { path: 'institutions', label: 'รายชื่อสถาบัน' },
  { path: 'files', label: 'คลังไฟล์' },
  { path: 'logs', label: 'ประวัติการทำรายการ' }, // menu keeps one line; the page title says "และรายงาน"
  { path: 'admins', label: 'เจ้าหน้าที่ระบบ', platformRoles: ['super_admin'], group: TOP_ONLY },
  { path: 'system', label: 'ตั้งค่าระบบ', platformRoles: ['super_admin'], group: TOP_ONLY },
  { path: 'profile', label: 'ข้อมูลส่วนตัว', group: MINE },
  { path: 'documents', label: 'ไฟล์ของฉัน', group: MINE },
  { path: 'settings', label: 'ตั้งค่า', group: MINE },
]

export function visibleNav(nav: NavItem[], role: UserRole, memberRole?: MemberRole): NavItem[] {
  return nav.filter(
    (n) =>
      (!n.platformRoles || n.platformRoles.includes(role)) &&
      (!n.memberRoles || (memberRole !== undefined && n.memberRoles.includes(memberRole))),
  )
}
````

`apps/web/src/app/ZoneNav.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/app/ZoneNav.tsx
+++ b/apps/web/src/app/ZoneNav.tsx
@@ -1,3 +1,3 @@
-import { Fragment, useEffect } from 'react'
+import { Fragment, lazy, Suspense, useEffect } from 'react'
 import { Link, NavLink, useLocation, useParams } from 'react-router-dom'
 import { initialOf } from '../components/ProfileCover'
@@ -9,4 +9,7 @@ import { ADMIN_NAV, INSTITUTION_NAV, ME_NAV, visibleNav, type NavItem } from './
 import { NavIcon } from './navIcons'
 
+// Its own piece: the public pages carry this menu too, and need nothing of the staff pages.
+const WaitingCount = lazy(() => import('../features/admin/WaitingCount'))
+
 export type Zone = 'me' | 'institution' | 'admin'
 const NAV = { me: ME_NAV, institution: INSTITUTION_NAV, admin: ADMIN_NAV }
@@ -48,5 +51,5 @@ export function ZoneNav({ zone, open, onClose }: { zone: Zone; open: boolean; on
   const staffOf = memberships.filter((m) => m.member_role !== 'member')
   const joined = memberships.filter((m) => m.member_role === 'member')
-  const groups = [{ label: 'เมนูหลัก', list: items.filter((i) => !i.extra) }, { label: 'เมนูเพิ่มเติม', list: items.filter((i) => i.extra) }].filter((g) => g.list.length > 0)
+  const groups = [...new Set(items.map((i) => i.group))].map((heading) => ({ heading, label: heading ?? 'เมนูหลัก', list: items.filter((i) => i.group === heading) }))
 
   return (
@@ -64,5 +67,5 @@ export function ZoneNav({ zone, open, onClose }: { zone: Zone; open: boolean; on
           <Fragment key={g.label}>
           <nav aria-label={g.label} className="flex w-full flex-col gap-1">
-            {g.label === 'เมนูเพิ่มเติม' && <p className="mt-2 px-3 text-on-dark/60">เมนูเพิ่มเติม</p>}
+            {g.heading && <p className="mt-2 px-3 text-on-dark/60">{g.heading}</p>}
             <ul className="flex flex-col gap-1">
               {g.list.map((item) => (
@@ -76,4 +79,5 @@ export function ZoneNav({ zone, open, onClose }: { zone: Zone; open: boolean; on
                         <span className="relative"><NavIcon zone={zone} path={item.path} /></span>
                         <span className="relative whitespace-nowrap">{item.label}</span>
+                        {zone === 'admin' && item.path === 'requests' && open && <Suspense fallback={null}><WaitingCount /></Suspense>}
                       </>
                     )}
@@ -84,5 +88,5 @@ export function ZoneNav({ zone, open, onClose }: { zone: Zone; open: boolean; on
           </nav>
           {/* D-074: institution staff reach their institution's overview from the home page too. */}
-          {zone === 'me' && g.label === 'เมนูหลัก' && staffOf.length > 0 && (
+          {zone === 'me' && !g.heading && staffOf.length > 0 && (
             <nav aria-label="ภาพรวมสถาบัน" className="flex flex-col gap-1">
               {staffOf.map((m) => (
````

`apps/web/src/app/navIcons.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/app/navIcons.tsx
+++ b/apps/web/src/app/navIcons.tsx
@@ -28,5 +28,5 @@ const BY_PATH: Record<string, Record<string, string>> = {
   me: { dashboard: 'home', profile: 'person', documents: 'docCheck', institutions: 'building', settings: 'settings' },
   institution: { dashboard: 'dashboard', certificates: 'docCheck', members: 'people', audit: 'history', info: 'building', revoke: 'revoke', jobs: 'stack' }, // jobs: the skills tile of ProfileHero
-  admin: { home: 'home', profile: 'person', documents: 'docCheck', dashboard: 'dashboard', institutions: 'building', users: 'people', requests: 'eventAvailable', logs: 'history', files: 'folder', admins: 'shield', system: 'settings' },
+  admin: { home: 'home', profile: 'person', documents: 'docCheck', dashboard: 'dashboard', institutions: 'building', users: 'people', requests: 'eventAvailable', logs: 'history', files: 'folder', admins: 'shield', system: 'settings', settings: 'settings' },
 }
 
````

`apps/web/src/components/ui/Skeleton.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/components/ui/Skeleton.tsx
+++ b/apps/web/src/components/ui/Skeleton.tsx
@@ -46,6 +46,6 @@ export function SkeletonProfile({ logo = false }: { logo?: boolean }) {
 }
 
-/** A dashboard (D-067): page title, then the four number tiles (or two chart panels) and a list, as the real page lays them out. */
-export function SkeletonDashboard({ charts = false }: { charts?: boolean }) {
+/** A dashboard (D-067): page title, then the four number tiles and a list, as the real page lays them out. */
+export function SkeletonDashboard() {
   return (
     <div aria-busy="true" aria-label="กำลังโหลด" className="skeleton flex flex-col gap-8">
@@ -54,7 +54,5 @@ export function SkeletonDashboard({ charts = false }: { charts?: boolean }) {
         <div className="skel-block h-5 w-80 max-w-full rounded-sm" />
       </div>
-      {charts
-        ? <div aria-hidden="true" className="grid grid-cols-1 gap-6 lg:grid-cols-2">{[0, 1].map((i) => <div key={i} className="skel-block h-64 w-full rounded-lg" />)}</div>
-        : <div aria-hidden="true" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skel-block h-36 w-full rounded-lg" />)}</div>}
+      <div aria-hidden="true" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skel-block h-36 w-full rounded-lg" />)}</div>
       <div aria-hidden="true" className="skel-block h-48 w-full rounded-lg" />
     </div>
````

Delete `apps/web/src/components/Donut.tsx`.

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/admin src/app src/components/ui src/services
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 788 after this task.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/services/dashboard.ts apps/web/src/services/logs.ts apps/web/src/features/admin/systemStatus.ts apps/web/src/features/admin/WaitingCount.tsx apps/web/src/features/admin/AdminDashboardPage.tsx apps/web/src/features/admin/overview.test.tsx apps/web/src/app/nav.ts apps/web/src/app/ZoneNav.tsx apps/web/src/app/navIcons.tsx apps/web/src/components/ui/Skeleton.tsx apps/web/src/components/ui/ui.test.tsx apps/web/src/components/Donut.tsx
git commit -m "feat(web): the staff overview and menu start with the work" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 6: File library and logs

The library is read once for each view and then searched, filtered and paged in the browser; the view and the filters are in the address (spec §7). The 4 tiles of file types and "ไฟล์ล่าสุด" go. The logs get one field for the category, in four groups, instead of 14 tabs, 50 rows a page, and a line instead of a cut-off table on a phone (spec §8). `?tab=` and `?range=` keep their values. The CSV has every row that matches, not only the page shown.

**Files:**
- Modify: `apps/web/src/services/files.ts`, `apps/web/src/services/audit.ts`, `apps/web/src/services/logs.ts`, `apps/web/src/features/admin/FilesPage.tsx`, `apps/web/src/features/admin/LogsPage.tsx`, `apps/web/src/features/institution/AuditPage.tsx`
- Delete: `apps/web/src/features/admin/admin.test.tsx`, `apps/web/src/components/FileTypeTiles.tsx`
- Test: `apps/web/src/features/admin/files.test.tsx`, `apps/web/src/features/admin/logs.test.tsx`

**Interfaces:**
- Consumes: `SelectField`, `StatusPill`, `useUrlState`, `useSettled` (Task 4); `FilterChips`, `LoadError` (Task 3); `demoStaff` (Task 2).
- Produces:
  - `services/files.ts`: `LIBRARY_LIMIT = 1000`, `listLibrary(view: 'active' | 'trash')`; `manageLibraryFile(source, id, action)` as before.
  - `services/logs.ts`: `LIMIT` is exported. `AuditTable({ rows, brief? })`; the page of the institution does not pass `brief` and stays as it is.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/admin/files.test.tsx` (new file):

````tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from '../../components/ui/Toaster'
import { msgOf } from '../../lib/messages'
import { LIBRARY_LIMIT, listLibrary, manageLibraryFile, type LibraryFile } from '../../services/files'
import { FilesPage } from './FilesPage'

vi.mock('../../services/files', async (orig) => ({ ...(await orig<typeof import('../../services/files')>()), listLibrary: vi.fn(), manageLibraryFile: vi.fn() }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const file = (over: Partial<LibraryFile> = {}): LibraryFile => ({
  id: 'f1', source: 'storage', name: 'ผลงาน.pdf', kind: 'pdf', mime: 'application/pdf', size_bytes: 2048, owner: 'ธนกร ศรีวัฒน์', institution: null,
  created_at: '2026-12-01T00:00:00Z', deleted_at: null, purge_at: null, deletable: true, cert_status: null, ...over,
})
const live = file({ id: 'c1', source: 'ipfs', name: 'ค่ายวิทย์.pdf', owner: 'ศิรินทร์ บุญมา', institution: 'วิทยาลัยตัวอย่าง', deletable: false, cert_status: 'verified' })
const gone = file({ id: 'f2', name: 'เก่า.png', kind: 'image', deleted_at: '2026-12-20T00:00:00Z', purge_at: '2027-01-19T00:00:00Z' })

let active: LibraryFile[], trash: LibraryFile[]
function wrap(at = '/admin/files') {
  const router = createMemoryRouter([{ path: '/admin/files', element: <><FilesPage /><Toaster /></> }], { initialEntries: [at] })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}
const rows = async () => within(await screen.findByRole('table')).getAllByRole('row').slice(1)

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  active = [file(), live]
  trash = [gone]
  vi.mocked(listLibrary).mockImplementation(async (view) => (view === 'trash' ? trash : active))
})

describe('/admin/files', () => {
  it('finds by file, owner or institution, and by kind and place; the choices are in the address', async () => {
    const user = userEvent.setup()
    const router = wrap()
    expect(await rows()).toHaveLength(2)
    await user.type(screen.getByRole('searchbox', { name: 'ค้นหา' }), 'ตัวอย่าง ศิรินทร์')
    expect(await rows()).toHaveLength(1)
    expect((await rows())[0]).toHaveTextContent('ค่ายวิทย์.pdf')
    await user.selectOptions(screen.getByRole('combobox', { name: 'แหล่งเก็บ' }), 'storage')
    expect(router.state.location.search).toContain('source=storage')
    expect(screen.getByText('ไม่พบไฟล์ที่ตรงกับเงื่อนไข')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
    expect(await rows()).toHaveLength(2)
    expect(router.state.location.search).toBe('')
  })

  it('a certificate in force has no way to the trash, and one line says why', async () => {
    wrap()
    await rows()
    expect(screen.getByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ย้าย ค่ายวิทย์.pdf ไปถังขยะ' })).not.toBeInTheDocument()
    expect(screen.getByText('เกียรติบัตรที่ยังมีผลย้ายไปถังขยะไม่ได้ เพราะยังต้องใช้ตรวจสอบ')).toBeInTheDocument()
  })

  it('asks before a file goes to the trash; afterwards the row is gone and the heading has the focus', async () => {
    vi.mocked(manageLibraryFile).mockImplementation(async () => { active = [live]; return { ok: true, data: { id: 'x', action: 'x' } } })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
    expect(manageLibraryFile).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('dialog', { name: 'ย้ายไฟล์ไปถังขยะ' })).getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(manageLibraryFile).toHaveBeenCalledWith('storage', 'f1', 'delete')
    expect(await rows()).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'คลังไฟล์' })).toHaveFocus()
  })

  it('a file that could not be moved to the trash: the dialog says why, once', async () => {
    vi.mocked(manageLibraryFile).mockResolvedValue({ ok: false, code: 'network_error' })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'ย้าย ผลงาน.pdf ไปถังขยะ' }))
    const box = within(screen.getByRole('dialog', { name: 'ย้ายไฟล์ไปถังขยะ' }))
    await user.click(box.getByRole('button', { name: 'ย้ายไปถังขยะ' }))
    expect(await box.findByText(msgOf('network_error').title)).toBeInTheDocument()
    expect(screen.getAllByText(msgOf('network_error').title)).toHaveLength(1) // no message over the dialog's own
  })

  it('the trash: how many, until when, and a way back', async () => {
    vi.mocked(manageLibraryFile).mockImplementation(async () => { trash = []; return { ok: true, data: { id: 'x', action: 'x' } } })
    const user = userEvent.setup()
    const router = wrap()
    await user.click(await screen.findByRole('button', { name: 'ถังขยะ (1)' }))
    expect(router.state.location.search).toBe('?view=trash')
    expect(screen.getByRole('heading', { name: 'ถังขยะ' })).toHaveFocus()
    expect((await rows())[0]).toHaveTextContent(/จะลบถาวร.*2570/)
    await user.click(screen.getByRole('button', { name: 'กู้คืน เก่า.png' }))
    expect(manageLibraryFile).toHaveBeenCalledWith('storage', 'f2', 'restore')
    expect(await screen.findByText('ถังขยะว่างอยู่')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'กลับไปคลังไฟล์' }))
    expect(await rows()).toHaveLength(2)
  })

  it('opens the tab before the link is known, and closes it when there is none', async () => {
    const tab = { close: vi.fn(), location: { href: '' }, opener: {} }
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    vi.mocked(manageLibraryFile).mockResolvedValueOnce({ ok: true, data: { id: 'f1', action: 'open', url: 'https://files.example/x' } }).mockResolvedValueOnce({ ok: false, code: 'file_unavailable' })
    const user = userEvent.setup()
    wrap()
    await user.click(await screen.findByRole('button', { name: 'เปิดไฟล์ ผลงาน.pdf' }))
    expect(tab.location.href).toBe('https://files.example/x')
    expect(tab.opener).toBeNull()
    await user.click(screen.getByRole('button', { name: 'เปิดไฟล์ ผลงาน.pdf' }))
    expect(tab.close).toHaveBeenCalledOnce()
    expect(await screen.findByText(msgOf('file_unavailable').title)).toBeInTheDocument()
    open.mockRestore()
  })

  it('says that older files may be missing once a source gives as many as it can', async () => {
    active = Array.from({ length: LIBRARY_LIMIT }, (_, i) => file({ id: `f${i}`, name: `ไฟล์ ${i}.pdf` }))
    wrap()
    expect(await rows()).toHaveLength(25)
    expect(screen.getByText('หน้า 1 จาก 40 · 1,000 ไฟล์')).toBeInTheDocument()
    expect(screen.getByText('แสดงเฉพาะไฟล์ล่าสุด ไฟล์เก่ากว่านี้อาจไม่อยู่ในรายการ')).toBeInTheDocument()
  })

  it('a library that did not load can be tried again', async () => {
    vi.mocked(listLibrary).mockRejectedValueOnce(new Error('network_error'))
    wrap('/admin/files')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await rows()).toHaveLength(2)
  })
})
````

`apps/web/src/features/admin/logs.test.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/admin/logs.test.tsx
+++ b/apps/web/src/features/admin/logs.test.tsx
@@ -4,4 +4,5 @@ import userEvent from '@testing-library/user-event'
 import { MemoryRouter } from 'react-router-dom'
 import { beforeEach, describe, expect, it, vi } from 'vitest'
+import { downloadCsv } from '../../lib/csv'
 import { listAllAudit } from '../../services/audit'
 import { listSiteLog } from '../../services/logs'
@@ -11,5 +12,6 @@ const role = vi.hoisted(() => ({ value: 'super_admin' }))
 vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'u1', role: role.value } }) }))
 vi.mock('../../services/audit', () => ({ listAllAudit: vi.fn() }))
-vi.mock('../../services/logs', async (orig) => ({ ...(await orig<typeof import('../../services/logs')>()), listSiteLog: vi.fn() }))
+vi.mock('../../services/logs', async (orig) => ({ ...(await orig<typeof import('../../services/logs')>()), listSiteLog: vi.fn(), recordExport: vi.fn() }))
+vi.mock('../../lib/csv', () => ({ downloadCsv: vi.fn() }))
 
 const show = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><LogsPage /></MemoryRouter></QueryClientProvider>)
@@ -37,4 +39,5 @@ describe('LogsPage (D-082)', () => {
     expect(rows[0]).toHaveTextContent('IP 10.0.0.1 · Chrome')
     expect(rows[0]).toHaveTextContent('ไม่สำเร็จ')
+    expect(screen.getByText('5 รายการ')).toBeInTheDocument()
     expect(rows[1]).toHaveTextContent('ระบบ')
     expect(rows[1]).toHaveTextContent('ลบไฟล์ถาวร')
@@ -45,5 +48,5 @@ describe('LogsPage (D-082)', () => {
     expect(rows[4]).toHaveTextContent('ลบผลงาน')
     expect(rows[4]).toHaveTextContent('ผลงานของ ธนกร · image/png')
-    await userEvent.setup().selectOptions(screen.getByLabelText('หมวดบันทึก', { selector: 'select' }), 'share')
+    await userEvent.setup().selectOptions(screen.getByRole('combobox', { name: 'หมวดบันทึก' }), 'share')
     expect(listSiteLog).toHaveBeenLastCalledWith('share', expect.any(String))
   })
@@ -53,7 +56,33 @@ describe('LogsPage (D-082)', () => {
     show()
     expect(await screen.findByText('ไม่มีรายการในช่วงเวลานี้')).toBeInTheDocument()
-    expect(screen.queryByRole('tab', { name: 'ทั้งหมด' })).not.toBeInTheDocument()
-    expect(screen.queryByRole('option', { name: 'ลิงก์แชร์' })).not.toBeInTheDocument()
+    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['สรุปภาพรวม', 'ประวัติการเข้าสู่ระบบ', 'การกระทำในระบบ', 'การออกเกียรติบัตร', 'ธุรกรรมบล็อกเชน', 'เหรียญเข้า-ออก'])
+    expect(screen.getAllByRole('group').map((g) => g.getAttribute('label') ?? g.getAttribute('aria-label'))).toEqual(['ทุกรายการ', 'ผู้ใช้และการเข้าถึง', 'เกียรติบัตรและเอกสาร', 'บล็อกเชน', 'ช่วงเวลา'])
     expect(listSiteLog).not.toHaveBeenCalled()
   })
+
+  it('50 rows at a time; the CSV has every row that matches, also those on other pages', async () => {
+    role.value = 'super_admin'
+    const one = (await listSiteLog('all'))[1]!
+    vi.mocked(listSiteLog).mockResolvedValue(Array.from({ length: 120 }, (_, i) => ({ ...one, id: `r${i}`, who: i < 60 ? 'ธนกร' : 'ศิรินทร์' })))
+    const user = userEvent.setup()
+    show()
+    expect(within(await screen.findByRole('table')).getAllByRole('row')).toHaveLength(51)
+    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
+    expect(screen.getByText('หน้า 2 จาก 3 · 120 รายการ')).toBeInTheDocument()
+    await user.type(screen.getByRole('searchbox', { name: 'ค้นหาในตาราง' }), 'ธนกร')
+    expect(screen.getByText('หน้า 1 จาก 2 · 60 รายการ')).toBeInTheDocument() // another list starts at its first page
+    await user.click(screen.getByRole('button', { name: 'ส่งออก CSV' }))
+    expect(vi.mocked(downloadCsv).mock.calls[0]![1]).toHaveLength(60)
+  })
+
+  it('a search that finds nothing can be cleared', async () => {
+    role.value = 'super_admin'
+    const user = userEvent.setup()
+    show()
+    await screen.findByRole('table')
+    await user.type(screen.getByRole('searchbox', { name: 'ค้นหาในตาราง' }), 'ไม่มีคำนี้')
+    await user.click(screen.getByRole('button', { name: 'ล้างการค้นหา' }))
+    expect(screen.getByRole('table')).toBeInTheDocument()
+    expect(screen.getByRole('searchbox', { name: 'ค้นหาในตาราง' })).toHaveValue('')
+  })
 })
````

`apps/web/src/features/admin/admin.test.tsx` tests the old pages. Delete it: `files.test.tsx` has its last test.

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/admin/files.test.tsx src/features/admin/logs.test.tsx
```

Expected: all 12 tests fail.

- [ ] **Step 3: Write the code**

`apps/web/src/services/files.ts` (replace the whole file):

````ts
import { DEMO } from '../lib/demo'
import { demoStaff } from '../lib/demoStaff'
import type { Result } from '../features/auth/session'
import { callApi } from './api'

// D-039 file library: staff cannot read portfolio_items through RLS, so the list comes from apps/api (service role).
export type FileSource = 'ipfs' | 'storage'
export type FileKind = 'pdf' | 'image' | 'other'
export type LibraryFile = {
  id: string; source: FileSource; name: string; kind: FileKind; mime: string | null; size_bytes: number | null
  owner: string; institution: string | null; cert_status: string | null; created_at: string | null
  deleted_at: string | null; purge_at: string | null; deletable: boolean
}

/** The API asks for more, but the database may stop at 1,000 rows (supabase/config.toml max_rows): this many of one source may have older ones behind them. */
export const LIBRARY_LIMIT = 1000
/** The newest files of both sources. */
export async function listLibrary(view: 'active' | 'trash'): Promise<LibraryFile[]> {
  if (DEMO) return demoStaff.library(view)
  const r = await callApi<{ files: LibraryFile[] }>('admin-files', { view })
  if (!r.ok) throw new Error(r.code)
  return r.data.files
}

export function manageLibraryFile(source: FileSource, id: string, action: 'delete' | 'restore' | 'open'): Promise<Result<{ id: string; action: string; url?: string }>> {
  if (DEMO) return demoStaff.manageFile(id, action)
  return callApi('manage-file', { source, id, action })
}
````

`apps/web/src/services/audit.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/audit.ts
+++ b/apps/web/src/services/audit.ts
@@ -1,3 +1,4 @@
 import { DEMO } from '../lib/demo'
+import { demoStaff } from '../lib/demoStaff'
 import { supabase } from '../lib/supabase'
 import type { Json } from '../types/database'
@@ -75,5 +76,5 @@ export async function listInstitutionAudit(instId: string, sinceIso?: string, li
 /** /admin/logs "การกระทำในระบบ" — staff read every row (0001 "staff read"). */
 export async function listAllAudit(sinceIso?: string, limit = 1000): Promise<AuditRow[]> {
-  if (DEMO) return []
+  if (DEMO) return demoStaff.audit()
   let q = supabase.from('audit_logs').select(COLS).order('created_at', { ascending: false }).limit(limit)
   if (sinceIso) q = q.gte('created_at', sinceIso)
````

`apps/web/src/services/logs.ts` (edit; diff against the current file):

````diff
--- a/apps/web/src/services/logs.ts
+++ b/apps/web/src/services/logs.ts
@@ -1,3 +1,3 @@
-import { DEMO } from '../lib/demo'
+import { DEMO, demoFixtures } from '../lib/demo'
 import { demoStaff } from '../lib/demoStaff'
 import { supabase } from '../lib/supabase'
@@ -7,7 +7,8 @@ import type { Range } from '../components/ui/RangeFilter'
 import { callApi } from './api'
 import { actorNames } from './audit'
+import { readAll } from './readAll'
 
 // /admin/logs (PROJECT_PLAN §12.14). Staff read each source table through RLS "staff read"; 0010 hides super_admin logins from platform_admin.
-const LIMIT = 1000
+export const LIMIT = 1000
 type TxStatus = Database['public']['Enums']['tx_status']
 type CertStatus = Database['public']['Enums']['cert_status']
@@ -15,5 +16,5 @@ type CertStatus = Database['public']['Enums']['cert_status']
 export type LoginRow = { id: number; created_at: string | null; email: string | null; success: boolean; ip: string | null; user_agent: string | null }
 export async function listLogins(since?: string): Promise<LoginRow[]> {
-  if (DEMO) return []
+  if (DEMO) return demoStaff.logins()
   let q = supabase.from('login_events').select('id, created_at, email, success, ip, user_agent').order('created_at', { ascending: false }).limit(LIMIT)
   if (since) q = q.gte('created_at', since)
@@ -25,5 +26,5 @@ export async function listLogins(since?: string): Promise<LoginRow[]> {
 export type TxRow = { id: string; created_at: string | null; kind: string; tx_hash: string | null; status: TxStatus; gas_used: number | null; attempts: number | null; confirmed_at: string | null }
 export async function listChainTxs(since?: string): Promise<TxRow[]> {
-  if (DEMO) return []
+  if (DEMO) return demoStaff.chainTxs()
   let q = supabase.from('chain_txs').select('id, created_at, kind, tx_hash, status, gas_used, attempts, confirmed_at').order('created_at', { ascending: false }).limit(LIMIT)
   if (since) q = q.gte('created_at', since)
@@ -35,5 +36,5 @@ export async function listChainTxs(since?: string): Promise<TxRow[]> {
 export type CertLogRow = { id: string; created_at: string | null; institution: string; issuer: string; activity_name: string; status: CertStatus }
 export async function listCertLog(since?: string): Promise<CertLogRow[]> {
-  if (DEMO) return []
+  if (DEMO) return demoStaff.certLog()
   let q = supabase.from('certificates').select('id, created_at, issued_by, activity_name, status, institutions(name)').order('created_at', { ascending: false }).limit(LIMIT)
   if (since) q = q.gte('created_at', since)
@@ -52,5 +53,5 @@ export type SiteLogSource = 'all' | 'notification' | 'share' | 'upload' | 'reque
 export type SiteLogRow = { id: string; at: string | null; source: string; who: string | null; action: string; target: string | null; status: string | null; meta: Record<string, unknown> }
 export async function listSiteLog(source: SiteLogSource, since?: string): Promise<SiteLogRow[]> {
-  if (DEMO) return []
+  if (DEMO) return demoStaff.siteLog(source)
   const { data, error } = await supabase.rpc('super_admin_log', since ? { p_source: source, p_since: since } : { p_source: source })
   if (error) throw error
@@ -60,5 +61,9 @@ export async function listSiteLog(source: SiteLogSource, since?: string): Promis
 export type Summary = { newUsers: number; newInstitutions: number; issued: number; revoked: number; txConfirmed: number; txFailed: number; gasUsed: number }
 export async function getSummary(since?: string): Promise<Summary> {
-  if (DEMO) return { newUsers: 0, newInstitutions: 0, issued: 0, revoked: 0, txConfirmed: 0, txFailed: 0, gasUsed: 0 }
+  if (DEMO) {
+    const certs = demoFixtures.issued(), txs = demoStaff.chainTxs()
+    return { newUsers: demoStaff.people().length, newInstitutions: 3, issued: certs.filter((c) => c.issued_at).length, revoked: certs.filter((c) => c.status === 'revoked').length,
+      txConfirmed: txs.filter((t) => t.status === 'confirmed').length, txFailed: txs.filter((t) => t.status === 'failed').length, gasUsed: txs.reduce((a, t) => a + (t.gas_used ?? 0), 0) }
+  }
   const count = (table: 'profiles' | 'institutions', col = 'created_at') => {
     let q = supabase.from(table).select('id', { count: 'exact', head: true })
@@ -71,14 +76,15 @@ export async function getSummary(since?: string): Promise<Summary> {
     return q
   }
-  let txq = supabase.from('chain_txs').select('status, gas_used').limit(50000)
-  if (since) txq = txq.gte('created_at', since)
-  const [u, i, iss, rev, tx] = await Promise.all([count('profiles'), count('institutions'), certCount('issued_at'), certCount('revoked_at'), txq])
-  for (const r of [u, i, iss, rev, tx]) if (r.error) throw r.error
-  const txs = tx.data ?? []
+  const txs = readAll((from, to) => {
+    const q = supabase.from('chain_txs').select('status, gas_used', { count: 'exact' })
+    return (since ? q.gte('created_at', since) : q).order('created_at').order('id').range(from, to)
+  })
+  const [u, i, iss, rev, tx] = await Promise.all([count('profiles'), count('institutions'), certCount('issued_at'), certCount('revoked_at'), txs])
+  for (const r of [u, i, iss, rev]) if (r.error) throw r.error
   return {
     newUsers: u.count ?? 0, newInstitutions: i.count ?? 0, issued: iss.count ?? 0, revoked: rev.count ?? 0,
-    txConfirmed: txs.filter((t) => t.status === 'confirmed').length,
-    txFailed: txs.filter((t) => t.status === 'failed').length,
-    gasUsed: txs.reduce((a, t) => a + (t.gas_used ?? 0), 0),
+    txConfirmed: tx.filter((t) => t.status === 'confirmed').length,
+    txFailed: tx.filter((t) => t.status === 'failed').length,
+    gasUsed: tx.reduce((a, t) => a + (t.gas_used ?? 0), 0),
   }
 }
@@ -104,4 +110,5 @@ export type WalletEntry = { hash: string; at: string; direction: 'in' | 'out'; c
 export type WalletHistory = { address: string; balance_eth: string | null; in_eth: string; out_eth: string; fees_eth: string; entries: WalletEntry[]; source_ok: boolean }
 export async function getWalletHistory(since: string | null): Promise<WalletHistory> {
+  if (DEMO) return demoStaff.walletHistory()
   const r = await callApi<WalletHistory>('wallet-history', since ? { since } : {})
   if (!r.ok) throw new Error(r.code)
````

`apps/web/src/features/admin/FilesPage.tsx` (replace the whole file):

````tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CertStatusBadge } from '../../components/CertStatusBadge'
import { Button } from '../../components/ui/Button'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { Dialog } from '../../components/ui/Dialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { FormError } from '../../components/ui/FormError'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SelectField } from '../../components/ui/SelectField'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { focusHeading } from '../../lib/focus'
import { thaiDate } from '../../lib/format'
import { notifyResult } from '../../lib/notify'
import { useUrlState } from '../../lib/useUrlState'
import { LIBRARY_LIMIT, listLibrary, manageLibraryFile, type FileKind, type FileSource, type LibraryFile } from '../../services/files'
import type { Database } from '../../types/database'
import { useReauth } from '../auth/useReauth'
import { formatBytes } from '../me/skills'

type View = 'active' | 'trash'
type CertStatus = Database['public']['Enums']['cert_status']
const SOURCE_LABEL: Record<FileSource, string> = { ipfs: 'IPFS', storage: 'ที่เก็บไฟล์ระบบ' }
const KIND_LABEL: Record<FileKind, string> = { pdf: 'PDF', image: 'รูปภาพ', other: 'อื่น ๆ' }
const SOURCES = Object.keys(SOURCE_LABEL) as FileSource[]
const KINDS = Object.keys(KIND_LABEL) as FileKind[]
const link = 'inline-flex min-h-11 items-center font-medium underline'

/** File-type mark drawn in the world's line weight: a page with a fold, PDF or picture inside. */
function KindMark({ kind }: { kind: FileKind }) {
  return (
    <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-md border border-field ${kind === 'pdf' ? 'bg-brand' : kind === 'image' ? 'bg-surface' : 'bg-paper'}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'image'
          ? <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8.5" /></>
          : <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" />{kind === 'pdf' && <path d="M8.5 13h7M8.5 16.5h5" />}</>}
      </svg>
    </span>
  )
}

/** /admin/files (D-039): every file in the system; delete = trash for 30 days, restore any time before the purge. */
export function FilesPage() {
  const qc = useQueryClient()
  const { ensure, dialog } = useReauth()
  const [view, setView] = useUrlState<View>('view', 'active', ['active', 'trash'])
  const [text, setText] = useUrlState<string>('q', '')
  const [kind, setKind] = useUrlState<FileKind | ''>('kind', '', ['', ...KINDS])
  const [source, setSource] = useUrlState<FileSource | ''>('source', '', ['', ...SOURCES])
  const [, setParams] = useSearchParams()
  const [trashing, setTrashing] = useState<LibraryFile | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const active = useQuery({ queryKey: ['library', 'active'], queryFn: () => listLibrary('active'), enabled: view === 'active' })
  const trash = useQuery({ queryKey: ['library', 'trash'], queryFn: () => listLibrary('trash') }) // also for the number on its button
  // The row that opened the question is gone with its file: the focus goes to the page heading.
  const moved = useRef(false)
  useLayoutEffect(() => { if (!trashing && moved.current) { moved.current = false; document.getElementById('page-heading')?.focus() } }, [trashing])
  const inTrash = view === 'trash'
  const files = inTrash ? trash : active

  const open = async (f: LibraryFile) => {
    // Open the tab synchronously (popup blockers), then point it at the short-lived URL.
    const tab = window.open('', '_blank')
    const r = await manageLibraryFile(f.source, f.id, 'open')
    if (r.ok && r.data.url && tab) { tab.opener = null; tab.location.href = r.data.url }
    else { tab?.close(); notifyResult(r.ok ? { ok: false, code: 'internal_error' } : r, '') }
  }
  const restore = async (f: LibraryFile) => {
    setBusy(f.id)
    const r = await manageLibraryFile(f.source, f.id, 'restore')
    notifyResult(r, `กู้คืน "${f.name}" แล้ว`)
    if (r.ok) await qc.invalidateQueries({ queryKey: ['library'] })
    setBusy(null)
    if (r.ok) focusHeading() // its row went with it
  }
  const confirmTrash = async () => {
    if (!trashing) return
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(trashing.id)
    const r = await manageLibraryFile(trashing.source, trashing.id, 'delete')
    if (!r.ok) { setBusy(null); return setError(r.code) }
    notifyResult(r, `ย้าย "${trashing.name}" ไปถังขยะแล้ว กู้คืนได้ภายใน 30 วัน`)
    await qc.invalidateQueries({ queryKey: ['library'] })
    moved.current = true
    setBusy(null)
    setTrashing(null)
  }

  const all = files.data ?? []
  const words = text.trim().toLocaleLowerCase('th').split(/\s+/)
  const rows = all.filter((f) => {
    if ((kind && f.kind !== kind) || (source && f.source !== source)) return false
    const own = `${f.name} ${f.owner} ${f.institution ?? ''}`.toLocaleLowerCase('th')
    return words.every((w) => own.includes(w))
  })
  const cut = SOURCES.some((s) => all.filter((f) => f.source === s).length >= LIBRARY_LIMIT)
  const turn = (to: View) => { setView(to); focusHeading(document.activeElement) }

  const columns: Column<LibraryFile>[] = [
    { head: 'ชื่อไฟล์', lead: true, cell: (f) => (
      <span className="flex items-center gap-3">
        <KindMark kind={f.kind} />
        <span className="min-w-0"><span className="block font-medium">{f.name}</span><span className="block text-ink-soft">{KIND_LABEL[f.kind]} · {SOURCE_LABEL[f.source]}</span></span>
      </span>
    ) },
    { head: 'เจ้าของ', cell: (f) => <>{f.owner}{f.institution && <span className="text-ink-soft md:block"><span className="md:hidden"> · </span>{f.institution}</span>}</> },
    { head: 'ขนาด', className: 'md:whitespace-nowrap tabular', cell: (f) => (f.size_bytes === null ? '—' : formatBytes(f.size_bytes)) },
    ...(inTrash ? [
      { head: 'ลบเมื่อ', className: 'md:whitespace-nowrap', cell: (f: LibraryFile) => <><span className="md:hidden">ลบเมื่อ </span>{thaiDate(f.deleted_at)}</> },
      { head: 'จะลบถาวร', className: 'md:whitespace-nowrap', cell: (f: LibraryFile) => <><span className="md:hidden">จะลบถาวร </span>{thaiDate(f.purge_at)}</> },
    ] : [{ head: 'อัปโหลดเมื่อ', className: 'md:whitespace-nowrap', cell: (f: LibraryFile) => thaiDate(f.created_at) }]),
    { head: 'สถานะ', cell: (f) => (f.cert_status ? <CertStatusBadge status={f.cert_status as CertStatus} /> : 'ผลงาน') },
    { head: <span className="sr-only">การทำรายการ</span>, className: 'max-md:basis-full', cell: (f) => (
      <span className="flex flex-wrap gap-x-5 text-ink md:-my-2">
        <button type="button" onClick={() => void open(f)} aria-label={`เปิดไฟล์ ${f.name}`} className={link}>เปิดไฟล์</button>
        {inTrash ? <button type="button" disabled={busy !== null} aria-busy={busy === f.id || undefined} onClick={() => void restore(f)} aria-label={`กู้คืน ${f.name}`} className={`${link} disabled:opacity-60`}>{busy === f.id ? 'กำลังกู้คืน…' : 'กู้คืน'}</button>
          : f.deletable && <button type="button" onClick={() => { setTrashing(f); setError(null) }} aria-label={`ย้าย ${f.name} ไปถังขยะ`} className={link}>ย้ายไปถังขยะ</button>}
      </span>
    ) },
  ]
  const title = inTrash ? 'ถังขยะ' : 'คลังไฟล์'

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={title} actions={inTrash
        ? <Button variant="secondary" onClick={() => turn('active')}>กลับไปคลังไฟล์</Button>
        : <Button variant="secondary" onClick={() => turn('trash')}>ถังขยะ{trash.data && ` (${trash.data.length.toLocaleString('th-TH')})`}</Button>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="col-span-2 md:col-span-1"><TextField label="ค้นหา" type="search" placeholder="ชื่อไฟล์ เจ้าของ หรือสถาบัน" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <SelectField label="ชนิดไฟล์" value={kind} onChange={(e) => setKind(e.target.value as FileKind | '')}>
          <option value="">ทุกชนิดไฟล์</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </SelectField>
        <SelectField label="แหล่งเก็บ" value={source} onChange={(e) => setSource(e.target.value as FileSource | '')}>
          <option value="">ทุกแหล่งเก็บ</option>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
        </SelectField>
      </div>

      {files.isPending ? <SkeletonRows />
        : files.isLoadingError ? <LoadError code={files.error.message === 'forbidden' ? 'forbidden' : 'network_error'} onRetry={files.refetch} />
          : (
            <>
              <div className="flex flex-col gap-1 text-ink-soft empty:hidden">
                {cut && <p role="status" className="font-medium text-ink">แสดงเฉพาะไฟล์ล่าสุด ไฟล์เก่ากว่านี้อาจไม่อยู่ในรายการ</p>}
                {!inTrash && rows.some((f) => !f.deletable) && <p>เกียรติบัตรที่ยังมีผลย้ายไปถังขยะไม่ได้ เพราะยังต้องใช้ตรวจสอบ</p>}
                {inTrash && rows.length > 0 && <p>ไฟล์อยู่ในถังขยะ 30 วันแล้วระบบจะลบถาวร กู้คืนได้ก่อนถึงวันนั้น</p>}
              </div>
              {rows.length === 0
                ? <EmptyState title={all.length > 0 ? 'ไม่พบไฟล์ที่ตรงกับเงื่อนไข' : inTrash ? 'ถังขยะว่างอยู่' : 'ยังไม่มีไฟล์ในระบบ'}
                  action={all.length > 0 && <Button variant="secondary" onClick={(e) => { setParams(inTrash ? { view: 'trash' } : {}, { replace: true, flushSync: true }); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
                : <DataTable key={`${view} ${kind} ${source} ${text}`} compact stack="mark" caption={title} minWidth="56rem" rows={rows} rowKey={(f) => `${f.source}:${f.id}`} pageSize={25} unit="ไฟล์" columns={columns} />}
            </>
          )}

      <Dialog open={trashing !== null} locked={busy !== null} title="ย้ายไฟล์ไปถังขยะ" onClose={() => setTrashing(null)}>
        <p>"{trashing?.name}" จะหายจากแฟ้มสะสมผลงานและหน้าตรวจสอบทันที กู้คืนได้ภายใน 30 วัน หลังจากนั้นระบบจะลบถาวรและกู้คืนไม่ได้</p>
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={busy !== null} onClick={() => void confirmTrash()}>ย้ายไปถังขยะ</Button>
          <Button variant="secondary" disabled={busy !== null} onClick={() => setTrashing(null)}>ยกเลิก</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
````

`apps/web/src/features/admin/LogsPage.tsx` (replace the whole file):

````tsx
import { formatGasAmount } from '../../lib/wallet'
import { useUrlState } from '../../lib/useUrlState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { FilterChips } from '../../components/ui/FilterChips'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { RANGE_LABEL, RangeFilter, rangeSince, type Range } from '../../components/ui/RangeFilter'
import { StatCard } from '../../components/ui/StatCard'
import { StatusPill } from '../../components/ui/StatusPill'
import { downloadCsv, type CsvColumn } from '../../lib/csv'
import { focusHeading } from '../../lib/focus'
import { shortValue } from '../../lib/format'
import { auditActionLabel, CERT_STATUS_LABEL } from '../../lib/labels'
import { listAllAudit } from '../../services/audit'
import { getSummary, getWalletHistory, listCertLog, listChainTxs, listLogins, listSiteLog, recordExport, type ExportCategory, type SiteLogRow, type SiteLogSource } from '../../services/logs'
import { useAuth } from '../auth/useAuth'
import { AuditTable } from '../institution/AuditPage'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { SelectField } from '../../components/ui/SelectField'
import { TextField } from '../../components/ui/TextField'
import { DataTable } from '../../components/ui/DataTable'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
type Tab = SiteLogSource | 'audit' | 'logins' | 'chain' | 'wallet' | 'certificates' | 'summary'
/** D-082: the log of the whole site is for the super admin only (the database returns nothing to anyone else). */
const SITE_LABEL: Record<SiteLogSource, string> = {
  all: 'ทั้งหมด', verify: 'การตรวจสอบเกียรติบัตร', deletion: 'การลบ', notification: 'การแจ้งเตือน', share: 'ลิงก์แชร์',
  upload: 'การอัปโหลดผลงาน', request: 'คำขอยืนยันสถาบัน', job: 'งานออกเกียรติบัตรหลายใบ',
}
const TAB_LABEL: Record<Tab, string> = {
  ...SITE_LABEL, audit: 'การกระทำในระบบ', logins: 'ประวัติการเข้าสู่ระบบ', chain: 'ธุรกรรมบล็อกเชน', wallet: 'เหรียญเข้า-ออก', certificates: 'การออกเกียรติบัตร', summary: 'สรุปภาพรวม',
}
const GROUPS: { label: string; tabs: Tab[] }[] = [
  { label: 'ทุกรายการ', tabs: ['all', 'summary'] },
  { label: 'ผู้ใช้และการเข้าถึง', tabs: ['logins', 'audit', 'notification', 'deletion'] },
  { label: 'เกียรติบัตรและเอกสาร', tabs: ['certificates', 'job', 'verify', 'upload', 'share', 'request'] },
  { label: 'บล็อกเชน', tabs: ['chain', 'wallet'] },
]
const isSite = (t: Tab): t is SiteLogSource => t in SITE_LABEL
const TX_KIND: Record<string, string> = { issue: 'ออกเกียรติบัตร', revoke: 'เพิกถอนเกียรติบัตร', approve_issuer: 'อนุมัติสถาบัน', revoke_issuer: 'ระงับสถาบัน' }
const SOURCE_LABEL: Record<string, string> = { audit: 'การกระทำในระบบ', login: 'เข้าสู่ระบบ', chain: 'บล็อกเชน', ...SITE_LABEL }
const SITE_STATUS: Record<string, string> = {
  success: 'สำเร็จ', failed: 'ไม่สำเร็จ', pending: 'รอดำเนินการ', confirmed: 'ยืนยันแล้ว', email_sent: 'ส่งอีเมลแล้ว', in_app: 'แจ้งในเว็บเท่านั้น',
  active: 'ใช้งานได้', expired: 'หมดอายุ', revoked: 'ยกเลิกแล้ว', trashed: 'อยู่ในถังขยะ', verified: 'ยืนยันแล้ว', rejected: 'ไม่ผ่าน',
  approved: 'อนุมัติแล้ว', suspended: 'ระงับ', queued: 'รอคิว', running: 'กำลังทำ', done: 'เสร็จแล้ว', partial: 'เสร็จบางส่วน',
}
const PURPOSE: Record<string, string> = { ...TX_KIND, deposit: 'เติมเหรียญ', deploy: 'ติดตั้งสัญญาบนบล็อกเชน', admin: 'ตั้งค่าเจ้าของสัญญา', transfer: 'โอนออก' }
const eth = (v: string, digits = 6) => Number(v).toLocaleString('th-TH', { maximumFractionDigits: digits })
const TX_STATUS = { pending: 'รอยืนยัน', confirmed: 'ยืนยันแล้ว', failed: 'ไม่สำเร็จ' } as const
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const VERIFY_STATUS: Record<string, string> = { verified: 'ตรวจสอบแล้ว', revoked: 'ถูกเพิกถอน', expired: 'หมดอายุ', unverified: 'ไม่พบข้อมูล' }
/** What happened, in plain Thai. Notifications carry their own Thai title. */
function siteAction(r: SiteLogRow): string {
  if (r.source === 'chain') return TX_KIND[r.action] ?? r.action
  if (r.source === 'notification') return r.action
  if (r.source === 'upload') return 'อัปโหลดผลงาน'
  if (r.source === 'request') return 'ขอยืนยันสถาบัน'
  if (r.source === 'job') return 'ออกเกียรติบัตรหลายใบ'
  return auditActionLabel(r.action)
}
function siteWho(r: SiteLogRow): string {
  if (r.who) return r.who
  if (r.source === 'verify') return 'ผู้ตรวจสอบ (ไม่ระบุตัวตน)'
  if (r.meta.direct === true) return 'ระบบ (ลบตรงในฐานข้อมูล)'
  return r.source === 'chain' || r.meta.system === true ? 'ระบบ' : 'ผู้ใช้ที่ลบบัญชีแล้ว'
}
function siteDetail(r: SiteLogRow): string {
  const m = r.meta
  const str = (k: string) => (typeof m[k] === 'string' && m[k] !== '' ? (m[k] as string) : null)
  const num = (k: string) => (typeof m[k] === 'number' ? (m[k] as number) : 0)
  const parts: (string | null)[] = [r.target, str('reason') && `เหตุผล: ${str('reason')}`]
  if (r.source === 'verify') parts.push(str('institution'))
  if (r.source === 'audit') parts.push(str('mime'))
  if (r.source === 'login') parts.push(str('ip') && `IP ${str('ip')}`, str('device'))
  if (r.source === 'chain') parts.push(str('tx_hash'), str('error'))
  if (r.source === 'share') parts.push(`เปิดดู ${num('views').toLocaleString('th-TH')} ครั้ง`, str('expires_at') ? `ใช้ได้ถึง ${when(str('expires_at'))}` : 'ไม่มีวันหมดอายุ')
  if (r.source === 'upload') parts.push(str('mime'), `${Math.max(1, Math.round(num('bytes') / 1024)).toLocaleString('th-TH')} KB`)
  if (r.source === 'job') parts.push(`สำเร็จ ${num('done')} จาก ${num('total')} ใบ`, num('failed') ? `ไม่สำเร็จ ${num('failed')} ใบ` : null)
  return parts.filter(Boolean).join(' · ')
}
const siteStatus = (r: SiteLogRow) => (r.source === 'verify' && r.status ? VERIFY_STATUS[r.status] ?? r.status : r.status ? SITE_STATUS[r.status] ?? r.status : '')
const matches = (q: string, ...fields: (string | number | null | undefined)[]) => !q || fields.some((f) => f !== null && f !== undefined && String(f).toLowerCase().includes(q))

/** The rows on a phone have no column heads: a word for a cell that says nothing by itself. */
const Phone = ({ children }: { children: string }) => <span className="md:hidden">{children}</span>
const Failed = ({ children = 'ไม่สำเร็จ' }: { children?: string }) => <StatusPill mark="bad">{children}</StatusPill>

/** `lead`: the column that is the headline of a row on a phone. */
function Table({ head, rows, lead, minWidth = '44rem' }: { head: string[]; rows: ReactNode[][]; lead: string; minWidth?: string }) {
  return (
    <DataTable compact stack="brief" pageSize={50} unit="รายการ" caption={head.join(' · ')} minWidth={minWidth} rows={rows} rowKey={(_, i) => String(i)}
      columns={head.map((h, j) => ({ head: h, lead: h === lead, cell: (r: ReactNode[]) => r[j] }))} />
  )
}

/** /admin/logs — the log & report center (PROJECT_PLAN §12.14): one source at a time, shared filters, CSV export. */
export function LogsPage() {
  const { profile } = useAuth()
  const isSuper = profile?.role === 'super_admin'
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter((t) => isSuper || !isSite(t)) })).filter((g) => g.tabs.length > 0)
  const [tab, setTab] = useUrlState<Tab>('tab', isSuper ? 'all' : 'audit', groups.flatMap((g) => g.tabs))
  const [range, setRange] = useUrlState<Range>('range', '7d', Object.keys(RANGE_LABEL) as Range[])
  const [text, setText] = useState('')
  const since = rangeSince(range)
  const q = text.trim().toLowerCase()

  const audit = useQuery({ queryKey: ['logs', 'audit', range], queryFn: () => listAllAudit(since), enabled: tab === 'audit' })
  const logins = useQuery({ queryKey: ['logs', 'logins', range], queryFn: () => listLogins(since), enabled: tab === 'logins' })
  const chain = useQuery({ queryKey: ['logs', 'chain', range], queryFn: () => listChainTxs(since), enabled: tab === 'chain' })
  const certs = useQuery({ queryKey: ['logs', 'certs', range], queryFn: () => listCertLog(since), enabled: tab === 'certificates' })
  const summary = useQuery({ queryKey: ['logs', 'summary', range], queryFn: () => getSummary(since), enabled: tab === 'summary' })
  const wallet = useQuery({ queryKey: ['logs', 'wallet', range], queryFn: () => getWalletHistory(since ?? null), enabled: tab === 'wallet' })
  const site = useQuery({ queryKey: ['logs', 'site', tab, range], queryFn: () => listSiteLog(isSite(tab) ? tab : 'all', since), enabled: isSite(tab) })
  const [flow, setFlow] = useState<'' | 'in' | 'out'>('')

  const out = formatGasAmount(wallet.data?.out_eth ?? '0').split(' ')

  const view = useMemo(() => ({
    site: (site.data ?? []).filter((r) => matches(q, r.who, siteAction(r), siteDetail(r), siteStatus(r), SOURCE_LABEL[r.source])),
    audit: (audit.data ?? []).filter((r) => matches(q, r.actor_name, auditActionLabel(r.action), r.target_label)),
    logins: (logins.data ?? []).filter((r) => matches(q, r.email, r.ip)),
    chain: (chain.data ?? []).filter((r) => matches(q, r.tx_hash, TX_KIND[r.kind] ?? r.kind)),
    certs: (certs.data ?? []).filter((r) => matches(q, r.institution, r.issuer, r.activity_name)),
    wallet: (wallet.data?.entries ?? []).filter((r) => (!flow || r.direction === flow) && matches(q, r.hash, r.counterparty, r.purpose ? PURPOSE[r.purpose] : 'ไม่ทราบ')),
  }), [audit.data, logins.data, chain.data, certs.data, wallet.data, site.data, flow, q])

  const active = isSite(tab) ? site : { audit, logins, chain, wallet, certificates: certs, summary }[tab]
  const exportable = isSite(tab) ? view.site.length > 0 : tab === 'summary' ? Boolean(summary.data)
    : ({ audit: view.audit, logins: view.logins, chain: view.chain, wallet: view.wallet, certificates: view.certs }[tab]?.length ?? 0) > 0
  const exportCsv = <T,>(category: ExportCategory, rows: T[], columns: CsvColumn<T>[]) => {
    downloadCsv(`${category}-${range}-${new Date().toISOString().slice(0, 10)}.csv`, rows, columns)
    void recordExport(category, rows.length, range)
  }
  const doExport = () => {
    if (isSite(tab)) exportCsv(tab, view.site, [
      { header: 'เวลา', value: (r) => r.at }, { header: 'หมวด', value: (r) => SOURCE_LABEL[r.source] ?? r.source }, { header: 'ผู้เกี่ยวข้อง', value: siteWho },
      { header: 'รายการ', value: siteAction }, { header: 'รายละเอียด', value: siteDetail }, { header: 'สถานะ', value: siteStatus },
    ])
    if (tab === 'audit') exportCsv('audit', view.audit, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'ผู้ทำรายการ', value: (r) => r.actor_name },
      { header: 'การทำรายการ', value: (r) => auditActionLabel(r.action) }, { header: 'รายการที่เกี่ยวข้อง', value: (r) => r.target_label },
    ])
    if (tab === 'logins') exportCsv('logins', view.logins, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'อีเมล', value: (r) => r.email },
      { header: 'ผล', value: (r) => (r.success ? 'สำเร็จ' : 'ไม่สำเร็จ') }, { header: 'IP', value: (r) => r.ip }, { header: 'อุปกรณ์', value: (r) => r.user_agent },
    ])
    if (tab === 'chain') exportCsv('chain', view.chain, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'ประเภท', value: (r) => TX_KIND[r.kind] ?? r.kind },
      { header: 'tx hash', value: (r) => r.tx_hash }, { header: 'สถานะ', value: (r) => TX_STATUS[r.status] },
      { header: 'gas', value: (r) => r.gas_used }, { header: 'จำนวนครั้งที่ลอง', value: (r) => r.attempts },
    ])
    if (tab === 'wallet') exportCsv('wallet', view.wallet, [
      { header: 'เวลา', value: (r) => r.at }, { header: 'ทิศทาง', value: (r) => (r.direction === 'in' ? 'เข้า' : 'ออก') },
      { header: 'รายการ', value: (r) => (r.purpose ? PURPOSE[r.purpose] ?? r.purpose : 'ไม่ทราบ') }, { header: 'คู่ธุรกรรม', value: (r) => r.counterparty },
      { header: 'จำนวน (ETH)', value: (r) => r.value_eth }, { header: 'ค่าแก๊ส (ETH)', value: (r) => r.fee_eth },
      { header: 'สำเร็จ', value: (r) => (r.ok ? 'ใช่' : 'ไม่') }, { header: 'tx hash', value: (r) => r.hash },
    ])
    if (tab === 'certificates') exportCsv('certificates', view.certs, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'สถาบัน', value: (r) => r.institution },
      { header: 'ผู้ออกเกียรติบัตร', value: (r) => r.issuer }, { header: 'ชื่อกิจกรรม/หลักสูตร', value: (r) => r.activity_name },
      { header: 'สถานะ', value: (r) => CERT_STATUS_LABEL[r.status] },
    ])
    if (tab === 'summary' && summary.data) {
      const s = summary.data
      exportCsv('summary', [
        ['ผู้ใช้ใหม่', s.newUsers], ['สถาบันใหม่', s.newInstitutions], ['เกียรติบัตรที่ออก', s.issued], ['เกียรติบัตรที่เพิกถอน', s.revoked],
        ['ธุรกรรมบล็อกเชนสำเร็จ', s.txConfirmed], ['ธุรกรรมบล็อกเชนไม่สำเร็จ', s.txFailed], ['gas รวม', s.gasUsed],
      ] as [string, number][], [{ header: 'รายการ', value: (r) => r[0] }, { header: 'จำนวน', value: (r) => r[1] }])
    }
  }

  /** Another list starts at its first page. */
  const list = `${tab} ${range} ${flow} ${q}`
  const empty = q || (tab === 'wallet' && flow) ? (
    <EmptyState title="ไม่พบรายการที่ตรงกับเงื่อนไข" action={<Button variant="secondary" onClick={(e) => { setText(''); setFlow(''); focusHeading(e.currentTarget) }}>ล้างการค้นหา</Button>} />
  ) : <EmptyState title="ไม่มีรายการในช่วงเวลานี้" action={range !== 'all' ? <Button variant="secondary" onClick={() => setRange('all')}>ดูทั้งหมด</Button> : undefined} />

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ประวัติการทำรายการและรายงาน" lead="รวมบันทึกทุกหมวดของระบบไว้ที่เดียว กรองตามช่วงเวลาและส่งออกเป็น CSV ได้" actions={<Button variant="secondary" onClick={doExport} disabled={!exportable}>ส่งออก CSV</Button>} />

      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)_auto] lg:items-end">
        <SelectField label="หมวดบันทึก" value={tab} onChange={(e) => setTab(e.target.value as Tab)}>
          {groups.map((g) => <optgroup key={g.label} label={g.label}>{g.tabs.map((t) => <option key={t} value={t}>{TAB_LABEL[t]}</option>)}</optgroup>)}
        </SelectField>
        <div className="lg:order-last"><RangeFilter value={range} onChange={setRange} /></div>
        {tab !== 'summary' && <TextField label="ค้นหาในตาราง" type="search" placeholder="ชื่อ อีเมล หรือคำในตาราง" value={text} onChange={(e) => setText(e.target.value)} />}
      </div>

      <div className="flex flex-col gap-4">
        {active.isPending && <SkeletonRows />}
        {active.isLoadingError && <LoadError code={active.error.message === 'forbidden' ? 'forbidden' : 'network_error'} onRetry={active.refetch} />}

        {isSite(tab) && site.data && (view.site.length ? (
          <Table key={list} head={tab === 'all' ? ['เวลา', 'หมวด', 'ผู้เกี่ยวข้อง', 'รายการ', 'รายละเอียด', 'สถานะ'] : ['เวลา', 'ผู้เกี่ยวข้อง', 'รายการ', 'รายละเอียด', 'สถานะ']} minWidth="60rem" lead="รายการ" rows={view.site.map((r) => [
            <span className="whitespace-nowrap tabular">{when(r.at)}</span>, ...(tab === 'all' ? [SOURCE_LABEL[r.source] ?? r.source] : []), siteWho(r), siteAction(r),
            <span className="line-clamp-3 text-ink-soft">{siteDetail(r) || '—'}</span>, r.status === 'failed' ? <Failed /> : siteStatus(r) || '—',
          ])} />
        ) : empty)}
        {tab === 'audit' && audit.data && (view.audit.length ? <AuditTable key={list} brief rows={view.audit} /> : empty)}
        {tab === 'logins' && logins.data && (view.logins.length ? (
          <Table key={list} head={['เวลา', 'อีเมล', 'ผล', 'IP', 'อุปกรณ์']} minWidth="52rem" lead="อีเมล" rows={view.logins.map((r) => [
            <span className="whitespace-nowrap tabular">{when(r.created_at)}</span>, r.email ?? '—',
            r.success ? 'สำเร็จ' : <Failed />, <span className="font-mono">{r.ip ?? '—'}</span>,
            <span className="line-clamp-2 text-ink-soft">{r.user_agent ?? '—'}</span>,
          ])} />
        ) : empty)}
        {tab === 'chain' && chain.data && (view.chain.length ? (
          <Table key={list} head={['เวลา', 'ประเภท', 'tx hash', 'สถานะ', 'gas', 'ลอง']} lead="ประเภท" rows={view.chain.map((r) => [
            <span className="whitespace-nowrap tabular">{when(r.created_at)}</span>, TX_KIND[r.kind] ?? r.kind,
            r.tx_hash ? <a href={`${explorer}/tx/${r.tx_hash}`} target="_blank" rel="noreferrer" className="-my-3 inline-flex min-h-11 items-center font-mono underline">{shortValue(r.tx_hash, 10, 6)}</a> : '—',
            r.status === 'failed' ? <Failed /> : TX_STATUS[r.status],
            <span className="tabular"><Phone>gas </Phone>{r.gas_used?.toLocaleString('th-TH') ?? '—'}</span>, <><Phone>ลอง </Phone>{r.attempts ?? 0}<Phone> ครั้ง</Phone></>,
          ])} />
        ) : empty)}
        {tab === 'wallet' && wallet.data && (
          <>
            {!wallet.data.source_ok && <p role="alert" className="rounded-lg border-2 border-field bg-paper p-4">ดึงประวัติจากบล็อกเชนไม่ได้ในตอนนี้ (บริการ explorer ไม่ตอบ) ยอดคงเหลือยังถูกต้อง ลองใหม่ภายหลัง</p>}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard tone="brand" label="ยอดคงเหลือ" value={wallet.data.balance_eth !== null ? eth(wallet.data.balance_eth, 4) : '—'} unit={wallet.data.balance_eth !== null ? 'ETH' : undefined} note="กระเป๋าระบบ (Sepolia)" />
              <StatCard label="เหรียญเข้า" value={`+${eth(wallet.data.in_eth, 4)}`} unit="ETH" note="เติมจาก faucet หรือโอนเข้า ในช่วงที่เลือก" />
              <StatCard label="เหรียญออก" value={`−${out[0]}`} unit={out[1]} note={`ค่าแก๊สรวม ${formatGasAmount(wallet.data.fees_eth)} — ค่าแก๊สบน Sepolia ตอนนี้ต่ำมาก ยอดคงเหลือจึงแทบไม่เปลี่ยน`} />
              <StatCard tone="dark" label="จำนวนรายการ" value={wallet.data.entries.length} note={<a href={`${explorer}/address/${wallet.data.address}`} target="_blank" rel="noreferrer" className="-my-2 inline-flex min-h-11 items-center underline">ดูกระเป๋าบน Etherscan</a>} />
            </div>
            <FilterChips label="ทิศทาง" value={flow} onChange={setFlow} chips={[{ id: '', label: 'ทั้งหมด', count: null }, { id: 'in', label: 'เข้า', count: null }, { id: 'out', label: 'ออก', count: null }]} />
            {view.wallet.length ? (
              <Table key={list} head={['เวลา', 'รายการ', 'คู่ธุรกรรม', 'จำนวน (ETH)', 'ค่าแก๊ส', 'tx hash']} minWidth="56rem" lead="รายการ" rows={view.wallet.map((r) => [
                <span className="whitespace-nowrap tabular">{when(r.at)}</span>,
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full border border-field ${r.direction === 'in' ? 'bg-brand' : 'bg-paper'}`}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      {r.direction === 'in' ? <path d="M12 5v14M6 13l6 6 6-6" /> : <path d="M12 19V5M6 11l6-6 6 6" />}
                    </svg>
                  </span>
                  <span>{r.direction === 'in' ? 'เข้า' : 'ออก'} · {r.purpose ? PURPOSE[r.purpose] ?? r.purpose : 'ไม่ทราบ'}</span>
                  {!r.ok && <Failed />}
                </span>,
                <span className="font-mono">{shortValue(r.counterparty, 8, 6)}</span>,
                <span className="tabular font-medium">{r.direction === 'in' ? '+' : '−'}{eth(r.value_eth)}<Phone> ETH</Phone></span>,
                <span className="tabular text-ink-soft"><Phone>ค่าแก๊ส </Phone>{r.direction === 'out' ? formatGasAmount(r.fee_eth) : '—'}</span>,
                <a href={`${explorer}/tx/${r.hash}`} target="_blank" rel="noreferrer" className="-my-3 inline-flex min-h-11 items-center font-mono underline">{shortValue(r.hash, 10, 6)}</a>,
              ])} />
            ) : empty}
          </>
        )}
        {tab === 'certificates' && certs.data && (view.certs.length ? (
          <Table key={list} head={['เวลา', 'สถาบัน', 'ผู้ออกเกียรติบัตร', 'ชื่อกิจกรรม/หลักสูตร', 'สถานะ']} minWidth="52rem" lead="ชื่อกิจกรรม/หลักสูตร" rows={view.certs.map((r) => [
            <span className="whitespace-nowrap tabular">{when(r.created_at)}</span>, r.institution, r.issuer, r.activity_name, CERT_STATUS_LABEL[r.status],
          ])} />
        ) : empty)}
        {tab === 'summary' && summary.data && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard tone="brand" label="ผู้ใช้ใหม่" value={summary.data.newUsers} />
            <StatCard label="สถาบันใหม่" value={summary.data.newInstitutions} />
            <StatCard label="เกียรติบัตรที่ออก" value={summary.data.issued} note={`เพิกถอน ${summary.data.revoked.toLocaleString('th-TH')} ใบ`} />
            <StatCard tone="dark" label="ธุรกรรมบล็อกเชน" value={summary.data.txConfirmed} note={`ไม่สำเร็จ ${summary.data.txFailed} · gas รวม ${summary.data.gasUsed.toLocaleString('th-TH')}`} />
          </div>
        )}
      </div>
      <p className="text-ink-soft">แต่ละหมวดแสดงสูงสุด 1,000 รายการล่าสุดในช่วงเวลาที่เลือก การส่งออกทุกครั้งถูกบันทึกไว้ในประวัติการทำรายการ</p>
    </section>
  )
}
````

`apps/web/src/features/institution/AuditPage.tsx` (edit; diff against the current file):

````diff
--- a/apps/web/src/features/institution/AuditPage.tsx
+++ b/apps/web/src/features/institution/AuditPage.tsx
@@ -52,10 +52,11 @@ export function AuditPage() {
 }
 
-export function AuditTable({ rows }: { rows: AuditRow[] }) {
+/** `brief`: as the other tables of ประวัติการทำรายการและรายงาน, 50 rows at a time and two-line rows on a phone. */
+export function AuditTable({ rows, brief = false }: { rows: AuditRow[]; brief?: boolean }) {
   return (
-    <DataTable compact stack caption="ประวัติการทำรายการ" minWidth="40rem" rows={rows} rowKey={(r) => String(r.id)} columns={[
+    <DataTable compact stack={brief ? 'brief' : true} {...(brief ? { pageSize: 50, unit: 'รายการ' } : {})} caption="ประวัติการทำรายการ" minWidth="40rem" rows={rows} rowKey={(r) => String(r.id)} columns={[
       { head: 'เวลา', className: 'whitespace-nowrap tabular', cell: (r) => when(r.created_at) },
       { head: 'ผู้ทำรายการ', cell: (r) => r.actor_name },
-      { head: 'การทำรายการ', cell: (r) => auditActionLabel(r.action) },
+      { head: 'การทำรายการ', lead: true, cell: (r) => auditActionLabel(r.action) },
       { head: 'รายการที่เกี่ยวข้อง', className: 'text-ink-soft', cell: (r) => r.target_label },
     ]} />
````

Delete `apps/web/src/components/FileTypeTiles.tsx`.

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/admin src/features/institution
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 797 after this task.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/services/files.ts apps/web/src/services/audit.ts apps/web/src/services/logs.ts apps/web/src/features/admin/FilesPage.tsx apps/web/src/features/admin/files.test.tsx apps/web/src/features/admin/LogsPage.tsx apps/web/src/features/admin/logs.test.tsx apps/web/src/features/institution/AuditPage.tsx apps/web/src/features/admin/admin.test.tsx apps/web/src/components/FileTypeTiles.tsx
git commit -m "feat(web): file library and logs that can be searched and paged" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 7: Staff accounts and system settings

The list of staff comes first, and adding one is a panel (spec §9). Removing one asks first and says what happens to the account; until now it was done right after the identity check. The system page says in words what works and what needs care, and can check again (spec §10). `#gas` is where the overview's "เติมค่าแก๊ส" goes.

**Files:**
- Modify: `apps/web/src/features/admin/AdminsPage.tsx`, `apps/web/src/features/admin/SystemPage.tsx`, `apps/web/src/features/admin/GasTopUp.tsx`
- Test: `apps/web/src/features/admin/system.test.tsx`

**Interfaces:**
- Consumes: `Face`, `LoadError` (Task 3); `StatCard` (Task 4); `useSystemStatus`, `LOW_ISSUES` (Task 5).
- Produces: nothing for later tasks.

- [ ] **Step 1: Write the tests**

`apps/web/src/features/admin/system.test.tsx` (new file):

````tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { msgOf } from '../../lib/messages'
import { listStaff, managePlatformAdmin, type AdminUser } from '../../services/admin'
import { getSystemStatus, type SystemStatus } from '../../services/logs'
import { AuthContext, type AuthState } from '../auth/useAuth'
import type { Profile } from '../auth/session'
import { AdminsPage } from './AdminsPage'
import { SystemPage } from './SystemPage'

vi.mock('../../services/admin', async (orig) => ({ ...(await orig<typeof import('../../services/admin')>()), listStaff: vi.fn(), managePlatformAdmin: vi.fn() }))
vi.mock('../../services/logs', () => ({ getSystemStatus: vi.fn() }))
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:,' } }))
const ensure = vi.fn(async () => true)
vi.mock('../auth/useReauth', () => ({ useReauth: () => ({ ensure, dialog: null }) }))

const person = (id: string, name: string, role: AdminUser['role']): AdminUser => ({ id, name, email: `${id}@x.th`, role, is_active: true, created_at: '2026-11-01T00:00:00Z', last_seen_at: null, avatar_url: null, verified_at: null, university: null })
const me = person('me', 'ปวีณา ตัวอย่าง', 'super_admin'), siri = person('siri', 'ศิรินทร์ บุญมา', 'platform_admin'), other = person('top', 'อภิญญา ทองคำ', 'super_admin')
const status = (over: Partial<SystemStatus> = {}): SystemStatus => ({
  network: 'sepolia', contract_address: '0xc0de', wallet_address: '0xab12', balance_eth: '0.0412', issues_left: 14, block: 7712345, chain: { ok: true, ms: 212 }, ipfs: { ok: true, ms: 640 }, checked_at: '2026-12-25T11:28:00Z', ...over,
})

function wrap(el: ReactNode, at = '/') {
  const auth: AuthState = { session: { user: { id: 'me' } } as Session, profile: { id: 'me', role: 'super_admin' } as Profile, memberships: [], otpVerified: true, loading: false }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}><MemoryRouter initialEntries={[at]}>{el}</MemoryRouter></AuthContext.Provider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  ensure.mockResolvedValue(true)
  vi.mocked(listStaff).mockResolvedValue([me, other, siri])
  vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status() })
})

describe('/admin/admins', () => {
  it('lists the staff; nobody can remove themselves or a super admin', async () => {
    wrap(<AdminsPage />)
    const rows = within(await screen.findByRole('list', { name: 'เจ้าหน้าที่ระบบ' })).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('คุณ')
    expect(screen.getAllByRole('button', { name: /^ถอด/ })).toHaveLength(1)
    expect(within(rows[2]!).getByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' })).toBeInTheDocument()
  })

  it('asks before removing, says what happens to the account, and then puts the focus on the heading', async () => {
    vi.mocked(managePlatformAdmin).mockImplementation(async () => { vi.mocked(listStaff).mockResolvedValue([me, other]); return { ok: true, data: { user_id: 'siri', role: 'learner', invited: false } } })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(await screen.findByRole('button', { name: 'ถอด ศิรินทร์ บุญมา' }))
    const box = within(screen.getByRole('dialog', { name: 'ต้องการถอดเจ้าหน้าที่ระบบหรือไม่' }))
    expect(box.getByText('siri@x.th')).toBeInTheDocument()
    expect(box.getByText(/บทบาทจะกลับเป็น "ผู้ใช้ทั่วไป\/นักเรียน"/)).toBeInTheDocument()
    expect(ensure).not.toHaveBeenCalled()
    await user.click(box.getByRole('button', { name: 'ถอดเจ้าหน้าที่ระบบ' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(managePlatformAdmin).toHaveBeenCalledWith('remove', 'siri@x.th')
    expect(screen.queryByText('ศิรินทร์ บุญมา')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'เจ้าหน้าที่ระบบ' })).toHaveFocus()
  })

  it('adding that fails keeps the panel and the e-mail', async () => {
    vi.mocked(managePlatformAdmin).mockResolvedValue({ ok: false, code: 'admin_is_super' })
    const user = userEvent.setup()
    wrap(<AdminsPage />)
    await user.click(screen.getByRole('button', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    const box = within(screen.getByRole('dialog', { name: 'เพิ่มเจ้าหน้าที่ระบบ' }))
    await user.type(box.getByRole('textbox', { name: 'อีเมล' }), ' top@x.th {Enter}')
    expect(await box.findByText(msgOf('admin_is_super').title)).toBeInTheDocument()
    expect(managePlatformAdmin).toHaveBeenCalledWith('add', 'top@x.th')
    expect(box.getByRole('textbox', { name: 'อีเมล' })).toHaveValue('top@x.th')
  })
})

describe('/admin/system', () => {
  it('says what works and what needs care, in words', async () => {
    wrap(<SystemPage />)
    expect(await screen.findByText('พอออกเกียรติบัตรอีกประมาณ 14 ใบ ควรเติมค่าแก๊ส')).toBeInTheDocument()
    expect(screen.getByText('0.0412')).toBeInTheDocument()
    expect(screen.getByText('เชื่อมต่อได้ · บล็อกล่าสุด 7,712,345')).toBeInTheDocument()
    expect(screen.getByText(/^ตรวจล่าสุด \d\d:\d\d น\.$/)).toBeInTheDocument()
    expect(screen.getByText('รายละเอียดทางเทคนิค').closest('details')).not.toHaveAttribute('open')
  })

  it('a dash where there is no number, never a zero', async () => {
    vi.mocked(getSystemStatus).mockResolvedValue({ ok: true, data: status({ balance_eth: null, issues_left: null, block: null, chain: { ok: false, ms: 0 }, ipfs: { ok: false, ms: 0 } }) })
    wrap(<SystemPage />)
    expect(await screen.findByText('อ่านยอดไม่ได้')).toBeInTheDocument()
    expect(screen.getAllByText('เชื่อมต่อไม่ได้')).toHaveLength(2)
    expect(screen.getAllByText('—')).toHaveLength(3)
  })

  it('comes to the top-up part from the link in ภาพรวม', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    wrap(<SystemPage />, '/admin/system#gas')
    await screen.findByRole('region', { name: 'เติมค่าแก๊ส' })
    expect(scroll.mock.contexts[0]).toHaveAttribute('id', 'gas')
    for (const name of ['Google Cloud Web3', 'Alchemy', 'QuickNode', 'Sepolia PoW Faucet']) expect(screen.getByRole('link', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
  })

  it('a check that failed says so and can be repeated', async () => {
    vi.mocked(getSystemStatus).mockResolvedValueOnce({ ok: false, code: 'network_error' })
    wrap(<SystemPage />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'ลองอีกครั้ง' }))
    expect(await screen.findByText('0.0412')).toBeInTheDocument()
  })
})
````

- [ ] **Step 2: Run them and see them fail**

```bash
pnpm -C apps/web exec vitest run src/features/admin/system.test.tsx
```

Expected: all 7 tests fail.

- [ ] **Step 3: Write the code**

`apps/web/src/features/admin/AdminsPage.tsx` (replace the whole file):

````tsx
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { TextField } from '../../components/ui/TextField'
import { thaiDate } from '../../lib/format'
import { USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { listStaff, managePlatformAdmin, type AdminUser } from '../../services/admin'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'
import { Face } from './parts'

/** /admin/admins (super_admin, PROJECT_PLAN §8): who the platform staff are; adding and removing need a fresh identity check. */
export function AdminsPage() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { ensure, dialog } = useReauth()
  const [adding, setAdding] = useState(false)
  const [email, setEmail] = useState('')
  const [removing, setRemoving] = useState<AdminUser | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['admin-staff'], queryFn: listStaff })

  // The row that opened the question is gone with the person: the focus goes to the page heading.
  const removed = useRef(false)
  useLayoutEffect(() => { if (!removing && removed.current) { removed.current = false; document.getElementById('page-heading')?.focus() } }, [removing])

  const run = async (action: 'add' | 'remove', mail: string) => {
    if (busy) return
    if (!mail) return setError('invalid_email')
    setError(null)
    if (!(await ensure())) return setError('reauth_required')
    setBusy(true)
    const r = await managePlatformAdmin(action, mail)
    if (r.ok) await qc.invalidateQueries({ queryKey: ['admin-staff'] })
    setBusy(false)
    if (!r.ok) return setError(r.code) // the panel stays, with what was typed
    notifyResult(r, action === 'remove' ? 'ถอดเจ้าหน้าที่ระบบแล้ว' : r.data.invited ? 'เพิ่มเจ้าหน้าที่ระบบแล้ว และส่งอีเมลตั้งรหัสผ่านให้แล้ว' : 'เพิ่มเจ้าหน้าที่ระบบแล้ว')
    if (action === 'add') { setEmail(''); setAdding(false) } else { removed.current = true; setRemoving(null) }
  }
  const add = (e: FormEvent) => { e.preventDefault(); void run('add', email.trim()) }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="เจ้าหน้าที่ระบบ" lead="เจ้าหน้าที่ระบบอนุมัติสถาบัน ดูแลผู้ใช้ และดูประวัติการทำรายการได้" actions={<Button onClick={() => { setError(null); setAdding(true) }}>เพิ่มเจ้าหน้าที่ระบบ</Button>} />
      {q.isPending ? <SkeletonRows /> : q.isLoadingError ? <LoadError onRetry={q.refetch} /> : (
        <ul aria-label="เจ้าหน้าที่ระบบ" className="overflow-hidden rounded-lg bg-paper shadow-card">
          {q.data?.map((u) => (
            <li key={u.id} className="flex items-center gap-3 border-t border-rule p-4 first:border-t-0 sm:gap-4 sm:px-5">
              <Face user={u} className="size-13" />
              <span className="min-w-0 flex-1">
                <span className="block wrap-anywhere font-medium">{u.name}</span>
                <span className="block wrap-anywhere text-ink-soft">{u.email}</span>
                <span className="block">{USER_ROLE_LABEL[u.role]}<span className="max-sm:hidden"> · </span><span className="max-sm:block">ตั้งแต่ {thaiDate(u.created_at)}</span></span>
              </span>
              {u.id === profile?.id ? <span className="font-medium">คุณ</span>
                : u.role === 'platform_admin' && <button type="button" onClick={() => { setError(null); setRemoving(u) }} aria-label={`ถอด ${u.name}`} className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium underline">ถอด</button>}
            </li>
          ))}
        </ul>
      )}

      <Dialog side open={adding} locked={busy} title="เพิ่มเจ้าหน้าที่ระบบ" onClose={() => setAdding(false)}>
        <form noValidate onSubmit={add} className="flex flex-col gap-4">
          <TextField label="อีเมล" type="email" autoComplete="off" value={email} readOnly={busy} onChange={(e) => setEmail(e.target.value)} hint="ถ้ายังไม่มีบัญชี ระบบจะส่งอีเมลให้ตั้งรหัสผ่าน" />
          <FormError code={error} />
          <Button type="submit" loading={busy} className="self-start">เพิ่มเจ้าหน้าที่ระบบ</Button>
        </form>
      </Dialog>
      <Dialog open={removing !== null} locked={busy} title="ต้องการถอดเจ้าหน้าที่ระบบหรือไม่" onClose={() => setRemoving(null)}>
        <p><span className="block wrap-anywhere font-medium">{removing?.name}</span><span className="block wrap-anywhere">{removing?.email}</span></p>
        <p>บัญชียังใช้งานได้ตามปกติ บทบาทจะกลับเป็น "{USER_ROLE_LABEL.learner}" และเข้าหน้าเจ้าหน้าที่ระบบไม่ได้อีก</p>
        <FormError code={error} />
        <div className="flex flex-wrap gap-3">
          <Button loading={busy} onClick={() => { if (removing) void run('remove', removing.email) }}>ถอดเจ้าหน้าที่ระบบ</Button>
          <Button variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>ยกเลิก</Button>
        </div>
      </Dialog>
      {dialog}
    </section>
  )
}
````

`apps/web/src/features/admin/SystemPage.tsx` (replace the whole file):

````tsx
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import type { SystemStatus } from '../../services/logs'
import { GasTopUp } from './GasTopUp'
import { Facts, Outside } from './parts'
import { LOW_ISSUES, useSystemStatus } from './systemStatus'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
const n = (v: number) => v.toLocaleString('th-TH')

/** The icon beside the name says the same as the words under the figure, so nothing depends on the colour. */
function Tile({ name, mark, value, unit, note }: { name: string; mark: 'ok' | 'low' | 'bad'; value: string; unit: string; note: string }) {
  const Icon = { ok: CheckIcon, low: ClockIcon, bad: CrossIcon }[mark]
  return (
    <StatCard value={value} unit={value === '—' ? undefined : unit} note={note}
      label={<span className="inline-flex items-center gap-2"><Icon className={`shrink-0 ${{ ok: 'text-seal', low: 'text-amber', bad: 'text-void' }[mark]}`} />{name}</span>} />
  )
}

function Tiles({ s }: { s: SystemStatus }) {
  const left = s.issues_left
  return (
    <div className="grid gap-4 sm:grid-cols-3 sm:gap-5">
      <Tile name="ค่าแก๊ส" mark={s.balance_eth === null ? 'bad' : left !== null && left < LOW_ISSUES ? 'low' : 'ok'} value={s.balance_eth === null ? '—' : Number(s.balance_eth).toFixed(4)} unit="ETH"
        note={s.balance_eth === null ? 'อ่านยอดไม่ได้' : left === null ? 'ยังคำนวณจำนวนใบไม่ได้' : `พอออกเกียรติบัตรอีกประมาณ ${n(left)} ใบ${left < LOW_ISSUES ? ' ควรเติมค่าแก๊ส' : ''}`} />
      <Tile name="บล็อกเชน" mark={s.chain.ok ? 'ok' : 'bad'} value={s.chain.ok ? n(s.chain.ms) : '—'} unit="ms" note={s.chain.ok ? `เชื่อมต่อได้${s.block !== null ? ` · บล็อกล่าสุด ${n(s.block)}` : ''}` : 'เชื่อมต่อไม่ได้'} />
      <Tile name="ที่เก็บไฟล์ IPFS" mark={s.ipfs.ok ? 'ok' : 'bad'} value={s.ipfs.ok ? n(s.ipfs.ms) : '—'} unit="ms" note={s.ipfs.ok ? 'เชื่อมต่อได้' : 'เชื่อมต่อไม่ได้'} />
    </div>
  )
}

/** /admin/system (super_admin, PROJECT_PLAN §8): does everything answer, is there enough gas, and how to get more. */
export function SystemPage() {
  const q = useSystemStatus()
  const s = q.data
  const { hash } = useLocation()
  // The link in ภาพรวม comes here before there is anything to scroll to.
  const ready = s !== undefined
  useEffect(() => { if (ready && hash === '#gas') document.getElementById('gas')?.scrollIntoView?.() }, [ready, hash])
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ตั้งค่าระบบ" lead={s && `ตรวจล่าสุด ${new Date(s.checked_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`}
        actions={<Button variant="secondary" onClick={() => void q.refetch()} loading={q.isFetching}>ตรวจอีกครั้ง</Button>} />
      {q.isError && <LoadError code={q.error.message === 'forbidden' ? 'forbidden' : 'network_error'} onRetry={q.refetch} />}
      {!s ? q.isPending && <div aria-busy="true" aria-label="กำลังโหลด" className="skeleton skel-block h-72 w-full rounded-lg" /> : (
        <>
          <Tiles s={s} />
          <GasTopUp address={s.wallet_address} onSent={() => void q.refetch()} />
          <details className="rounded-lg bg-paper shadow-card">
            <summary className="min-h-12 cursor-pointer rounded-lg px-5 py-3 font-medium md:px-6">รายละเอียดทางเทคนิค</summary>
            <div className="flex flex-col gap-4 border-t border-rule p-5 md:p-6">
              <Facts rows={[
                ['Contract', <span className="font-mono"><Outside href={`${explorer}/address/${s.contract_address}`}>{s.contract_address}</Outside></span>],
                ['กระเป๋าระบบ', <span className="font-mono"><Outside href={`${explorer}/address/${s.wallet_address}`}>{s.wallet_address}</Outside></span>],
                ['เครือข่าย', 'Sepolia (ทดสอบ)'],
              ]} />
              <p className="text-ink-soft">การตั้งค่าอีเมล (SMTP) และจำนวนครั้งที่จำกัดต่อชั่วโมง ตั้งที่หน้า Authentication ของ Supabase Dashboard โดยตรง</p>
            </div>
          </details>
        </>
      )}
    </section>
  )
}
````

`apps/web/src/features/admin/GasTopUp.tsx` (replace the whole file):

````tsx
import { copyText } from '../../lib/clipboard'
import QRCode from 'qrcode'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import { notifyResult } from '../../lib/notify'
import { browserWallet, sendSepoliaEth } from '../../lib/wallet'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'

/** Official Sepolia faucets. Each needs its own sign-in or captcha, so the page only opens them — no automated claiming. */
const FAUCETS = [
  { name: 'Google Cloud Web3', url: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia', note: 'ใช้บัญชี Google · ได้ทุกวัน' },
  { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/ethereum-sepolia', note: 'ต้องสมัคร Alchemy' },
  { name: 'QuickNode', url: 'https://faucet.quicknode.com/ethereum/sepolia', note: 'ต้องเข้าสู่ระบบ QuickNode' },
  { name: 'Sepolia PoW Faucet', url: 'https://sepolia-faucet.pk910.de/', note: 'ขุดในเบราว์เซอร์ ไม่ต้องสมัคร' },
]

/** /admin/system: get more Sepolia ETH into the system wallet — faucets, QR for mobile wallets, or a transfer from MetaMask. */
export function GasTopUp({ address, onSent }: { address: string; onSent: () => void }) {
  const [qr, setQr] = useState<string | null>(null)
  const [amount, setAmount] = useState('0.05')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hash, setHash] = useState<string | null>(null)
  const hasWallet = browserWallet() !== null

  useEffect(() => {
    // EIP-681 payment link: mobile wallets that scan it open a transfer to this address on Sepolia (chain 11155111).
    let alive = true
    const css = getComputedStyle(document.documentElement)
    void QRCode.toDataURL(`ethereum:${address}@11155111`, { margin: 2, width: 320, color: { dark: css.getPropertyValue('--deep').trim() || 'black', light: css.getPropertyValue('--on-dark').trim() || 'white' } })
      .then((d) => { if (alive) setQr(d) }, () => undefined)
    return () => { alive = false }
  }, [address])

  const copy = () => void copyText(address).then((ok) => notifyResult(ok ? { ok: true, data: undefined } : { ok: false, code: 'copy_failed' }, 'คัดลอกที่อยู่กระเป๋าระบบแล้ว'))

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(amount)
    if (!(n > 0 && n <= 1)) return setError('wallet_amount_invalid')
    setError(null)
    setBusy(true)
    const r = await sendSepoliaEth(address, amount.trim())
    setBusy(false)
    if (!r.ok) return setError(r.code)
    setHash(r.hash)
    notifyResult({ ok: true, data: undefined }, `ส่ง ${amount} ETH แล้ว รอยืนยันบนบล็อกเชนประมาณ 15–30 วินาที`)
    window.setTimeout(onSent, 20_000)
  }

  return (
    <section id="gas" aria-labelledby="gas-topup" className="flex scroll-mt-24 flex-col gap-5 rounded-lg bg-paper p-5 shadow-card md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="gas-topup" className="text-xl">เติมค่าแก๊ส</h2>
        <p className="max-w-[70ch] text-ink-soft">ระบบใช้เหรียญทดสอบ Sepolia ETH ในกระเป๋านี้จ่ายค่าบันทึกเกียรติบัตรลงบล็อกเชน ไม่มีมูลค่าจริง แต่ละแหล่งแจกจำกัดต่อวัน ควรเติมไว้ก่อนวันสาธิต</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md border border-field px-4 py-2">
        <code className="min-w-0 break-all" aria-label="ที่อยู่กระเป๋าระบบ">{address}</code>
        <button type="button" onClick={copy} className="inline-flex min-h-11 items-center font-medium underline">คัดลอกที่อยู่กระเป๋า</button>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-lg">รับเหรียญทดสอบ</h3>
        <p className="text-ink-soft">คัดลอกที่อยู่ด้านบน แล้ววางในหน้าที่เปิดขึ้นมา</p>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {FAUCETS.map((f) => (
            <li key={f.name}>
              <a href={f.url} target="_blank" rel="noreferrer noopener" className="flex h-full min-h-12 flex-col justify-center rounded-md border border-field px-4 py-2 transition-colors duration-150 hover:bg-surface">
                <span className="font-medium underline">{f.name}</span>
                <span className="text-ink-soft">{f.note}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={(e) => void send(e)} className="flex flex-col gap-2">
        <h3 className="text-lg">โอนจาก MetaMask ของคุณ</h3>
        {hasWallet ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40"><TextField label="จำนวน (ETH)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} hint="ไม่เกิน 1 ETH ต่อครั้ง" /></div>
            <Button type="submit" loading={busy} className="mb-7">เติมจาก MetaMask</Button>
          </div>
        ) : (
          <p className="text-ink-soft">ไม่พบกระเป๋าในเบราว์เซอร์นี้ ติดตั้ง <a href="https://metamask.io/download/" target="_blank" rel="noreferrer noopener" className="underline">MetaMask</a> แล้วรีเฟรชหน้า หรือรับเหรียญทดสอบจากแหล่งด้านบน</p>
        )}
        <FormError code={error} />
        {hash && <p>ส่งแล้ว: <a href={`${explorer}/tx/${hash}`} target="_blank" rel="noreferrer noopener" className="underline">ดูธุรกรรมบน Etherscan</a> · ยอดในหน้านี้จะอัปเดตเองใน 20 วินาที</p>}
      </form>

      <details className="rounded-md border border-field">
        <summary className="min-h-12 cursor-pointer rounded-md px-4 py-3 font-medium">แสดงคิวอาร์โค้ด</summary>
        <div className="flex flex-wrap items-center gap-4 border-t border-rule p-4">
          {qr ? <img src={qr} alt="คิวอาร์โค้ดที่อยู่กระเป๋าระบบสำหรับโอน Sepolia ETH" className="size-44 rounded-md border border-field" /> : <span className="size-44 rounded-md bg-surface" />}
          <p className="min-w-0 max-w-[32ch] text-ink-soft">สแกนด้วยแอปกระเป๋าบนมือถือเพื่อโอนเข้า</p>
        </div>
      </details>
    </section>
  )
}
````

- [ ] **Step 4: Run the tests, types and lint**

```bash
pnpm -C apps/web exec vitest run src/features/admin
pnpm -C apps/web typecheck
pnpm -C apps/web lint
```

Expected: all pass; lint shows warnings only. All web tests together are 804 after this task.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/admin/AdminsPage.tsx apps/web/src/features/admin/SystemPage.tsx apps/web/src/features/admin/GasTopUp.tsx apps/web/src/features/admin/system.test.tsx
git commit -m "feat(web): staff accounts ask before removing, and system settings say what needs care" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 8: Whole-set checks and documents

The browser test does one round of the main work in demo mode, on a computer and on a phone. `screenshots.spec.ts` still visits every page it visited, and now also the two pages that only the super admin sees.

**Files:**
- Test: `apps/web/e2e/staff-review.spec.ts` (new), `apps/web/e2e/screenshots.spec.ts`
- Modify: `DESIGN_SYSTEM.md`, `PROJECT_PLAN.md`, `DECISIONS.md`, `docs/user-guide.md`, `docs/demo-script.md`, `PROGRESS.md`

**Interfaces:**
- Consumes: the finished pages of Tasks 1–7.
- Produces: the state that the user looks at.

- [ ] **Step 1: Write the browser tests**

`apps/web/e2e/staff-review.spec.ts` (new file):

````ts
import { expect, test, type Page } from '@playwright/test'

// The review page as staff use it, on sample data: answer, reject, answer several, and a document the blockchain did not take.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const queue = (page: Page) => page.getByRole('list', { name: 'คำขอที่รอตรวจ' })

async function signIn(page: Page, url: string) {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: /เจ้าหน้าที่ระบบ/ }).click()
  await page.waitForURL('**/admin/dashboard')
  await page.goto(url)
}

test('documents: pass one, reject one, and the count follows', async ({ page }) => {
  await signIn(page, '/admin/requests?tab=doc')
  await expect(page.getByRole('button', { name: /^เอกสาร\s*6$/ })).toBeVisible()
  await page.getByRole('button', { name: 'ยืนยัน เกียรติบัตรอบรมปฐมพยาบาล' }).click()
  await page.getByRole('button', { name: 'ยืนยัน', exact: true }).click()
  await expect(page.getByText('ยืนยัน "เกียรติบัตรอบรมปฐมพยาบาล" แล้ว และบันทึกลงบล็อกเชนแล้ว')).toBeVisible()
  // The next one opens by itself, with the focus on its name.
  await expect(page.getByRole('heading', { name: 'ผลสอบ TOEIC' })).toBeFocused()

  await page.getByRole('button', { name: 'ปฏิเสธ ผลสอบ TOEIC' }).click()
  await page.getByRole('button', { name: 'ปฏิเสธ', exact: true }).click()
  await expect(page.getByText('ยังไม่ได้กรอกเหตุผล')).toBeVisible()
  await page.getByRole('textbox', { name: /เหตุผล/ }).fill('ภาพไม่ชัด กรุณาอัปโหลดใหม่')
  await page.getByRole('button', { name: 'ปฏิเสธ', exact: true }).click()
  await expect(page.getByRole('button', { name: /^เอกสาร\s*4$/ })).toBeVisible()
})

test('several at once on a phone; a document the blockchain did not take stays until it is recorded', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await signIn(page, '/admin/requests?tab=doc')
  await page.getByRole('button', { name: 'เลือกหลายรายการ' }).click()
  // Their own upload can not be picked.
  await expect(page.getByRole('checkbox', { name: /เกียรติบัตรวิทยากร/ })).toBeDisabled()
  await page.getByRole('checkbox', { name: /ผลสอบ TOEIC/ }).check()
  await page.getByRole('checkbox', { name: /รางวัลชนะเลิศแข่งขันหุ่นยนต์/ }).check()
  await page.getByRole('button', { name: 'ตรวจรายการที่เลือก' }).click()
  await page.getByRole('button', { name: 'ยืนยันทั้งหมด' }).click()
  await page.getByRole('button', { name: 'ยืนยันทั้งหมด' }).click()
  await expect(page.getByRole('heading', { name: 'ยืนยันแล้ว 2 รายการ' })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'เรียบร้อย' }).click()

  // Leaving now would lose the only place where it can be tried again.
  const strip = page.getByRole('region', { name: 'บันทึกลงบล็อกเชนไม่สำเร็จ' })
  await expect(strip).toContainText('รางวัลชนะเลิศแข่งขันหุ่นยนต์')
  await page.getByRole('link', { name: 'ระบบเจ้าหน้าที่' }).click()
  const ask = page.getByRole('dialog', { name: 'มีเอกสารที่ยังบันทึกลงบล็อกเชนไม่สำเร็จ' })
  await expect(ask).toBeVisible()
  await page.keyboard.press('Escape')
  await strip.getByRole('button', { name: /ลองอีกครั้ง/ }).click()
  await expect(strip).toBeHidden({ timeout: 15_000 })
  await expect(queue(page)).toBeVisible()
})
````

`apps/web/e2e/screenshots.spec.ts` (edit; diff against the current file):

````diff
--- a/apps/web/e2e/screenshots.spec.ts
+++ b/apps/web/e2e/screenshots.spec.ts
@@ -132,3 +132,8 @@ test('screenshots', async ({ page }) => {
   await visit(page, '/admin/logs', '54-staff-logs')
   await visit(page, '/admin/files', '55-staff-files')
+
+  // ผู้ดูแลระบบสูงสุด
+  await asRole(page, 'ผู้ดูแลระบบสูงสุด', '/admin/login')
+  await visit(page, '/admin/admins', '56-super-admins')
+  await visit(page, '/admin/system', '57-super-system')
 })
````

- [ ] **Step 2: Run everything**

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

Expected: 804 web tests pass over the three shards, no type or lint errors, the build works, 26 browser tests pass and 2 are skipped, and the last command prints nothing. Stop a running `web-demo` server before the browser tests; Vite allows one server per project.

- [ ] **Step 3: Look at every page**

Start `web-demo` (`.claude/launch.json`, port 5176). At 375px and 1280px, in both themes, once as "เจ้าหน้าที่ระบบ" and once as "ผู้ดูแลระบบสูงสุด" (both at `/admin/login`):

- `/admin/dashboard`, `/admin/requests` with a document, an institution and a member open, `/admin/users`, `/admin/institutions`, each with a panel open, `/admin/files`, `/admin/files?view=trash`, `/admin/logs`, and the open menu.
- Only the super admin: `/admin/logs?tab=wallet`, `/admin/admins`, `/admin/system`. As a platform admin `/admin/admins` and `/admin/system` go to `/403`, and the menu does not have their group.
- `/institution/:id/certificates?activity=…` and `/institution/:id/audit`: the tables look as before, only the words of the pager are new.

For each page: `document.documentElement.scrollWidth` is not larger than `innerWidth`, the console has no errors, and nothing is cut off.

Then as the super admin on a phone: tick a member, an institution and "รางวัลชนะเลิศแข่งขันหุ่นยนต์", press "ตรวจรายการที่เลือก" and "ยืนยันทั้งหมด" twice. The summary names the document that did not reach the blockchain, the strip above the list has it, and "ลองอีกครั้ง" takes it away.

- [ ] **Step 4: Keyboard and reduced motion**

With Tab, Enter, Space and Escape only, and `reducedMotion: 'reduce'`:

- In `/admin/requests` open a row: the focus is on the name of the request. Confirm it: the focus is on the name of the next one. Answer the last one: the focus is on the page heading.
- Open a question and press "ยกเลิก": the focus is back on the button that opened it.
- Open a member and press Escape: the focus is back on that row. Delete a member: the focus is on the page heading.
- Move a file to the trash, and remove a platform admin: the focus is on the page heading.
- While an answer is being sent, choosing another page in the menu asks first.

Fix what fails with a test that shows it, one commit per problem.

- [ ] **Step 5: Update the documents**

`DESIGN_SYSTEM.md` (edit; diff against the current file):

````diff
--- a/DESIGN_SYSTEM.md
+++ b/DESIGN_SYSTEM.md
@@ -156,5 +156,5 @@
 **เพิ่มใน D-084:** `NotificationBell` (`features/notifications/`), `CertTimeline` (`components/CertTimeline.tsx` — ใช้ในหน้าของเจ้าของและสถาบันเท่านั้น) และ `usePopup` (`lib/usePopup.ts` — แผงใต้ปุ่มบนแถบหัว ปิดด้วยคลิกข้างนอก, Esc, เปลี่ยนหน้า) — แผงใหม่บนแถบหัวต้องใช้ตัวนี้
 
-**เพิ่มใน D-068:** `ProfileHero` (`components/ProfileHero.tsx` — หัวโปรไฟล์ของ `/p/:slug`, ข้อมูลสถาบัน และหน้ารายละเอียดของเจ้าหน้าที่; `/me/profile` เลิกใช้ใน D-085 ชุดที่ 3: แถบปก รูปวงกลม ชื่อ แคปซูล ปุ่ม แถวตัวเลข `STAT_ICON` ใช้ไอคอนจาก `NavIcon`) และ `PillTabs side` (แท็บแคปซูลเป็นคอลัมน์ซ้ายตั้งแต่ `lg`, ↑/↓ ใช้ได้) — แผงแท็บใช้ `hidden` ไม่ถอดออกจาก DOM เพื่อให้ค่าที่พิมพ์ในฟอร์มอยู่ครบ; `BrandMark` เป็น SVG ใช้ token (`favicon.svg` เป็นภาพเดียวกันแบบ hex)
+**เพิ่มใน D-068:** `ProfileHero` (`components/ProfileHero.tsx` — หัวโปรไฟล์ของ `/p/:slug`, และข้อมูลสถาบัน; `/me/profile` เลิกใช้ใน D-085 ชุดที่ 3 และหน้ารายละเอียดของเจ้าหน้าที่เลิกใช้ในชุดที่ 4: แถบปก รูปวงกลม ชื่อ แคปซูล ปุ่ม แถวตัวเลข `STAT_ICON` ใช้ไอคอนจาก `NavIcon`) และ `PillTabs side` (แท็บแคปซูลเป็นคอลัมน์ซ้ายตั้งแต่ `lg`, ↑/↓ ใช้ได้) — แผงแท็บใช้ `hidden` ไม่ถอดออกจาก DOM เพื่อให้ค่าที่พิมพ์ในฟอร์มอยู่ครบ; `BrandMark` เป็น SVG ใช้ token (`favicon.svg` เป็นภาพเดียวกันแบบ hex)
 
 **เพิ่มใน D-085 (ชุดที่ 1):**
@@ -189,4 +189,16 @@
 - ช่องติ๊กและตัวเลือกใช้สีจาก `accent-color` ใน `index.css` ไม่ต้องใส่ class สีเอง
 
+**เพิ่มใน D-085 (ชุดที่ 4):**
+- รายชื่อเป็น `DataTable` แถวละหนึ่งบรรทัด กดแถว (`opens`) แล้วเปิดแผง `Dialog side` สิ่งที่เปิดอยู่อยู่ใน URL (`?id=`) บนมือถือ `stack="brief"` เป็นแถวสองบรรทัด: คอลัมน์ `lead` อยู่บน คอลัมน์ที่เหลือต่อกันด้วย " · "
+- `Pager` (`components/ui/DataTable.tsx`): "หน้า 1 จาก 52 · 1,290 คน" ใช้ได้ทั้งแบ่งหน้าในเบราว์เซอร์ (`pageSize`) และแบ่งจากฐานข้อมูล มีหน้าเดียวแสดงเฉพาะจำนวน `unit` คือหน่วยนับ
+- `FilterChips` และ `CountMark` (`components/ui/FilterChips.tsx`): ตัวกรองพร้อมจำนวน จำนวนที่ไม่รู้ไม่แสดง ห้ามแสดง 0 แทน
+- `StatusPill` (`components/ui/StatusPill.tsx`): ป้ายสถานะในตาราง มีไอคอนและคำคู่กับสีเสมอ
+- `SelectField` (`components/ui/SelectField.tsx`): ช่องเลือกพร้อมป้ายชื่อ ใช้ `<select>` ของเบราว์เซอร์
+- `LoadError` (`components/ui/LoadError.tsx`): ส่วนที่โหลดไม่สำเร็จพร้อม "ลองอีกครั้ง" ใช้เฉพาะส่วนนั้น ส่วนอื่นของหน้ายังใช้ได้
+- `Question` (`features/admin/Question.tsx`): คำถามก่อนทำรายการอยู่ในช่องหรือแผงเดียวกัน ไม่ซ้อนกล่อง ยกเว้นกล่องกรอกรหัสยืนยันตัวตน
+- `LeaveGuard why`: เหตุผลที่ถามก่อนออกจากหน้า (`sending`, `paused`, `unknown`, `uploading`, `reviewing`, `unrecorded`)
+- `useUrlState` รับชื่อค่าที่ต้องล้างเมื่อค่านี้เปลี่ยน (เปลี่ยนตัวกรองแล้วกลับไปหน้า 1); `useOpenId` เก็บสิ่งที่เปิดอยู่
+- แผนภูมิเป็นแท่ง มีคำอธิบายสีและตารางสำหรับโปรแกรมอ่านหน้าจอ `Donut` และ `FileTypeTiles` ถูกถอดออก
+
 ---
 
@@ -233,5 +245,5 @@
 
 ### 9.1 โหลดแล้วดูเร็ว ไม่กระโดด (web-quality #1, 2026-11-28)
-- รอข้อมูลทั้งหน้า → ใช้ skeleton ที่รูปทรงตรงกับหน้าจริง (D-067): `SkeletonProfile` (หน้าแฟ้ม; `logo` = หน้าสถาบัน), `SkeletonDashboard` (แถวตัวเลข; `charts` = แผนภูมิ), `SkeletonForm` (หน้าแบบฟอร์ม), `SkeletonPage` เฉพาะหน้าที่ไม่มีแบบเฉพาะ; วงแหวนหมุนใช้ได้เฉพาะในปุ่มที่กำลังทำงาน
+- รอข้อมูลทั้งหน้า → ใช้ skeleton ที่รูปทรงตรงกับหน้าจริง (D-067): `SkeletonProfile` (หน้าแฟ้ม; `logo` = หน้าสถาบัน), `SkeletonDashboard` (แถวตัวเลข), `SkeletonForm` (หน้าแบบฟอร์ม), `SkeletonPage` เฉพาะหน้าที่ไม่มีแบบเฉพาะ; วงแหวนหมุนใช้ได้เฉพาะในปุ่มที่กำลังทำงาน
 - รอข้อมูลรายการการ์ด → `SkeletonCards` (`components/ui/Skeleton.tsx`) รูปทรงเท่าการ์ดจริง แสดงเมื่อรอเกิน 200ms มีแสงวิ่งเบา ๆ ปิดเมื่อ `prefers-reduced-motion` — ห้ามใช้วงกลมหมุนหรือข้อความ "กำลังโหลด…" ในหน้ารายการ
 - รูปจากเครือข่ายใช้ `Img` (`components/ui/Img.tsx`): กล่องแม่จองที่ด้วย aspect-ratio + สีพื้น `surface-sunk`, ใส่ width/height, `loading="lazy"` (รูปบนสุดใช้ `fetchPriority="high"`), เฟดเข้าเมื่อโหลดเสร็จ รูปจาก cache ขึ้นทันที
````

`PROJECT_PLAN.md` (edit; diff against the current file):

````diff
--- a/PROJECT_PLAN.md
+++ b/PROJECT_PLAN.md
@@ -906,10 +906,12 @@ soft delete: `profiles.deleted_at`, ปิด login (ban ผ่าน `auth.admi
 
 ### เจ้าหน้าที่ระบบ (`/admin/*`) — platform_admin และ super_admin
-- `dashboard` — ผู้ใช้แยก role, สถาบัน pending/approved/suspended, ใบที่ออกทั้งหมด, กราฟรายเดือน, ผู้ใช้ออนไลน์/ออฟไลน์ (ออนไลน์ = `last_seen_at` ภายใน 5 นาที, ตามรูปที่ 36 ในโครงร่าง)
-- `requests` — คำขอยืนยันสถาบัน, เลือกหลายรายการ → modal สรุป → ยืนยัน → `approve-institution` → toast
-- `institutions` — ตาราง → รายละเอียด (สมาชิก, ใบที่ออก) → ระงับ/คืนสถานะ (confirm)
-- `users` — ตารางผู้ใช้ทุก role → รายละเอียด → ระงับ/ลบบัญชี (confirm + reauth)
-- `logs` — **ศูนย์ Log และรายงาน** ตามหัวข้อ 12.14: 8 หมวด + filter + export CSV/XLSX/PDF + รายงานประจำเดือน (แทนหน้า audit เดิม)
-- **super_admin เท่านั้น:** `admins` (สร้าง/ลบ platform_admin), `system` (contract address, system wallet balance, SMTP/rate-limit config, ปุ่ม "ทดสอบเชื่อมต่อ chain/IPFS")
+- เมนู (D-085 ชุดที่ 4): งานประจำอยู่บน (คำขอยืนยันสถานะมีจำนวนที่รอ), กลุ่ม "เฉพาะผู้ดูแลระบบสูงสุด", กลุ่ม "บัญชีของฉัน"
+- `dashboard` — แถบ "รอตรวจ N รายการ" แยกเอกสาร/สถาบัน/สมาชิก, สมาชิก, กำลังออนไลน์ (`last_seen_at` ภายใน 5 นาที), สถาบันที่ผ่านการยืนยัน, ใบที่ออกทั้งหมด, กราฟแท่งรายเดือน 12 เดือน, ผู้ใช้แยกตามบทบาท (แทนกราฟวงกลมตามรูปที่ 36 ในโครงร่าง)
+- `requests` — เอกสาร สถาบัน และสมาชิกที่รอ เรียงรอนานที่สุดก่อน: รายการซ้าย รายละเอียดขวา ตอบแล้วไปรายการถัดไป; เลือกหลายรายการแล้วตอบพร้อมกัน (ทำทีละรายการ: สมาชิก, สถาบัน, เอกสาร); เอกสารที่ผ่านแต่บันทึกลงบล็อกเชนไม่สำเร็จอยู่ในแถบเหนือรายการพร้อม "ลองอีกครั้ง"
+- `institutions` — ตาราง (ค้นหา, สถานะ, หน้าละ 25) → แผงรายละเอียด `?id=` (จำนวนสมาชิกและใบที่ออก) → ยืนยันสถานะ/ยกเลิกสถานะ (ถามในแผง + reauth)
+- `users` — ตารางผู้ใช้ทุก role แบ่งหน้าจากฐานข้อมูลหน้าละ 25 (ค้นหา, บทบาท, สถานะ) → แผงรายละเอียด `?id=` → ยืนยันสถานะ/ระงับ/ลบบัญชี (ถามในแผง + reauth)
+- `files` — คลังไฟล์: ค้นหา, ชนิดไฟล์, แหล่งเก็บ; ถังขยะที่ `?view=trash`
+- `logs` — **ศูนย์ Log และรายงาน** ตามหัวข้อ 12.14: ช่องเลือกหมวดแบ่ง 4 กลุ่ม + filter + export CSV (แทนหน้า audit เดิม)
+- **super_admin เท่านั้น:** `admins` (รายชื่อ, เพิ่ม/ถอด platform_admin — ถามก่อนถอดเสมอ), `system` (ค่าแก๊ส, สถานะ chain/IPFS, ปุ่ม "ตรวจอีกครั้ง", เติมค่าแก๊ส `#gas`, รายละเอียดทางเทคนิค)
 
 ### Auth / Guard
@@ -1232,5 +1234,6 @@ alter table profiles
 
 **ความสามารถ:**
-- Filter ร่วมทุก tab: ช่วงวันที่ (preset วันนี้/7วัน/30วัน/กำหนดเอง), สถาบัน, ผู้ใช้, ประเภท/สถานะ, ค้นหาข้อความ; pagination แบบ cursor; เรียงตามเวลา
+- หมวดเลือกจากช่องเดียว แบ่งกลุ่ม ทุกรายการ / ผู้ใช้และการเข้าถึง / เกียรติบัตรและเอกสาร / บล็อกเชน (D-085 ชุดที่ 4 แทนแท็บ)
+- Filter ร่วมทุกหมวด: ช่วงเวลา (วันนี้/7 วัน/30 วัน/ทั้งหมด) และค้นหาในตาราง; โหลดล่าสุดไม่เกิน 1,000 แถวต่อหมวดแล้วแบ่งหน้าละ 50 ในเบราว์เซอร์; CSV มีทุกแถวที่ตรงเงื่อนไข; เรียงตามเวลา
 - ปุ่ม **Export**: เลือกได้ว่า export ตามที่กรอง หรือทั้งหมดในช่วงเวลา → เลือกรูปแบบ CSV / XLSX / PDF → ทำผ่าน API route `export-report` (service role) → ได้ signed URL หมดอายุ 24 ชม. + แถวใน notifications เมื่อไฟล์พร้อม (ไฟล์ใหญ่ทำแบบ background ผ่าน waitUntil, ไฟล์เล็ก ≤ 5,000 แถวตอบ URL ทันที)
 - รูปแบบไฟล์: **CSV** = UTF-8 with BOM (เปิดใน Excel ภาษาไทยไม่เพี้ยน); **XLSX** = หัวตารางไทย + freeze แถวแรก + auto width; **PDF** = หัวรายงาน (โลโก้, ชื่อรายงาน, ช่วงเวลา, ผู้ export, เวลาที่สร้าง) + ตาราง + เลขหน้า — เหมาะเป็นรายงานทางการ/แนบเล่ม
````

`DECISIONS.md` (edit; diff against the current file):

````diff
--- a/DECISIONS.md
+++ b/DECISIONS.md
@@ -182,2 +182,18 @@
 - ตัวกรอง คำค้น และการเรียงของแฟ้มอยู่ในที่อยู่หน้าเว็บ (`status`, `q`, `sort`) ล้างตัวกรองและคำค้นเองเมื่ออัปโหลดครบ เพื่อให้เห็นไฟล์ใหม่
 - เกียรติบัตรบนบล็อกเชนที่มาจากผลงานที่อัปโหลดเองยังแสดงใน `/p/<slug>` แม้ไม่ได้ติ๊ก "แสดงในแฟ้มที่แชร์" (API แสดงเกียรติบัตรที่มีผลทุกใบ) ชุดนี้แก้เฉพาะข้อความให้ตรงกับที่เป็นอยู่ รอเจ้าของโปรเจกต์ตัดสินใจว่าจะให้ API ซ่อนด้วยหรือไม่
+
+### D-085: ข้อตัดสินใจของชุดที่ 4 (2026-12-25)
+
+- หน้าคำขอเป็นรายการซ้าย รายละเอียดขวา (ผู้ใช้เลือกแบบ A) ตอบแล้วเปิดรายการถัดไปเอง คำถามอยู่ในช่องเดียวกัน ไม่ซ้อนกล่อง
+- คำขอเรียงจากรอนานที่สุด อ่านสถาบันและสมาชิกที่รอจนครบ เดิมสมาชิกเรียงใหม่สุดก่อนและตัดที่ 60 คน คนที่รอนานจึงไม่เคยขึ้นมา
+- ตอบหลายรายการทำทีละรายการ ลำดับ สมาชิก, สถาบัน, เอกสาร รหัสยืนยันตัวตนหมดอายุกลางทางขอใหม่ครั้งเดียวแล้วทำต่อ
+- เอกสารที่ผ่านแต่บันทึกลงบล็อกเชนไม่สำเร็จ ไม่นับว่าสำเร็จ อยู่ในแถบเหนือรายการจนกว่าจะลองใหม่สำเร็จหรือออกจากหน้า และถามก่อนออก
+- ก่อนตอบสถาบันและสมาชิก หน้าเว็บอ่านสถานะปัจจุบันซ้ำ เพราะ API ไม่ปฏิเสธการตอบครั้งที่สอง คำตอบของเจ้าหน้าที่คนที่สองจึงเคยทับคนแรก; ถ้าการเชื่อมต่อขาดระหว่างรอผล หน้าเว็บอ่านสถานะอีกครั้งก่อนบอกว่าไม่สำเร็จ
+- รายชื่อสมาชิกแบ่งหน้าจากฐานข้อมูล ชื่อกับนามสกุลที่พิมพ์ติดกันค้นหาได้แล้ว; สถาบันและคลังไฟล์อ่านครบแล้วแบ่งหน้าในเบราว์เซอร์
+- ตัวเลขใช้ `count: 'exact'` แทนการดึงแถวมานับ เพราะฐานข้อมูลตัดผลที่ 1,000 แถว
+- ข้อความแบ่งหน้าเป็น "หน้า 1 จาก 52 · 1,290 คน" ทุกตารางของเว็บ รวมโซนสถาบัน
+- จำนวนที่รอในเมนูโหลดเมื่อเปิดเมนู ไม่โหลดทุกหน้า เพราะรายการเอกสารต้องขอจาก API พร้อมลิงก์ไฟล์ทุกครั้ง
+- กราฟวงกลมสองวงและการ์ดชนิดไฟล์ถูกถอดออก ใช้ตัวเลข แท่ง และตัวกรองแทน
+- ถอดเจ้าหน้าที่ระบบต้องถามก่อนเสมอ เดิมถอดทันทีหลังยืนยันตัวตน
+- "ไม่อนุมัติ" ใช้กับสมาชิกที่ถูกปฏิเสธด้วย (เดิมใช้กับสถาบันเท่านั้น)
+- โหมดเดโมมีคำขอ เอกสาร สมาชิก และไฟล์ตัวอย่างของเจ้าหน้าที่ และเลือกบทบาทผู้ดูแลระบบสูงสุดได้ ใช้กับ e2e และการดูหน้าจอ
````

`docs/user-guide.md` (edit; diff against the current file):

````diff
--- a/docs/user-guide.md
+++ b/docs/user-guide.md
@@ -8,5 +8,5 @@
 - [ผู้มีสิทธิ์ออกเกียรติบัตร: ออกและเพิกถอนเกียรติบัตร](#4-ผู้มีสิทธิ์ออกเกียรติบัตร-ออกและเพิกถอนเกียรติบัตร)
 - [ผู้ดูแลสถาบัน](#5-ผู้ดูแลสถาบัน)
-- [เจ้าหน้าที่ระบบ: อนุมัติสถาบัน](#6-เจ้าหน้าที่ระบบ-อนุมัติสถาบัน)
+- [เจ้าหน้าที่ระบบ: ตรวจคำขอ](#6-เจ้าหน้าที่ระบบ-ตรวจคำขอ)
 - [สิ่งที่ MVP ยังไม่มี](#7-สิ่งที่-mvp-ยังไม่มี)
 
@@ -198,21 +198,23 @@
 ---
 
-## 6. เจ้าหน้าที่ระบบ: อนุมัติสถาบัน
+## 6. เจ้าหน้าที่ระบบ: ตรวจคำขอ
 
 เข้าที่ `/admin/login`
 
-### 6.1 คำขออนุมัติสถาบัน (`/admin/requests`)
+### 6.1 คำขอยืนยันสถานะ (`/admin/requests`)
 
-![คำขออนุมัติสถาบัน](screenshots/50-staff-requests.jpg)
+![คำขอยืนยันสถานะ](screenshots/50-staff-requests.jpg)
 
-1. ตรวจชื่อ ที่อยู่ อีเมลติดต่อ และเว็บไซต์ของสถาบัน
-2. **"อนุมัติสถาบัน":** ยืนยันตัวตนแล้ว ระบบบันทึกสิทธิ์การออกใบรับรองของสถาบันลงบล็อกเชน จากนั้นสถาบันเริ่มออกใบรับรองได้
-3. **"ไม่อนุมัติสถาบัน":** ต้องกรอกเหตุผลเสมอ ระบบเก็บเหตุผลไว้ตรวจย้อนหลังได้
+1. รายการที่รอนานที่สุดอยู่บนสุด เลือกดูเฉพาะเอกสาร สถาบัน หรือสมาชิกได้ กดแถวเพื่อดูรายละเอียด
+2. **"ยืนยัน":** อ่านคำถามแล้วกดยืนยันอีกครั้ง สถาบันและสมาชิกต้องยืนยันตัวตนด้วยรหัสทางอีเมล ระบบบันทึกเอกสารและสิทธิ์ของสถาบันลงบล็อกเชน แล้วเปิดรายการถัดไปให้เอง
+3. **"ปฏิเสธ":** เอกสารและสถาบันต้องกรอกเหตุผลเสมอ
+4. **"เลือกหลายรายการ":** ติ๊กรายการแล้วกด "ยืนยันทั้งหมด" หรือ "ปฏิเสธทั้งหมด" ระบบทำทีละรายการ อย่าปิดหน้านี้จนกว่าจะเสร็จ
+5. ถ้ามีแถบ "บันทึกลงบล็อกเชนไม่สำเร็จ" ให้กด "ลองอีกครั้ง" ก่อนออกจากหน้า
 
-### 6.2 สถาบันทั้งหมด (`/admin/institutions`)
-- กรองตามสถานะได้: รออนุมัติ / อนุมัติแล้ว / ถูกระงับ
-- **"ระงับสถาบัน":** กรอกเหตุผลแล้วยืนยันตัวตน
+### 6.2 รายชื่อสถาบัน (`/admin/institutions`)
+- ค้นหาจากชื่อ เว็บไซต์ หรืออีเมล และกรองตามสถานะได้: ผ่านการยืนยัน / รอการยืนยัน / ยกเลิกสถานะแล้ว
+- กดแถวเพื่อเปิดรายละเอียด **"ยกเลิกสถานะ":** กรอกเหตุผลแล้วยืนยันตัวตน
   - ระบบยกเลิกสิทธิ์บนบล็อกเชน
-  - ใบรับรองทุกใบของสถาบันนั้นจะตรวจสอบได้ผลเป็น ❌
+  - เกียรติบัตรทุกใบของสถาบันนั้นจะตรวจสอบได้ผลเป็น "ถูกเพิกถอน" จนกว่าจะยืนยันสถานะอีกครั้ง
 
 ![สถาบันทั้งหมด](screenshots/51-staff-institutions.jpg)
````

`docs/demo-script.md` (edit; diff against the current file):

````diff
--- a/docs/demo-script.md
+++ b/docs/demo-script.md
@@ -57,5 +57,5 @@
   - ผ่านเมื่อหน้าแรกไม่เห็นสถาบันนี้
 - [ ] **สถาบันที่ใช้ออกใบต้องอนุมัติบนเชนแล้ว:** `มหาวิทยาลัยตัวอย่าง` จาก seed ถูกตั้งสถานะใน DB ตรง ๆ อาจยังไม่มีกระเป๋าและยังไม่ `approveIssuer` บน contract รุ่นปัจจุบัน
-  - ที่ `/admin/institutions` กด "ระงับสถาบัน" แล้ว "อนุมัติสถาบัน" (การอนุมัติสร้างกระเป๋าสถาบันและ `approveIssuer` บนเชน) หรือใช้สถาบันที่ลงทะเบียนผ่านเว็บแล้วอนุมัติสด
+  - ที่ `/admin/institutions` กดแถวของสถาบัน กด "ยกเลิกสถานะ" แล้ว "ยืนยันสถานะ" (การยืนยันสร้างกระเป๋าสถาบันและ `approveIssuer` บนเชน) หรือใช้สถาบันที่ลงทะเบียนผ่านเว็บแล้วอนุมัติสด
   - ผ่านเมื่อออกใบทดลอง 1 ใบสำเร็จ
 - [ ] **ให้หน้าแรกมีแฟ้มสะสมผลงาน:** ตอนนี้หน้าแรกบน prod ขึ้น "ยังไม่มีแฟ้มสะสมผลงานที่เปิดให้ทุกคน" (ตรวจ 2026-11-10) ให้เข้าเป็นผู้เรียนของเดโม แล้วตั้งความเป็นส่วนตัวเป็น "เปิดให้ทุกคน" และอัปโหลดผลงาน 1–2 ชิ้นที่ชื่อดูสมจริง
@@ -106,5 +106,5 @@
 | 8:00 | กลับไปเป็นผู้ออกใบ → ใบรับรองที่ออกแล้ว → เพิกถอน (เลือกเหตุผล) | เพิกถอนต้องยืนยันตัวตนซ้ำ; บันทึกบนเชน |
 | 9:00 | รีเฟรชหน้า verify เดิม | **❌ ถูกเพิกถอน** ทันที — ไม่มีใครแก้ย้อนได้ |
-| 9:30 | (ถ้ามีเวลา) เจ้าหน้าที่ระบบ → `/admin/institutions` อนุมัติ `วิทยาลัยเทคนิคตัวอย่าง` | สถาบันต้องผ่านการอนุมัติก่อนออกใบได้ (`can_issue`) |
+| 9:30 | (ถ้ามีเวลา) เจ้าหน้าที่ระบบ → `/admin/requests` ยืนยัน `วิทยาลัยเทคนิคตัวอย่าง` | สถาบันต้องผ่านการอนุมัติก่อนออกใบได้ (`can_issue`) |
 
 ## ถ้ามีปัญหาบนเวที
````

`PROGRESS.md`: change "อัปเดตล่าสุด" to the day of the work. In the "Redesign Teal Mint (D-085)" item, say that set 4 is built and waits for the user to look at it. List what was checked, using the real results of Steps 2–4, and what was not: the real API and database (paging of members, counts, the identity check that runs out during a run), a real document going on chain, MetaMask, Safari, a phone, a screen reader. Set the next job to "ผู้ใช้ดูชุดที่ 4 แล้วยืนยัน จากนั้นเตรียมขึ้นเว็บจริงครั้งเดียวทั้ง 4 ชุด (migration 0034, เล่มบทที่ 2, ภาพหน้าจอ, ถามเลขเวอร์ชัน)". Do not write that the user has accepted anything.

- [ ] **Step 6: Commit**

```bash
git add apps/web/e2e/staff-review.spec.ts apps/web/e2e/screenshots.spec.ts
git commit -m "test(web): one round of staff review in the browser" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git add DESIGN_SYSTEM.md PROJECT_PLAN.md DECISIONS.md docs/user-guide.md docs/demo-script.md PROGRESS.md
git commit -m "docs: record redesign set 4, the staff zone" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

- [ ] **Step 7: Show the user and wait**

Send pictures of the overview, a request, several requests, members and institutions with a panel, the file library, the logs, the staff accounts and the system settings, at both widths. Do not push, merge or release: that needs the user's approval, and the version number is theirs to choose.
