# W2 (19–25 ต.ค.) — แกน chain: ออก / เพิกถอน / ตรวจสอบใบรับรอง Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ปิด W2 ของ spec `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md`: route `approve-institution`, `issue-certificate`, `retry-chain-tx`, `revoke-certificate`, `verify-certificate`, `cron/reconcile-txs` บน `apps/api` และ `scripts/demo-e2e.ts` ที่วิ่ง ออกใบ → ✅ → เพิกถอน → ❌ บน Sepolia ได้ในรอบเดียว (checkpoint 25 ต.ค.)

**Architecture:** route ใน `apps/api/api/*.ts` เป็นชั้นบาง (zod `.strict()` + `requireUser` + เรียก lib) ส่วน logic อยู่ใน `apps/api/src/lib/*.ts` ที่รับ dependency เป็นพารามิเตอร์ (`Store`, `Registry`, `sendTx`, `pinFile`, `renderCertificate`) เพื่อ unit test ด้วย fake ได้โดยไม่ต่อเน็ต; การเข้าถึง DB ทั้งหมดผ่าน `Store` (`src/lib/store.ts`, service role) ยกเว้นการตรวจสิทธิ์สถาบันที่เรียก `can_issue()` / `is_inst_admin()` ด้วย JWT ของผู้เรียกเอง (`authzFor`) เพื่อให้กฎสิทธิ์มีที่เดียวคือ SQL; **บนเชนเป็นความจริง** — reconcile / retry / verify ถามเชนก่อนเสมอ

**Tech Stack:** Node 24 (Vercel Functions, web-standard `Request`/`Response`) + TypeScript ~6.0 strict, Vitest 5, `@supabase/supabase-js` 2, `ethers` 6, `zod` 4, `pdf-lib` 1.17.1 + `@pdf-lib/fontkit` 1.1.1, `qrcode` 1.5.4, ฟอนต์ Sarabun (OFL)

## Global Constraints

- บนเชนเก็บเฉพาะค่าที่ไม่ระบุตัวตน (D-019): `certUid = keccak256(utf8(certificates.id))`, `docHash = 0x + sha256(pdf)`, `ipfsCid`, issuer address, `studentIdHash = keccak256(utf8(student_id))` — ผู้รับที่ยังไม่มีบัญชีใช้ `keccak256(utf8("unclaimed:" + certificates.id))` (**ห้าม hash อีเมล** — เดาย้อนได้ด้วย dictionary, D-020)
- ห้ามเปิด uuid ผู้ใช้ (`student_id`, `issued_by`, `owner_id`) และอีเมลในผลของ `verify-certificate` (D-019)
- ทุก route ผ่าน `withHandler`; error ตอบ `{ error: code }` ผ่าน `ApiError` เท่านั้น; ทุก code ใหม่ต้องเพิ่มใน `apps/web/src/lib/messages.ts` (ภาษาไทยตาม `GLOSSARY.md`: "ใบรับรอง", "เพิกถอน", "ตรวจสอบ", "สถาบัน")
- input ทุก route ใช้ zod `.strict()` — ห้ามรับ `status`, `role`, `issued_by`, `student_id`, `wallet_address` จาก client
- route ที่เขียนเชน (issue / retry / revoke / approve) ต้อง `requireUser(req, { reauth: true })` = ยืนยันรหัสทางอีเมลภายใน 5 นาที (D-021)
- สิทธิ์ออกใบ = `can_issue(institution_id)` (ต้อง approved, D-014); เพิกถอน = `is_inst_admin` หรือ (`can_issue` และ `issued_by = ผู้เรียก`); อนุมัติสถาบัน = role `platform_admin`/`super_admin`
- ทุก tx ผ่าน `sendTx()` ของ W1 (`src/lib/chain.ts`) เท่านั้น; `chain_pending` (503) = ไม่ใช่ความล้มเหลว ห้ามเปลี่ยนสถานะเป็น `failed`
- ข้อความ error ที่เขียนลง DB/log ต้องผ่าน `scrub()`
- ไม่สร้างตาราง/ฟังก์ชัน DB ใหม่ในแผนนี้ (ถ้าจำเป็นต้องมี grant เอง, D-015)
- TypeScript strict, ห้าม `any`; ทุก lib ใหม่มี unit test ที่ไม่เรียกเน็ต
- Commit: Conventional Commits ภาษาอังกฤษ + `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; ห้าม commit `.env*` (ยกเว้น `.env.example`) และ `.superpowers/`
- PR ต้องผ่าน `pnpm typecheck && pnpm test && pnpm test:scripts && pnpm audit:gate && pnpm db:test`

## เปลี่ยนจาก spec (แจ้งผู้ใช้แล้วในแชต)

| spec | แผนนี้ | เหตุผล |
|---|---|---|
| B1 `create-wallet` (2 ชม.) | เลื่อนออกจาก MVP | wallet ของผู้ใช้ไม่ถูกใช้ที่ไหนเลยใน MVP (custodial, `studentIdHash` ใช้ uuid) — สร้างไว้ = กุญแจที่ต้องดูแลโดยไม่มีประโยชน์ |
| — | เพิ่ม `approve-institution` (backend) ย้ายจาก W4 | demo-e2e ต้องมีสถาบันที่ `approveIssuer` บนเชนแล้ว; W4 ทำแค่ UI |
| — | เพิ่ม `cron/reconcile-txs` | W1 ทำ `sendTx` ให้ค้าง pending เมื่อไม่แน่ใจผล ต้องมีตัวปิดงาน (ledger W1 Task 6) |
| B6 `demo-e2e.sh` | `apps/api/scripts/demo-e2e.ts` เรียก handler ใน process | ไม่ต้องรัน `vercel dev`, ใช้ได้บน Windows |

## งานค้างจาก W1 ที่ปิดในแผนนี้
reauth ≤ 5 นาที + DECISIONS (Task 1) · typed contract wrapper (Task 1) · Turnstile remoteip "unknown" (Task 1) · reconcile pending / null-nonce rows (Task 7) · กันส่งซ้ำระหว่าง pending (Task 4–5) · Vercel `maxDuration` (Task 2) · `requireRole` ห้ามใช้ตัดสินสิทธิ์สถาบัน (ใช้ `authzFor`, Task 1)

ยังไม่ทำ (บันทึกไว้): ตรวจ nonce gap ที่ค้างอัตโนมัติ (ponytail comment ใน reconcile), notify ผู้รับ (W3), `issue-batch` (หลัง MVP), typed Supabase client ใน api

---

## File Structure

```
DECISIONS.md                                   ← D-020 (studentIdHash ผู้ยังไม่มีบัญชี), D-021 (reauth จาก amr), D-022 (address สถาบัน)
PROGRESS.md                                    ← สถานะ W2
docs/api.md                                    ← (ใหม่) สรุป route + error code + ตั้ง cron
apps/api/package.json                          ← + zod, pdf-lib, @pdf-lib/fontkit, qrcode, @types/qrcode
apps/api/vercel.json                           ← (ใหม่) maxDuration + includeFiles assets
apps/api/assets/Sarabun-Regular.ttf, Sarabun-Bold.ttf, OFL.txt  ← (ใหม่) ฟอนต์ไทย
apps/api/src/lib/auth.ts          (+test)      ← Caller.token/authAt, reauth, authzFor()
apps/api/src/lib/guards.ts        (+test)      ← remoteip เว้นเมื่อ "unknown"
apps/api/src/lib/registry.ts      (+test)      ← (ใหม่) typed wrapper ของ contract + certUidOf/studentHashOf/docHashOf
apps/api/src/lib/store.ts         (+test)      ← (ใหม่) Store type + supabaseStore()
apps/api/src/lib/testing.ts                    ← (ใหม่) fakeStore() สำหรับ test
apps/api/src/lib/render.ts        (+test)      ← (ใหม่) PDF deterministic
apps/api/src/lib/issue.ts         (+test)      ← (ใหม่) createCertificate + finishIssue + retryCertificate
apps/api/src/lib/revoke.ts        (+test)      ← (ใหม่) revokeCertificate
apps/api/src/lib/institution.ts   (+test)      ← (ใหม่) setInstitutionApproval
apps/api/src/lib/verify.ts        (+test)      ← (ใหม่) verifyCertificate
apps/api/src/lib/reconcile.ts     (+test)      ← (ใหม่) reconcileTxs + requireCronSecret
apps/api/api/approve-institution.ts            ← (ใหม่) route
apps/api/api/issue-certificate.ts              ← (ใหม่) route
apps/api/api/retry-chain-tx.ts                 ← (ใหม่) route
apps/api/api/revoke-certificate.ts             ← (ใหม่) route
apps/api/api/verify-certificate.ts             ← (ใหม่) route (public)
apps/api/api/cron/reconcile-txs.ts             ← (ใหม่) route (X-Cron-Secret)
apps/api/scripts/demo-e2e.ts                   ← (ใหม่) checkpoint W2
apps/web/src/lib/messages.ts                   ← error code ใหม่
```

---

### Task 1: auth (reauth + authz), guards fix, typed registry wrapper, decisions

**Files:**
- Modify: `apps/api/src/lib/auth.ts`, `apps/api/src/lib/auth.test.ts`
- Modify: `apps/api/src/lib/guards.ts`, `apps/api/src/lib/guards.test.ts`
- Create: `apps/api/src/lib/registry.ts`, `apps/api/src/lib/registry.test.ts`
- Modify: `apps/web/src/lib/messages.ts`, `DECISIONS.md`

**Interfaces:**
- Consumes: `requireUser`, `admin()`, `need()`, `TxPlan`, `TxLike`, `registry()` จาก W1
- Produces:
  - `type Caller = { id; email; role; otp: boolean; token: string; authAt: number | null }` (`authAt` = วินาที epoch ของการยืนยันรหัสครั้งล่าสุดจาก `amr`)
  - `requireUser(req, opts: { otp?: boolean; reauth?: boolean } = {}, db?)` — `reauth` บังคับ otp ด้วย และ `now - authAt ≤ 300` วินาที มิฉะนั้น `ApiError(403, "reauth_required")`
  - `type Authz = { canIssue(inst: string): Promise<boolean>; isInstAdmin(inst: string): Promise<boolean> }`; `authzFor(token: string, mk?: (token) => RpcClient): Authz`
  - `registry.ts`: `type ChainCert`, `type Verdict = { status: 0 | 1 | 2; cert: ChainCert }`, `type IssueArgs`, `type Registry`, `contractRegistry(c?)`, `certUidOf(id)`, `studentHashOf(studentId, certId)`, `docHashOf(hex)`

- [ ] **Step 1: เขียน test reauth + authz ใน `auth.test.ts`** (ต่อท้ายไฟล์; ใช้ helper สร้าง JWT / fake db ที่มีอยู่ในไฟล์ — ถ้าชื่อ helper ต่างจาก `jwt()` / `req()` / `fakeDb()` ให้ปรับตามของจริง แต่คง assertion เดิม)

```ts
describe("reauth", () => {
  const now = Math.floor(Date.now() / 1000);
  it("passes when the latest OTP amr entry is within 5 minutes", async () => {
    const token = jwt({ amr: [{ method: "password", timestamp: now - 10 }, { method: "otp", timestamp: now - 60 }] });
    const c = await requireUser(req(token), { reauth: true }, fakeDb({ role: "institution_admin" }));
    expect(c.authAt).toBe(now - 60);
    expect(c.token).toBe(token);
  });
  it("rejects an OTP older than 5 minutes", async () => {
    const token = jwt({ amr: [{ method: "otp", timestamp: now - 301 }] });
    await expect(requireUser(req(token), { reauth: true }, fakeDb({ role: "learner" }))).rejects.toMatchObject({ status: 403, code: "reauth_required" });
  });
  it("rejects a password-only session with otp_required, not reauth_required", async () => {
    const token = jwt({ amr: [{ method: "password", timestamp: now }] });
    await expect(requireUser(req(token), { reauth: true }, fakeDb({ role: "learner" }))).rejects.toMatchObject({ code: "otp_required" });
  });
  it("ignores a non-numeric timestamp", async () => {
    const token = jwt({ amr: [{ method: "otp", timestamp: "soon" }] });
    await expect(requireUser(req(token), { reauth: true }, fakeDb({ role: "learner" }))).rejects.toMatchObject({ code: "reauth_required" });
  });
});

describe("authzFor", () => {
  it("calls can_issue / is_inst_admin with the caller's token and returns true only for data === true", async () => {
    const calls: unknown[] = [];
    const mk = (t: string) => ({
      rpc: async (fn: string, args: unknown) => { calls.push([t, fn, args]); return { data: fn === "can_issue", error: null }; },
    });
    const a = authzFor("tok", mk as never);
    expect(await a.canIssue("i1")).toBe(true);
    expect(await a.isInstAdmin("i1")).toBe(false);
    expect(calls).toEqual([["tok", "can_issue", { inst: "i1" }], ["tok", "is_inst_admin", { inst: "i1" }]]);
  });
  it("throws when the rpc errors — never treats an error as allowed", async () => {
    const mk = () => ({ rpc: async () => ({ data: null, error: { code: "x" } }) });
    await expect(authzFor("tok", mk as never).canIssue("i1")).rejects.toThrow("authz check failed");
  });
});
```

หมายเหตุ: `as never` ใช้แค่ใน test สำหรับ fake ที่ไม่ครบ type — ห้ามใช้ใน src. ชื่อพารามิเตอร์ของ `is_inst_admin` ใน SQL ให้เปิดดู (`grep -n "function public.is_inst_admin" supabase/migrations/*.sql`) แล้วใช้ชื่อจริง (คาดว่า `inst`)

- [ ] **Step 2: รัน test → FAIL**

Run: `pnpm -C apps/api test -- auth`
Expected: FAIL (`authzFor` not exported / `reauth` ไม่มีผล)

- [ ] **Step 3: แก้ `auth.ts`**

แทน `amrMethods` ด้วย:

```ts
type Amr = { method: string; timestamp: number | null };
function amr(token: string): Amr[] {
  try {
    const part = token.split(".")[1] ?? "";
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { amr?: { method?: unknown; timestamp?: unknown }[] };
    return (claims.amr ?? []).flatMap((a) =>
      typeof a.method === "string"
        ? [{ method: a.method, timestamp: typeof a.timestamp === "number" && Number.isFinite(a.timestamp) ? a.timestamp : null }]
        : [],
    );
  } catch {
    return [];
  }
}
const REAUTH_SEC = 300;
```

แก้ type + ส่วนท้ายของ `requireUser`:

```ts
export type Caller = { id: string; email: string | undefined; role: UserRole; otp: boolean; token: string; authAt: number | null };

export async function requireUser(req: Request, opts: { otp?: boolean; reauth?: boolean } = {}, db: AuthDb = admin()): Promise<Caller> {
  // ...โค้ดเดิมจนถึงจุดคำนวณ otp...
  const entries = amr(token).filter((x) => OTP_METHODS.has(x.method));
  const otp = entries.length > 0;
  const stamps = entries.flatMap((x) => (x.timestamp === null ? [] : [x.timestamp]));
  const authAt = stamps.length ? Math.max(...stamps) : null;
  let must = opts.otp === true || opts.reauth === true || profile.two_factor_enabled === true || STRICT_ROLES.includes(role);
  // ...โค้ดเดิม membership lookup...
  if (must && !otp) throw new ApiError(403, "otp_required");
  // D-021: reauth = a fresh emailed-code sign-in; amr timestamps survive refresh, so this is the real auth time.
  if (opts.reauth && (authAt === null || Date.now() / 1000 - authAt > REAUTH_SEC)) throw new ApiError(403, "reauth_required");
  return { id, email: data.user.email, role, otp, token, authAt };
}
```

เพิ่มท้ายไฟล์:

```ts
/** Institution authority lives in SQL (can_issue / is_inst_admin, D-014). Ask it as the caller, never with service role. */
export type Authz = { canIssue(inst: string): Promise<boolean>; isInstAdmin(inst: string): Promise<boolean> };
type RpcClient = Pick<SupabaseClient, "rpc">;

function userClient(token: string): RpcClient {
  return createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { authorization: `Bearer ${token}` } },
  });
}

export function authzFor(token: string, mk: (token: string) => RpcClient = userClient): Authz {
  const db = mk(token);
  const ask = async (fn: "can_issue" | "is_inst_admin", inst: string): Promise<boolean> => {
    const { data, error } = await db.rpc(fn, { inst });
    if (error) throw new Error("authz check failed");
    return data === true;
  };
  return { canIssue: (i) => ask("can_issue", i), isInstAdmin: (i) => ask("is_inst_admin", i) };
}
```

และเพิ่ม comment เหนือ `requireRole`: `// Platform roles only. Institution authority = authzFor().`

- [ ] **Step 4: guards — remoteip** ใน `guards.test.ts` เพิ่ม:

```ts
it("omits remoteip when the client IP is unknown", async () => {
  process.env.TURNSTILE_SECRET_KEY = "s";
  let sent: Record<string, unknown> = {};
  const f = (async (_u: unknown, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ success: true }));
  }) as typeof fetch;
  await requireTurnstile("tok", "unknown", f);
  expect("remoteip" in sent).toBe(false);
});
```

แก้ `guards.ts` ใน `requireTurnstile`: `body: JSON.stringify({ secret, response: token, ...(ip !== "unknown" ? { remoteip: ip } : {}) }),` และเปลี่ยนชื่อพารามิเตอร์ `expect` → `want` (ledger W1 Task 5 minor)

- [ ] **Step 5: เขียน `registry.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { keccak256, toUtf8Bytes } from "ethers";
import { certUidOf, contractRegistry, docHashOf, studentHashOf } from "./registry";

const cert = { docHash: "0x" + "a".repeat(64), studentIdHash: "0x" + "b".repeat(64), issuer: "0x" + "1".repeat(40), issuedAt: 100n, revoked: false, revokedAt: 0n, ipfsCid: "bafy" };
const big = (_k: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);

function fakeContract(results: Record<string, unknown>) {
  const log: string[] = [];
  return {
    log,
    c: {
      getFunction(name: string) {
        return Object.assign(async (...a: unknown[]) => { log.push(`call:${name}:${a.length}`); return results[name]; }, {
          staticCall: async (...a: unknown[]) => { log.push(`static:${name}:${a.length}`); },
          estimateGas: async (...a: unknown[]) => { log.push(`gas:${name}:${a.length}`); return 1000n; },
          send: async (...a: unknown[]) => { log.push(`send:${name}:${JSON.stringify(a.at(-1), big)}`); return { hash: "0xh", wait: async () => null }; },
        });
      },
    },
  };
}

describe("registry wrapper", () => {
  it("maps verify results to a typed verdict", async () => {
    const { c } = fakeContract({ verify: [1n, cert] });
    expect(await contractRegistry(c as never).verify("0x" + "c".repeat(64))).toEqual({ status: 1, cert });
  });
  it("rejects an unknown status", async () => {
    const { c } = fakeContract({ verify: [7n, cert] });
    await expect(contractRegistry(c as never).verify("0x00")).rejects.toThrow("bad verify status");
  });
  it("issuePlan preflights with staticCall + estimateGas and sends with overrides last", async () => {
    const { c, log } = fakeContract({});
    const p = contractRegistry(c as never).issuePlan({ certUid: "0x1", docHash: "0x2", ipfsCid: "cid", issuer: "0x3", studentIdHash: "0x4" });
    expect(await p.preflight()).toBe(1000n);
    await p.send({ nonce: 5, gasLimit: 1200n });
    expect(log).toEqual(["static:issueCertificate:5", "gas:issueCertificate:5", 'send:issueCertificate:{"nonce":5,"gasLimit":"1200"}']);
  });
  it("issuerPlan picks approveIssuer / revokeIssuer", async () => {
    const { c, log } = fakeContract({});
    await contractRegistry(c as never).issuerPlan("0x3", false).preflight();
    expect(log[0]).toBe("static:revokeIssuer:1");
  });
  it("isApprovedIssuer reads the public mapping", async () => {
    const { c } = fakeContract({ approvedIssuers: true });
    expect(await contractRegistry(c as never).isApprovedIssuer("0x3")).toBe(true);
  });
});

describe("ids", () => {
  it("certUid = keccak256(utf8(uuid))", () => {
    expect(certUidOf("8d3b0c1e-0000-4000-8000-000000000001")).toBe(keccak256(toUtf8Bytes("8d3b0c1e-0000-4000-8000-000000000001")));
  });
  it("studentHash uses the uuid when known, a per-certificate placeholder otherwise — never the email", () => {
    expect(studentHashOf("u1", "c1")).toBe(keccak256(toUtf8Bytes("u1")));
    expect(studentHashOf(null, "c1")).toBe(keccak256(toUtf8Bytes("unclaimed:c1")));
  });
  it("docHashOf validates sha256 hex and adds 0x", () => {
    expect(docHashOf("ab".repeat(32))).toBe("0x" + "ab".repeat(32));
    expect(() => docHashOf("xyz")).toThrow("bad doc hash");
  });
});
```

- [ ] **Step 6: เขียน `registry.ts`**

```ts
import { type Contract, keccak256, toUtf8Bytes } from "ethers";
import { registry, type TxLike, type TxPlan } from "./chain";

export type ChainCert = { docHash: string; studentIdHash: string; issuer: string; issuedAt: bigint; revoked: boolean; revokedAt: bigint; ipfsCid: string };
export type Verdict = { status: 0 | 1 | 2; cert: ChainCert };
export type IssueArgs = { certUid: string; docHash: string; ipfsCid: string; issuer: string; studentIdHash: string };
export type Registry = {
  verify(certUid: string): Promise<Verdict>;
  verifyByHash(docHash: string): Promise<Verdict>;
  isApprovedIssuer(addr: string): Promise<boolean>;
  issuePlan(a: IssueArgs): TxPlan;
  revokePlan(certUid: string): TxPlan;
  issuerPlan(addr: string, approve: boolean): TxPlan;
};

export const certUidOf = (certId: string) => keccak256(toUtf8Bytes(certId));
// D-020: recipients without an account get a per-certificate placeholder; emails are never hashed on-chain.
export const studentHashOf = (studentId: string | null, certId: string) => keccak256(toUtf8Bytes(studentId ?? `unclaimed:${certId}`));
export function docHashOf(sha256hex: string): string {
  if (!/^[0-9a-f]{64}$/.test(sha256hex)) throw new Error("bad doc hash");
  return `0x${sha256hex}`;
}

type Method = {
  (...a: unknown[]): Promise<unknown>;
  staticCall(...a: unknown[]): Promise<unknown>;
  estimateGas(...a: unknown[]): Promise<bigint>;
  send(...a: unknown[]): Promise<TxLike>;
};

function verdict(raw: unknown): Verdict {
  const [s, c] = raw as [bigint, ChainCert];
  const status = Number(s);
  if (status !== 0 && status !== 1 && status !== 2) throw new Error("bad verify status");
  return {
    status,
    cert: { docHash: c.docHash, studentIdHash: c.studentIdHash, issuer: c.issuer, issuedAt: c.issuedAt, revoked: c.revoked, revokedAt: c.revokedAt, ipfsCid: c.ipfsCid },
  };
}

export function contractRegistry(c: Pick<Contract, "getFunction"> = registry()): Registry {
  const m = (name: string) => c.getFunction(name) as unknown as Method;
  const plan = (name: string, args: unknown[]): TxPlan => ({
    preflight: async () => {
      await m(name).staticCall(...args);
      return m(name).estimateGas(...args);
    },
    send: (o) => m(name).send(...args, o),
  });
  return {
    verify: async (uid) => verdict(await m("verify")(uid)),
    verifyByHash: async (h) => verdict(await m("verifyByHash")(h)),
    isApprovedIssuer: async (a) => (await m("approvedIssuers")(a)) === true,
    issuePlan: (a) => plan("issueCertificate", [a.certUid, a.docHash, a.ipfsCid, a.issuer, a.studentIdHash]),
    revokePlan: (uid) => plan("revokeCertificate", [uid]),
    issuerPlan: (addr, approve) => plan(approve ? "approveIssuer" : "revokeIssuer", [addr]),
  };
}
```

ลำดับอาร์กิวเมนต์ `issueCertificate` ต้องตรงกับ `contracts/contracts/CertificateRegistry.sol:62` — เปิดดูก่อน ถ้าต่างให้ตามสัญญา

- [ ] **Step 7: messages.ts** เพิ่ม (หมวด auth และหมวดใหม่ `// certificates`):

```ts
  reauth_required: { title: 'กรุณายืนยันตัวตนอีกครั้ง', detail: 'รายการนี้สำคัญ ระบบต้องให้คุณกรอกรหัสยืนยันที่ส่งทางอีเมลใหม่', action: 'กดขอรหัส แล้วกรอกรหัส 6 หลักเพื่อทำรายการต่อ' },
  // certificates
  institution_not_ready: { title: 'สถาบันยังออกใบรับรองไม่ได้', detail: 'สถาบันนี้ยังไม่ได้รับการอนุมัติ หรือถูกระงับสิทธิ์การออกใบรับรอง', action: 'ติดต่อเจ้าหน้าที่ระบบเพื่อตรวจสอบสถานะสถาบัน' },
  idempotency_conflict: { title: 'รายการนี้ถูกส่งไปแล้ว', detail: 'ระบบได้รับคำขอออกใบรับรองรายการนี้แล้ว', action: 'รีเฟรชหน้าเพื่อดูรายการล่าสุด' },
  issue_failed: { title: 'ออกใบรับรองไม่สำเร็จ', detail: 'ระบบบันทึกใบรับรองลงบล็อกเชนไม่สำเร็จ ข้อมูลยังเก็บไว้ครบ', action: 'กด "ลองใหม่" ที่รายการใบรับรอง' },
  not_found: { title: 'ไม่พบรายการ', detail: 'ไม่พบใบรับรองหรือสถาบันที่ระบุ', action: 'ตรวจสอบลิงก์หรือรหัสอีกครั้ง' },
  not_retryable: { title: 'ใบรับรองนี้ลองใหม่ไม่ได้', detail: 'ลองใหม่ได้เฉพาะใบรับรองที่ออกไม่สำเร็จ', action: 'รีเฟรชหน้าเพื่อดูสถานะล่าสุด' },
  not_revocable: { title: 'เพิกถอนใบรับรองนี้ไม่ได้', detail: 'เพิกถอนได้เฉพาะใบรับรองที่ออกสำเร็จแล้ว', action: 'รีเฟรชหน้าเพื่อดูสถานะล่าสุด' },
  invalid_input: { title: 'ข้อมูลไม่ครบหรือไม่ถูกต้อง', detail: 'บางช่องว่างหรือรูปแบบไม่ถูกต้อง', action: 'ตรวจสอบช่องที่มีกรอบสีแดง แล้วลองอีกครั้ง' },
  file_invalid: { title: 'ไฟล์ไม่ถูกต้อง', detail: 'ตรวจสอบได้เฉพาะไฟล์ PDF ต้นฉบับขนาดไม่เกิน 4 MB', action: 'ใช้ไฟล์ที่ดาวน์โหลดจากปุ่ม "ดาวน์โหลดต้นฉบับ (ตรวจสอบได้)" เท่านั้น' },
  method_not_allowed: { title: 'ทำรายการไม่ได้', detail: 'รูปแบบคำขอไม่ถูกต้อง', action: 'รีเฟรชหน้าแล้วลองอีกครั้ง' },
```

ถ้า key ใดมีอยู่แล้ว (`grep -n "invalid_input\|not_found" apps/web/src/lib/messages.ts`) ให้ใช้ของเดิม ไม่ซ้ำ; ตรวจคำกับ `GLOSSARY.md`

- [ ] **Step 8: DECISIONS.md** เพิ่ม 3 แถวต่อจาก D-019 (6 คอลัมน์ตามรูปแบบเดิม):

```markdown
| D-020 | 2026-10-14 | `studentIdHash` ของผู้รับที่ยังไม่มีบัญชี | `keccak256("unclaimed:" + certificates.id)`; ไม่อัปเดตบนเชนเมื่อรับใบ (claim อยู่ใน DB) | `keccak256(email)` ตาม §7: อีเมลเดาย้อนได้ด้วย dictionary = ข้อมูลส่วนบุคคลบนเชนที่ลบไม่ได้ | PROJECT_PLAN §7 ข้อ 7, `docs/contract.md`, เล่มบท 3 |
| D-021 | 2026-10-14 | reauth ก่อน issue/revoke/approve | ผู้ใช้กรอกรหัสทางอีเมลใหม่ (signInWithOtp + verifyOtp) → API ตรวจ `timestamp` ของ `amr` วิธี otp ใน JWT ≤ 5 นาที (`reauth_required` 403) | `reauthentication_confirmed_at` (§15.6): ไม่มี field นี้ใน Supabase Auth; ตาราง `reauth_at` + route `confirm-reauth`: เพิ่มตารางและ route โดยไม่จำเป็น | PROJECT_PLAN §10.1, §15.6; เล่มบท 3 |
| D-022 | 2026-10-14 | address ของสถาบันบนเชน | `approve-institution` สร้าง address สุ่ม (`Wallet.createRandom()`) เก็บแค่ address ทิ้งกุญแจ — โหมด custodial ใช้ address เป็นตัวระบุผู้ออกเท่านั้น ไม่เคยเซ็น; `create-wallet` ของผู้ใช้เลื่อนออกจาก MVP | เก็บกุญแจเข้ารหัสไว้: เป็นความลับที่ต้องดูแลโดยไม่มีใครใช้; ใช้ wallet ของเจ้าของสถาบัน: เปลี่ยนเจ้าของแล้ว address ผูกกับคนเดิม — โหมดเสียเงิน (§2.5) ค่อยเพิ่มที่เก็บกุญแจ | PROJECT_PLAN §2.5, §7 approve-institution / create-wallet |
```

- [ ] **Step 9: รัน test ทั้งหมด**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck && pnpm -C apps/web test && pnpm -C apps/web lint`
Expected: PASS ทั้งหมด (ถ้า typecheck ของ `apps/api` ล้มเพราะ test เดิมสร้าง `Caller` ไม่มี `token`/`authAt` ให้เติมใน fixture)

- [ ] **Step 10: Commit**

```bash
git add apps/api/src/lib apps/web/src/lib/messages.ts DECISIONS.md
git commit -m "feat(api): reauth from amr, caller-scoped institution authz, typed registry wrapper"
```

---

### Task 2: render PDF ใบรับรอง (deterministic, ฟอนต์ไทย, QR)

**Files:**
- Create: `apps/api/assets/Sarabun-Regular.ttf`, `apps/api/assets/Sarabun-Bold.ttf`, `apps/api/assets/OFL.txt`
- Create: `apps/api/src/lib/render.ts`, `apps/api/src/lib/render.test.ts`
- Create: `apps/api/vercel.json`
- Modify: `apps/api/package.json`, `apps/api/tsconfig.json` (ถ้าต้องเพิ่ม `resolveJsonModule`/ไม่ต้อง — ดูตาม error)

**Interfaces:**
- Produces:
  - `type RenderMeta = { recipient_name: string; activity_name: string; institution_name: string; issue_date: string /* YYYY-MM-DD, Asia/Bangkok */ }`
  - `renderCertificate(meta: RenderMeta, certId: string, appUrl?: string): Promise<Uint8Array>`
  - `bangkokDate(d: Date): string` → `"2026-10-19"`
  - `thaiDate(iso: string): string` → `"19 ตุลาคม 2569"`

- [ ] **Step 1: ติดตั้ง dependency**

```bash
pnpm -C apps/api add zod@^4.6.5 pdf-lib@1.17.1 @pdf-lib/fontkit@1.1.1 qrcode@1.5.4
pnpm -C apps/api add -D @types/qrcode@1.5.5
```

แล้ว `pnpm audit:gate` ต้องผ่าน (ถ้ามี advisory high/critical ใหม่ → หยุดและรายงาน)

- [ ] **Step 2: ฟอนต์** — **controller ต้องขอผู้ใช้อนุญาตก่อนดาวน์โหลด** (ชื่อไฟล์ + แหล่ง + ขนาด):
  - `https://raw.githubusercontent.com/google/fonts/main/ofl/sarabun/Sarabun-Regular.ttf` (~90 KB)
  - `https://raw.githubusercontent.com/google/fonts/main/ofl/sarabun/Sarabun-Bold.ttf` (~90 KB)
  - `https://raw.githubusercontent.com/google/fonts/main/ofl/sarabun/OFL.txt` (~4 KB)

  ลงที่ `apps/api/assets/` แล้วบันทึก `sha256sum apps/api/assets/*.ttf` ลงใน report และตรวจว่าเป็น TrueType (4 byte แรก = `00 01 00 00`: `head -c4 file | od -An -tx1`)

- [ ] **Step 3: เขียน test `render.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { sha256Hex } from "./crypto";
import { bangkokDate, renderCertificate, thaiDate } from "./render";

const meta = { recipient_name: "สมหญิง ใจดี", activity_name: "ค่ายพัฒนาทักษะดิจิทัล ครั้งที่ 1", institution_name: "โรงเรียนตัวอย่างวิทยา", issue_date: "2026-10-19" };
const id = "8d3b0c1e-0000-4000-8000-000000000001";
const APP = "https://certchain.test";

describe("renderCertificate", () => {
  it("is byte-for-byte deterministic for the same input (hash is stored on-chain)", async () => {
    expect(sha256Hex(await renderCertificate(meta, id, APP))).toBe(sha256Hex(await renderCertificate(meta, id, APP)));
  });
  it("changes when any field changes", async () => {
    const a = await renderCertificate(meta, id, APP);
    const b = await renderCertificate({ ...meta, recipient_name: "สมชาย ใจดี" }, id, APP);
    expect(sha256Hex(a)).not.toBe(sha256Hex(b));
  });
  it("produces a 1-page A4 landscape PDF with fixed metadata", async () => {
    const doc = await PDFDocument.load(await renderCertificate(meta, id, APP));
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([842, 595]);
    expect(doc.getCreationDate()?.getTime()).toBe(0);
    expect(doc.getProducer()).toBe("CertChain");
  });
  it("rejects text that is too long for the layout", async () => {
    await expect(renderCertificate({ ...meta, recipient_name: "ก".repeat(121) }, id, APP)).rejects.toThrow("field too long");
  });
});

describe("dates", () => {
  it("bangkokDate uses UTC+7", () => {
    expect(bangkokDate(new Date("2026-10-18T17:30:00Z"))).toBe("2026-10-19");
  });
  it("thaiDate uses Thai month names and the Buddhist year", () => {
    expect(thaiDate("2026-10-19")).toBe("19 ตุลาคม 2569");
  });
});
```

- [ ] **Step 4: รัน → FAIL** — Run: `pnpm -C apps/api test -- render` · Expected: FAIL (module not found)

- [ ] **Step 5: เขียน `render.ts`** (template ตายตัว 1 แบบตาม D-018; ถ้า `DESIGN_SYSTEM.md` มีค่าสีหลัก/สีข้อความรอง ให้แปลงค่านั้นเป็น `rgb()` แทนค่าด้านล่าง)

```ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { need } from "./env";

export type RenderMeta = { recipient_name: string; activity_name: string; institution_name: string; issue_date: string };

const W = 842;
const H = 595;
const MAX = 120;
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const INK = rgb(0.12, 0.14, 0.2);
const MUTED = rgb(0.4, 0.43, 0.5);
const ACCENT = rgb(0.13, 0.33, 0.62);

// Read once per cold start. cwd = apps/api locally (pnpm -C / vitest) and the function root on Vercel,
// where vercel.json includeFiles ships assets/ with every function.
let fonts: { regular: Uint8Array; bold: Uint8Array } | undefined;
function fontBytes() {
  const f = (name: string) => readFileSync(join(process.cwd(), "assets", name));
  fonts ??= { regular: f("Sarabun-Regular.ttf"), bold: f("Sarabun-Bold.ttf") };
  return fonts;
}

export function bangkokDate(d: Date): string {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

export function thaiDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) throw new Error("bad date");
  return `${d} ${MONTHS[m - 1]} ${y + 543}`;
}

function center(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color = INK) {
  page.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
}

/** Fixed template (D-018). Deterministic: same input → same bytes → same sha256 on-chain (§15.5). */
export async function renderCertificate(meta: RenderMeta, certId: string, appUrl = need("APP_URL")): Promise<Uint8Array> {
  for (const v of Object.values(meta)) if (v.length > MAX) throw new Error("field too long");
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const epoch = new Date(0);
  doc.setCreationDate(epoch);
  doc.setModificationDate(epoch);
  doc.setProducer("CertChain");
  doc.setCreator("CertChain");
  doc.setTitle("ใบรับรอง");

  const { regular, bold } = fontBytes();
  const th = await doc.embedFont(regular, { subset: false });
  const thb = await doc.embedFont(bold, { subset: false });
  const page = doc.addPage([W, H]);

  page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: ACCENT, borderWidth: 2 });
  center(page, meta.institution_name, 500, 20, thb, ACCENT);
  center(page, "ใบรับรอง", 440, 40, thb);
  center(page, "ขอมอบใบรับรองฉบับนี้ให้ไว้เพื่อแสดงว่า", 395, 18, th, MUTED);
  center(page, meta.recipient_name, 340, 32, thb);
  center(page, "ได้เข้าร่วม", 300, 18, th, MUTED);
  center(page, meta.activity_name, 262, 22, thb);
  center(page, `ให้ไว้ ณ วันที่ ${thaiDate(meta.issue_date)}`, 215, 16, th, MUTED);

  const url = `${appUrl.replace(/\/$/, "")}/verify/${certId}`;
  const qr = await doc.embedPng(await QRCode.toBuffer(url, { type: "png", margin: 0, width: 180, errorCorrectionLevel: "M" }));
  page.drawImage(qr, { x: W - 48 - 96, y: 48, width: 96, height: 96 });
  page.drawText("ตรวจสอบใบรับรองนี้ได้ที่", { x: 48, y: 92, size: 12, font: th, color: MUTED });
  page.drawText(url, { x: 48, y: 72, size: 11, font: th, color: MUTED });
  page.drawText(`รหัสใบรับรอง ${certId}`, { x: 48, y: 52, size: 11, font: th, color: MUTED });

  return doc.save({ useObjectStreams: false });
}
```

- [ ] **Step 6: รัน → PASS** — Run: `pnpm -C apps/api test -- render` · Expected: PASS. ถ้า test determinism ล้ม: เขียนไฟล์ 2 ไฟล์แล้ว `cmp -l a.pdf b.pdf | head` หา byte ที่ต่าง; ต่างที่ชื่อฟอนต์ (suffix สุ่ม) → ส่ง `customName: "Sarabun"` / `"Sarabun-Bold"` ใน `embedFont`; ต่างที่ `/ID` หรืออย่างอื่น → รายงาน BLOCKED (**ห้ามลบหรือผ่อน test**)

- [ ] **Step 7: ด่านตรวจสายตา (บังคับ — pdf-lib วาด glyph ตาม GSUB แต่ไม่ใช้ตำแหน่ง GPOS ของสระ/วรรณยุกต์ไทย)**

```bash
cd apps/api && pnpm exec tsx -e "import('./src/lib/render.ts').then(async m=>{const b=await m.renderCertificate({recipient_name:'นางสาวกิ่งก้าน ปิ่นแก้ว',activity_name:'ค่ายผู้นำเยาวชน ที่ปรึกษา ผู้ใหญ่บ้าน',institution_name:'โรงเรียนตัวอย่างวิทยา',issue_date:'2026-10-19'},'8d3b0c1e-0000-4000-8000-000000000001','https://certchain.test');(await import('node:fs')).writeFileSync('../../.superpowers/render-sample.pdf',b)})"
```

controller ส่ง `.superpowers/render-sample.pdf` ให้ผู้ใช้ดู (คำที่ต้องดู: "ที่", "ปิ่น", "กิ่ง", "ผู้ใหญ่" — วรรณยุกต์ต้องไม่ทับสระบน, สระล่างไม่ชนหาง ญ)
  - ผ่าน → Step 8
  - ไม่ผ่าน → **หยุด รายงาน BLOCKED** พร้อมทางเลือก: (ก) เปลี่ยนเป็น `pdfkit` ซึ่งวางตำแหน่งตาม GPOS ของ fontkit (ต้องทำ determinism ใหม่: ตั้ง `info.CreationDate` + ตรวจ `/ID`) (ข) ใช้ฟอนต์ไทยอื่นที่จัดวรรณยุกต์ด้วย GSUB — ผู้ใช้เลือก แล้วบันทึก DECISIONS

- [ ] **Step 8: `apps/api/vercel.json`**

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "functions": {
    "api/**/*.ts": { "maxDuration": 60, "includeFiles": "assets/**" }
  }
}
```

(worst case ของ issue: render ~0.5 วิ + Pinata ≤ 20 วิ + preflight + รอ receipt 20 วิ ≈ 45 วิ — Hobby รองรับ 60 วิ)

- [ ] **Step 9: รัน + commit**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck && pnpm audit:gate`

```bash
git add apps/api/assets apps/api/src/lib/render.ts apps/api/src/lib/render.test.ts apps/api/vercel.json apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): deterministic Thai certificate PDF with QR, vercel function limits"
```

---

### Task 3: Store (DB ผ่าน service role) + fake สำหรับ test

**Files:**
- Create: `apps/api/src/lib/store.ts`, `apps/api/src/lib/store.test.ts`, `apps/api/src/lib/testing.ts`

**Interfaces:**
- Consumes: `admin()`, `TxKind`, `RenderMeta`
- Produces (ทุก task ถัดไปใช้ — คัดลอกตรงตัวลง `store.ts`):

```ts
export type CertStatus = "pending" | "verified" | "unclaimed" | "revoked" | "failed";
export type CertRow = {
  id: string; cert_uid: string; institution_id: string; issued_by: string | null; student_id: string | null;
  student_email: string | null; activity_name: string; description: string | null; doc_hash: string;
  ipfs_cid: string | null; file_url: string | null; status: CertStatus; tx_hash_issue: string | null;
  tx_hash_revoke: string | null; revoke_reason: string | null; expires_at: string | null;
  idempotency_key: string | null; metadata: RenderMeta; created_at: string;
};
export type NewCert = Omit<CertRow, "created_at" | "tx_hash_issue" | "tx_hash_revoke" | "revoke_reason" | "ipfs_cid"> & {
  category: "activity" | "academic" | "training" | "skill" | "award" | "other"; mime_type: "application/pdf"; contract_address: string | null;
};
export type CertPatch = Partial<Pick<CertRow, "status" | "ipfs_cid" | "tx_hash_issue" | "tx_hash_revoke" | "revoke_reason">> & { issued_at?: string; revoked_at?: string };
export type InstRow = { id: string; name: string; status: "pending" | "approved" | "suspended"; wallet_address: string | null; logo_url: string | null };
export type TxRow = { id: string; kind: TxKind; ref_id: string; tx_hash: string | null; nonce: number | null; created_at: string };
export type PublicCert = {
  id: string; cert_uid: string; doc_hash: string; activity_name: string; recipient_name: string | null;
  institution: { name: string; logo_url: string | null }; issued_by_name: string | null;
  issued_at: string | null; expires_at: string | null; ipfs_cid: string | null;
  tx_hash_issue: string | null; tx_hash_revoke: string | null;
};
export type AuditEntry = { actor_id: string | null; action: string; target_type: string; target_id: string; meta?: Record<string, unknown> };
export type Store = {
  certById(id: string): Promise<CertRow | null>;
  certByIdem(key: string): Promise<CertRow | null>;
  insertCert(row: NewCert): Promise<"ok" | "duplicate">;
  /** Conditional update: only rows whose status is in `from` (if given). Returns whether a row changed. */
  updateCert(id: string, patch: CertPatch, from?: CertStatus[]): Promise<boolean>;
  stalePendingCerts(olderThanSec: number, limit: number): Promise<CertRow[]>;
  publicCert(by: { cert_uid: string } | { doc_hash: string }): Promise<PublicCert | null>;
  institution(id: string): Promise<InstRow | null>;
  /** Sets wallet_address only if still null; returns the address now stored. */
  claimInstWallet(id: string, addr: string): Promise<string>;
  updateInstitution(id: string, patch: { status?: InstRow["status"]; approved_at?: string; approved_by?: string }): Promise<void>;
  closeRequests(instId: string, status: "approved" | "suspended", reviewer: string, reason: string | undefined): Promise<void>;
  studentIdByEmail(email: string): Promise<string | null>;
  hasPendingTx(refId: string): Promise<boolean>;
  pendingTxs(olderThanSec: number, limit: number): Promise<TxRow[]>;
  markTx(id: string, patch: { status: "confirmed" | "failed"; error?: string; confirmed_at?: string }): Promise<void>;
  upload(path: string, bytes: Uint8Array): Promise<void>;
  download(path: string): Promise<Uint8Array | null>;
  audit(e: AuditEntry): Promise<void>;
};
export const CERT_BUCKET = "certificates";
export function supabaseStore(db?: SupabaseClient): Store;
```

`testing.ts`: `fakeStore(overrides: Partial<Store>): Store` — method ที่ไม่ได้ override โยน `Error("unexpected store call: <name>")`

- [ ] **Step 1: test (`store.test.ts`)**

```ts
import { describe, expect, it } from "vitest";
import { supabaseStore } from "./store";
import { fakeStore } from "./testing";

describe("fakeStore", () => {
  it("throws on calls the test did not expect", async () => {
    const s = fakeStore({ certById: async () => null });
    expect(await s.certById("x")).toBeNull();
    await expect(s.hasPendingTx("x")).rejects.toThrow("unexpected store call: hasPendingTx");
  });
});

// Minimal chainable fake of supabase-js for the methods with branches.
function db(result: { data: unknown; error: unknown }, seen: unknown[][] = []) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "eq", "in", "is", "lt", "order", "limit"]) {
    q[m] = (...a: unknown[]) => { seen.push([m, ...a]); return q; };
  }
  q.maybeSingle = async () => result;
  q.single = async () => result;
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad);
  return { from: (t: string) => { seen.push(["from", t]); return q; } };
}

describe("supabaseStore", () => {
  it("insertCert maps unique violation 23505 to duplicate", async () => {
    expect(await supabaseStore(db({ data: null, error: { code: "23505" } }) as never).insertCert({} as never)).toBe("duplicate");
  });
  it("insertCert throws on other errors without leaking the message", async () => {
    const s = supabaseStore(db({ data: null, error: { code: "42501", message: "secret detail" } }) as never);
    await expect(s.insertCert({} as never)).rejects.toThrow(/^certificates insert failed$/);
  });
  it("updateCert with from[] filters by status and reports whether a row changed", async () => {
    const seen: unknown[][] = [];
    const s = supabaseStore(db({ data: [{ id: "c1" }], error: null }, seen) as never);
    expect(await s.updateCert("c1", { status: "pending" }, ["failed"])).toBe(true);
    expect(seen).toContainEqual(["in", "status", ["failed"]]);
  });
  it("updateCert reports false when no row matched", async () => {
    expect(await supabaseStore(db({ data: [], error: null }) as never).updateCert("c1", { status: "pending" }, ["failed"])).toBe(false);
  });
  it("publicCert hides recipient_name when visibility is false and exposes no ids/emails", async () => {
    const row = {
      id: "c1", cert_uid: "0x1", doc_hash: "ab", activity_name: "A", visibility: false, metadata: { recipient_name: "สมหญิง" },
      issued_at: null, expires_at: null, ipfs_cid: null, tx_hash_issue: null, tx_hash_revoke: null,
      institutions: { name: "I", logo_url: null }, issuer: { first_name: "ครู", last_name: "ก" },
    };
    const v = await supabaseStore(db({ data: row, error: null }) as never).publicCert({ cert_uid: "0x1" });
    expect(v?.recipient_name).toBeNull();
    expect(v?.issued_by_name).toBe("ครู ก");
    expect(JSON.stringify(v)).not.toMatch(/student|email|owner|issued_by"/);
  });
});
```

- [ ] **Step 2: รัน → FAIL** — `pnpm -C apps/api test -- store`

- [ ] **Step 3: เขียน `store.ts`** (type ตาม Interfaces ด้านบน + implementation นี้)

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import type { TxKind } from "./chain";
import type { RenderMeta } from "./render";

// ...types จาก Interfaces...

const CERT_COLS =
  "id,cert_uid,institution_id,issued_by,student_id,student_email,activity_name,description,doc_hash,ipfs_cid,file_url,status,tx_hash_issue,tx_hash_revoke,revoke_reason,expires_at,idempotency_key,metadata,created_at";
const ago = (sec: number) => new Date(Date.now() - sec * 1000).toISOString();

// Never include the PostgREST message: it can echo row data.
function fail(what: string): never {
  throw new Error(`${what} failed`);
}

type PublicRow = {
  id: string; cert_uid: string; doc_hash: string; activity_name: string; visibility: boolean; metadata: Partial<RenderMeta> | null;
  issued_at: string | null; expires_at: string | null; ipfs_cid: string | null; tx_hash_issue: string | null; tx_hash_revoke: string | null;
  institutions: { name: string; logo_url: string | null } | null; issuer: { first_name: string | null; last_name: string | null } | null;
};

export function supabaseStore(db: SupabaseClient = admin()): Store {
  async function one<T>(p: PromiseLike<{ data: unknown; error: unknown }>, what: string): Promise<T | null> {
    const { data, error } = await p;
    if (error) fail(what);
    return (data ?? null) as T | null;
  }
  async function many<T>(p: PromiseLike<{ data: unknown; error: unknown }>, what: string): Promise<T[]> {
    const { data, error } = await p;
    if (error) fail(what);
    return (data ?? []) as T[];
  }
  return {
    certById: (id) => one<CertRow>(db.from("certificates").select(CERT_COLS).eq("id", id).maybeSingle(), "certificates read"),
    certByIdem: (k) => one<CertRow>(db.from("certificates").select(CERT_COLS).eq("idempotency_key", k).maybeSingle(), "certificates read"),
    async insertCert(row) {
      const { error } = await db.from("certificates").insert(row);
      if (!error) return "ok";
      if ((error as { code?: string }).code === "23505") return "duplicate";
      fail("certificates insert");
    },
    async updateCert(id, patch, from) {
      let q = db.from("certificates").update(patch).eq("id", id);
      if (from) q = q.in("status", from);
      return (await many(q.select("id"), "certificates update")).length > 0;
    },
    stalePendingCerts: (sec, limit) =>
      many<CertRow>(db.from("certificates").select(CERT_COLS).eq("status", "pending").lt("created_at", ago(sec)).limit(limit), "certificates read"),
    async publicCert(by) {
      const [col, val] = "cert_uid" in by ? ["cert_uid", by.cert_uid] : ["doc_hash", by.doc_hash];
      const r = await one<PublicRow>(
        db.from("certificates")
          .select("id,cert_uid,doc_hash,activity_name,visibility,metadata,issued_at,expires_at,ipfs_cid,tx_hash_issue,tx_hash_revoke,institutions(name,logo_url),issuer:profiles!certificates_issued_by_fkey(first_name,last_name)")
          .eq(col, val)
          .in("status", ["verified", "unclaimed", "revoked"])
          .maybeSingle(),
        "certificates read",
      );
      if (!r) return null;
      const name = [r.issuer?.first_name, r.issuer?.last_name].filter(Boolean).join(" ");
      return {
        id: r.id, cert_uid: r.cert_uid, doc_hash: r.doc_hash, activity_name: r.activity_name,
        recipient_name: r.visibility ? (r.metadata?.recipient_name ?? null) : null,
        institution: { name: r.institutions?.name ?? "", logo_url: r.institutions?.logo_url ?? null },
        issued_by_name: name || null, issued_at: r.issued_at, expires_at: r.expires_at, ipfs_cid: r.ipfs_cid,
        tx_hash_issue: r.tx_hash_issue, tx_hash_revoke: r.tx_hash_revoke,
      };
    },
    institution: (id) => one<InstRow>(db.from("institutions").select("id,name,status,wallet_address,logo_url").eq("id", id).maybeSingle(), "institutions read"),
    async claimInstWallet(id, addr) {
      const { error } = await db.from("institutions").update({ wallet_address: addr }).eq("id", id).is("wallet_address", null);
      if (error) fail("institutions update");
      const r = await one<{ wallet_address: string | null }>(db.from("institutions").select("wallet_address").eq("id", id).maybeSingle(), "institutions read");
      if (!r?.wallet_address) fail("institutions wallet");
      return r.wallet_address;
    },
    async updateInstitution(id, patch) {
      const { error } = await db.from("institutions").update(patch).eq("id", id);
      if (error) fail("institutions update");
    },
    async closeRequests(instId, status, reviewer, reason) {
      const { error } = await db.from("verification_requests")
        .update({ status, reviewed_by: reviewer, reviewed_at: new Date().toISOString(), ...(reason ? { reject_reason: reason } : {}) })
        .eq("institution_id", instId).eq("status", "pending");
      if (error) fail("verification_requests update");
    },
    async studentIdByEmail(email) {
      const r = await one<{ id: string }>(db.from("profiles").select("id").eq("email", email).maybeSingle(), "profiles read");
      return r?.id ?? null;
    },
    async hasPendingTx(refId) {
      return (await many(db.from("chain_txs").select("id").eq("ref_id", refId).eq("status", "pending").limit(1), "chain_txs read")).length > 0;
    },
    pendingTxs: (sec, limit) =>
      many<TxRow>(db.from("chain_txs").select("id,kind,ref_id,tx_hash,nonce,created_at").eq("status", "pending").lt("created_at", ago(sec)).order("created_at").limit(limit), "chain_txs read"),
    async markTx(id, patch) {
      const { error } = await db.from("chain_txs").update(patch).eq("id", id).eq("status", "pending");
      if (error) fail("chain_txs update");
    },
    async upload(path, bytes) {
      const { error } = await db.storage.from(CERT_BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: true });
      if (error) fail("storage upload");
    },
    async download(path) {
      const { data, error } = await db.storage.from(CERT_BUCKET).download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async audit(e) {
      const { error } = await db.from("audit_logs").insert(e);
      if (error) console.error("audit_logs insert failed"); // an audit failure must not undo a finished chain write
    },
  };
}
```

ตรวจกับของจริงก่อน (ใน report): (1) ชื่อ FK `certificates.issued_by → profiles` (`\d certificates` ใน `supabase db` local หรือดู migration; Postgres ตั้งอัตโนมัติ `certificates_issued_by_fkey`) (2) `profiles.email` เก็บเป็นตัวเล็กหรือไม่ (`grep -n "email" supabase/migrations/0001_init.sql` ที่ trigger สร้าง profile) — ถ้าไม่ได้ lower ให้ lower ในคิวรีด้วย `.ilike("email", escaped)` โดย escape `%` `_` `\` ก่อน (3) `insert(row)` ใน `chain_txs`/`certificates` ใช้ได้กับ service role (ไม่ติด default-deny D-015 เพราะเป็นตารางเดิม)

- [ ] **Step 4: เขียน `testing.ts`**

```ts
import type { Store } from "./store";

/** Test double: only the methods a test provides exist; anything else fails loudly. */
export function fakeStore(overrides: Partial<Store>): Store {
  return new Proxy(overrides, {
    get(target, prop: string) {
      const v = (target as Record<string, unknown>)[prop];
      if (v !== undefined) return v;
      return async () => { throw new Error(`unexpected store call: ${prop}`); };
    },
  }) as Store;
}
```

(`vitest.config.ts` include เฉพาะ `src/**/*.test.ts` — `testing.ts` ไม่ถูกรันเป็น test และไม่มี route ใด import)

- [ ] **Step 5: รัน → PASS + commit**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck`

```bash
git add apps/api/src/lib/store.ts apps/api/src/lib/store.test.ts apps/api/src/lib/testing.ts
git commit -m "feat(api): service-role store for certificates, institutions and chain txs"
```

---

### Task 4: issue-certificate + retry-chain-tx

**Files:**
- Create: `apps/api/src/lib/issue.ts`, `apps/api/src/lib/issue.test.ts`
- Create: `apps/api/api/issue-certificate.ts`, `apps/api/api/retry-chain-tx.ts`

**Interfaces:**
- Consumes: `Store`, `CertRow`, `InstRow`, `NewCert`, `Registry`, `certUidOf`, `studentHashOf`, `docHashOf`, `sendTx`, `pinFile`, `renderCertificate`, `bangkokDate`, `sha256Hex`, `Authz`, `Caller`, `ApiError`, `scrub`
- Produces:

```ts
export type IssueDeps = {
  store: Store; reg: Registry; send: typeof sendTx; pin: typeof pinFile; render: typeof renderCertificate;
  now?: () => Date; newId?: () => string;
};
export type IssueInput = z.infer<typeof issueSchema>;
export type IssueResult = { id: string; cert_uid: string; status: CertStatus; tx_hash: string | null; cid: string | null };
export const issueSchema; // zod strict, ดู Step 3
export async function createCertificate(c: Caller, authz: Authz, input: IssueInput, d: IssueDeps): Promise<IssueResult>;
export async function finishIssue(row: CertRow, inst: InstRow, d: IssueDeps, bytes?: Uint8Array): Promise<IssueResult>;
export async function retryCertificate(c: Caller, authz: Authz, certId: string, d: IssueDeps): Promise<IssueResult>;
```

กติกา `finishIssue` (ใช้ทั้งออกใหม่และ retry — เรียกซ้ำได้ปลอดภัย):
1. ไม่ได้รับ `bytes` → `store.download(file_url)` → ไม่มีไฟล์ → `render(row.metadata, row.id)`; `sha256Hex(bytes) !== row.doc_hash` → `Error("file hash mismatch")`
2. ได้ bytes จากผู้เรียกหรือ render ใหม่ → `store.upload(file_url, bytes)` (upsert)
3. `cid = row.ipfs_cid ?? pin(bytes, row.id + ".pdf")` แล้ว `updateCert(id, { ipfs_cid })`
4. `v = reg.verify(cert_uid)`: status 0 → `send("issue", row.id, reg.issuePlan(...))`; status ≠ 0 และ `v.cert.docHash !== docHashOf(row.doc_hash)` → `Error("chain doc hash mismatch")`; status ≠ 0 และตรง → ไม่ส่ง (เชนมีแล้ว)
5. สำเร็จ → `updateCert(id, { status: student_id ? "verified" : "unclaimed", tx_hash_issue, issued_at }, ["pending"])` + audit `certificate.issue`
6. `ApiError` code `chain_pending` → โยนต่อ, row ค้าง `pending` (reconcile ปิด)
7. error อื่น → `console.error(scrub(msg))` → `updateCert(id, { status: "failed" }, ["pending"])` → `ApiError(502, "issue_failed")`

- [ ] **Step 1: เขียน `issue.test.ts`**

```ts
import { describe, expect, it, vi } from "vitest";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { certUidOf, docHashOf, studentHashOf, type Registry, type Verdict } from "./registry";
import type { CertRow, InstRow, Store } from "./store";
import { fakeStore } from "./testing";
import { createCertificate, finishIssue, issueSchema, retryCertificate, type IssueDeps } from "./issue";

const PDF = new TextEncoder().encode("%PDF-1.7 fake");
const HASH = sha256Hex(PDF);
const caller = { id: "u-issuer", email: "t@x.test", role: "educator" as const, otp: true, token: "t", authAt: 0 };
const inst: InstRow = { id: "i1", name: "โรงเรียน", status: "approved", wallet_address: "0x" + "1".repeat(40), logo_url: null };
const allow = { canIssue: async () => true, isInstAdmin: async () => false };
const input = {
  institution_id: "33333333-3333-4333-8333-333333333333", recipient_name: "สมหญิง", activity_name: "ค่าย",
  student_email: "s@x.test", idempotency_key: "11111111-1111-4111-8111-111111111111",
};
const ID = "22222222-2222-4222-8222-222222222222";

function row(p: Partial<CertRow> = {}): CertRow {
  return {
    id: ID, cert_uid: certUidOf(ID), institution_id: "i1", issued_by: "u-issuer", student_id: null, student_email: "s@x.test",
    activity_name: "ค่าย", description: null, doc_hash: HASH, ipfs_cid: null, file_url: `i1/${ID}.pdf`, status: "pending",
    tx_hash_issue: null, tx_hash_revoke: null, revoke_reason: null, expires_at: null, idempotency_key: input.idempotency_key,
    metadata: { recipient_name: "สมหญิง", activity_name: "ค่าย", institution_name: "โรงเรียน", issue_date: "2026-10-19" },
    created_at: "2026-10-19T00:00:00Z", ...p,
  };
}
const notOnChain: Verdict = { status: 0, cert: { docHash: "0x" + "0".repeat(64), studentIdHash: "0x", issuer: "0x", issuedAt: 0n, revoked: false, revokedAt: 0n, ipfsCid: "" } };

function deps(store: Partial<Store>, over: Partial<IssueDeps> = {}, verdict: Verdict = notOnChain) {
  const updates: unknown[][] = [];
  const issuePlan = vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xtx", wait: async () => null }) }));
  const reg = { verify: async () => verdict, issuePlan } as unknown as Registry;
  const d: IssueDeps = {
    store: fakeStore({
      updateCert: async (...a) => { updates.push(a); return true; },
      upload: async () => {}, audit: async () => {}, institution: async () => inst,
      studentIdByEmail: async () => null, certByIdem: async () => null, insertCert: async () => "ok",
      ...store,
    }),
    reg, send: vi.fn(async () => ({ txHash: "0xtx", gasUsed: 1n })), pin: vi.fn(async () => "bafycid"),
    render: vi.fn(async () => PDF), now: () => new Date("2026-10-19T03:00:00Z"), newId: () => ID, ...over,
  };
  return { d, updates, issuePlan };
}

describe("issueSchema", () => {
  it("rejects unknown keys (no status / student_id from the client)", () => {
    expect(issueSchema.safeParse({ ...input, status: "verified" }).success).toBe(false);
    expect(issueSchema.safeParse({ ...input, student_id: "x" }).success).toBe(false);
  });
  it("normalises the email and trims names", () => {
    const r = issueSchema.parse({ ...input, student_email: " S@X.Test ", recipient_name: "  สมหญิง " });
    expect(r.student_email).toBe("s@x.test");
    expect(r.recipient_name).toBe("สมหญิง");
  });
});

describe("createCertificate", () => {
  it("403 when can_issue is false", async () => {
    const { d } = deps({});
    await expect(createCertificate(caller, { ...allow, canIssue: async () => false }, input, d)).rejects.toMatchObject({ status: 403, code: "forbidden" });
  });
  it("returns the existing result for a repeated idempotency key from the same issuer", async () => {
    const { d } = deps({ certByIdem: async () => row({ status: "verified", tx_hash_issue: "0xold", ipfs_cid: "c" }) });
    expect(await createCertificate(caller, allow, input, d)).toEqual({ id: ID, cert_uid: certUidOf(ID), status: "verified", tx_hash: "0xold", cid: "c" });
    expect(d.send).not.toHaveBeenCalled();
  });
  it("409 when the idempotency key belongs to another issuer", async () => {
    const { d } = deps({ certByIdem: async () => row({ issued_by: "someone-else" }) });
    await expect(createCertificate(caller, allow, input, d)).rejects.toMatchObject({ status: 409, code: "idempotency_conflict" });
  });
  it("409 institution_not_ready when the institution has no on-chain address", async () => {
    const { d } = deps({ institution: async () => ({ ...inst, wallet_address: null }) });
    await expect(createCertificate(caller, allow, input, d)).rejects.toMatchObject({ code: "institution_not_ready" });
  });
  it("happy path: render → insert pending → upload → pin → tx → unclaimed (no account)", async () => {
    let inserted: Record<string, unknown> = {};
    const { d, updates, issuePlan } = deps({ insertCert: async (r) => { inserted = r; return "ok"; } });
    const r = await createCertificate(caller, allow, input, d);
    expect(inserted).toMatchObject({ id: ID, cert_uid: certUidOf(ID), doc_hash: HASH, status: "pending", issued_by: "u-issuer", student_id: null, file_url: `i1/${ID}.pdf`, category: "other" });
    expect((inserted.metadata as Record<string, string>).issue_date).toBe("2026-10-19");
    expect(issuePlan).toHaveBeenCalledWith({ certUid: certUidOf(ID), docHash: docHashOf(HASH), ipfsCid: "bafycid", issuer: inst.wallet_address, studentIdHash: studentHashOf(null, ID) });
    expect(r).toEqual({ id: ID, cert_uid: certUidOf(ID), status: "unclaimed", tx_hash: "0xtx", cid: "bafycid" });
    expect(updates.at(-1)).toEqual([ID, expect.objectContaining({ status: "unclaimed", tx_hash_issue: "0xtx" }), ["pending"]]);
  });
  it("uses the recipient's uuid hash when the email has an account → verified", async () => {
    const { d, issuePlan } = deps({ studentIdByEmail: async () => "u-student" });
    const r = await createCertificate(caller, allow, input, d);
    expect(issuePlan).toHaveBeenCalledWith(expect.objectContaining({ studentIdHash: studentHashOf("u-student", ID) }));
    expect(r.status).toBe("verified");
  });
  it("insert race on the idempotency key returns the winner's row", async () => {
    let calls = 0;
    const { d } = deps({ insertCert: async () => "duplicate", certByIdem: async () => (calls++ === 0 ? null : row()) });
    expect((await createCertificate(caller, allow, input, d)).status).toBe("pending");
    expect(d.send).not.toHaveBeenCalled();
  });
});

describe("finishIssue", () => {
  it("chain_pending leaves the row pending and rethrows", async () => {
    const { d, updates } = deps({}, { send: vi.fn(async () => { throw new ApiError(503, "chain_pending"); }) });
    await expect(finishIssue(row(), inst, d, PDF)).rejects.toMatchObject({ code: "chain_pending" });
    expect(updates.some(([, p]) => (p as { status?: string }).status === "failed")).toBe(false);
  });
  it("other errors mark the row failed and surface issue_failed (502)", async () => {
    const { d, updates } = deps({}, { pin: vi.fn(async () => { throw new Error("pinata 500"); }) });
    await expect(finishIssue(row(), inst, d, PDF)).rejects.toMatchObject({ status: 502, code: "issue_failed" });
    expect(updates.at(-1)).toEqual([ID, { status: "failed" }, ["pending"]]);
  });
  it("skips sending when the chain already has this certificate with the same hash", async () => {
    const { d } = deps({}, {}, { status: 1, cert: { ...notOnChain.cert, docHash: docHashOf(HASH) } });
    const r = await finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF);
    expect(d.send).not.toHaveBeenCalled();
    expect(r.status).toBe("unclaimed");
  });
  it("refuses when the chain holds a different hash for this certUid", async () => {
    const { d } = deps({}, {}, { status: 1, cert: { ...notOnChain.cert, docHash: docHashOf("cd".repeat(32)) } });
    await expect(finishIssue(row({ ipfs_cid: "c" }), inst, d, PDF)).rejects.toMatchObject({ code: "issue_failed" });
  });
  it("re-renders when the stored file is missing and refuses a hash mismatch", async () => {
    const { d } = deps({ download: async () => null }, { render: vi.fn(async () => new TextEncoder().encode("different")) });
    await expect(finishIssue(row(), inst, d)).rejects.toMatchObject({ code: "issue_failed" });
    expect(d.send).not.toHaveBeenCalled();
  });
});

describe("retryCertificate", () => {
  it("only failed rows, claimed atomically (status failed → pending)", async () => {
    const { d, updates } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => false, download: async () => PDF });
    await retryCertificate(caller, allow, ID, d);
    expect(updates[0]).toEqual([ID, { status: "pending" }, ["failed"]]);
  });
  it("409 not_retryable when another retry already claimed it", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => false, updateCert: async () => false });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 409, code: "not_retryable" });
  });
  it("409 chain_pending while a tx for this certificate is still pending", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed" }), hasPendingTx: async () => true });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
  });
  it("403 for an issuer retrying someone else's certificate (non-admin)", async () => {
    const { d } = deps({ certById: async () => row({ status: "failed", issued_by: "other" }) });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 403 });
  });
  it("404 for an unknown id", async () => {
    const { d } = deps({ certById: async () => null });
    await expect(retryCertificate(caller, allow, ID, d)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });
});
```

- [ ] **Step 2: รัน → FAIL** — `pnpm -C apps/api test -- issue`

- [ ] **Step 3: เขียน `issue.ts`**

```ts
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import { scrub, type sendTx } from "./chain";
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import type { pinFile } from "./pinata";
import { certUidOf, docHashOf, studentHashOf, type Registry } from "./registry";
import { bangkokDate, type renderCertificate } from "./render";
import type { CertRow, CertStatus, InstRow, NewCert, Store } from "./store";

const text = (max: number) => z.string().trim().min(1).max(max);
export const issueSchema = z.object({
  institution_id: z.uuid(),
  recipient_name: text(120),
  activity_name: text(120),
  description: z.string().trim().max(1000).optional(),
  student_email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  category: z.enum(["activity", "academic", "training", "skill", "award", "other"]).optional(),
  expires_at: z.iso.datetime({ offset: true }).optional(),
  idempotency_key: z.uuid(),
}).strict();

// ...IssueDeps / IssueInput / IssueResult ตาม Interfaces...

const result = (r: CertRow): IssueResult => ({ id: r.id, cert_uid: r.cert_uid, status: r.status, tx_hash: r.tx_hash_issue, cid: r.ipfs_cid });
function sameIssuer(c: Caller, r: CertRow): IssueResult {
  if (r.issued_by !== c.id) throw new ApiError(409, "idempotency_conflict");
  return result(r);
}
const ready = (i: InstRow | null): i is InstRow & { wallet_address: string } => !!i && i.status === "approved" && !!i.wallet_address;

export async function createCertificate(c: Caller, authz: Authz, input: IssueInput, d: IssueDeps): Promise<IssueResult> {
  if (!(await authz.canIssue(input.institution_id))) throw new ApiError(403, "forbidden");
  const prior = await d.store.certByIdem(input.idempotency_key);
  if (prior) return sameIssuer(c, prior);

  const inst = await d.store.institution(input.institution_id);
  if (!ready(inst)) throw new ApiError(409, "institution_not_ready");

  const id = (d.newId ?? randomUUID)();
  const metadata = {
    recipient_name: input.recipient_name, activity_name: input.activity_name,
    institution_name: inst.name, issue_date: bangkokDate((d.now ?? (() => new Date()))()),
  };
  const bytes = await d.render(metadata, id);
  const row: NewCert = {
    id, cert_uid: certUidOf(id), institution_id: inst.id, issued_by: c.id,
    student_id: await d.store.studentIdByEmail(input.student_email), student_email: input.student_email,
    activity_name: input.activity_name, description: input.description ?? null, doc_hash: sha256Hex(bytes),
    file_url: `${inst.id}/${id}.pdf`, status: "pending", expires_at: input.expires_at ?? null,
    idempotency_key: input.idempotency_key, metadata,
    category: input.category ?? "other", mime_type: "application/pdf", contract_address: process.env.CONTRACT_ADDRESS ?? null,
  };
  if ((await d.store.insertCert(row)) === "duplicate") {
    const winner = await d.store.certByIdem(input.idempotency_key);
    if (!winner) throw new Error("idempotency race without a row");
    return sameIssuer(c, winner);
  }
  await d.store.audit({ actor_id: c.id, action: "certificate.create", target_type: "certificate", target_id: id });
  return finishIssue(
    { ...row, ipfs_cid: null, tx_hash_issue: null, tx_hash_revoke: null, revoke_reason: null, created_at: new Date().toISOString() },
    inst, d, bytes,
  );
}

export async function finishIssue(row: CertRow, inst: InstRow, d: IssueDeps, given?: Uint8Array): Promise<IssueResult> {
  try {
    const stored = given ? null : row.file_url ? await d.store.download(row.file_url) : null;
    const bytes = given ?? stored ?? (await d.render(row.metadata, row.id));
    if (sha256Hex(bytes) !== row.doc_hash) throw new Error("file hash mismatch");
    if (!stored && row.file_url) await d.store.upload(row.file_url, bytes);

    const cid = row.ipfs_cid ?? (await d.pin(bytes, `${row.id}.pdf`));
    if (!row.ipfs_cid) await d.store.updateCert(row.id, { ipfs_cid: cid });

    let txHash = row.tx_hash_issue;
    const v = await d.reg.verify(row.cert_uid);
    if (v.status === 0) {
      if (!inst.wallet_address) throw new Error("institution has no address");
      ({ txHash } = await d.send("issue", row.id, d.reg.issuePlan({
        certUid: row.cert_uid, docHash: docHashOf(row.doc_hash), ipfsCid: cid,
        issuer: inst.wallet_address, studentIdHash: studentHashOf(row.student_id, row.id),
      })));
    } else if (v.cert.docHash.toLowerCase() !== docHashOf(row.doc_hash)) {
      throw new Error("chain doc hash mismatch");
    }
    const status: CertStatus = row.student_id ? "verified" : "unclaimed";
    await d.store.updateCert(row.id, { status, tx_hash_issue: txHash, issued_at: new Date().toISOString() }, ["pending"]);
    await d.store.audit({ actor_id: row.issued_by, action: "certificate.issue", target_type: "certificate", target_id: row.id, meta: { tx_hash: txHash } });
    return { id: row.id, cert_uid: row.cert_uid, status, tx_hash: txHash, cid };
  } catch (e) {
    if (e instanceof ApiError && e.code === "chain_pending") throw e;
    console.error(`issue ${row.id} failed: ${scrub(e instanceof Error ? e.message : String(e))}`);
    await d.store.updateCert(row.id, { status: "failed" }, ["pending"]);
    throw new ApiError(502, "issue_failed");
  }
}

export async function retryCertificate(c: Caller, authz: Authz, certId: string, d: IssueDeps): Promise<IssueResult> {
  const row = await d.store.certById(certId);
  if (!row) throw new ApiError(404, "not_found");
  const isAdmin = await authz.isInstAdmin(row.institution_id);
  if (!isAdmin && !(row.issued_by === c.id && (await authz.canIssue(row.institution_id)))) throw new ApiError(403, "forbidden");
  if (row.status !== "failed") throw new ApiError(409, "not_retryable");
  if (await d.store.hasPendingTx(row.id)) throw new ApiError(409, "chain_pending");
  const inst = await d.store.institution(row.institution_id);
  if (!ready(inst)) throw new ApiError(409, "institution_not_ready");
  // Atomic claim: two concurrent retries cannot both send.
  if (!(await d.store.updateCert(row.id, { status: "pending" }, ["failed"]))) throw new ApiError(409, "not_retryable");
  await d.store.audit({ actor_id: c.id, action: "certificate.retry", target_type: "certificate", target_id: row.id });
  return finishIssue({ ...row, status: "pending" }, inst, d);
}
```

- [ ] **Step 4: routes** — `api/issue-certificate.ts`:

```ts
import { authzFor, requireUser } from "../src/lib/auth";
import { sendTx } from "../src/lib/chain";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { createCertificate, issueSchema } from "../src/lib/issue";
import { pinFile } from "../src/lib/pinata";
import { contractRegistry } from "../src/lib/registry";
import { renderCertificate } from "../src/lib/render";
import { supabaseStore } from "../src/lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`issue:${c.id}`, 20, 60);
  const parsed = issueSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  const r = await createCertificate(c, authzFor(c.token), parsed.data, {
    store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate,
  });
  return json(r, 201);
});

export { handle as POST, handle as OPTIONS };
```

`api/retry-chain-tx.ts`:

```ts
import { z } from "zod";
import { authzFor, requireUser } from "../src/lib/auth";
import { sendTx } from "../src/lib/chain";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { retryCertificate } from "../src/lib/issue";
import { pinFile } from "../src/lib/pinata";
import { contractRegistry } from "../src/lib/registry";
import { renderCertificate } from "../src/lib/render";
import { supabaseStore } from "../src/lib/store";

const schema = z.object({ certificate_id: z.uuid() }).strict();

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`retry:${c.id}`, 10, 60);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await retryCertificate(c, authzFor(c.token), parsed.data.certificate_id, {
    store: supabaseStore(), reg: contractRegistry(), send: sendTx, pin: pinFile, render: renderCertificate,
  }));
});

export { handle as POST, handle as OPTIONS };
```

- [ ] **Step 5: รัน → PASS + commit**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck`

```bash
git add apps/api/src/lib/issue.ts apps/api/src/lib/issue.test.ts apps/api/api/issue-certificate.ts apps/api/api/retry-chain-tx.ts
git commit -m "feat(api): issue-certificate and retry-chain-tx with idempotency and chain-first recovery"
```

---

### Task 5: revoke-certificate + approve-institution

**Files:**
- Create: `apps/api/src/lib/revoke.ts`, `apps/api/src/lib/revoke.test.ts`, `apps/api/api/revoke-certificate.ts`
- Create: `apps/api/src/lib/institution.ts`, `apps/api/src/lib/institution.test.ts`, `apps/api/api/approve-institution.ts`

**Interfaces:**
- Consumes: `Store`, `Registry`, `sendTx`, `Authz`, `Caller`, `requireRole`
- Produces:
  - `revokeSchema = z.object({ certificate_id: z.uuid(), reason: z.string().trim().min(1).max(500) }).strict()`
  - `revokeCertificate(c, authz, input, d: { store; reg; send }): Promise<{ id: string; status: "revoked"; tx_hash: string | null }>`
  - `approvalSchema = z.object({ institution_id: z.uuid(), approve: z.boolean(), reason: z.string().trim().max(500).optional() }).strict()`
  - `setInstitutionApproval(c, input, d: { store; reg; send; newAddress?: () => string }): Promise<{ id: string; status: "approved" | "suspended"; wallet_address: string | null; tx_hash: string | null }>`

กติกา revoke:
1. ไม่พบ → 404 `not_found`; สิทธิ์: `isInstAdmin(inst)` หรือ (`issued_by === c.id` และ `canIssue(inst)`) → else 403 `forbidden`
2. `status` ไม่ใช่ `verified`/`unclaimed` → 409 `not_revocable`; `hasPendingTx` → 409 `chain_pending`
3. บันทึก `revoke_reason` ก่อนส่ง (`updateCert(id, { revoke_reason }, ["verified","unclaimed"])`; false → 409 `not_revocable`) เพื่อให้ reconcile ไม่ทำเหตุผลหาย
4. `v = reg.verify(cert_uid)`: `v.status === 0` → `Error("certificate missing on-chain")` (→ 500); `v.cert.revoked` → ไม่ส่ง; อื่น ๆ → `send("revoke", id, reg.revokePlan(cert_uid))`
5. สำเร็จ → `updateCert(id, { status: "revoked", revoked_at, tx_hash_revoke }, ["verified","unclaimed"])` + audit `certificate.revoke` (meta ห้ามมี reason — อาจมีข้อมูลส่วนบุคคล)
6. `chain_pending` → โยนต่อ (status เดิม, reconcile เปลี่ยนเป็น revoked)

กติกา approve (route ตรวจ role `platform_admin`/`super_admin` ด้วย `requireRole`):
- approve=true: `addr = inst.wallet_address ?? claimInstWallet(id, newAddress())` (default `Wallet.createRandom().address`, D-022 — **ห้ามเก็บหรือ log กุญแจ**); `updateInstitution(id, { approved_by })`; ถ้า `!isApprovedIssuer(addr)` → `send("approve_issuer", id, issuerPlan(addr, true))`; แล้ว `updateInstitution(id, { status: "approved", approved_at })`, `closeRequests(id, "approved", c.id, undefined)`, audit `institution.approve`
- approve=false: ถ้ามี address และ `isApprovedIssuer` → `send("revoke_issuer", id, issuerPlan(addr, false))`; `updateInstitution(id, { status: "suspended" })`, `closeRequests(id, "suspended", c.id, reason)`, audit `institution.suspend`
- `chain_pending` → โยนต่อ (reconcile ตั้งสถานะ)

- [ ] **Step 1: เขียน `revoke.test.ts`**

```ts
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./handler";
import { certUidOf, type Registry, type Verdict } from "./registry";
import type { CertRow, Store } from "./store";
import { fakeStore } from "./testing";
import { revokeCertificate, revokeSchema } from "./revoke";

const ID = "22222222-2222-4222-8222-222222222222";
const caller = { id: "u-issuer", email: undefined, role: "educator" as const, otp: true, token: "t", authAt: 0 };
const base = { id: ID, cert_uid: certUidOf(ID), institution_id: "i1", issued_by: "u-issuer", status: "verified" } as CertRow;
const chain = (revoked: boolean, status: 0 | 1 | 2 = 1): Verdict => ({ status, cert: { docHash: "0x", studentIdHash: "0x", issuer: "0x", issuedAt: 1n, revoked, revokedAt: 0n, ipfsCid: "c" } });
const issuerOnly = { canIssue: async () => true, isInstAdmin: async () => false };
const input = { certificate_id: ID, reason: "ข้อมูลผิด" };

function setup(store: Partial<Store>, verdict = chain(false)) {
  const updates: unknown[][] = [];
  const reg = { verify: async () => verdict, revokePlan: vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xr", wait: async () => null }) })) } as unknown as Registry;
  const d = {
    store: fakeStore({ certById: async () => base, hasPendingTx: async () => false, updateCert: async (...a) => { updates.push(a); return true; }, audit: async () => {}, ...store }),
    reg,
    send: vi.fn(async () => ({ txHash: "0xr", gasUsed: 1n })),
  };
  return { d, updates };
}

describe("revokeSchema", () => {
  it("is strict and requires a reason", () => {
    expect(revokeSchema.safeParse({ certificate_id: ID, reason: "  " }).success).toBe(false);
    expect(revokeSchema.safeParse({ ...input, status: "revoked" }).success).toBe(false);
  });
});

describe("revokeCertificate", () => {
  it("issuer revokes own certificate: reason saved first, then tx, then revoked", async () => {
    const { d, updates } = setup({});
    expect(await revokeCertificate(caller, issuerOnly, input, d)).toEqual({ id: ID, status: "revoked", tx_hash: "0xr" });
    expect(updates[0]).toEqual([ID, { revoke_reason: "ข้อมูลผิด" }, ["verified", "unclaimed"]]);
    expect(d.send).toHaveBeenCalledWith("revoke", ID, expect.anything());
    expect(updates[1]).toEqual([ID, expect.objectContaining({ status: "revoked", tx_hash_revoke: "0xr" }), ["verified", "unclaimed"]]);
  });
  it("issuer cannot revoke another issuer's certificate", async () => {
    const { d } = setup({ certById: async () => ({ ...base, issued_by: "other" }) });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ status: 403 });
  });
  it("institution admin can revoke any certificate of the institution", async () => {
    const { d } = setup({ certById: async () => ({ ...base, issued_by: "other" }) });
    await expect(revokeCertificate(caller, { canIssue: async () => false, isInstAdmin: async () => true }, input, d)).resolves.toMatchObject({ status: "revoked" });
  });
  it("409 not_revocable for pending / failed / revoked rows", async () => {
    for (const status of ["pending", "failed", "revoked"] as const) {
      const { d } = setup({ certById: async () => ({ ...base, status }) });
      await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ code: "not_revocable" });
    }
  });
  it("409 chain_pending while another tx for it is pending", async () => {
    const { d } = setup({ hasPendingTx: async () => true });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ status: 409, code: "chain_pending" });
  });
  it("already revoked on-chain: no tx, DB catches up", async () => {
    const { d } = setup({}, chain(true, 2));
    await revokeCertificate(caller, issuerOnly, input, d);
    expect(d.send).not.toHaveBeenCalled();
  });
  it("chain_pending keeps the status (reason already stored)", async () => {
    const { d, updates } = setup({});
    d.send = vi.fn(async () => { throw new ApiError(503, "chain_pending"); });
    await expect(revokeCertificate(caller, issuerOnly, input, d)).rejects.toMatchObject({ code: "chain_pending" });
    expect(updates).toHaveLength(1);
  });
});
```

- [ ] **Step 2: เขียน `institution.test.ts`**

```ts
import { describe, expect, it, vi } from "vitest";
import type { Registry } from "./registry";
import type { InstRow } from "./store";
import { fakeStore } from "./testing";
import { approvalSchema, setInstitutionApproval } from "./institution";

const staff = { id: "u-staff", email: undefined, role: "platform_admin" as const, otp: true, token: "t", authAt: 0 };
const pending: InstRow = { id: "i1", name: "โรงเรียน", status: "pending", wallet_address: null, logo_url: null };
const ADDR = "0x" + "2".repeat(40);

function setup(inst: InstRow | null, approvedOnChain: boolean) {
  const calls: unknown[][] = [];
  const issuerPlan = vi.fn(() => ({ preflight: async () => 1n, send: async () => ({ hash: "0xa", wait: async () => null }) }));
  const reg = { isApprovedIssuer: async () => approvedOnChain, issuerPlan } as unknown as Registry;
  const d = {
    store: fakeStore({
      institution: async () => inst,
      claimInstWallet: async (_id, a) => { calls.push(["claim", a]); return a; },
      updateInstitution: async (...a) => { calls.push(["update", ...a]); },
      closeRequests: async (...a) => { calls.push(["close", ...a]); },
      audit: async () => {},
    }),
    reg, send: vi.fn(async () => ({ txHash: "0xa", gasUsed: 1n })), newAddress: () => ADDR,
  };
  return { d, calls, issuerPlan };
}

describe("approvalSchema", () => {
  it("is strict (no wallet_address / status from the client)", () => {
    expect(approvalSchema.safeParse({ institution_id: "00000000-0000-4000-8000-000000000000", approve: true, wallet_address: "0x" }).success).toBe(false);
  });
});

describe("setInstitutionApproval", () => {
  it("approve: creates an address once, approveIssuer on-chain, then marks approved and closes requests", async () => {
    const { d, calls, issuerPlan } = setup(pending, false);
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(calls[0]).toEqual(["claim", ADDR]);
    expect(issuerPlan).toHaveBeenCalledWith(ADDR, true);
    expect(d.send).toHaveBeenCalledWith("approve_issuer", "i1", expect.anything());
    expect(calls).toContainEqual(["update", "i1", expect.objectContaining({ status: "approved" })]);
    expect(calls).toContainEqual(["close", "i1", "approved", "u-staff", undefined]);
    expect(r).toEqual({ id: "i1", status: "approved", wallet_address: ADDR, tx_hash: "0xa" });
  });
  it("approve when already approved on-chain: no tx", async () => {
    const { d } = setup({ ...pending, wallet_address: ADDR }, true);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d);
    expect(d.send).not.toHaveBeenCalled();
  });
  it("suspend: revokeIssuer on-chain only if currently approved", async () => {
    const { d, issuerPlan } = setup({ ...pending, status: "approved", wallet_address: ADDR }, true);
    const r = await setInstitutionApproval(staff, { institution_id: "i1", approve: false, reason: "เอกสารไม่ครบ" }, d);
    expect(issuerPlan).toHaveBeenCalledWith(ADDR, false);
    expect(d.send).toHaveBeenCalledWith("revoke_issuer", "i1", expect.anything());
    expect(r.status).toBe("suspended");
  });
  it("reject a pending institution with no address: no tx", async () => {
    const { d } = setup(pending, false);
    await setInstitutionApproval(staff, { institution_id: "i1", approve: false }, d);
    expect(d.send).not.toHaveBeenCalled();
  });
  it("404 for an unknown institution", async () => {
    const { d } = setup(null, false);
    await expect(setInstitutionApproval(staff, { institution_id: "i1", approve: true }, d)).rejects.toMatchObject({ status: 404 });
  });
});
```

- [ ] **Step 3: รัน → FAIL** — `pnpm -C apps/api test -- revoke institution`

- [ ] **Step 4: เขียน `revoke.ts`**

```ts
import { z } from "zod";
import type { Authz, Caller } from "./auth";
import type { sendTx } from "./chain";
import { ApiError } from "./handler";
import type { Registry } from "./registry";
import type { CertStatus, Store } from "./store";

export const revokeSchema = z.object({ certificate_id: z.uuid(), reason: z.string().trim().min(1).max(500) }).strict();
type Deps = { store: Store; reg: Registry; send: typeof sendTx };
const LIVE: CertStatus[] = ["verified", "unclaimed"];

export async function revokeCertificate(c: Caller, authz: Authz, input: z.infer<typeof revokeSchema>, d: Deps) {
  const row = await d.store.certById(input.certificate_id);
  if (!row) throw new ApiError(404, "not_found");
  const isAdmin = await authz.isInstAdmin(row.institution_id);
  if (!isAdmin && !(row.issued_by === c.id && (await authz.canIssue(row.institution_id)))) throw new ApiError(403, "forbidden");
  if (!LIVE.includes(row.status)) throw new ApiError(409, "not_revocable");
  if (await d.store.hasPendingTx(row.id)) throw new ApiError(409, "chain_pending");
  // Reason first: if the tx outcome is uncertain, reconcile flips the status and the reason is already stored.
  if (!(await d.store.updateCert(row.id, { revoke_reason: input.reason }, LIVE))) throw new ApiError(409, "not_revocable");

  let txHash: string | null = null;
  const v = await d.reg.verify(row.cert_uid);
  if (v.status === 0) throw new Error("certificate missing on-chain");
  if (!v.cert.revoked) ({ txHash } = await d.send("revoke", row.id, d.reg.revokePlan(row.cert_uid)));

  await d.store.updateCert(row.id, { status: "revoked", revoked_at: new Date().toISOString(), tx_hash_revoke: txHash }, LIVE);
  await d.store.audit({ actor_id: c.id, action: "certificate.revoke", target_type: "certificate", target_id: row.id, meta: { tx_hash: txHash } });
  return { id: row.id, status: "revoked" as const, tx_hash: txHash };
}
```

- [ ] **Step 5: เขียน `institution.ts`**

```ts
import { Wallet } from "ethers";
import { z } from "zod";
import type { Caller } from "./auth";
import type { sendTx } from "./chain";
import { ApiError } from "./handler";
import type { Registry } from "./registry";
import type { Store } from "./store";

export const approvalSchema = z.object({ institution_id: z.uuid(), approve: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();
type Deps = { store: Store; reg: Registry; send: typeof sendTx; newAddress?: () => string };
// D-022: the institution address only identifies the issuer on-chain (custodial). The key is never stored.
const randomAddress = () => Wallet.createRandom().address;

export async function setInstitutionApproval(c: Caller, input: z.infer<typeof approvalSchema>, d: Deps) {
  const inst = await d.store.institution(input.institution_id);
  if (!inst) throw new ApiError(404, "not_found");
  let txHash: string | null = null;

  if (input.approve) {
    const addr = inst.wallet_address ?? (await d.store.claimInstWallet(inst.id, (d.newAddress ?? randomAddress)()));
    await d.store.updateInstitution(inst.id, { approved_by: c.id });
    if (!(await d.reg.isApprovedIssuer(addr))) ({ txHash } = await d.send("approve_issuer", inst.id, d.reg.issuerPlan(addr, true)));
    await d.store.updateInstitution(inst.id, { status: "approved", approved_at: new Date().toISOString() });
    await d.store.closeRequests(inst.id, "approved", c.id, undefined);
    await d.store.audit({ actor_id: c.id, action: "institution.approve", target_type: "institution", target_id: inst.id, meta: { tx_hash: txHash } });
    return { id: inst.id, status: "approved" as const, wallet_address: addr, tx_hash: txHash };
  }

  if (inst.wallet_address && (await d.reg.isApprovedIssuer(inst.wallet_address))) {
    ({ txHash } = await d.send("revoke_issuer", inst.id, d.reg.issuerPlan(inst.wallet_address, false)));
  }
  await d.store.updateInstitution(inst.id, { status: "suspended" });
  await d.store.closeRequests(inst.id, "suspended", c.id, input.reason);
  await d.store.audit({ actor_id: c.id, action: "institution.suspend", target_type: "institution", target_id: inst.id, meta: { tx_hash: txHash } });
  return { id: inst.id, status: "suspended" as const, wallet_address: inst.wallet_address, tx_hash: txHash };
}
```

- [ ] **Step 6: routes** — `api/revoke-certificate.ts`:

```ts
import { authzFor, requireUser } from "../src/lib/auth";
import { sendTx } from "../src/lib/chain";
import { rateLimit } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { contractRegistry } from "../src/lib/registry";
import { revokeCertificate, revokeSchema } from "../src/lib/revoke";
import { supabaseStore } from "../src/lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  await rateLimit(`revoke:${c.id}`, 20, 60);
  const parsed = revokeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await revokeCertificate(c, authzFor(c.token), parsed.data, { store: supabaseStore(), reg: contractRegistry(), send: sendTx }));
});

export { handle as POST, handle as OPTIONS };
```

`api/approve-institution.ts`:

```ts
import { requireRole, requireUser } from "../src/lib/auth";
import { sendTx } from "../src/lib/chain";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { approvalSchema, setInstitutionApproval } from "../src/lib/institution";
import { contractRegistry } from "../src/lib/registry";
import { supabaseStore } from "../src/lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const c = await requireUser(req, { reauth: true });
  requireRole(c, "platform_admin", "super_admin");
  const parsed = approvalSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "invalid_input");
  return json(await setInstitutionApproval(c, parsed.data, { store: supabaseStore(), reg: contractRegistry(), send: sendTx }));
});

export { handle as POST, handle as OPTIONS };
```

- [ ] **Step 7: รัน → PASS + commit**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck`

```bash
git add apps/api/src/lib/revoke.ts apps/api/src/lib/revoke.test.ts apps/api/src/lib/institution.ts apps/api/src/lib/institution.test.ts apps/api/api/revoke-certificate.ts apps/api/api/approve-institution.ts
git commit -m "feat(api): revoke-certificate and approve-institution routes"
```

---

### Task 6: verify-certificate (public)

**Files:**
- Create: `apps/api/src/lib/verify.ts`, `apps/api/src/lib/verify.test.ts`, `apps/api/api/verify-certificate.ts`

**Interfaces:**
- Consumes: `Store.publicCert`, `Registry.verify/verifyByHash`, `certUidOf`, `docHashOf`, `sha256Hex`, `clientIp`, `rateLimit`, `requireTurnstile`
- Produces:

```ts
export type VerifyStatus = "verified" | "unverified" | "revoked" | "expired";
export type VerifyQuery = { id: string } | { cert_uid: string } | { file: Uint8Array };
export type VerifyResult = {
  status: VerifyStatus;
  chain: { issuer: string; issued_at: string; revoked: boolean; ipfs_cid: string; contract_address: string } | null;
  certificate: PublicCert | null;
};
export const MAX_VERIFY_FILE = 4 * 1024 * 1024; // Vercel request body limit is 4.5 MB
export async function verifyCertificate(q: VerifyQuery, d: { store: Store; reg: Registry; now?: () => Date; contract?: string }): Promise<VerifyResult>;
```

กติกา: **อ่านเชนก่อนเสมอ** — chain status 0 → `{ status: "unverified", chain: null, certificate: null }` (ไม่เปิดข้อมูล DB ของใบที่ยังไม่ขึ้นเชน); 2 → `revoked`; 1 → `expired` ถ้า `expires_at < now` มิฉะนั้น `verified`; `certificate` จาก DB แสดงก็ต่อเมื่อ `doc_hash` ใน DB ตรงกับ `docHash` บนเชน (ไม่ตรง → `certificate: null` แต่สถานะยังตามเชน); ไฟล์ต้องขึ้นต้นด้วย `%PDF-` และ ≤ 4 MB → else `ApiError(400, "file_invalid")`

Route: POST เท่านั้น ไม่ต้อง `requireUser`; body JSON `{ id, turnstile }` หรือ `{ cert_uid, turnstile }` (strict) หรือ multipart `file` + `turnstile`; ลำดับ: `rateLimit("verify:<ip>", 30, 60)` → parse → `requireTurnstile(token, ip)` → `verifyCertificate`. หน้าเว็บ (W4) ต้องขอ Turnstile token ใหม่ทุกครั้งที่เรียก (token ใช้ได้ครั้งเดียว)

- [ ] **Step 1: เขียน `verify.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./crypto";
import { certUidOf, docHashOf, type Registry, type Verdict } from "./registry";
import type { PublicCert } from "./store";
import { fakeStore } from "./testing";
import { MAX_VERIFY_FILE, verifyCertificate } from "./verify";

const ID = "22222222-2222-4222-8222-222222222222";
const HASH = "ab".repeat(32);
const pub: PublicCert = {
  id: ID, cert_uid: certUidOf(ID), doc_hash: HASH, activity_name: "ค่าย", recipient_name: "สมหญิง",
  institution: { name: "โรงเรียน", logo_url: null }, issued_by_name: "ครู ก", issued_at: "2026-10-19T03:00:00Z",
  expires_at: null, ipfs_cid: "bafy", tx_hash_issue: "0xtx", tx_hash_revoke: null,
};
const onChain = (status: 0 | 1 | 2, docHash = docHashOf(HASH)): Verdict => ({
  status, cert: { docHash, studentIdHash: "0x" + "9".repeat(64), issuer: "0x" + "1".repeat(40), issuedAt: 1_760_000_000n, revoked: status === 2, revokedAt: 0n, ipfsCid: "bafy" },
});
function deps(v: Verdict, cert: PublicCert | null = pub, seen: string[] = []) {
  const reg = {
    verify: async (u: string) => { seen.push(`uid:${u}`); return v; },
    verifyByHash: async (h: string) => { seen.push(`hash:${h}`); return v; },
  } as unknown as Registry;
  return { store: fakeStore({ publicCert: async () => cert }), reg, now: () => new Date("2026-10-20T00:00:00Z"), contract: "0xC" };
}

describe("verifyCertificate", () => {
  it("by id: hashes the uuid to certUid and reads the chain", async () => {
    const seen: string[] = [];
    const r = await verifyCertificate({ id: ID }, deps(onChain(1), pub, seen));
    expect(seen).toEqual([`uid:${certUidOf(ID)}`]);
    expect(r.status).toBe("verified");
    expect(r.chain).toEqual({ issuer: "0x" + "1".repeat(40), issued_at: new Date(1_760_000_000_000).toISOString(), revoked: false, ipfs_cid: "bafy", contract_address: "0xC" });
    expect(r.certificate?.activity_name).toBe("ค่าย");
  });
  it("not on chain → unverified and no DB data even if a row exists", async () => {
    expect(await verifyCertificate({ id: ID }, deps(onChain(0)))).toEqual({ status: "unverified", chain: null, certificate: null });
  });
  it("chain revoked wins over DB", async () => {
    expect((await verifyCertificate({ id: ID }, deps(onChain(2)))).status).toBe("revoked");
  });
  it("expired when chain verified but expires_at has passed", async () => {
    expect((await verifyCertificate({ id: ID }, deps(onChain(1), { ...pub, expires_at: "2026-10-19T00:00:00Z" }))).status).toBe("expired");
  });
  it("hides DB data whose hash does not match the chain", async () => {
    const r = await verifyCertificate({ id: ID }, deps(onChain(1, docHashOf("cd".repeat(32)))));
    expect(r.status).toBe("verified");
    expect(r.certificate).toBeNull();
  });
  it("by file: sha256 of the bytes → verifyByHash", async () => {
    const file = new TextEncoder().encode("%PDF-1.7 x");
    const seen: string[] = [];
    await verifyCertificate({ file }, deps(onChain(1, docHashOf(sha256Hex(file))), { ...pub, doc_hash: sha256Hex(file) }, seen));
    expect(seen).toEqual([`hash:${docHashOf(sha256Hex(file))}`]);
  });
  it("rejects non-PDF and oversize files", async () => {
    await expect(verifyCertificate({ file: new TextEncoder().encode("PK zip") }, deps(onChain(1)))).rejects.toMatchObject({ code: "file_invalid" });
    const big = new Uint8Array(MAX_VERIFY_FILE + 1);
    big.set(new TextEncoder().encode("%PDF-"));
    await expect(verifyCertificate({ file: big }, deps(onChain(1)))).rejects.toMatchObject({ code: "file_invalid" });
  });
  it("never returns personal identifiers (no studentIdHash, ids or emails)", async () => {
    expect(JSON.stringify(await verifyCertificate({ id: ID }, deps(onChain(1))))).not.toMatch(/student|email|issued_by"|owner|9999/);
  });
});
```

- [ ] **Step 2: รัน → FAIL** — `pnpm -C apps/api test -- verify`

- [ ] **Step 3: เขียน `verify.ts`**

```ts
import { sha256Hex } from "./crypto";
import { ApiError } from "./handler";
import { certUidOf, docHashOf, type Registry, type Verdict } from "./registry";
import type { PublicCert, Store } from "./store";

// ...types + MAX_VERIFY_FILE ตาม Interfaces...
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export async function verifyCertificate(q: VerifyQuery, d: { store: Store; reg: Registry; now?: () => Date; contract?: string }): Promise<VerifyResult> {
  let v: Verdict;
  let by: { cert_uid: string } | { doc_hash: string };
  if ("file" in q) {
    if (q.file.length > MAX_VERIFY_FILE || !PDF_MAGIC.every((b, i) => q.file[i] === b)) throw new ApiError(400, "file_invalid");
    const hex = sha256Hex(q.file);
    v = await d.reg.verifyByHash(docHashOf(hex));
    by = { doc_hash: hex };
  } else {
    const uid = "id" in q ? certUidOf(q.id) : q.cert_uid.toLowerCase();
    v = await d.reg.verify(uid);
    by = { cert_uid: uid };
  }
  // The chain is the source of truth (§7): nothing from the DB is shown for a certificate the chain does not know.
  if (v.status === 0) return { status: "unverified", chain: null, certificate: null };

  const row = await d.store.publicCert(by);
  const certificate = row && docHashOf(row.doc_hash) === v.cert.docHash.toLowerCase() ? row : null;
  const now = (d.now ?? (() => new Date()))();
  const expired = certificate?.expires_at ? new Date(certificate.expires_at) < now : false;
  return {
    status: v.status === 2 ? "revoked" : expired ? "expired" : "verified",
    chain: {
      issuer: v.cert.issuer, issued_at: new Date(Number(v.cert.issuedAt) * 1000).toISOString(),
      revoked: v.cert.revoked, ipfs_cid: v.cert.ipfsCid, contract_address: d.contract ?? process.env.CONTRACT_ADDRESS ?? "",
    },
    certificate,
  };
}
```

(`certUidOf` คืน hex ตัวเล็ก และ issue เก็บค่านี้ลง `cert_uid` ตรงตัว จึงเทียบได้)

- [ ] **Step 4: route `api/verify-certificate.ts`**

```ts
import { z } from "zod";
import { clientIp, rateLimit, requireTurnstile } from "../src/lib/guards";
import { ApiError, json, withHandler } from "../src/lib/handler";
import { contractRegistry } from "../src/lib/registry";
import { supabaseStore } from "../src/lib/store";
import { MAX_VERIFY_FILE, type VerifyQuery, verifyCertificate } from "../src/lib/verify";

const bodySchema = z.union([
  z.object({ id: z.uuid(), turnstile: z.string() }).strict(),
  z.object({ cert_uid: z.string().regex(/^0x[0-9a-fA-F]{64}$/), turnstile: z.string() }).strict(),
]);

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  const ip = clientIp(req);
  await rateLimit(`verify:${ip}`, 30, 60);

  let q: VerifyQuery;
  let token: unknown;
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_VERIFY_FILE + 64 * 1024) throw new ApiError(400, "file_invalid");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    token = form?.get("turnstile");
    if (!(file instanceof File)) throw new ApiError(400, "file_invalid");
    q = { file: new Uint8Array(await file.arrayBuffer()) };
  } else {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError(400, "invalid_input");
    token = parsed.data.turnstile;
    q = "id" in parsed.data ? { id: parsed.data.id } : { cert_uid: parsed.data.cert_uid };
  }
  await requireTurnstile(token, ip);
  return json(await verifyCertificate(q, { store: supabaseStore(), reg: contractRegistry() }));
});

export { handle as POST, handle as OPTIONS };
```

- [ ] **Step 5: รัน → PASS + commit**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck`

```bash
git add apps/api/src/lib/verify.ts apps/api/src/lib/verify.test.ts apps/api/api/verify-certificate.ts
git commit -m "feat(api): public verify-certificate reading the chain first"
```

---

### Task 7: cron/reconcile-txs + docs/api.md

**Files:**
- Create: `apps/api/src/lib/reconcile.ts`, `apps/api/src/lib/reconcile.test.ts`, `apps/api/api/cron/reconcile-txs.ts`
- Create: `docs/api.md`

**Interfaces:**
- Consumes: `Store` (`pendingTxs`, `certById`, `institution`, `markTx`, `updateCert`, `updateInstitution`, `stalePendingCerts`, `hasPendingTx`), `Registry` (`verify`, `isApprovedIssuer`), `scrub`, `need`
- Produces:
  - `reconcileTxs(d: { store; reg; now? }): Promise<{ confirmed: number; failed: number; waiting: number; staleCerts: number }>`
  - `requireCronSecret(req: Request): void` (`timingSafeEqual` บน sha256 ของทั้งสองค่า; ไม่มี/ผิด → `ApiError(401, "unauthorized")`)

กติกา (ถามผลบนเชน ไม่ต้องรู้ว่า tx ไหน — ปิดได้แม้แถวไม่มี hash/nonce):
- ดึง `pendingTxs(120, 25)` (ค้าง > 2 นาที)
- `issue`: `verify(cert.cert_uid).status !== 0` → `markTx(confirmed)` + `updateCert(ref, { status: student_id ? "verified" : "unclaimed", tx_hash_issue: tx.tx_hash, issued_at }, ["pending"])`
- `revoke`: `verify(...).cert.revoked` → confirmed + `updateCert(ref, { status: "revoked", revoked_at, tx_hash_revoke: tx.tx_hash }, ["verified","unclaimed"])`
- `approve_issuer`: institution มี address และ `isApprovedIssuer` → confirmed + `updateInstitution({ status: "approved", approved_at })`
- `revoke_issuer`: `!isApprovedIssuer` → confirmed + `updateInstitution({ status: "suspended" })`
- ยังไม่เห็นผลบนเชนและค้าง > 15 นาที → `markTx(failed, "reconcile: no on-chain effect after 15 min")`; ถ้า `issue` → `updateCert(ref, { status: "failed" }, ["pending"])` (ผู้ออกกด "ลองใหม่" ได้; retry ถามเชนก่อนเสมอ จึงไม่ออกซ้ำถ้า tx เก่าขึ้นเชนทีหลัง)
- ยังไม่ถึง 15 นาที → `waiting++` ไม่เขียนอะไร
- `stalePendingCerts(900, 25)` ที่ `!hasPendingTx` → `failed` (ตายก่อนถึง `sendTx`)
- error ของแถวหนึ่งไม่หยุดแถวอื่น: `console.error(scrub(...))` แล้วทำต่อ

- [ ] **Step 1: เขียน `reconcile.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { ApiError } from "./handler";
import type { Registry, Verdict } from "./registry";
import type { CertRow, Store, TxRow } from "./store";
import { fakeStore } from "./testing";
import { reconcileTxs, requireCronSecret } from "./reconcile";

const NOW = new Date("2026-10-20T00:00:00Z");
const tx = (kind: TxRow["kind"], ageMin: number): TxRow => ({ id: `t-${kind}`, kind, ref_id: "r1", tx_hash: "0xh", nonce: 1, created_at: new Date(NOW.getTime() - ageMin * 60_000).toISOString() });
const cert = { id: "r1", cert_uid: "0xu", student_id: null, institution_id: "i1" } as CertRow;
const v = (status: 0 | 1 | 2, revoked = false): Verdict => ({ status, cert: { docHash: "0x", studentIdHash: "0x", issuer: "0x", issuedAt: 1n, revoked, revokedAt: 0n, ipfsCid: "" } });

function setup(txs: TxRow[], verdict: Verdict, approved = false, extra: Partial<Store> = {}) {
  const log: unknown[][] = [];
  const store = fakeStore({
    pendingTxs: async () => txs, certById: async () => cert,
    institution: async () => ({ id: "r1", name: "I", status: "pending", wallet_address: "0xa", logo_url: null }),
    markTx: async (...a) => { log.push(["markTx", ...a]); },
    updateCert: async (...a) => { log.push(["updateCert", ...a]); return true; },
    updateInstitution: async (...a) => { log.push(["updateInstitution", ...a]); },
    stalePendingCerts: async () => [], hasPendingTx: async () => false, ...extra,
  });
  const reg = { verify: async () => verdict, isApprovedIssuer: async () => approved } as unknown as Registry;
  return { d: { store, reg, now: () => NOW }, log };
}

describe("reconcileTxs", () => {
  it("issue seen on-chain → tx confirmed, certificate unclaimed with the tx hash", async () => {
    const { d, log } = setup([tx("issue", 5)], v(1));
    expect(await reconcileTxs(d)).toMatchObject({ confirmed: 1 });
    expect(log).toContainEqual(["markTx", "t-issue", expect.objectContaining({ status: "confirmed" })]);
    expect(log).toContainEqual(["updateCert", "r1", expect.objectContaining({ status: "unclaimed", tx_hash_issue: "0xh" }), ["pending"]]);
  });
  it("issue not on chain after 15 min → tx failed, certificate failed", async () => {
    const { d, log } = setup([tx("issue", 16)], v(0));
    expect(await reconcileTxs(d)).toMatchObject({ failed: 1 });
    expect(log).toContainEqual(["updateCert", "r1", { status: "failed" }, ["pending"]]);
  });
  it("issue not on chain yet but young → waiting, nothing written", async () => {
    const { d, log } = setup([tx("issue", 5)], v(0));
    expect(await reconcileTxs(d)).toMatchObject({ waiting: 1 });
    expect(log).toEqual([]);
  });
  it("revoke seen on-chain → certificate revoked", async () => {
    const { d, log } = setup([tx("revoke", 5)], v(2, true));
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateCert", "r1", expect.objectContaining({ status: "revoked", tx_hash_revoke: "0xh" }), ["verified", "unclaimed"]]);
  });
  it("approve_issuer seen on-chain → institution approved", async () => {
    const { d, log } = setup([tx("approve_issuer", 5)], v(0), true);
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateInstitution", "r1", expect.objectContaining({ status: "approved" })]);
  });
  it("revoke_issuer seen on-chain → institution suspended", async () => {
    const { d, log } = setup([tx("revoke_issuer", 5)], v(0), false);
    await reconcileTxs(d);
    expect(log).toContainEqual(["updateInstitution", "r1", { status: "suspended" }]);
  });
  it("a row with no tx hash / nonce is still settled from chain state", async () => {
    const { d } = setup([{ ...tx("issue", 20), tx_hash: null, nonce: null }], v(0));
    expect(await reconcileTxs(d)).toMatchObject({ failed: 1 });
  });
  it("stale pending certificates without a pending tx → failed", async () => {
    const { d, log } = setup([], v(0), false, { stalePendingCerts: async () => [cert] });
    expect(await reconcileTxs(d)).toMatchObject({ staleCerts: 1 });
    expect(log).toContainEqual(["updateCert", "r1", { status: "failed" }, ["pending"]]);
  });
  it("one bad row does not stop the others", async () => {
    let n = 0;
    const { d } = setup([tx("issue", 5), { ...tx("issue", 5), id: "t2" }], v(1), false, {
      certById: async () => { if (n++ === 0) throw new Error("boom"); return cert; },
    });
    expect(await reconcileTxs(d)).toMatchObject({ confirmed: 1 });
  });
});

describe("requireCronSecret", () => {
  it("accepts the exact secret and rejects anything else", () => {
    process.env.CRON_SECRET = "s3cret";
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "s3cret" } }))).not.toThrow();
    expect(() => requireCronSecret(new Request("http://x", { headers: { "x-cron-secret": "nope" } }))).toThrow(ApiError);
    expect(() => requireCronSecret(new Request("http://x"))).toThrow(ApiError);
  });
});
```

- [ ] **Step 2: รัน → FAIL** — `pnpm -C apps/api test -- reconcile`

- [ ] **Step 3: เขียน `reconcile.ts`**

```ts
import { createHash, timingSafeEqual } from "node:crypto";
import { scrub } from "./chain";
import { need } from "./env";
import { ApiError } from "./handler";
import type { Registry } from "./registry";
import type { Store, TxRow } from "./store";

const FAIL_AFTER_MS = 15 * 60_000;
const digest = (s: string) => createHash("sha256").update(s).digest();

export function requireCronSecret(req: Request): void {
  const got = req.headers.get("x-cron-secret");
  if (!got || !timingSafeEqual(digest(got), digest(need("CRON_SECRET")))) throw new ApiError(401, "unauthorized");
}

type Deps = { store: Store; reg: Registry; now?: () => Date };

/** Has this tx's effect reached the chain? The chain, not the receipt, is the truth — works for rows without a hash. */
async function landed(t: TxRow, d: Deps): Promise<boolean> {
  if (t.kind === "issue" || t.kind === "revoke") {
    const cert = await d.store.certById(t.ref_id);
    if (!cert) return false;
    const v = await d.reg.verify(cert.cert_uid);
    return t.kind === "issue" ? v.status !== 0 : v.cert.revoked;
  }
  const inst = await d.store.institution(t.ref_id);
  if (!inst?.wallet_address) return false;
  const approved = await d.reg.isApprovedIssuer(inst.wallet_address);
  return t.kind === "approve_issuer" ? approved : !approved;
}

async function settle(t: TxRow, d: Deps, at: string): Promise<void> {
  await d.store.markTx(t.id, { status: "confirmed", confirmed_at: at });
  if (t.kind === "issue") {
    const cert = await d.store.certById(t.ref_id);
    await d.store.updateCert(t.ref_id, { status: cert?.student_id ? "verified" : "unclaimed", tx_hash_issue: t.tx_hash, issued_at: at }, ["pending"]);
  } else if (t.kind === "revoke") {
    await d.store.updateCert(t.ref_id, { status: "revoked", revoked_at: at, tx_hash_revoke: t.tx_hash }, ["verified", "unclaimed"]);
  } else if (t.kind === "approve_issuer") {
    await d.store.updateInstitution(t.ref_id, { status: "approved", approved_at: at });
  } else {
    await d.store.updateInstitution(t.ref_id, { status: "suspended" });
  }
}

// ponytail: no automatic nonce-gap repair. A burned-but-unfilled nonce stalls later txs; they fail here after 15 min
// and retry resends with a fresh nonce. If gaps recur, add detection (chain nonce vs lowest pending nonce) here.
export async function reconcileTxs(d: Deps) {
  const now = (d.now ?? (() => new Date()))();
  const at = now.toISOString();
  const out = { confirmed: 0, failed: 0, waiting: 0, staleCerts: 0 };
  for (const t of await d.store.pendingTxs(120, 25)) {
    try {
      if (await landed(t, d)) {
        await settle(t, d, at);
        out.confirmed++;
      } else if (now.getTime() - new Date(t.created_at).getTime() > FAIL_AFTER_MS) {
        await d.store.markTx(t.id, { status: "failed", error: "reconcile: no on-chain effect after 15 min" });
        if (t.kind === "issue") await d.store.updateCert(t.ref_id, { status: "failed" }, ["pending"]);
        out.failed++;
      } else {
        out.waiting++;
      }
    } catch (e) {
      console.error(`reconcile ${t.id}: ${scrub(e instanceof Error ? e.message : String(e))}`);
    }
  }
  for (const c of await d.store.stalePendingCerts(900, 25)) {
    if (await d.store.hasPendingTx(c.id)) continue;
    await d.store.updateCert(c.id, { status: "failed" }, ["pending"]);
    out.staleCerts++;
  }
  return out;
}
```

- [ ] **Step 4: route `api/cron/reconcile-txs.ts`**

```ts
import { ApiError, json, withHandler } from "../../src/lib/handler";
import { reconcileTxs, requireCronSecret } from "../../src/lib/reconcile";
import { contractRegistry } from "../../src/lib/registry";
import { supabaseStore } from "../../src/lib/store";

const handle = withHandler(async (req) => {
  if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
  requireCronSecret(req);
  return json(await reconcileTxs({ store: supabaseStore(), reg: contractRegistry() }));
});

export { handle as POST };
```

- [ ] **Step 5: `docs/api.md`** — ตารางทุก route ของ W2 (path, method, ใครเรียกได้, input, output, error code ที่เป็นไปได้) + ส่วน "ตั้ง cron" ให้ผู้ใช้ทำเองใน Supabase SQL Editor (D-008; secret อยู่ใน Vault ไม่อยู่ใน git):

```sql
-- รันครั้งเดียวต่อ project (ผู้ใช้ทำเอง — ห้าม commit ค่าจริง)
select vault.create_secret('<CRON_SECRET>', 'cron_secret');
select vault.create_secret('https://<certchain-api>.vercel.app', 'api_url');
select cron.schedule('reconcile-txs', '*/2 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'api_url') || '/api/cron/reconcile-txs',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
  );
$$);
```

(ถ้า `pg_cron` / `pg_net` ยังไม่เปิด: Dashboard → Database → Extensions เปิดทั้งสอง)

- [ ] **Step 6: รัน → PASS + commit**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck`

```bash
git add apps/api/src/lib/reconcile.ts apps/api/src/lib/reconcile.test.ts apps/api/api/cron/reconcile-txs.ts docs/api.md
git commit -m "feat(api): reconcile pending chain txs from on-chain state"
```

---

### Task 8: demo-e2e (checkpoint W2) + เอกสาร

**Files:**
- Create: `apps/api/scripts/demo-e2e.ts`
- Modify: `apps/api/package.json` (script `demo:e2e`), `PROGRESS.md`, `docs/contract.md`

**Interfaces:**
- Consumes: handler `POST` ของทุก route ใน Task 4–7 (import ตรง ไม่ผ่าน HTTP), `admin()`, `need()`, `scrub()`

ต้องมีก่อนรัน (ผู้ใช้ทำ = Task 7 ของ W1): `.env` ครบ, contract deploy แล้ว, `init-chain` แล้ว, system wallet มี Sepolia ETH, seed super admin แล้ว

- [ ] **Step 1: เขียน `demo-e2e.ts`**

```ts
// W2 checkpoint: approve → issue → verify ✅ → revoke → verify ❌ on Sepolia, in one run.
//   pnpm -C apps/api demo:e2e [--allow-remote]
// Calls the route handlers in-process with real Supabase / Pinata / Sepolia. Prints only public values.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin } from "../src/lib/auth";
import { scrub } from "../src/lib/chain";
import { need } from "../src/lib/env";

// Cloudflare's documented always-pass test secret: a script cannot solve a real challenge. Affects this process only.
process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";

if (!/localhost|127\.0\.0\.1/.test(need("SUPABASE_URL")) && !process.argv.includes("--allow-remote")) {
  console.error("refusing to run against a remote Supabase without --allow-remote");
  process.exit(1);
}

const db = admin();
const anon = createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), { auth: { persistSession: false } });

async function ensureUser(email: string): Promise<string> {
  const found = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (found.data) return found.data.id as string;
  const { data, error } = await db.auth.admin.createUser({
    email, email_confirm: true, user_metadata: { role: "educator", first_name: "ผู้ออก", last_name: "ทดสอบ", position: "ครู" },
  });
  if (error) throw new Error("create demo user failed");
  return data.user.id;
}

/** Fresh emailed-link session (amr magiclink, timestamp now) — satisfies otp + reauth. Dev/demo only. */
async function session(email: string): Promise<string> {
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) throw new Error("generateLink failed");
  const v = await anon.auth.verifyOtp({ type: "magiclink", token_hash: data.properties.hashed_token });
  if (v.error || !v.data.session) throw new Error("verifyOtp failed");
  return v.data.session.access_token;
}

async function call(path: string, token: string | null, body: unknown, extra: Record<string, string> = {}) {
  const mod = (await import(`../api/${path}.ts`)) as { POST: (r: Request) => Promise<Response> };
  const res = await mod.POST(new Request(`http://local/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra },
    body: JSON.stringify(body),
  }));
  const json = (await res.json()) as Record<string, unknown>;
  console.log(`${path.padEnd(22)} ${res.status} ${JSON.stringify(json)}`);
  return { status: res.status, json };
}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  console.log(`  ✔ ${what}`);
}

async function main() {
  const issuerEmail = "demo-issuer@certchain.test";
  const issuerId = await ensureUser(issuerEmail);
  await db.from("profiles").update({ role: "institution_admin" }).eq("id", issuerId);

  const inst = await db.from("institutions")
    .insert({ owner_id: issuerId, name: `สถาบันทดสอบ e2e ${new Date().toISOString().slice(0, 16)}`, address: "-", status: "pending" })
    .select("id").single();
  if (inst.error) throw new Error("create institution failed");
  const instId = inst.data.id as string;
  await db.from("institution_members").insert({ institution_id: instId, user_id: issuerId, member_role: "owner", status: "active", joined_at: new Date().toISOString() });
  await db.from("verification_requests").insert({ institution_id: instId });

  const staff = await session(need("SUPER_ADMIN_EMAIL"));
  const a = await call("approve-institution", staff, { institution_id: instId, approve: true });
  check(a.status === 200 && a.json.status === "approved", "institution approved on-chain");

  const issuer = await session(issuerEmail);
  const i = await call("issue-certificate", issuer, {
    institution_id: instId, recipient_name: "สมหญิง ใจดี", activity_name: "ค่ายทดสอบระบบ",
    student_email: `recipient-${Date.now()}@certchain.test`, idempotency_key: randomUUID(),
  });
  check(i.status === 201 && i.json.status === "unclaimed", "certificate issued (recipient has no account → unclaimed)");
  const certId = String(i.json.id);

  const v1 = await call("verify-certificate", null, { id: certId, turnstile: "XXXX.DUMMY.TOKEN.XXXX" });
  check(v1.json.status === "verified", "verify → verified ✅");

  const r = await call("revoke-certificate", issuer, { certificate_id: certId, reason: "ทดสอบการเพิกถอน" });
  check(r.status === 200 && r.json.status === "revoked", "certificate revoked on-chain");

  const v2 = await call("verify-certificate", null, { id: certId, turnstile: "XXXX.DUMMY.TOKEN.XXXX" });
  check(v2.json.status === "revoked", "verify → revoked ❌");

  const txs = await db.from("chain_txs").select("kind,tx_hash,gas_used,status").in("ref_id", [instId, certId]).order("created_at");
  console.table(txs.data);
  console.log(`Etherscan: ${process.env.VITE_CHAIN_EXPLORER ?? "https://sepolia.etherscan.io"}/tx/<tx_hash>`);
}

main().catch((e: unknown) => {
  console.error(scrub(e instanceof Error ? e.message : String(e)));
  process.exit(1);
});
```

`apps/api/package.json` เพิ่ม: `"demo:e2e": "tsx --env-file-if-exists=../../.env scripts/demo-e2e.ts"`

ถ้า route ตอบ 503 `chain_pending` (Sepolia ช้ากว่า 20 วิ): รอ 2 นาทีแล้วเรียก `call("cron/reconcile-txs", null, {}, { "x-cron-secret": need("CRON_SECRET") })` แล้วรันใหม่ทั้ง script (สถาบัน/ใบใหม่ทุกรอบ) — **ห้ามเพิ่ม loop ส่ง tx ซ้ำใน script**

- [ ] **Step 2: typecheck + test** — `pnpm -C apps/api typecheck && pnpm -C apps/api test` (script ไม่มี unit test — ตัวมันเองคือ integration test)

- [ ] **Step 3: (ผู้ใช้ หลังทำ Task 7 ของ W1) รันบน Sepolia**

```bash
pnpm -C apps/api demo:e2e --allow-remote
```

Expected: ✔ ครบ 5 บรรทัด + ตาราง `chain_txs` (approve_issuer, issue, revoke = confirmed พร้อม gas_used)

- [ ] **Step 4: เอกสาร** — `docs/contract.md`: เพิ่มตาราง "Gas บน Sepolia (demo-e2e)" จาก `chain_txs` + ลิงก์ Etherscan ของ 3 tx; `PROGRESS.md`: W2 ✅ + รายการที่เลื่อน (create-wallet, nonce-gap repair, notify ผู้รับ); ตรวจ `THESIS_MAP.md` ว่าวัตถุดิบบทผลทดสอบ/สถาปัตยกรรม API ครบ (เตือนผู้ใช้ถ้าขาด)

- [ ] **Step 5: Commit**

```bash
git add apps/api/scripts/demo-e2e.ts apps/api/package.json PROGRESS.md docs/contract.md
git commit -m "test(api): W2 end-to-end demo on Sepolia, record gas and progress"
```

---

## Checkpoint W2 (25 ต.ค.) — ต้องรอผู้ใช้ยืนยัน
1. `pnpm typecheck && pnpm test && pnpm test:scripts && pnpm audit:gate && pnpm db:test` ผ่าน
2. `demo:e2e` ✔ ครบใน run เดียวบน Sepolia
3. เปิด tx ทั้ง 3 รายการบน Etherscan ได้
4. PDF ตัวอย่างอ่านภาษาไทยถูก (ด่าน Task 2 Step 7)
