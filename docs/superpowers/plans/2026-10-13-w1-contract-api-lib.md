# W1 (14–18 ต.ค.) — Contract + API lib Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ปิด W1 ของ spec `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` — `CertificateRegistry` พร้อม test ≥ 90% และ script deploy, และ lib ฝั่ง `apps/api` (เข้ารหัสกุญแจ, ตรวจผู้เรียก, rate limit, Turnstile, IPFS, ส่งธุรกรรม) ที่ route ของ W2 ใช้ต่อ

**Architecture:** Hardhat 2 ใน `contracts/` (โครงมีแล้ว), ABI export เป็นไฟล์ TS ใน `apps/api/src/lib/`; lib ทุกไฟล์ใน `apps/api/src/lib/` เป็นฟังก์ชันเล็กที่รับ dependency (Supabase client, `fetch`) เป็นพารามิเตอร์ default เพื่อให้ unit test ด้วย fake ได้โดยไม่ต่อเน็ต; route ใช้ `withHandler` เดิม (`ApiError` → `{ error: code }`)

**Tech Stack:** Solidity 0.8.24, Hardhat 2.29 + toolbox 5 (ethers v6, chai 4, solidity-coverage), OpenZeppelin 5, Node 24 (Vercel) + TypeScript ~6.0, Vitest 5, `@supabase/supabase-js` 2, `ethers` 6, `node:crypto`

## Global Constraints

- บนเชนเก็บเฉพาะค่าที่ไม่ระบุตัวตน: `docHash` (sha256), `ipfsCid`, `issuer` address, `keccak256(student uuid)` — **ไม่เก็บข้อความ/ชื่อ/อีเมล** (D-019)
- ระบบ custodial: owner ของ contract = system wallet; ทุก tx ส่งโดย system wallet (DECISIONS #3)
- `issueBatch` มี, ไม่เกิน 50 รายการ (DECISIONS #4); ไม่มี `expires_at` บนเชน (#5)
- API ตอบ error เป็น `{ error: code }` ผ่าน `ApiError` เท่านั้น — ข้อความ error ภายในห้ามมี secret (key, RPC URL, JWT)
- Private key ไม่ออกนอก `apps/api` และไม่ถูก log; `WALLET_ENC_KEY` = 32 bytes hex
- ฟังก์ชัน/ตาราง DB ใหม่ต้อง grant เอง (D-015) — แผนนี้ไม่สร้าง object DB ใหม่
- TypeScript strict, ห้าม `any`; ทุก lib ต้องมี unit test ที่ไม่เรียกเน็ต
- Commit: Conventional Commits ภาษาอังกฤษ + `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; ห้าม commit `.env*` (ยกเว้น `.env.example`) และ `.superpowers/`
- PR ต้องผ่าน `pnpm typecheck && pnpm test && pnpm test:scripts && pnpm audit:gate && pnpm db:test`

---

## File Structure

```
DECISIONS.md                                   ← D-018 (MVP scope), D-019 (contract)
PROGRESS.md                                    ← สถานะ + backlog MVP
contracts/contracts/CertificateRegistry.sol
contracts/test/CertificateRegistry.test.ts
contracts/scripts/deploy.ts                    ← deploy (owner = system wallet)
contracts/scripts/export-abi.ts                ← เขียน apps/api/src/lib/registryAbi.ts
contracts/package.json                         ← scripts: coverage, gas, deploy:sepolia, export-abi
docs/contract.md                               ← ฟังก์ชัน + ตาราง gas (วัตถุดิบเล่มบท 3–4)
apps/api/package.json                          ← + ethers
apps/api/src/lib/env.ts           + env.test.ts
apps/api/src/lib/crypto.ts        + crypto.test.ts
apps/api/src/lib/auth.ts          + auth.test.ts
apps/api/src/lib/guards.ts        + guards.test.ts   (rate limit + Turnstile + client IP)
apps/api/src/lib/pinata.ts        + pinata.test.ts
apps/api/src/lib/registryAbi.ts                ← generated
apps/api/src/lib/chain.ts         + chain.test.ts
apps/api/scripts/init-chain-state.ts           ← ตั้ง system_wallet_state หลัง deploy
```

---

### Task 1: บันทึกการตัดสินใจ D-018/D-019 + PROGRESS

**Files:**
- Modify: `DECISIONS.md`, `PROGRESS.md`

**Interfaces:**
- Produces: D-018, D-019 ที่ task อื่นอ้าง

- [ ] **Step 1: เพิ่ม 2 แถวท้ายตาราง "การตัดสินใจระหว่างทาง" ใน `DECISIONS.md`** (ต่อจาก D-017; คงรูปแบบ 6 คอลัมน์)

```markdown
| D-018 | 2026-10-13 | Scope + เวลา | MVP เดโมบน prod ภายใน 16 พ.ย. 2569 ตาม `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md` (ผู้ใช้คนเดียว ~100 ชม., เพื่อน = โบนัส, fullstack ทีละฟีเจอร์, template ใบรับรองตายตัว 1 แบบ) — แทน D-003 ช่วงก่อน 16 พ.ย. | ทำเต็ม Phase 0–10 ก่อน 16 พ.ย.: ~200 ชม. ไม่ทัน | WORKFLOW (ลำดับ/เวลา), PROGRESS |
| D-019 | 2026-10-13 | Contract | owner ตั้งผ่าน constructor = system wallet (deployer ≠ owner); `revokeCertificate(certUid)` ไม่เก็บเหตุผลบนเชน (เหตุผลอยู่ใน DB `certificates.revoke_reason`); ตรวจค่า 0 ทุกพารามิเตอร์; `issueBatch` ≤ 50 | เก็บ `revokeReason` string บนเชน (§6): ข้อความอิสระอาจมีข้อมูลส่วนบุคคล ลบไม่ได้ และเปลือง gas; owner = deployer แล้ว transfer: เพิ่ม tx และช่วงที่ owner ผิดตัว | PROJECT_PLAN §6, `docs/contract.md` |
```

- [ ] **Step 2: เพิ่มแถวใน Deviation Log ของ `DECISIONS.md`**

```markdown
| 2026-10-13 | `revokeCertificate(certUid, reason)` + `revokeReason` ใน struct (§6) | `revokeCertificate(certUid)`; เหตุผลเก็บใน DB | D-019 | ✅ หมายเหตุ §6 |
```

และเพิ่มบรรทัดใต้โค้ด §6 ใน `PROJECT_PLAN.md` (ก่อนบรรทัด `หมายเหตุ: ถ้าอาจารย์ต้องการ...`):

```markdown
> **อัปเดต 2026-10-13 (D-019):** ของจริงไม่เก็บ `revokeReason` บนเชน และรับ owner ผ่าน constructor — ดู `contracts/contracts/CertificateRegistry.sol`
```

- [ ] **Step 3: ปรับ `PROGRESS.md` ส่วน "🎯 สถานะปัจจุบัน"** ให้เป็น:

```markdown
- **Phase:** W1 ของ MVP (spec `docs/superpowers/specs/2026-10-13-mvp-timeline-design.md`) — ปิด Phase 0–1 + Phase 2 contract + lib ของ API
- **กำลังทำ:** แผน `docs/superpowers/plans/2026-10-13-w1-contract-api-lib.md`
- **งานถัดไป (ทำทันทีเมื่อเปิด session):** `git fetch` + review งานเพื่อน → 👤 A1–A2 (บัญชี, `supabase db push`, ตั้ง Auth) ถ้ายังไม่เสร็จ → task ถัดไปในแผน W1
- **เป้าหมาย freeze:** 16 พ.ย. 2569 — เดโมบน prod
```

และเพิ่มบรรทัดบนสุดของ Changelog: ``- `2026-10-13` spec MVP ถึง 16 พ.ย. (D-018) + แผน W1``

- [ ] **Step 4: Commit**

```bash
git add DECISIONS.md PROGRESS.md PROJECT_PLAN.md
git commit -m "docs: record MVP scope (D-018) and contract decisions (D-019)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `CertificateRegistry.sol` + test (coverage ≥ 90%)

**Files:**
- Create: `contracts/contracts/CertificateRegistry.sol`, `contracts/test/CertificateRegistry.test.ts`
- Modify: `contracts/package.json` (scripts), `contracts/tsconfig.json` (include test)

**Interfaces:**
- Produces (ABI ที่ `apps/api` ใช้):
  - `constructor(address initialOwner)`
  - `approveIssuer(address)`, `revokeIssuer(address)` — onlyOwner
  - `issueCertificate(bytes32 certUid, bytes32 docHash, string ipfsCid, address issuer, bytes32 studentIdHash)` — onlyOwner
  - `issueBatch(bytes32[] certUids, bytes32[] docHashes, string[] cids, address issuer, bytes32[] studentIdHashes)` — onlyOwner, ≤ 50
  - `revokeCertificate(bytes32 certUid)` — onlyOwner
  - `verify(bytes32 certUid) view returns (uint8 status, Certificate c)` / `verifyByHash(bytes32 docHash)` — status 0 = ไม่พบ, 1 = ตรวจสอบแล้ว, 2 = ถูกเพิกถอน (ใบถูกเพิกถอน หรือสถาบันถูกยกเลิกสิทธิ์)
  - `struct Certificate { bytes32 docHash; string ipfsCid; address issuer; bytes32 studentIdHash; uint64 issuedAt; bool revoked; uint64 revokedAt; }`
  - events `IssuerApproved(address indexed)`, `IssuerRevoked(address indexed)`, `CertificateIssued(bytes32 indexed certUid, address indexed issuer, bytes32 docHash, string ipfsCid)`, `CertificateRevoked(bytes32 indexed certUid)`
  - custom errors: `ZeroValue()`, `IssuerNotApproved()`, `CertificateExists()`, `HashExists()`, `NotFound()`, `AlreadyRevoked()`, `BadBatch()`

- [ ] **Step 1: scripts + tsconfig**

`contracts/package.json` ส่วน `"scripts"`:

```json
"scripts": {
  "build": "hardhat compile",
  "test": "hardhat test",
  "coverage": "hardhat coverage",
  "gas": "REPORT_GAS=true hardhat test",
  "deploy:sepolia": "hardhat run scripts/deploy.ts --network sepolia",
  "export-abi": "hardhat compile && ts-node scripts/export-abi.ts",
  "gen-wallets": "hardhat run scripts/gen-wallets.ts"
}
```

ใน `contracts/tsconfig.json` เพิ่ม `"include": ["hardhat.config.ts", "scripts", "test"]` (ระดับเดียวกับ `compilerOptions`)

- [ ] **Step 2: เขียน test ก่อน**

`contracts/test/CertificateRegistry.test.ts`:

```ts
import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const id = (s: string) => ethers.id(s); // keccak256 of utf8 → bytes32
const ZERO = ethers.ZeroHash;

async function deploy() {
  const [deployer, system, issuer, other] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("CertificateRegistry", deployer);
  const reg = await Registry.deploy(system.address);
  return { reg, deployer, system, issuer, other };
}

async function withIssuer() {
  const f = await deploy();
  await f.reg.connect(f.system).approveIssuer(f.issuer.address);
  return f;
}

async function withCert() {
  const f = await withIssuer();
  await f.reg.connect(f.system).issueCertificate(id("c1"), id("h1"), "cid1", f.issuer.address, id("s1"));
  return f;
}

describe("CertificateRegistry", () => {
  describe("ownership", () => {
    it("sets the owner from the constructor, not the deployer", async () => {
      const { reg, system } = await loadFixture(deploy);
      expect(await reg.owner()).to.equal(system.address);
    });
    it("rejects a zero owner", async () => {
      const Registry = await ethers.getContractFactory("CertificateRegistry");
      await expect(Registry.deploy(ethers.ZeroAddress)).to.be.reverted;
    });
  });

  describe("issuers", () => {
    it("owner approves and revokes with events", async () => {
      const { reg, system, issuer } = await loadFixture(deploy);
      await expect(reg.connect(system).approveIssuer(issuer.address))
        .to.emit(reg, "IssuerApproved").withArgs(issuer.address);
      expect(await reg.approvedIssuers(issuer.address)).to.equal(true);
      await expect(reg.connect(system).revokeIssuer(issuer.address))
        .to.emit(reg, "IssuerRevoked").withArgs(issuer.address);
      expect(await reg.approvedIssuers(issuer.address)).to.equal(false);
    });
    it("non-owner (even the deployer) cannot approve or revoke", async () => {
      const { reg, deployer, issuer } = await loadFixture(deploy);
      await expect(reg.connect(deployer).approveIssuer(issuer.address))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
      await expect(reg.connect(deployer).revokeIssuer(issuer.address))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
    it("rejects the zero address", async () => {
      const { reg, system } = await loadFixture(deploy);
      await expect(reg.connect(system).approveIssuer(ethers.ZeroAddress))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
    });
  });

  describe("issueCertificate", () => {
    it("stores the certificate and emits", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h1"), "cid1", issuer.address, id("s1")))
        .to.emit(reg, "CertificateIssued").withArgs(id("c1"), issuer.address, id("h1"), "cid1");
      expect(await reg.hashToCertUid(id("h1"))).to.equal(id("c1"));
      const [status, c] = await reg.verify(id("c1"));
      expect(status).to.equal(1n);
      expect(c.docHash).to.equal(id("h1"));
      expect(c.ipfsCid).to.equal("cid1");
      expect(c.issuer).to.equal(issuer.address);
      expect(c.studentIdHash).to.equal(id("s1"));
      expect(c.revoked).to.equal(false);
    });
    it("reverts on duplicate certUid", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h2"), "cid2", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "CertificateExists");
    });
    it("reverts on duplicate docHash", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      await expect(reg.connect(system).issueCertificate(id("c2"), id("h1"), "cid2", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "HashExists");
    });
    it("reverts for a non-approved issuer", async () => {
      const { reg, system, other } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h1"), "cid1", other.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "IssuerNotApproved");
    });
    it("reverts for a non-owner caller (even an approved issuer)", async () => {
      const { reg, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(issuer).issueCertificate(id("c1"), id("h1"), "cid1", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
    it("reverts on zero certUid or docHash", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(ZERO, id("h1"), "cid1", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
      await expect(reg.connect(system).issueCertificate(id("c1"), ZERO, "cid1", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
    });
  });

  describe("revokeCertificate", () => {
    it("revokes and emits", async () => {
      const { reg, system } = await loadFixture(withCert);
      await expect(reg.connect(system).revokeCertificate(id("c1")))
        .to.emit(reg, "CertificateRevoked").withArgs(id("c1"));
      const [status, c] = await reg.verify(id("c1"));
      expect(status).to.equal(2n);
      expect(c.revoked).to.equal(true);
      expect(c.revokedAt).to.be.greaterThan(0n);
    });
    it("reverts when already revoked", async () => {
      const { reg, system } = await loadFixture(withCert);
      await reg.connect(system).revokeCertificate(id("c1"));
      await expect(reg.connect(system).revokeCertificate(id("c1")))
        .to.be.revertedWithCustomError(reg, "AlreadyRevoked");
    });
    it("reverts for an unknown certificate", async () => {
      const { reg, system } = await loadFixture(withCert);
      await expect(reg.connect(system).revokeCertificate(id("nope")))
        .to.be.revertedWithCustomError(reg, "NotFound");
    });
    it("reverts for a non-owner", async () => {
      const { reg, issuer } = await loadFixture(withCert);
      await expect(reg.connect(issuer).revokeCertificate(id("c1")))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
  });

  describe("verify / verifyByHash", () => {
    it("returns 0 for unknown id and hash", async () => {
      const { reg } = await loadFixture(withCert);
      expect((await reg.verify(id("nope")))[0]).to.equal(0n);
      expect((await reg.verifyByHash(id("nope")))[0]).to.equal(0n);
    });
    it("returns 1 by hash for a valid certificate", async () => {
      const { reg } = await loadFixture(withCert);
      const [status, c] = await reg.verifyByHash(id("h1"));
      expect(status).to.equal(1n);
      expect(c.ipfsCid).to.equal("cid1");
    });
    it("returns 2 by hash after revocation", async () => {
      const { reg, system } = await loadFixture(withCert);
      await reg.connect(system).revokeCertificate(id("c1"));
      expect((await reg.verifyByHash(id("h1")))[0]).to.equal(2n);
    });
    it("returns 2 when the issuer loses approval", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      await reg.connect(system).revokeIssuer(issuer.address);
      expect((await reg.verify(id("c1")))[0]).to.equal(2n);
      expect((await reg.verifyByHash(id("h1")))[0]).to.equal(2n);
    });
  });

  describe("issueBatch", () => {
    const batch = (n: number, prefix = "b") => ({
      uids: Array.from({ length: n }, (_, i) => id(`${prefix}c${i}`)),
      hashes: Array.from({ length: n }, (_, i) => id(`${prefix}h${i}`)),
      cids: Array.from({ length: n }, (_, i) => `cid${i}`),
      students: Array.from({ length: n }, (_, i) => id(`${prefix}s${i}`)),
    });

    it("issues 50 in one transaction", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(50);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.emit(reg, "CertificateIssued");
      expect((await reg.verify(b.uids[49]!))[0]).to.equal(1n);
    });
    it("rejects more than 50", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(51);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "BadBatch");
    });
    it("rejects empty and mismatched arrays", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueBatch([], [], [], issuer.address, []))
        .to.be.revertedWithCustomError(reg, "BadBatch");
      const b = batch(3);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes.slice(0, 2), b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "BadBatch");
    });
    it("reverts the whole batch when one item is a duplicate", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      const b = batch(3);
      b.hashes[2] = id("h1"); // already issued
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "HashExists");
      expect((await reg.verify(b.uids[0]!))[0]).to.equal(0n);
    });
    it("rejects a non-approved issuer and a non-owner caller", async () => {
      const { reg, system, issuer, other } = await loadFixture(withIssuer);
      const b = batch(2);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, other.address, b.students))
        .to.be.revertedWithCustomError(reg, "IssuerNotApproved");
      await expect(reg.connect(issuer).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
  });
});
```

- [ ] **Step 3: รันให้ fail**

Run: `pnpm -C contracts test`
Expected: FAIL — `HH700: Artifact for contract "CertificateRegistry" not found`

- [ ] **Step 4: เขียน contract**

`contracts/contracts/CertificateRegistry.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title CertificateRegistry — proof of issue/revocation for CertChain certificates.
/// @notice Custodial model (DECISIONS #3): the owner is the platform's system wallet and sends every
/// transaction on behalf of approved institutions. Only non-identifying values are stored (D-019).
contract CertificateRegistry is Ownable {
    struct Certificate {
        bytes32 docHash;       // sha256 of the issued PDF
        string ipfsCid;
        address issuer;        // institution wallet
        bytes32 studentIdHash; // keccak256(student uuid) — no personal data on-chain
        uint64 issuedAt;
        bool revoked;
        uint64 revokedAt;
    }

    uint256 public constant MAX_BATCH = 50;

    mapping(address => bool) public approvedIssuers;
    mapping(bytes32 => Certificate) private certs;   // certUid => certificate
    mapping(bytes32 => bytes32) public hashToCertUid; // docHash => certUid

    event IssuerApproved(address indexed issuer);
    event IssuerRevoked(address indexed issuer);
    event CertificateIssued(bytes32 indexed certUid, address indexed issuer, bytes32 docHash, string ipfsCid);
    event CertificateRevoked(bytes32 indexed certUid);

    error ZeroValue();
    error IssuerNotApproved();
    error CertificateExists();
    error HashExists();
    error NotFound();
    error AlreadyRevoked();
    error BadBatch();

    constructor(address initialOwner) Ownable(initialOwner) {}

    function approveIssuer(address issuer) external onlyOwner {
        if (issuer == address(0)) revert ZeroValue();
        approvedIssuers[issuer] = true;
        emit IssuerApproved(issuer);
    }

    function revokeIssuer(address issuer) external onlyOwner {
        approvedIssuers[issuer] = false;
        emit IssuerRevoked(issuer);
    }

    function issueCertificate(
        bytes32 certUid,
        bytes32 docHash,
        string calldata ipfsCid,
        address issuer,
        bytes32 studentIdHash
    ) external onlyOwner {
        if (!approvedIssuers[issuer]) revert IssuerNotApproved();
        _issue(certUid, docHash, ipfsCid, issuer, studentIdHash);
    }

    function issueBatch(
        bytes32[] calldata certUids,
        bytes32[] calldata docHashes,
        string[] calldata cids,
        address issuer,
        bytes32[] calldata studentIdHashes
    ) external onlyOwner {
        uint256 n = certUids.length;
        if (n == 0 || n > MAX_BATCH || docHashes.length != n || cids.length != n || studentIdHashes.length != n) {
            revert BadBatch();
        }
        if (!approvedIssuers[issuer]) revert IssuerNotApproved();
        for (uint256 i = 0; i < n; i++) {
            _issue(certUids[i], docHashes[i], cids[i], issuer, studentIdHashes[i]);
        }
    }

    function revokeCertificate(bytes32 certUid) external onlyOwner {
        Certificate storage c = certs[certUid];
        if (c.issuedAt == 0) revert NotFound();
        if (c.revoked) revert AlreadyRevoked();
        c.revoked = true;
        c.revokedAt = uint64(block.timestamp);
        emit CertificateRevoked(certUid);
    }

    /// @return status 0 = not found, 1 = verified, 2 = revoked (certificate revoked or issuer no longer approved)
    function verify(bytes32 certUid) external view returns (uint8 status, Certificate memory c) {
        return _verify(certUid);
    }

    function verifyByHash(bytes32 docHash) external view returns (uint8 status, Certificate memory c) {
        return _verify(hashToCertUid[docHash]);
    }

    function _issue(bytes32 certUid, bytes32 docHash, string calldata ipfsCid, address issuer, bytes32 studentIdHash)
        private
    {
        if (certUid == bytes32(0) || docHash == bytes32(0)) revert ZeroValue();
        if (certs[certUid].issuedAt != 0) revert CertificateExists();
        if (hashToCertUid[docHash] != bytes32(0)) revert HashExists();
        certs[certUid] = Certificate(docHash, ipfsCid, issuer, studentIdHash, uint64(block.timestamp), false, 0);
        hashToCertUid[docHash] = certUid;
        emit CertificateIssued(certUid, issuer, docHash, ipfsCid);
    }

    function _verify(bytes32 certUid) private view returns (uint8 status, Certificate memory c) {
        c = certs[certUid];
        if (c.issuedAt == 0) return (0, c);
        if (c.revoked || !approvedIssuers[c.issuer]) return (2, c);
        return (1, c);
    }
}
```

- [ ] **Step 5: รันให้ผ่าน + coverage**

```bash
pnpm -C contracts test
pnpm -C contracts coverage
```

Expected: ทุก test passing (24); coverage ตาราง `CertificateRegistry.sol` — % Stmts, % Branch, % Funcs, % Lines ทุกช่อง ≥ 90
(ถ้า Branch < 90 ให้เพิ่ม test ให้ครอบกิ่งที่ขาด แล้วรันใหม่ — ห้ามลดเกณฑ์)

- [ ] **Step 6: Commit**

```bash
git add contracts/contracts contracts/test contracts/package.json contracts/tsconfig.json
git commit -m "feat(contract): CertificateRegistry with batch issue, custom errors and full tests

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: deploy script, ABI export, `docs/contract.md`

**Files:**
- Create: `contracts/scripts/deploy.ts`, `contracts/scripts/export-abi.ts`, `apps/api/src/lib/registryAbi.ts` (generated), `docs/contract.md`

**Interfaces:**
- Consumes: contract จาก Task 2; env `SYSTEM_WALLET_PRIVATE_KEY` (สำหรับ address ของ owner)
- Produces: `export const registryAbi = [...] as const` ใน `apps/api/src/lib/registryAbi.ts`; คำสั่ง `pnpm -C contracts deploy:sepolia`

- [ ] **Step 1: `contracts/scripts/deploy.ts`**

```ts
import { ethers, network } from "hardhat";

// Owner = system wallet (D-019). The deployer only pays for the deployment.
async function main() {
  const pk = process.env.SYSTEM_WALLET_PRIVATE_KEY;
  let owner: string;
  if (pk) {
    owner = new ethers.Wallet(pk).address;
  } else if (network.name === "hardhat") {
    owner = (await ethers.getSigners())[1]!.address; // local dry run only
  } else {
    throw new Error("SYSTEM_WALLET_PRIVATE_KEY is required to deploy to " + network.name);
  }
  const Registry = await ethers.getContractFactory("CertificateRegistry");
  const reg = await Registry.deploy(owner);
  await reg.waitForDeployment();
  const address = await reg.getAddress();
  console.log(`network: ${network.name}`);
  console.log(`CertificateRegistry: ${address}`);
  console.log(`owner (system wallet): ${owner}`);
  console.log("next: set CONTRACT_ADDRESS and VITE_CONTRACT_ADDRESS in .env, then:");
  console.log(`  pnpm -C contracts exec hardhat verify --network ${network.name} ${address} ${owner}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
```

- [ ] **Step 2: dry run บน hardhat network**

Run: `pnpm -C contracts exec hardhat run scripts/deploy.ts`
Expected: พิมพ์ `network: hardhat`, address ของ contract, owner — exit 0 (ไม่ต้องมี `.env`)

- [ ] **Step 3: `contracts/scripts/export-abi.ts`**

```ts
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const artifact = JSON.parse(
  readFileSync(resolve(__dirname, "../artifacts/contracts/CertificateRegistry.sol/CertificateRegistry.json"), "utf8"),
) as { abi: unknown[] };
const out = resolve(__dirname, "../../apps/api/src/lib/registryAbi.ts");
writeFileSync(
  out,
  "// Generated by contracts/scripts/export-abi.ts — do not edit.\n" +
    `export const registryAbi = ${JSON.stringify(artifact.abi, null, 2)} as const;\n`,
);
console.log(`wrote ${out}`);
```

Run: `pnpm -C contracts export-abi`
Expected: `wrote .../apps/api/src/lib/registryAbi.ts`; ไฟล์มี `"name": "issueCertificate"` และ `"name": "verifyByHash"`

- [ ] **Step 4: gas report → `docs/contract.md`**

Run: `pnpm -C contracts gas` (บน Windows ถ้า `REPORT_GAS=true` ใน script ใช้ไม่ได้ ให้รัน `REPORT_GAS=true pnpm -C contracts test` ใน Git Bash)

สร้าง `docs/contract.md` (ใส่ตัวเลขจริงจากตาราง gas reporter — คอลัมน์ Avg):

```markdown
# CertificateRegistry — สรุปสำหรับเล่ม (บทที่ 3–4)

โค้ด: `contracts/contracts/CertificateRegistry.sol` · test: `contracts/test/CertificateRegistry.test.ts` · การตัดสินใจ: D-019

## ฟังก์ชัน
| ฟังก์ชัน | ใครเรียก | ทำอะไร |
|---|---|---|
| `approveIssuer(address)` / `revokeIssuer(address)` | owner (system wallet) | ให้/ยกเลิกสิทธิ์การออกใบรับรองของสถาบัน |
| `issueCertificate(certUid, docHash, ipfsCid, issuer, studentIdHash)` | owner | บันทึกหลักฐานใบรับรอง 1 ใบ |
| `issueBatch(...)` | owner | บันทึกสูงสุด 50 ใบใน tx เดียว (ล้มทั้งก้อนถ้ามีใบซ้ำ) |
| `revokeCertificate(certUid)` | owner | เพิกถอน (เหตุผลเก็บใน DB เท่านั้น) |
| `verify(certUid)` / `verifyByHash(docHash)` | ทุกคน (view) | 0 ไม่พบข้อมูล · 1 ตรวจสอบแล้ว · 2 ถูกเพิกถอน |

## ข้อมูลบนเชน
เก็บเฉพาะ sha256 ของไฟล์, CID, address สถาบัน, keccak256(uuid ผู้รับ), เวลา — ไม่มีชื่อ อีเมล หรือข้อความ

## ผลทดสอบ
- test: <จำนวน> passing · coverage: Stmts <x>% · Branch <x>% · Funcs <x>% · Lines <x>%

## Gas (hardhat network, optimizer 200 runs)
| ฟังก์ชัน | gas เฉลี่ย |
|---|---|
| deploy | <ค่า> |
| approveIssuer | <ค่า> |
| issueCertificate | <ค่า> |
| issueBatch (50 ใบ) | <ค่า> → ต่อใบ <ค่า/50> |
| revokeCertificate | <ค่า> |

## Deploy (Sepolia)
- address: (กรอกหลัง Task 7)
- Etherscan: (ลิงก์หลัง verify)
```

แทน `<…>` ด้วยค่าจริงทั้งหมดก่อน commit (ยกเว้นหัวข้อ Deploy ที่กรอกใน Task 7)

- [ ] **Step 5: Commit**

```bash
git add contracts/scripts apps/api/src/lib/registryAbi.ts docs/contract.md
git commit -m "feat(contract): deploy script with system-wallet owner, ABI export, gas report

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `env.ts` + `crypto.ts` (เข้ารหัสกุญแจ AES-256-GCM)

**Files:**
- Create: `apps/api/src/lib/env.ts`, `apps/api/src/lib/env.test.ts`, `apps/api/src/lib/crypto.ts`, `apps/api/src/lib/crypto.test.ts`

**Interfaces:**
- Produces: `need(name: string): string`; `encryptPK(pk: string): string` (รูปแบบ `v1:<iv hex>:<ct hex>:<tag hex>`), `decryptPK(enc: string): string`, `sha256Hex(bytes: Uint8Array): string`

- [ ] **Step 1: test ก่อน**

`apps/api/src/lib/env.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { need } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("need", () => {
  it("returns the value", () => {
    vi.stubEnv("X_TEST", "v");
    expect(need("X_TEST")).toBe("v");
  });
  it("throws with the name only (never a value)", () => {
    vi.stubEnv("X_TEST", "");
    expect(() => need("X_TEST")).toThrow("missing env X_TEST");
  });
});
```

`apps/api/src/lib/crypto.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptPK, encryptPK, sha256Hex } from "./crypto";

const KEY = "11".repeat(32);
const PK = "0x" + "ab".repeat(32);

beforeEach(() => vi.stubEnv("WALLET_ENC_KEY", KEY));
afterEach(() => vi.unstubAllEnvs());

describe("encryptPK / decryptPK", () => {
  it("round-trips", () => {
    expect(decryptPK(encryptPK(PK))).toBe(PK);
  });
  it("uses a fresh IV each time", () => {
    expect(encryptPK(PK)).not.toBe(encryptPK(PK));
  });
  it("never contains the plaintext", () => {
    expect(encryptPK(PK)).not.toContain("ab".repeat(32));
  });
  it("rejects tampered ciphertext", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    const flipped = (ct!.startsWith("0") ? "1" : "0") + ct!.slice(1);
    expect(() => decryptPK([v, iv, flipped, tag].join(":"))).toThrow();
  });
  it("rejects a different key", () => {
    const enc = encryptPK(PK);
    vi.stubEnv("WALLET_ENC_KEY", "22".repeat(32));
    expect(() => decryptPK(enc)).toThrow();
  });
  it("rejects a malformed key without echoing it", () => {
    vi.stubEnv("WALLET_ENC_KEY", "not-hex-secret");
    expect(() => encryptPK(PK)).toThrow("WALLET_ENC_KEY must be 32 bytes hex");
    try { encryptPK(PK); } catch (e) { expect(String(e)).not.toContain("not-hex-secret"); }
  });
  it("rejects malformed input", () => {
    expect(() => decryptPK("garbage")).toThrow("bad ciphertext");
  });
});

describe("sha256Hex", () => {
  it("matches the NIST vector for 'abc'", () => {
    expect(sha256Hex(new TextEncoder().encode("abc")))
      .toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
```

- [ ] **Step 2: รันให้ fail**

Run: `pnpm -C apps/api test`
Expected: FAIL — `Failed to resolve import "./env"` และ `"./crypto"`

- [ ] **Step 3: implement**

`apps/api/src/lib/env.ts`:

```ts
/** Required environment variable. The error names the variable, never its value. */
export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing env ${name}`);
  return v;
}
```

`apps/api/src/lib/crypto.ts`:

```ts
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { need } from "./env";

// Custodial wallet keys (PROJECT_PLAN §10.3): AES-256-GCM, random 96-bit IV per value.
function key(): Buffer {
  const hex = need("WALLET_ENC_KEY");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("WALLET_ENC_KEY must be 32 bytes hex");
  return Buffer.from(hex, "hex");
}

export function encryptPK(pk: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(pk, "utf8"), c.final()]);
  return ["v1", iv.toString("hex"), ct.toString("hex"), c.getAuthTag().toString("hex")].join(":");
}

export function decryptPK(enc: string): string {
  const [v, iv, ct, tag] = enc.split(":");
  if (v !== "v1" || !iv || !ct || !tag) throw new Error("bad ciphertext");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "hex"));
  d.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([d.update(Buffer.from(ct, "hex")), d.final()]).toString("utf8");
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
```

- [ ] **Step 4: รันให้ผ่าน**

Run: `pnpm -C apps/api test && pnpm -C apps/api typecheck`
Expected: test เดิม 7 + ใหม่ 10 = 17 passing; typecheck ไม่มี error

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/lib/env.ts apps/api/src/lib/env.test.ts apps/api/src/lib/crypto.ts apps/api/src/lib/crypto.test.ts
git commit -m "feat(api): env helper and AES-256-GCM key encryption

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: `auth.ts` (ตรวจผู้เรียก) + `guards.ts` (rate limit, Turnstile, IP)

**Files:**
- Create: `apps/api/src/lib/auth.ts`, `apps/api/src/lib/auth.test.ts`, `apps/api/src/lib/guards.ts`, `apps/api/src/lib/guards.test.ts`

**Interfaces:**
- Consumes: `ApiError` (`./handler`), `need` (`./env`)
- Produces:
  - `admin(): SupabaseClient` (service role, singleton)
  - `type Caller = { id: string; email: string | undefined; role: UserRole; otp: boolean }`, `type UserRole = 'learner' | 'educator' | 'institution_admin' | 'platform_admin' | 'super_admin'`
  - `requireUser(req: Request, opts?: { otp?: boolean }, db?: AuthDb): Promise<Caller>` — 401 `unauthorized` ถ้าไม่มี/ผิด token; 403 `account_suspended` ถ้า `is_active = false`; 403 `profile_missing` ถ้าไม่มี profile; 403 `otp_required` ถ้า `opts.otp` และ session ไม่ได้ยืนยันด้วยรหัส
  - `requireRole(c: Caller, ...roles: UserRole[]): void` — 403 `forbidden`
  - `clientIp(req: Request): string`
  - `rateLimit(key: string, limit: number, windowSec: number, db?: RpcDb): Promise<void>` — 429 `rate_limited`; error จาก DB → throw (500, fail closed)
  - `requireTurnstile(token: unknown, ip: string, fetchFn?: typeof fetch): Promise<void>` — 400/403 `captcha_failed`

- [ ] **Step 1: test ก่อน**

`apps/api/src/lib/auth.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { ApiError } from "./handler";
import { requireRole, requireUser, type AuthDb } from "./auth";

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (amr: { method: string }[]) => `${b64({ alg: "HS256" })}.${b64({ sub: "u1", amr })}.sig`;

function fakeDb(opts: { user?: { id: string; email?: string } | null; profile?: { role: string; is_active: boolean } | null }): AuthDb {
  return {
    auth: {
      getUser: async () =>
        opts.user ? { data: { user: opts.user }, error: null } : { data: { user: null }, error: { message: "bad jwt" } },
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: opts.profile ?? null, error: null }) }),
      }),
    }),
  } as unknown as AuthDb;
}

const req = (token?: string) =>
  new Request("http://x/api/y", { headers: token ? { authorization: `Bearer ${token}` } : {} });

async function code(p: Promise<unknown>) {
  try { await p; return "ok"; } catch (e) { return e instanceof ApiError ? `${e.status}:${e.code}` : "other"; }
}

describe("requireUser", () => {
  const ok = { user: { id: "u1", email: "a@x" }, profile: { role: "learner", is_active: true } };

  it("401 without a bearer token", async () => {
    expect(await code(requireUser(req(), {}, fakeDb(ok)))).toBe("401:unauthorized");
  });
  it("401 when Supabase rejects the token", async () => {
    expect(await code(requireUser(req(jwt([])), {}, fakeDb({ user: null })))).toBe("401:unauthorized");
  });
  it("403 when the profile is missing", async () => {
    expect(await code(requireUser(req(jwt([])), {}, fakeDb({ ...ok, profile: null })))).toBe("403:profile_missing");
  });
  it("403 when the account is suspended", async () => {
    expect(await code(requireUser(req(jwt([])), {}, fakeDb({ ...ok, profile: { role: "learner", is_active: false } }))))
      .toBe("403:account_suspended");
  });
  it("returns the caller with role and otp flag", async () => {
    const c = await requireUser(req(jwt([{ method: "otp" }])), {}, fakeDb(ok));
    expect(c).toEqual({ id: "u1", email: "a@x", role: "learner", otp: true });
  });
  it("403 otp_required when a code-verified session is required but the session used only a password", async () => {
    expect(await code(requireUser(req(jwt([{ method: "password" }])), { otp: true }, fakeDb(ok)))).toBe("403:otp_required");
  });
});

describe("requireRole", () => {
  it("passes for an allowed role and rejects others", () => {
    const c = { id: "u1", email: undefined, role: "learner" as const, otp: false };
    expect(() => requireRole(c, "learner", "educator")).not.toThrow();
    expect(() => requireRole(c, "platform_admin")).toThrow(ApiError);
  });
});
```

`apps/api/src/lib/guards.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./handler";
import { clientIp, rateLimit, requireTurnstile, type RpcDb } from "./guards";

afterEach(() => vi.unstubAllEnvs());

const rpcDb = (result: { data: unknown; error: unknown }): RpcDb => ({ rpc: async () => result }) as unknown as RpcDb;

async function code(p: Promise<unknown>) {
  try { await p; return "ok"; } catch (e) { return e instanceof ApiError ? `${e.status}:${e.code}` : "other"; }
}

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" } }))).toBe("1.1.1.1");
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "3.3.3.3, 4.4.4.4" } }))).toBe("3.3.3.3");
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});

describe("rateLimit", () => {
  it("passes when under the limit", async () => {
    expect(await code(rateLimit("k", 5, 60, rpcDb({ data: true, error: null })))).toBe("ok");
  });
  it("429 when over the limit", async () => {
    expect(await code(rateLimit("k", 5, 60, rpcDb({ data: false, error: null })))).toBe("429:rate_limited");
  });
  it("fails closed when the database errors", async () => {
    expect(await code(rateLimit("k", 5, 60, rpcDb({ data: null, error: { message: "down" } })))).toBe("other");
  });
});

describe("requireTurnstile", () => {
  const okFetch = (success: boolean) => (async () => new Response(JSON.stringify({ success }))) as unknown as typeof fetch;

  it("400 when the token is missing", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile(undefined, "1.1.1.1", okFetch(true)))).toBe("400:captcha_failed");
  });
  it("403 when Cloudflare says no", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile("t", "1.1.1.1", okFetch(false)))).toBe("403:captcha_failed");
  });
  it("passes when Cloudflare says yes", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    expect(await code(requireTurnstile("t", "1.1.1.1", okFetch(true)))).toBe("ok");
  });
  it("403 when the response is not JSON", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    const bad = (async () => new Response("<html>")) as unknown as typeof fetch;
    expect(await code(requireTurnstile("t", "1.1.1.1", bad))).toBe("403:captcha_failed");
  });
});
```

- [ ] **Step 2: รันให้ fail**

Run: `pnpm -C apps/api test`
Expected: FAIL — `Failed to resolve import "./auth"` / `"./guards"`

- [ ] **Step 3: implement**

`apps/api/src/lib/auth.ts`:

```ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { need } from "./env";
import { ApiError } from "./handler";

export type UserRole = "learner" | "educator" | "institution_admin" | "platform_admin" | "super_admin";
export type Caller = { id: string; email: string | undefined; role: UserRole; otp: boolean };
export type AuthDb = Pick<SupabaseClient, "auth" | "from">;

let _admin: SupabaseClient | undefined;
/** Service-role client. Server only — never import from apps/web. */
export function admin(): SupabaseClient {
  _admin ??= createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _admin;
}

// Same rule as apps/web/src/features/auth/session.ts (D-011): methods that prove an emailed code was used.
const OTP_METHODS = new Set(["otp", "email/signup", "magiclink"]);

function amrMethods(token: string): string[] {
  try {
    const part = token.split(".")[1] ?? "";
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { amr?: { method?: string }[] };
    return (claims.amr ?? []).flatMap((a) => (a.method ? [a.method] : []));
  } catch {
    return [];
  }
}

export async function requireUser(req: Request, opts: { otp?: boolean } = {}, db: AuthDb = admin()): Promise<Caller> {
  const m = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new ApiError(401, "unauthorized");
  const token = m[1]!;
  // getUser verifies the token with Supabase Auth; claims are only read after that succeeds.
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "unauthorized");

  const { data: profile } = await db.from("profiles").select("role,is_active").eq("id", data.user.id).maybeSingle();
  if (!profile) throw new ApiError(403, "profile_missing");
  if (!profile.is_active) throw new ApiError(403, "account_suspended");

  const otp = amrMethods(token).some((x) => OTP_METHODS.has(x));
  if (opts.otp && !otp) throw new ApiError(403, "otp_required");
  return { id: data.user.id, email: data.user.email, role: profile.role as UserRole, otp };
}

export function requireRole(c: Caller, ...roles: UserRole[]): void {
  if (!roles.includes(c.role)) throw new ApiError(403, "forbidden");
}
```

`apps/api/src/lib/guards.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./auth";
import { need } from "./env";
import { ApiError } from "./handler";

export type RpcDb = Pick<SupabaseClient, "rpc">;

/** Vercel sets x-real-ip / x-forwarded-for itself; the first entry is the client. */
export function clientIp(req: Request): string {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Postgres-backed limiter (DECISIONS #6). A database error fails closed (500), never open. */
export async function rateLimit(key: string, limit: number, windowSec: number, db: RpcDb = admin()): Promise<void> {
  const { data, error } = await db.rpc("check_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window: `${windowSec} seconds`,
  });
  if (error) throw new Error("rate limit check failed");
  if (data !== true) throw new ApiError(429, "rate_limited");
}

export async function requireTurnstile(token: unknown, ip: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const secret = need("TURNSTILE_SECRET_KEY");
  if (typeof token !== "string" || token.length === 0) throw new ApiError(400, "captcha_failed");
  const res = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret, response: token, remoteip: ip }),
  });
  const body = (await res.json().catch(() => ({}))) as { success?: unknown };
  if (body.success !== true) throw new ApiError(403, "captcha_failed");
}
```

- [ ] **Step 4: เพิ่มข้อความไทยของ code ใหม่ใน `apps/web/src/lib/messages.ts`**

ตรวจว่ามี key `unauthorized`, `forbidden`, `otp_required`, `captcha_failed`, `internal_error` แล้วหรือยัง (`grep -nE "unauthorized|forbidden|otp_required|captcha_failed|internal_error" apps/web/src/lib/messages.ts`) — ตัวที่ยังไม่มีให้เพิ่มตามรูปแบบเดิมของไฟล์ (คำตาม `GLOSSARY.md`):

| code | title | detail | action |
|---|---|---|---|
| `unauthorized` | กรุณาเข้าสู่ระบบ | การทำรายการนี้ต้องเข้าสู่ระบบก่อน | เข้าสู่ระบบแล้วลองอีกครั้ง |
| `forbidden` | คุณไม่มีสิทธิ์ทำรายการนี้ | บัญชีของคุณไม่ได้รับสิทธิ์สำหรับการทำรายการนี้ | ติดต่อผู้ดูแลสถาบันหากคิดว่าควรมีสิทธิ์ |
| `otp_required` | กรุณายืนยันด้วยรหัสทางอีเมล | การทำรายการนี้ต้องเข้าสู่ระบบแบบ 2 ขั้นตอน | ออกจากระบบแล้วเข้าสู่ระบบใหม่พร้อมกรอกรหัส 6 หลัก |
| `captcha_failed` | ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ | ระบบตรวจสอบความปลอดภัยไม่ผ่าน | รีเฟรชหน้าแล้วลองอีกครั้ง |
| `internal_error` | เกิดข้อผิดพลาด | ระบบขัดข้องชั่วคราว | ลองใหม่อีกครั้ง หากยังไม่ได้ให้ติดต่อผู้ดูแลระบบ |

ถ้า `apps/web/src/lib/messages.test.ts` มี test ตรวจรายการ code ให้ปรับให้ครอบ code ใหม่

- [ ] **Step 5: รันให้ผ่าน**

```bash
pnpm -C apps/api test && pnpm -C apps/api typecheck
pnpm -C apps/web test && pnpm -C apps/web lint
```

Expected: api 17 + 7 (auth) + 8 (guards) = 32 passing; web test/lint ผ่าน

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/lib/auth.ts apps/api/src/lib/auth.test.ts apps/api/src/lib/guards.ts apps/api/src/lib/guards.test.ts apps/web/src/lib
git commit -m "feat(api): caller auth with OTP session check, rate limit and Turnstile guards

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: `pinata.ts` + `chain.ts` + `init-chain-state` script

**Files:**
- Create: `apps/api/src/lib/pinata.ts`, `apps/api/src/lib/pinata.test.ts`, `apps/api/src/lib/chain.ts`, `apps/api/src/lib/chain.test.ts`, `apps/api/scripts/init-chain-state.ts`
- Modify: `apps/api/package.json` (dependency `ethers`, script `init-chain`)

**Interfaces:**
- Consumes: `registryAbi` (Task 3), `admin()` (Task 5), `need()` (Task 4)
- Produces:
  - `pinFile(bytes: Uint8Array, filename: string, fetchFn?: typeof fetch): Promise<string>` (CID)
  - `registry(): Contract` (system-wallet signer)
  - `reserveNonce(db?: RpcDb): Promise<number>` — throws ถ้า `system_wallet_state` ยังไม่ตั้ง
  - `sendTx(kind: 'issue' | 'revoke' | 'approve_issuer' | 'revoke_issuer', refId: string, send: (nonce: number) => Promise<TxLike>, db?: TxDb): Promise<{ txHash: string; gasUsed: bigint }>`, `type TxLike = { hash: string; wait(): Promise<{ status: number | null; gasUsed: bigint } | null> }`
  - `scrub(message: string): string` — ลบ RPC URL / JWT ออกจากข้อความ error ก่อนบันทึก

- [ ] **Step 1: ติดตั้ง ethers**

```bash
pnpm -C apps/api add ethers@^6
```

ใน `apps/api/package.json` ส่วน `"scripts"` เพิ่ม: `"init-chain": "tsx --env-file-if-exists=../../.env scripts/init-chain-state.ts"`

- [ ] **Step 2: test ก่อน**

`apps/api/src/lib/pinata.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pinFile } from "./pinata";

beforeEach(() => vi.stubEnv("PINATA_JWT", "jwt-secret"));
afterEach(() => vi.unstubAllEnvs());

describe("pinFile", () => {
  it("posts the file with the bearer token and returns the CID", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ IpfsHash: "bafyCID" }));
    }) as unknown as typeof fetch;
    expect(await pinFile(new Uint8Array([1, 2, 3]), "a.pdf", f)).toBe("bafyCID");
    expect(calls[0]!.url).toBe("https://api.pinata.cloud/pinning/pinFileToIPFS");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer jwt-secret");
    expect(calls[0]!.init.body).toBeInstanceOf(FormData);
  });
  it("throws without leaking the response body or token", async () => {
    const f = (async () => new Response("echo jwt-secret", { status: 401 })) as unknown as typeof fetch;
    await expect(pinFile(new Uint8Array([1]), "a.pdf", f)).rejects.toThrow("pinata 401");
    await pinFile(new Uint8Array([1]), "a.pdf", f).catch((e: unknown) => expect(String(e)).not.toContain("jwt-secret"));
  });
  it("throws when the response has no CID", async () => {
    const f = (async () => new Response(JSON.stringify({}))) as unknown as typeof fetch;
    await expect(pinFile(new Uint8Array([1]), "a.pdf", f)).rejects.toThrow("pinata: no IpfsHash");
  });
});
```

`apps/api/src/lib/chain.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { reserveNonce, scrub, sendTx, type TxDb } from "./chain";
import type { RpcDb } from "./guards";

afterEach(() => vi.unstubAllEnvs());

type Row = Record<string, unknown>;
function fakeDb() {
  const rows: Row[] = [];
  const db = {
    rows,
    rpc: async () => ({ data: 7, error: null }),
    from: () => ({
      insert: (r: Row) => ({
        select: () => ({ single: async () => { const row = { id: "tx1", ...r }; rows.push(row); return { data: row, error: null }; } }),
      }),
      update: (patch: Row) => ({ eq: async () => { Object.assign(rows[0]!, patch); return { error: null }; } }),
    }),
  };
  return db as unknown as TxDb & { rows: Row[] };
}

describe("reserveNonce", () => {
  it("returns the reserved nonce", async () => {
    expect(await reserveNonce({ rpc: async () => ({ data: 3, error: null }) } as unknown as RpcDb)).toBe(3);
  });
  it("throws when system_wallet_state is not initialised (null)", async () => {
    await expect(reserveNonce({ rpc: async () => ({ data: null, error: null }) } as unknown as RpcDb))
      .rejects.toThrow("system_wallet_state not initialised");
  });
});

describe("sendTx", () => {
  it("records pending → confirmed with hash and gas", async () => {
    const db = fakeDb();
    const r = await sendTx("issue", "cert-1", async (nonce) => {
      expect(nonce).toBe(7);
      return { hash: "0xabc", wait: async () => ({ status: 1, gasUsed: 21000n }) };
    }, db);
    expect(r).toEqual({ txHash: "0xabc", gasUsed: 21000n });
    expect(db.rows[0]).toMatchObject({ kind: "issue", ref_id: "cert-1", nonce: 7, status: "confirmed", tx_hash: "0xabc", gas_used: 21000 });
  });
  it("marks failed when the receipt status is 0", async () => {
    const db = fakeDb();
    await expect(sendTx("issue", "cert-1", async () => ({ hash: "0xdef", wait: async () => ({ status: 0, gasUsed: 1n }) }), db))
      .rejects.toThrow("transaction reverted");
    expect(db.rows[0]).toMatchObject({ status: "failed" });
  });
  it("marks failed and scrubs secrets when sending throws", async () => {
    vi.stubEnv("SEPOLIA_RPC_URL", "https://eth-sepolia.g.alchemy.com/v2/SECRETKEY");
    const db = fakeDb();
    await expect(sendTx("revoke", "cert-2", async () => {
      throw new Error("could not reach https://eth-sepolia.g.alchemy.com/v2/SECRETKEY");
    }, db)).rejects.toThrow();
    expect(db.rows[0]!.status).toBe("failed");
    expect(String(db.rows[0]!.error)).not.toContain("SECRETKEY");
  });
});

describe("scrub", () => {
  it("removes the RPC URL and JWT-looking strings", () => {
    vi.stubEnv("SEPOLIA_RPC_URL", "https://rpc.example/KEY123");
    expect(scrub("fail at https://rpc.example/KEY123 with eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc"))
      .toBe("fail at [rpc] with [jwt]");
  });
});
```

- [ ] **Step 3: รันให้ fail**

Run: `pnpm -C apps/api test`
Expected: FAIL — `Failed to resolve import "./pinata"` / `"./chain"`

- [ ] **Step 4: implement**

`apps/api/src/lib/pinata.ts`:

```ts
import { need } from "./env";

/** Pin a certificate PDF to IPFS via Pinata; returns the CID. Errors never include the body (it may echo secrets). */
export async function pinFile(bytes: Uint8Array, filename: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const fd = new FormData();
  fd.append("file", new Blob([bytes], { type: "application/pdf" }), filename);
  const res = await fetchFn("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: { authorization: `Bearer ${need("PINATA_JWT")}` },
    body: fd,
  });
  if (!res.ok) throw new Error(`pinata ${res.status}`);
  const body = (await res.json().catch(() => ({}))) as { IpfsHash?: unknown };
  if (typeof body.IpfsHash !== "string" || body.IpfsHash.length === 0) throw new Error("pinata: no IpfsHash");
  return body.IpfsHash;
}
```

`apps/api/src/lib/chain.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { Contract, JsonRpcProvider, Wallet } from "ethers";
import { admin } from "./auth";
import { need } from "./env";
import type { RpcDb } from "./guards";
import { registryAbi } from "./registryAbi";

export type TxDb = Pick<SupabaseClient, "rpc" | "from">;
export type TxLike = { hash: string; wait(): Promise<{ status: number | null; gasUsed: bigint } | null> };
export type TxKind = "issue" | "revoke" | "approve_issuer" | "revoke_issuer";

let _registry: Contract | undefined;
/** Contract bound to the system wallet (owner, custodial model). */
export function registry(): Contract {
  if (!_registry) {
    const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"));
    const signer = new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY"), provider);
    _registry = new Contract(need("CONTRACT_ADDRESS"), registryAbi, signer);
  }
  return _registry;
}

/** Atomic nonce from Postgres (reserve_nonce, service role only — D-010). */
export async function reserveNonce(db: RpcDb = admin()): Promise<number> {
  const { data, error } = await db.rpc("reserve_nonce");
  if (error) throw new Error("reserve_nonce failed");
  if (data === null || data === undefined) throw new Error("system_wallet_state not initialised");
  return Number(data);
}

/** Remove things that must never reach the database or logs. */
export function scrub(message: string): string {
  let out = message;
  const rpc = process.env.SEPOLIA_RPC_URL;
  if (rpc) out = out.split(rpc).join("[rpc]");
  return out.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[jwt]").slice(0, 500);
}

/** Send one transaction and track it in chain_txs: pending → confirmed | failed. */
export async function sendTx(
  kind: TxKind,
  refId: string,
  send: (nonce: number) => Promise<TxLike>,
  db: TxDb = admin(),
): Promise<{ txHash: string; gasUsed: bigint }> {
  const nonce = await reserveNonce(db);
  const { data: row, error } = await db
    .from("chain_txs")
    .insert({ kind, ref_id: refId, nonce, status: "pending" })
    .select("id")
    .single();
  if (error || !row) throw new Error("chain_txs insert failed");
  const mark = (patch: Record<string, unknown>) => db.from("chain_txs").update(patch).eq("id", row.id);

  try {
    const tx = await send(nonce);
    await mark({ tx_hash: tx.hash });
    const rc = await tx.wait();
    if (!rc || rc.status !== 1) throw new Error("transaction reverted");
    await mark({ status: "confirmed", gas_used: Number(rc.gasUsed), confirmed_at: new Date().toISOString() });
    return { txHash: tx.hash, gasUsed: rc.gasUsed };
  } catch (e) {
    await mark({ status: "failed", error: scrub(e instanceof Error ? e.message : String(e)) });
    throw e;
  }
}
```

- [ ] **Step 5: `apps/api/scripts/init-chain-state.ts`** (รันครั้งเดียวหลัง deploy — Task 7)

```ts
import { createClient } from "@supabase/supabase-js";
import { JsonRpcProvider, Wallet } from "ethers";

// Sets system_wallet_state (id = 1) from the chain so reserve_nonce() starts at the right nonce.
// Never lowers a nonce that the database already moved past.
const need = (n: string) => {
  const v = process.env[n];
  if (!v) throw new Error(`missing env ${n}`);
  return v;
};

async function main() {
  const provider = new JsonRpcProvider(need("SEPOLIA_RPC_URL"));
  const address = new Wallet(need("SYSTEM_WALLET_PRIVATE_KEY")).address;
  const chainNonce = await provider.getTransactionCount(address, "pending");
  const db = createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

  const { data: cur, error: readErr } = await db.from("system_wallet_state").select("next_nonce").eq("id", 1).maybeSingle();
  if (readErr) throw new Error("read system_wallet_state failed");
  const next = Math.max(chainNonce, Number(cur?.next_nonce ?? 0));
  const { error } = await db.from("system_wallet_state").upsert({ id: 1, address, next_nonce: next });
  if (error) throw new Error("upsert system_wallet_state failed");
  console.log(`system wallet ${address}: next_nonce = ${next} (chain ${chainNonce})`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : "init-chain-state failed");
  process.exitCode = 1;
});
```

- [ ] **Step 6: รันให้ผ่าน**

```bash
pnpm -C apps/api test && pnpm -C apps/api typecheck
pnpm typecheck && pnpm test && pnpm audit:gate
```

Expected: api 32 + 3 (pinata) + 6 (chain) = 41 passing; typecheck/audit ผ่าน (ถ้า `ethers` ทำให้ audit:gate fail ให้หยุดและรายงาน — ห้ามปิดด่าน)

- [ ] **Step 7: Commit**

```bash
git add apps/api/package.json apps/api/src/lib/pinata.ts apps/api/src/lib/pinata.test.ts apps/api/src/lib/chain.ts apps/api/src/lib/chain.test.ts apps/api/scripts/init-chain-state.ts pnpm-lock.yaml
git commit -m "feat(api): Pinata upload, tracked chain transactions with scrubbed errors, chain state init

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: 👤 บัญชี + Sepolia deploy + checkpoint W1 (ผู้ใช้ทำ, Claude ช่วยตรวจ)

ขั้นนี้ใช้กุญแจจริง — **ห้ามวาง key/รหัสผ่านในแชต** ใส่ใน `.env` อย่างเดียว

- [ ] **Step 1: 👤 A1 — Phase 0 Task 8** (`docs/superpowers/plans/2026-09-30-phase-0-bootstrap.md`): บัญชี Supabase / Alchemy / Pinata / Resend / Turnstile / Etherscan, Vercel 2 project (`certchain-web`, `certchain-api`), `pnpm -C contracts gen-wallets` + Sepolia ETH ≥ 0.1 ต่อ address; ตั้ง `WALLET_ENC_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

- [ ] **Step 2: 👤 A2 — Phase 1 Task 12** (`docs/superpowers/plans/2026-10-06-phase-1-db-auth.md`): `pnpm dlx supabase link --project-ref <ref>`, `pnpm dlx supabase db push` (0001–0003), ตั้ง Auth ตาม `docs/setup-auth.md` + รหัสผ่านขั้นต่ำ 8 ตัว + leaked-password protection, `pnpm -C apps/api seed`

- [ ] **Step 3: 👤 deploy + verify**

```bash
pnpm -C contracts deploy:sepolia
pnpm -C contracts exec hardhat verify --network sepolia <ADDRESS> <OWNER>
```

ใส่ `CONTRACT_ADDRESS` + `VITE_CONTRACT_ADDRESS` ใน `.env` และใน Vercel env ของ `certchain-api` / `certchain-web`

- [ ] **Step 4: 👤 ตั้ง nonce state**

```bash
pnpm -C apps/api init-chain
```

Expected: `system wallet 0x…: next_nonce = 0 (chain 0)` (หรือค่าที่ตรงกับเชน)

- [ ] **Step 5: ✅ Checkpoint W1**
  - [ ] สมัครบนเว็บ (local หรือ Vercel) แล้วได้รหัส 6 หลักทางอีเมลจริง
  - [ ] contract อ่านโค้ดได้บน sepolia.etherscan.io; owner = system wallet
  - [ ] `GET <certchain-api>/api/health` ตอบ `{"ok":true}`
  - [ ] `pnpm -C contracts coverage` ≥ 90% ทุกช่อง; `docs/contract.md` มีตัวเลข gas จริง + address
  - [ ] `git log -p | grep -E "PRIVATE_KEY=0x[0-9a-fA-F]{64}|eyJhbGciOi"` ไม่พบ
  - [ ] CI บน GitHub เขียว

- [ ] **Step 6: อัปเดต `docs/contract.md` (address + ลิงก์ Etherscan) และ `PROGRESS.md`** (Phase 0, 1, 2 → ✅, W1 เสร็จ, ของจริง: project ref, contract address, wallet addresses — ไม่ใช่ private key) แล้ว commit

```bash
git add docs/contract.md PROGRESS.md
git commit -m "docs: record Sepolia deployment and close W1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
