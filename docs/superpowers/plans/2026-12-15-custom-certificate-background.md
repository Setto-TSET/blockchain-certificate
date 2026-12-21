# Institution-designed certificate background (D-073) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In งานออกเกียรติบัตรหลายใบ, an issuer can upload a blank certificate design (PNG/JPEG, no name on it), click where the recipient's name goes, and the system prints each recipient's name on that design. Every other step of issuing (hash, storage, IPFS, chain, retry, notify) is unchanged.

**Architecture:** A new optional `custom` object (background URL + name position/size/colour) travels in the existing `issue-certificate` and `preview-certificate` bodies. It is stored in `certificates.metadata` (existing jsonb: **no migration**), the same way D-050 stores the template choice, so a retry re-renders the identical file. `renderCertificate` gets one extra branch: draw the background full-page, the name at the chosen point, and the QR code on a white tile. Backgrounds go into the existing `public-images` bucket through the existing `upload-image` route with a new `kind: "cert_background"`, under `institutions/<id>/backgrounds/<uuid>.<ext>`, and are never replaced or deleted.

**Tech Stack:** pdfkit 0.20 (already used), zod v4, React 19 + TS strict, Tailwind v4, vitest + Testing Library.

## Global Constraints

- **No migration, no new dependency, no contract or chain change.**
- **Do not touch:** `TEMPLATES` / `CERT_TEMPLATES` enums, `institutions.default_template` and its CHECK, `TemplatesPage.tsx`, `TemplatePicker.tsx`, `templateChoice.ts`, `IssuePage.tsx`, `finishIssue`, `retryCertificate`, `chain.ts`, `verify` flow. Single-certificate issue keeps working exactly as today. The API accepts `custom` from any caller, but only the batch page sends it.
- **Old certificates must render byte-for-byte the same:** every existing `render.test.ts` and `issue.test.ts` test must pass unchanged.
- **Determinism:** same metadata + same background bytes ⇒ same PDF bytes (the hash is on chain, §15.5).
- **Fail closed:** if the background cannot be fetched, rendering throws. It never falls back to a blank page.
- **Background:** PNG or JPEG, **≤ 1 MB** (`MAX_BACKGROUND`); stretched to the 842 × 595 pt page. Only files under this institution's own `backgrounds/` folder are accepted.
- **Name position:** `name_x` and `name_y` are fractions of the page (0.05–0.95). `name_x` is the centre of the name; `name_y` is the baseline measured from the top. `name_size` is an integer 16–72 pt. `name_color` is `#rrggbb`.
- **QR code:** fixed bottom-right, 110 pt, on a 118 pt white tile. The footer text of the 4 templates is not drawn on custom designs.
- **UI rules (CLAUDE.md):** only words from `GLOSSARY.md` (new words below must be added in Task 7 before merge). Use tokens, never hex, in UI classes. Thai line-height ≥ 1.65, text ≥ 16px, visible keyboard focus, every control usable by keyboard.
- **Proposed new UI words (the user confirms before Task 5):**
  - แบบเกียรติบัตรของสถาบัน (the mode)
  - อัปโหลดแบบเกียรติบัตร (button)
  - ตำแหน่งชื่อผู้รับ
  - ขนาดตัวอักษร
  - สีตัวอักษร
- **Code, commits and comments in English** (Conventional Commits) with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Docs in Thai.
- **Never send a tx on production.** Manual end-to-end checks use local Supabase plus the local chain (`scripts/local-chain.sh`, D-052).
- **Run commands from the repo root.** pnpm lives in `~/.local/bin`:
  - API tests: `pnpm -C apps/api test`
  - Web tests: `pnpm -C apps/web test`
  - Everything: `pnpm test`

## File map

| File | Change |
|---|---|
| `apps/api/src/lib/render.ts` | `CustomLayout` type, `custom` in `RenderMeta`, `fetchBackground` option, custom layout branch, QR tile |
| `apps/api/src/lib/images.ts` | `cert_background` kind, `MAX_BACKGROUND`, `backgroundOwned()` |
| `apps/api/src/lib/issue.ts` | `customSchema`, `custom` in `issueSchema`, `templateFields` custom branch, ownership check |
| `apps/api/src/lib/preview.ts` | `custom` in `previewSchema`, ownership check |
| `apps/web/src/services/certificates.ts` | `CustomLayout` type, `custom?` in `IssueInput` / `PreviewInput` |
| `apps/web/src/services/images.ts` | `cert_background` in `ImageKind` |
| `apps/web/src/features/institution/batchCsv.ts` | `toIssueInput(..., custom?)` |
| `apps/web/src/features/institution/CustomTemplateField.tsx` | **new**: upload + click-to-place name + size + colour |
| `apps/web/src/features/institution/BatchIssuePage.tsx` | mode toggle in step ①, review summary/preview, pass `custom` to the run |
| `apps/web/src/lib/messages.ts`, `apps/web/src/lib/labels.ts` | new error codes / audit label |
| `DECISIONS.md`, `GLOSSARY.md`, `docs/api.md`, `PROGRESS.md` | docs |

---

### Task 1: Renderer draws a custom background

**Files:**
- Modify: `apps/api/src/lib/render.ts`
- Test: `apps/api/src/lib/render.test.ts`

**Interfaces:**
- Produces:
  - `export type CustomLayout = { background_url: string; name_x: number; name_y: number; name_size: number; name_color: string }`
  - `RenderMeta.custom?: CustomLayout`
  - `RenderOptions.fetchBackground?: (url: string) => Promise<Uint8Array | null>` (default `fetchPublicLogo`: same bucket, PNG/JPEG, ≤ 2 MB, 5 s timeout)

- [ ] **Step 1: Write the failing tests.** Append to `render.test.ts`:

```ts
describe("custom background (D-073)", () => {
  const BG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  const custom = { background_url: "https://x/bg.png", name_x: 0.5, name_y: 0.45, name_size: 36, name_color: "#16283f" };
  const opts = { fetchBackground: async () => BG };
  it("is deterministic and differs from every template", async () => {
    const a = sha256Hex(await renderCertificate({ ...meta, custom }, id, APP, opts));
    expect(sha256Hex(await renderCertificate({ ...meta, custom }, id, APP, opts))).toBe(a);
    for (const template of TEMPLATES) expect(sha256Hex(await renderCertificate({ ...meta, template }, id, APP))).not.toBe(a);
  });
  it("changes when the name position, size or colour changes", async () => {
    const a = sha256Hex(await renderCertificate({ ...meta, custom }, id, APP, opts));
    for (const p of [{ name_x: 0.3 }, { name_y: 0.6 }, { name_size: 48 }, { name_color: "#ffffff" }]) {
      expect(sha256Hex(await renderCertificate({ ...meta, custom: { ...custom, ...p } }, id, APP, opts))).not.toBe(a);
    }
  });
  it("refuses to render without the background (the hash is anchored, never a blank page)", async () => {
    await expect(renderCertificate({ ...meta, custom }, id, APP, { fetchBackground: async () => null })).rejects.toThrow("background unavailable");
  });
  it("rejects a colour that is not #rrggbb", async () => {
    await expect(renderCertificate({ ...meta, custom: { ...custom, name_color: "red" } }, id, APP, opts)).rejects.toThrow("bad colour");
  });
  it("still produces one A4 landscape page", async () => {
    const raw = Buffer.from(await renderCertificate({ ...meta, custom }, id, APP, opts)).toString("latin1");
    expect(raw.match(/\/Type \/Page(?!s)/g)).toHaveLength(1);
    expect(raw).toContain("/MediaBox [0 0 842 595]");
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail.**
  - Run: `pnpm -C apps/api test -- render`
  - Expected: the 5 new tests FAIL (the custom background is ignored, so the hash equals classic and no "background unavailable" error is thrown). The old tests PASS.

- [ ] **Step 3: Implement it in `render.ts`.**

  Types, next to `RenderMeta` / `RenderOptions`:

```ts
/** แบบเกียรติบัตรของสถาบัน (D-073): a blank design + where the recipient name goes. Replaces the template layout. */
export type CustomLayout = { background_url: string; name_x: number; name_y: number; name_size: number; name_color: string };
```

  - Add `custom?: CustomLayout;` to `RenderMeta`.
  - Add `fetchBackground?: (url: string) => Promise<Uint8Array | null>;` to `RenderOptions`.
  - Next to the colour constants:

```ts
const WHITE: Rgb = [255, 255, 255];
function hexRgb(h: string): Rgb {
  if (!/^#[0-9a-f]{6}$/i.test(h)) throw new Error("bad colour");
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}
```

  Right after the `const logo = ...` line:

```ts
  const bg = meta.custom ? await (opts.fetchBackground ?? fetchPublicLogo)(meta.custom.background_url) : null;
  // Never fall back to a blank page: the file's hash goes on chain, so a missing background must fail (status failed, retry later).
  if (meta.custom && !bg) throw new Error("background unavailable");
```

  Change the first line of the layout chain from `if (template === "classic") {` to:

```ts
  if (meta.custom && bg) {
    const c = meta.custom;
    doc.image(Buffer.from(bg), 0, 0, { width: W, height: H });
    const cx = W * c.name_x;
    // Centred on the chosen point; shrinks (fit) instead of running past the nearer page edge.
    center(meta.recipient_name, H * (1 - c.name_y), c.name_size, "thb", hexRgb(c.name_color), cx, Math.max(120, 2 * Math.min(cx, W - cx) - 40));
  } else if (template === "classic") {
```

  Replace the QR and footer block (`doc.image(qr, ...)` through the `รหัสเกียรติบัตร` line) with:

```ts
  // On an institution's own design: only a white tile behind the QR code so it scans on any background, no footer text.
  if (meta.custom) doc.rect(W - 154, H - 154, 118, 118).fill(WHITE);
  doc.image(qr, W - 40 - 110, H - 40 - 110, { width: 110, height: 110 });
  if (!meta.custom) {
    const fx = template === "modern" ? 276 : 48;
    text("ตรวจสอบเกียรติบัตรนี้ได้ที่", fx, 92, 11, "th", MUTED);
    const footW = W - fx - 170; // stays clear of the QR code
    left(url, fx, 74, 10, "th", MUTED, footW);
    left(`รหัสเกียรติบัตร ${certId}`, fx, 56, 10, "th", MUTED, footW);
  }
```

  Do not change anything else. The template branches, the preview watermark and the metadata stay as they are.

- [ ] **Step 4: Run the tests and confirm they pass.**
  - Run: `pnpm -C apps/api test -- render`
  - Expected: all PASS, old and new. If an old determinism or template test fails, the change touched the template path: revert that part.

- [ ] **Step 5: Commit.**

```bash
git add apps/api/src/lib/render.ts apps/api/src/lib/render.test.ts
git commit -m "feat(api): render a certificate on an institution's own background"
```

---

### Task 2: Upload a background through `upload-image`

**Files:**
- Modify: `apps/api/src/lib/images.ts`
- Test: `apps/api/src/lib/images.test.ts`

**Interfaces:**
- Produces:
  - `imageMetaSchema` accepts `{ kind: "cert_background", institution_id: uuid }`
  - `export const MAX_BACKGROUND = 1024 * 1024`
  - `export function backgroundOwned(url: string, instId: string): boolean`

- [ ] **Step 1: Write the failing tests.** Append to `images.test.ts` (the `user`, `INST`, `authz`, `PNG`, `PUB` and `db()` helpers already exist at the top of the file):

```ts
describe("cert_background (D-073)", () => {
  const meta = { kind: "cert_background" as const, institution_id: INST };
  const file = { bytes: PNG, fileName: "bg.png", declaredType: "image/png" };
  it("issuers may upload; stored under backgrounds/, never replaces or removes anything", async () => {
    const { d, calls } = db("http://x/old.png");
    const r = await uploadImage(user, meta, file, { db: d, authz: { canIssue: async () => true, isInstAdmin: async () => false }, uuid: () => "u" });
    expect(r.url).toBe(`${PUB}institutions/${INST}/backgrounds/u.png`);
    expect(calls).toEqual([["put", `institutions/${INST}/backgrounds/u.png`], ["audit", "image.cert_background"]]);
  });
  it("403 for someone who can neither issue nor administer the institution", async () => {
    await expect(uploadImage(user, meta, file, { db: db().d, authz: authz(false) })).rejects.toMatchObject({ code: "forbidden" });
  });
  it("413 background_too_large above 1 MB", async () => {
    const big = new Uint8Array(1024 * 1024 + 1); big.set(PNG);
    await expect(uploadImage(user, meta, { ...file, bytes: big }, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "background_too_large" });
  });
  it("cannot be removed (issued certificates re-render from it)", async () => {
    await expect(removeImage(user, meta, { db: db().d, authz: authz(true) })).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("backgroundOwned", () => {
  const base = "http://127.0.0.1:54321";
  const ok = `${base}/storage/v1/object/public/public-images/institutions/${INST}/backgrounds/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`;
  it("accepts only this institution's backgrounds folder", () => {
    vi.stubEnv("SUPABASE_URL", base);
    expect(backgroundOwned(ok, INST)).toBe(true);
    expect(backgroundOwned(ok, "00000000-0000-4000-8000-000000000002")).toBe(false);
    expect(backgroundOwned(ok.replace("/backgrounds/", "/"), INST)).toBe(false);
    expect(backgroundOwned(ok.replace("aaaaaaaa-aaaa", "../../x"), INST)).toBe(false);
    expect(backgroundOwned(ok.replace(base, "https://evil.test"), INST)).toBe(false);
    vi.unstubAllEnvs();
  });
});
```

  Update the imports: `import { describe, expect, it, vi } from "vitest";` and add `backgroundOwned` to the `./images` import.

- [ ] **Step 2: Run the tests and confirm they fail.**
  - Run: `pnpm -C apps/api test -- images`
  - Expected: FAIL, because `cert_background` is not in `imageMetaSchema` and `backgroundOwned` is not exported.

- [ ] **Step 3: Implement it in `images.ts`.**

```ts
export const MAX_BACKGROUND = 1024 * 1024;
export const imageMetaSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("avatar") }).strict(),
  z.object({ kind: z.literal("institution_logo"), institution_id: z.uuid() }).strict(),
  // D-073: blank certificate design for แบบเกียรติบัตรของสถาบัน. Never replaced or removed.
  z.object({ kind: z.literal("cert_background"), institution_id: z.uuid() }).strict(),
]);

/** Only a background this institution uploaded (cert_background): no other institution's file, no path tricks. */
export function backgroundOwned(url: string, instId: string): boolean {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return false;
  const prefix = `${base}/storage/v1/object/public/${IMAGE_BUCKET}/institutions/${instId}/backgrounds/`;
  return url.startsWith(prefix) && /^[0-9a-f-]{36}\.(png|jpg)$/.test(url.slice(prefix.length));
}
```

  In `uploadImage`, replace the code from the first line through `const path = ...` with:

```ts
  const bg = meta.kind === "cert_background";
  if (meta.kind === "institution_logo" && !(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  if (bg && !(await d.authz.canIssue(meta.institution_id)) && !(await d.authz.isInstAdmin(meta.institution_id))) throw new ApiError(403, "forbidden");
  if (file.bytes.length > (bg ? MAX_BACKGROUND : MAX_IMAGE)) throw new ApiError(413, bg ? "background_too_large" : "image_too_large");
  const scan = scanFile(file.bytes, file.fileName, file.declaredType);
  if (!scan.ok || scan.ext === "pdf") throw new ApiError(422, "image_invalid");
  const owner = meta.kind === "avatar" ? `avatars/${c.id}` : meta.kind === "institution_logo" ? `institutions/${meta.institution_id}` : `institutions/${meta.institution_id}/backgrounds`;
  const path = `${owner}/${(d.uuid ?? randomUUID)()}.${scan.ext}`;
  if (bg) {
    // Kept forever: certificates issued from it re-render from this exact file on retry (same hash).
    const url = await d.db.put(path, file.bytes, scan.mime);
    await d.db.audit({ actor_id: c.id, action: "image.cert_background", target_type: "institution", target_id: meta.institution_id });
    return { url };
  }
```

  Leave the rest of `uploadImage` (previous / setUrl / remove / audit) unchanged.
  - First line of `removeImage`: `if (meta.kind === "cert_background") throw new ApiError(400, "invalid_input");`
  - In `supabaseImagesDb`: first line of `currentUrl` is `if (meta.kind === "cert_background") return null;` and first line of `setUrl` is `if (meta.kind === "cert_background") return;`. These keep the logo branch from ever running for a background.
  - The `upload-image` route needs no change: it already parses `kind` + `institution_id` with `imageMetaSchema`.

- [ ] **Step 4: Run the tests and confirm they pass.**
  - Run: `pnpm -C apps/api test -- images`
  - Expected: all PASS, including the existing avatar and logo tests.

- [ ] **Step 5: Commit.**

```bash
git add apps/api/src/lib/images.ts apps/api/src/lib/images.test.ts
git commit -m "feat(api): upload-image accepts a certificate background for issuers"
```

---

### Task 3: Issue and preview accept `custom`

**Files:**
- Modify: `apps/api/src/lib/issue.ts`, `apps/api/src/lib/preview.ts`
- Test: `apps/api/src/lib/issue.test.ts`, `apps/api/src/lib/preview.test.ts`

**Interfaces:**
- Consumes:
  - `CustomLayout` (Task 1)
  - `backgroundOwned` (Task 2)
- Produces:
  - `export const customSchema` (zod)
  - `issueSchema.custom?`
  - `previewSchema.custom?`
  - `templateFields()` returns `{ custom }` alone when `custom` is set

- [ ] **Step 1: Write the failing tests.**

  `issue.test.ts`. Add `import { backgroundOwned } from "./images";` only if needed. The tests use `inst.id = "i1"`, so the owned URL uses `i1`:

```ts
describe("custom background (D-073)", () => {
  const BASE = "http://127.0.0.1:54321";
  const custom = { background_url: `${BASE}/storage/v1/object/public/public-images/institutions/i1/backgrounds/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`, name_x: 0.5, name_y: 0.45, name_size: 36, name_color: "#16283f" };
  beforeEach(() => { vi.stubEnv("SUPABASE_URL", BASE); });
  afterEach(() => { vi.unstubAllEnvs(); });
  it("stores only the custom layout in metadata (no template, signer or logo) and renders with it", async () => {
    let inserted: Record<string, unknown> = {};
    const { d } = deps({ insertCert: async (r) => { inserted = r; return "ok"; }, institution: async () => ({ ...inst, logo_url: "https://x/logo.png" }) });
    await createCertificate(caller, allow, { ...input, custom, template: "award", signer_name: "ผอ." }, d);
    expect(inserted.metadata).toMatchObject({ custom });
    expect(inserted.metadata).not.toHaveProperty("template");
    expect(inserted.metadata).not.toHaveProperty("logo_url");
    expect(d.render).toHaveBeenCalledWith(expect.objectContaining({ custom }), ID);
  });
  it("400 for a background outside this institution's folder", async () => {
    const { d } = deps({});
    const other = { ...custom, background_url: custom.background_url.replace("/i1/", "/i2/") };
    await expect(createCertificate(caller, allow, { ...input, custom: other }, d)).rejects.toMatchObject({ status: 400, code: "invalid_input" });
    expect(d.send).not.toHaveBeenCalled();
  });
  it("schema bounds", () => {
    const ok = (c: unknown) => issueSchema.safeParse({ ...input, custom: c }).success;
    expect(ok(custom)).toBe(true);
    expect(ok({ ...custom, name_size: 100 })).toBe(false);
    expect(ok({ ...custom, name_x: 1 })).toBe(false);
    expect(ok({ ...custom, name_color: "red" })).toBe(false);
    expect(ok({ ...custom, extra: 1 })).toBe(false);
  });
});
```

  Update the vitest import to include `afterEach, beforeEach`.

  `preview.test.ts`. Its `inst.id` is a uuid:

```ts
describe("custom background (D-073)", () => {
  const BASE = "http://127.0.0.1:54321";
  const custom = { background_url: `${BASE}/storage/v1/object/public/public-images/institutions/${inst.id}/backgrounds/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`, name_x: 0.5, name_y: 0.5, name_size: 40, name_color: "#000000" };
  it("passes the layout to the renderer", async () => {
    vi.stubEnv("SUPABASE_URL", BASE);
    const render = vi.fn(async () => new Uint8Array([1]));
    await previewCertificate(authz(true), { institution_id: inst.id, template: "classic", custom }, { store: { institution: async () => inst }, render });
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ custom }), "00000000-0000-4000-8000-000000000000", undefined, { preview: true });
    vi.unstubAllEnvs();
  });
  it("400 for someone else's background", async () => {
    vi.stubEnv("SUPABASE_URL", BASE);
    const other = { ...custom, background_url: "https://evil.test/x.png" };
    await expect(previewCertificate(authz(true), { institution_id: inst.id, template: "classic", custom: other }, { store: { institution: async () => inst }, render: vi.fn() })).rejects.toMatchObject({ code: "invalid_input" });
    vi.unstubAllEnvs();
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail.**
  - Run: `pnpm -C apps/api test -- issue preview`
  - Expected: FAIL, because `strict()` rejects the unknown key `custom`.

- [ ] **Step 3: Implement it.**

  `issue.ts`. Add `import { backgroundOwned } from "./images";` and:

```ts
// D-073 แบบเกียรติบัตรของสถาบัน. Positions are fractions of the page so the stored layout does not depend on image size.
export const customSchema = z.object({
  background_url: z.url().max(500),
  name_x: z.number().min(0.05).max(0.95),
  name_y: z.number().min(0.05).max(0.95),
  name_size: z.number().int().min(16).max(72),
  name_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
}).strict();
```

  - Add `custom: customSchema.optional(),` to `issueSchema` after `signer_title`.
  - `templateFields`: widen the `Pick` to `"template" | "signer_name" | "signer_title" | "custom"` and make this the first line of the body:

```ts
  // The institution's design already carries everything except the name: template, signer and logo are not drawn.
  if (input.custom) return { custom: input.custom };
```

  In `createCertificate`, right after `if (!ready(inst)) throw ...`:

```ts
  if (input.custom && !upload && !backgroundOwned(input.custom.background_url, inst.id)) throw new ApiError(400, "invalid_input");
```

  `preview.ts`:
  - Import `customSchema` from `./issue` and `backgroundOwned` from `./images`.
  - Add `custom: customSchema.optional(),` to `previewSchema`.
  - After the `if (!inst) throw ...` line, add `if (input.custom && !backgroundOwned(input.custom.background_url, inst.id)) throw new ApiError(400, "invalid_input");`
  - Pass `custom: input.custom` into the `templateFields({...})` call.

  Routes need no change. `finishIssue` and `retryCertificate` need no change: they re-render from `row.metadata`, which now carries `custom`.

- [ ] **Step 4: Run the tests and confirm they pass.**
  - Run: `pnpm -C apps/api test`
  - Then: `pnpm -C apps/api typecheck`. If there is no such script, run `pnpm -C apps/api exec tsc --noEmit`.
  - Expected: all PASS and no type errors.

- [ ] **Step 5: Commit.**

```bash
git add apps/api/src/lib/issue.ts apps/api/src/lib/preview.ts apps/api/src/lib/issue.test.ts apps/api/src/lib/preview.test.ts
git commit -m "feat(api): issue and preview certificates on an institution background"
```

---

### Task 4: Web services and batch input carry `custom`

**Files:**
- Modify: `apps/web/src/services/certificates.ts`, `apps/web/src/services/images.ts`, `apps/web/src/features/institution/batchCsv.ts`
- Test: `apps/web/src/features/institution/batchCsv.test.ts`

**Interfaces:**
- Produces:
  - `export type CustomLayout` (web, same fields as the API)
  - `IssueInput.custom?: CustomLayout`
  - `PreviewInput.custom?: CustomLayout`
  - `ImageKind` adds `{ kind: 'cert_background'; institution_id: string }`
  - `export const MAX_BACKGROUND_BYTES = 1024 * 1024`
  - `toIssueInput(r, institutionId, t, custom?: CustomLayout | null)`

- [ ] **Step 1: Write the failing test.** In the existing `describe('toIssueInput', ...)` block of `batchCsv.test.ts`, add the test below. Reuse whatever row and template fixtures that block already has. The names `row` and `tpl` here stand in for them:

```ts
  it('adds the institution background when given, and nothing otherwise (D-073)', () => {
    const custom = { background_url: 'https://x/bg.png', name_x: 0.5, name_y: 0.45, name_size: 36, name_color: '#16283f' }
    expect(toIssueInput(row, 'inst', tpl, custom).custom).toEqual(custom)
    expect(toIssueInput(row, 'inst', tpl)).not.toHaveProperty('custom')
    expect(toIssueInput(row, 'inst', tpl, null)).not.toHaveProperty('custom')
  })
```

- [ ] **Step 2: Run the test and confirm it fails.**
  - Run: `pnpm -C apps/web test -- batchCsv`
  - Expected: FAIL. Either a type error or `custom` is undefined.

- [ ] **Step 3: Implement it.**

  `certificates.ts`:

```ts
/** D-073 แบบเกียรติบัตรของสถาบัน: page fractions (0.05–0.95), size 16–72 pt, colour #rrggbb. */
export type CustomLayout = { background_url: string; name_x: number; name_y: number; name_size: number; name_color: string }
```

  Add `custom?: CustomLayout` to both `IssueInput` and `PreviewInput`.

  `images.ts`:
  - Change `ImageKind` to `{ kind: 'avatar' } | { kind: 'institution_logo'; institution_id: string } | { kind: 'cert_background'; institution_id: string }`.
  - Add `export const MAX_BACKGROUND_BYTES = 1024 * 1024`.
  - In `uploadImage`, change `if (target.kind === 'institution_logo')` to `if (target.kind !== 'avatar')`.

  `batchCsv.ts`:
  - Change the signature to `toIssueInput(r: BatchRow, institutionId: string, t: TemplateFields, custom?: CustomLayout | null): IssueInput`.
  - Add `...(custom ? { custom } : {}),` as the last property of the returned object.
  - Import `type CustomLayout` from `../../services/certificates`.

- [ ] **Step 4: Run the tests and confirm they pass.**
  - Run: `pnpm -C apps/web test -- batchCsv`
  - Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add apps/web/src/services/certificates.ts apps/web/src/services/images.ts apps/web/src/features/institution/batchCsv.ts apps/web/src/features/institution/batchCsv.test.ts
git commit -m "feat(web): certificate services carry an institution background layout"
```

---

### Task 5: `CustomTemplateField` (upload + place the name)

> **Before starting:** the user must have confirmed the proposed UI words in Global Constraints.

**Files:**
- Create: `apps/web/src/features/institution/CustomTemplateField.tsx`
- Create: `apps/web/src/features/institution/CustomTemplateField.test.tsx`
- Modify: `apps/web/src/lib/messages.ts`

**Interfaces:**
- Consumes:
  - `uploadImage`, `MAX_BACKGROUND_BYTES` (Task 4)
  - `CustomLayout` (Task 4)
- Produces:
  - `export function CustomTemplateField(props: { instId: string; value: CustomLayout | null; onChange: (v: CustomLayout | null) => void; sampleName: string })`
  - `export function placeAt(x: number, y: number, rect: { left: number; top: number; width: number; height: number }): { name_x: number; name_y: number }` (clamped to 0.05–0.95 and rounded to 3 decimals)
  - `export const DEFAULT_LAYOUT: Omit<CustomLayout, 'background_url'> = { name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }`

- [ ] **Step 1: Write the failing test.**

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CustomTemplateField, placeAt } from './CustomTemplateField'

const layout = { background_url: 'https://x/bg.png', name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }

describe('placeAt', () => {
  it('turns a click into page fractions, clamped to the safe area', () => {
    const rect = { left: 100, top: 50, width: 842, height: 595 }
    expect(placeAt(100 + 421, 50 + 297.5, rect)).toEqual({ name_x: 0.5, name_y: 0.5 })
    expect(placeAt(0, 0, rect)).toEqual({ name_x: 0.05, name_y: 0.05 })
    expect(placeAt(5000, 5000, rect)).toEqual({ name_x: 0.95, name_y: 0.95 })
  })
})

describe('CustomTemplateField', () => {
  it('arrow keys move the name by 1% (keyboard alternative to clicking)', () => {
    const onChange = vi.fn()
    render(<CustomTemplateField instId="i" value={layout} onChange={onChange} sampleName="สมหญิง ใจดี" />)
    fireEvent.keyDown(screen.getByRole('group', { name: 'ตำแหน่งชื่อผู้รับ' }), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith({ ...layout, name_x: 0.51 })
  })
  it('rejects a file over 1 MB before uploading', async () => {
    render(<CustomTemplateField instId="i" value={null} onChange={vi.fn()} sampleName="x" />)
    const big = new File([new Uint8Array(1024 * 1024 + 1)], 'bg.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('อัปโหลดแบบเกียรติบัตร'), { target: { files: [big] } })
    expect(await screen.findByText(/ไม่เกิน 1 MB/)).toBeTruthy()
  })
})
```

- [ ] **Step 2: Run the test and confirm it fails.**
  - Run: `pnpm -C apps/web test -- CustomTemplateField`
  - Expected: FAIL, because the module is not found.

- [ ] **Step 3: Implement it.**
  1. Add to `messages.ts`, next to `image_too_large`. Copy the shape of the existing entries:

```ts
  background_too_large: { title: 'ไฟล์แบบเกียรติบัตรใหญ่เกินไป', detail: 'แบบเกียรติบัตรต้องมีขนาดไม่เกิน 1 MB', action: 'บันทึกเป็น JPEG หรือลดความละเอียดแล้วลองใหม่' },
  batch_background_missing: { title: 'ยังไม่มีแบบเกียรติบัตร', detail: 'เลือกใช้แบบเกียรติบัตรของสถาบันแล้วแต่ยังไม่ได้อัปโหลด', action: 'อัปโหลดแบบเกียรติบัตร หรือเลือกแม่แบบสำเร็จรูป' },
```

  2. Create `CustomTemplateField.tsx`:

```tsx
import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { TextField } from '../../components/ui/TextField'
import type { CustomLayout } from '../../services/certificates'
import { MAX_BACKGROUND_BYTES, uploadImage } from '../../services/images'

export const DEFAULT_LAYOUT: Omit<CustomLayout, 'background_url'> = { name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }
const clamp = (v: number) => Math.round(Math.min(0.95, Math.max(0.05, v)) * 1000) / 1000

/** A click inside the design → the name's centre/baseline as page fractions (the PDF is the same 842 × 595 shape). */
export function placeAt(x: number, y: number, rect: { left: number; top: number; width: number; height: number }) {
  return { name_x: clamp((x - rect.left) / rect.width), name_y: clamp((y - rect.top) / rect.height) }
}

/**
 * แบบเกียรติบัตรของสถาบัน (D-073): upload a blank design, click (or use arrow keys) to place ชื่อผู้รับ.
 * The on-screen name is an approximation; the real preview in the review step uses the server renderer.
 */
export function CustomTemplateField({ instId, value, onChange, sampleName }: {
  instId: string; value: CustomLayout | null; onChange: (v: CustomLayout | null) => void; sampleName: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [width, setWidth] = useState(842)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    if (!['image/png', 'image/jpeg'].includes(file.type)) return setError('image_invalid')
    if (file.size > MAX_BACKGROUND_BYTES) return setError('background_too_large')
    setBusy(true)
    const r = await uploadImage({ kind: 'cert_background', institution_id: instId }, file)
    setBusy(false)
    if (input.current) input.current.value = ''
    if (!r.ok) return setError(r.code)
    onChange({ ...DEFAULT_LAYOUT, ...value, background_url: r.data.url })
  }
  const set = (p: Partial<CustomLayout>) => { if (value) onChange({ ...value, ...p }) }
  const click = (e: MouseEvent<HTMLDivElement>) => set(placeAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()))
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!value) return
    const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key]
    if (!d) return
    e.preventDefault()
    set({ name_x: clamp(value.name_x + d[0]!), name_y: clamp(value.name_y + d[1]!) })
  }

  return (
    <div className="flex flex-col gap-4 rounded-md bg-paper p-4">
      <p className="leading-relaxed text-ink-soft">ไฟล์ PNG หรือ JPEG แนวนอน ขนาดไม่เกิน 1 MB ที่ยังไม่มีชื่อผู้รับ เว้นมุมขวาล่างไว้สำหรับคิวอาร์โค้ด</p>
      <label className="sr-only" htmlFor="cert-bg">อัปโหลดแบบเกียรติบัตร</label>
      <input id="cert-bg" ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
      <Button type="button" variant="secondary" loading={busy} onClick={() => input.current?.click()} className="w-fit">อัปโหลดแบบเกียรติบัตร</Button>
      <FormError code={error} />
      {value && (
        <>
          <div role="group" aria-label="ตำแหน่งชื่อผู้รับ" tabIndex={0} onClick={click} onKeyDown={key}
            ref={(el) => { if (el && el.clientWidth && el.clientWidth !== width) setWidth(el.clientWidth) }}
            className="relative aspect-[842/595] w-full cursor-crosshair overflow-hidden rounded-md border border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
            <img src={value.background_url} alt="" className="absolute inset-0 h-full w-full object-fill" />
            <span aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap font-bold leading-none"
              style={{ left: `${value.name_x * 100}%`, top: `${value.name_y * 100}%`, fontSize: (value.name_size * width) / 842, color: value.name_color }}>
              {sampleName || 'ชื่อ-นามสกุลผู้รับ'}
            </span>
          </div>
          <p className="leading-relaxed text-ink-soft">คลิกบนภาพตรงที่ต้องการวางชื่อ หรือกดปุ่มลูกศรเพื่อเลื่อน</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="ขนาดตัวอักษร" type="number" min={16} max={72} value={String(value.name_size)}
              onChange={(e) => set({ name_size: Math.min(72, Math.max(16, Math.round(Number(e.target.value) || 36))) })} />
            <label className="flex flex-col gap-1">
              <span className="font-medium">สีตัวอักษร</span>
              <input type="color" value={value.name_color} onChange={(e) => set({ name_color: e.target.value })}
                className="h-12 w-24 rounded-md border border-ink bg-paper" />
            </label>
          </div>
        </>
      )}
    </div>
  )
}
```

  Note: the inline `style` colour comes from the user's own pick for the print preview, not from UI theming, so the "tokens only" rule does not apply to it. All classes use tokens.

- [ ] **Step 4: Run the tests and confirm they pass.**
  - Run: `pnpm -C apps/web test -- CustomTemplateField`
  - Expected: PASS. If `FormError` renders the `detail` text rather than the title, adjust the `findByText` regex to match `ไม่เกิน 1 MB`, which is in `detail`.

- [ ] **Step 5: Commit.**

```bash
git add apps/web/src/features/institution/CustomTemplateField.tsx apps/web/src/features/institution/CustomTemplateField.test.tsx apps/web/src/lib/messages.ts
git commit -m "feat(web): upload a certificate design and place the recipient name"
```

---

### Task 6: Wire it into งานออกเกียรติบัตรหลายใบ

**Files:**
- Modify: `apps/web/src/features/institution/BatchIssuePage.tsx`, `apps/web/src/lib/labels.ts`
- Test: `apps/web/src/features/institution/BatchIssuePage.test.tsx`

**Interfaces:**
- Consumes:
  - `CustomTemplateField`, `DEFAULT_LAYOUT` (Task 5)
  - `toIssueInput(..., custom)` (Task 4)
  - `PreviewInput.custom` (Task 4)

- [ ] **Step 1: Write the failing test.** Add it to `BatchIssuePage.test.tsx`, following that file's existing render and mocking setup:
  - Render the wizard.
  - Choose the radio `แบบเกียรติบัตรของสถาบัน`.
  - Fill in a valid activity name.
  - Press next.
  - Expect the `batch_background_missing` title `ยังไม่มีแบบเกียรติบัตร` to be shown, and expect the wizard to still be on step ①.

```tsx
  it('custom design mode needs an uploaded background before step ② (D-073)', async () => {
    // reuse this file's existing renderPage()/mocks helper
    renderPage()
    await userEvent.click(await screen.findByRole('radio', { name: 'แบบเกียรติบัตรของสถาบัน' }))
    await userEvent.type(screen.getByLabelText('ชื่อกิจกรรม'), 'ค่ายวิทยาศาสตร์')
    await userEvent.click(screen.getByRole('button', { name: /ถัดไป/ }))
    expect(await screen.findByText('ยังไม่มีแบบเกียรติบัตร')).toBeTruthy()
  })
```

  If the file's helpers have different names, keep the assertions and adapt only the setup calls.

- [ ] **Step 2: Run the test and confirm it fails.**
  - Run: `pnpm -C apps/web test -- BatchIssuePage`
  - Expected: FAIL, because there is no radio with that name.

- [ ] **Step 3: Implement it in `BatchIssuePage.tsx`.**
  1. `type Data`: add `useCustom: boolean; custom: CustomLayout | null`. `initial`: add `useCustom: false, custom: null`.
  2. Step ① `validate`: `(d) => (Object.keys(activityErrors(d.activity)).length ? 'batch_activity_invalid' : d.useCustom && !d.custom ? 'batch_background_missing' : true)`.
  3. `ActivityStep`: replace the `<TemplatePicker .../>` element with:

```tsx
      <div role="radiogroup" aria-label="แบบเกียรติบัตร" className="flex flex-wrap gap-3">
        {([[false, 'แม่แบบสำเร็จรูป'], [true, 'แบบเกียรติบัตรของสถาบัน']] as const).map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={data.useCustom === v} onClick={() => setData({ useCustom: v })}
            className="min-h-11 rounded-md border border-rule bg-surface px-4 font-medium hover:border-ink aria-checked:border-ink aria-checked:shadow-[0_0_0_2px_var(--color-brand)]">
            {label}
          </button>
        ))}
      </div>
      {data.useCustom
        ? <CustomTemplateField instId={instId} value={data.custom} onChange={(custom) => setData({ custom })} sampleName={data.picked[0]?.name ?? ''} />
        : <TemplatePicker instId={instId} value={data.tpl} onChange={(tpl) => setData({ tpl })} recipient={data.picked[0]?.name ?? ''} activity={data.activity.activity_name} />}
```

  4. `Review`:
     - Add `const custom = data.useCustom ? data.custom : null`.
     - Add `...(custom ? { custom } : {})` to the `previewCertificate({...})` call.
     - Add `custom?.background_url, custom?.name_x, custom?.name_y, custom?.name_size, custom?.name_color` to the effect deps.
     - Change the summary rows. Template row: `['แม่แบบเกียรติบัตร', custom ? 'แบบเกียรติบัตรของสถาบัน' : TEMPLATE_TITLE[data.tpl.template]]`. Drop the `ผู้ลงนาม` row when `custom` is set, because the design carries its own signature: build `items` with `.filter` or a conditional spread.
  5. `BatchRun`:
     - Add the prop `custom: CustomLayout | null`.
     - Change the call to `toIssueInput(r, instId, tpl, custom)`.
     - In the step's `render`, pass `custom={data.useCustom ? data.custom : null}`.
  6. Imports: `CustomTemplateField` from `./CustomTemplateField` and `type CustomLayout` from `../../services/certificates`.
  7. `labels.ts`: add `'image.cert_background': 'อัปโหลดแบบเกียรติบัตร',` next to `'image.logo'`.

- [ ] **Step 4: Run the checks and confirm they pass.**
  - Run: `pnpm -C apps/web test`
  - Then: `pnpm -C apps/web lint`
  - Then: `pnpm -C apps/web typecheck`. If there is no such script, run `pnpm -C apps/web exec tsc -b --noEmit`.
  - Expected: all PASS, 0 lint errors, no type errors. The existing BatchIssuePage tests must pass unchanged, which proves the default (template) path is untouched.

- [ ] **Step 5: Commit.**

```bash
git add apps/web/src/features/institution/BatchIssuePage.tsx apps/web/src/features/institution/BatchIssuePage.test.tsx apps/web/src/lib/labels.ts
git commit -m "feat(web): batch issue on the institution's own certificate design"
```

---

### Task 7: Docs, then a manual end-to-end check

**Files:**
- Modify: `DECISIONS.md`, `GLOSSARY.md`, `docs/api.md`, `PROGRESS.md`

- [ ] **Step 1: `DECISIONS.md`.** Add a row **D-073** with date 2026-12-15 and title "แบบเกียรติบัตรของสถาบัน (อัปโหลดแบบเปล่า + วางชื่อ) — ขยาย D-050/D-059". Its content:
  - **Choice:**
    - Only in งานออกเกียรติบัตรหลายใบ.
    - PNG/JPEG ≤ 1 MB in `public-images/institutions/<id>/backgrounds/`, never deleted.
    - Name position is a page fraction; size 16–72; colour #rrggbb.
    - The QR code is fixed bottom-right on a white tile.
    - Stored in `certificates.metadata.custom`, no migration.
    - A failed background fetch fails the issue and never draws a blank page.
  - **Rejected alternatives:**
    - Accepting PDF as a background: pdfkit cannot import PDF pages, and that would need `pdf-lib`.
    - Drag-and-drop layout for several fields: a big job.
    - A dedicated template table: needs a migration.
  - **Known limits:**
    - Background files are never cleaned up.
    - Each file is about the size of its background, so storage fills faster.
  - **Refs:** `docs/api.md`, `GLOSSARY.md`.
- [ ] **Step 2: `GLOSSARY.md`.** Add rows dated 2026-12-15 for the 5 confirmed words in Global Constraints, with code names `custom`, `cert_background`, `name_x/name_y`, `name_size`, `name_color`.
- [ ] **Step 3: `docs/api.md`.**
  - `issue-certificate` and `preview-certificate`: document the optional `custom` object and the 400 `invalid_input` for a foreign background.
  - `upload-image`: document `kind: "cert_background"` (issuer or institution admin, ≤ 1 MB, `background_too_large`, cannot be removed).
  - The access table row for `upload-image`: add issuers.
- [ ] **Step 4: `PROGRESS.md`.** Add a history line for 2026-12-15 (D-073).
- [ ] **Step 5: Run the full suite.**
  - Run: `pnpm test`
  - Expected: all green.
- [ ] **Step 6: Manual check on local only.**
  1. Start local Supabase (Docker), `.env.local` and the local chain (`scripts/local-chain.sh`). **Not production.**
  2. Start the API and the web app (CLAUDE.md "รันในเครื่อง").
  3. As an issuer, open งานออกเกียรติบัตรหลายใบ, choose แบบเกียรติบัตรของสถาบัน, upload a JPEG design and click to place the name.
  4. Pick 3 recipients, check the review preview, then run.
  5. Expect 3 certificates. Each PDF shows the design, the name at the chosen point and the QR code. Verifying each one on `/verify/<id>` passes.
  6. Set one row to `failed` in the DB, press retry, and expect the same `doc_hash`.
- [ ] **Step 7: Commit.**

```bash
git add DECISIONS.md GLOSSARY.md docs/api.md PROGRESS.md
git commit -m "docs: D-073 institution-designed certificate background"
```

---

## Risks and what this plan deliberately leaves out

- **Storage:** every PDF embeds its background (up to 1 MB). 50 certificates is up to about 50 MB in Supabase Storage (free tier 1 GB total) plus the same amount on Pinata. This is the reason for the 1 MB cap. If it bites, compress or downscale on upload; that needs `sharp`, which D-027 deferred.
- **Orphan backgrounds** (uploaded, then not used) are never cleaned up. A later cron could delete those that no `certificates.metadata` references.
- **Not in scope (add when asked):**
  - Single-certificate issue (`IssuePage`).
  - Saving a design as the institution default (`TemplatesPage`).
  - Choosing the QR position.
  - Printing more fields (activity, date) onto the design.
  - Accepting PDF as a background.
- **Determinism caveat:** a retry that has to re-render (because the stored file is missing) fetches the background again. If that file were deleted by hand, the retry fails safely on the hash check in `finishIssue`. Nothing wrong ever goes on chain.

---

## ปรับปรุง 2026-12-16 (ทับข้อความด้านบนเมื่อขัดกัน)

Spec: `docs/superpowers/specs/2026-12-16-custom-certificate-background-design.md`

- **Task 1 แทนด้วยต้นแบบ:** `render.ts` ไม่แตะเลย ใช้ `apps/api/src/lib/customCert.ts` (`renderCustomCertificate`, `customSchema`, `backgroundOwned`) ที่ทำและทดสอบแยกไว้แล้ว เพิ่ม `renderAny(meta, id, appUrl?, opts?)`: มี `meta.custom` → `renderCustomCertificate`, ไม่มี → `renderCertificate` (ส่งผ่านเหมือนเดิมทุกอาร์กิวเมนต์)
- **Task 2:** `MAX_BACKGROUND` ย้ายไปอยู่ `images.ts` (กัน upload-image โหลด pdfkit); `backgroundOwned` อยู่ใน `customCert.ts`
- **Task 3:** `customSchema` import จาก `customCert.ts`; routes `issue-certificate`, `retry-chain-tx`, `review-file`, `preview-certificate` เปลี่ยน `render: renderCertificate` → `render: renderAny` (บรรทัดเดียว) เพื่อให้ retry วาดซ้ำได้ไฟล์เดิม
- **Task 4–5:** web `CustomLayout` ย้ายไป `services/certificates.ts` (`customLayout.ts` re-export); `CustomTemplateField` ใช้ prop `upload` เดิม หน้าออกหลายใบส่ง `uploadImage({ kind: 'cert_background', institution_id })`
- **การส่งถึงผู้รับ:** ใช้ทางเดิม ไม่มีงานเพิ่ม
