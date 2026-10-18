# Smart contract `CertificateRegistry` (Phase 2)

> ที่มา: `contracts/contracts/CertificateRegistry.sol`, `contracts/test/CertificateRegistry.test.ts` — แก้ contract ต้องแก้ไฟล์นี้ และรัน `pnpm -C contracts exec hardhat run scripts/export-abi.ts` ให้ ABI ใน `apps/api/src/lib/` ตรงกัน
> ใช้ประกอบบทที่ 3 (การออกแบบ contract) และบทที่ 4 (ผลทดสอบ + gas)

## ภาพรวม

- ระบบเป็นแบบ custodial (DECISIONS #3): **owner = system wallet** เป็นผู้ส่งธุรกรรมออก/เพิกถอนทุกใบแทนสถาบัน ส่วน `issuer` เป็นที่อยู่ wallet ของสถาบันที่ owner อนุมัติไว้ (D-013)
- `deploy.ts` deploy ด้วย `DEPLOYER_PRIVATE_KEY` แล้วโอน ownership ให้ system wallet ทันที
- เก็บบนเชนเฉพาะ hash: `docHash` (sha256 ของ PDF), `studentIdHash` (keccak256 ของ uuid ผู้รับ) — ไม่มีข้อมูลส่วนตัว
- ไม่เก็บ `expires_at` บนเชน (DECISIONS #5)

| ฟังก์ชัน | ใครเรียก | ทำอะไร |
|---|---|---|
| `approveIssuer(issuer)` / `revokeIssuer(issuer)` | owner | เปิด/ปิดสิทธิ์สถาบัน; ปิดแล้วใบเก่าทั้งหมดของสถาบันนั้นตรวจได้สถานะ "ถูกเพิกถอน" |
| `issueCertificate(certUid, docHash, ipfsCid, issuer, studentIdHash)` | owner | ออก 1 ใบ |
| `issueBatch(certUids[], docHashes[], cids[], issuer, studentIdHashes[])` | owner | ออก 1–50 ใบในธุรกรรมเดียว ถ้ามีรายการใดผิด ยกเลิกทั้งก้อน |
| `revokeCertificate(certUid, reason)` | owner | เพิกถอนพร้อมเหตุผล (ทำซ้ำไม่ได้) |
| `verify(certUid)` / `verifyByHash(docHash)` | ทุกคน (view, ไม่เสีย gas) | คืน `0` ไม่พบ, `1` ถูกต้อง, `2` ถูกเพิกถอน (ใบเองหรือสถาบันถูกถอนสิทธิ์) พร้อมข้อมูลใบ |

ข้อที่ต่างจากโค้ดใน `PROJECT_PLAN.md` §6 (บันทึกใน DECISIONS Deviation Log):

- `certUid` และ `docHash` ห้ามเป็นศูนย์ — `bytes32(0)` ใช้เป็นค่า "ไม่พบ" ใน `hashToCertUid`
- `approveIssuer` ไม่รับ address ศูนย์
- `verifyByHash` เรียกฟังก์ชันภายใน ไม่ใช้ `this.verify` (external call ซ้อน)
- ตัด modifier `onlyIssuer` ที่ไม่มีใครใช้

## ผลทดสอบ

`pnpm -C contracts test` — 22 case ผ่านทั้งหมด (สิทธิ์ owner, ออกซ้ำ, hash ซ้ำ, key ศูนย์, issuer ไม่อนุมัติ, เพิกถอนซ้ำ/ไม่มีใบ, verify ทั้ง 3 สถานะผ่านทั้งสองทาง, batch 50 ใบ / เกิน 50 / ความยาวไม่เท่ากัน / มีตัวซ้ำยกเลิกทั้งก้อน)

Coverage (`npx hardhat coverage`): statements / branches / functions / lines = **100% / 100% / 100% / 100%**

## ตาราง gas

วัดด้วย `REPORT_GAS=true npx hardhat test` (solc 0.8.24, optimizer 200 runs, เครือข่าย hardhat) — วันที่ 2026-10-18

| ฟังก์ชัน | gas (เฉลี่ย) | หมายเหตุ |
|---|---:|---|
| deploy | 1,121,092 | |
| `approveIssuer` | 47,340 | |
| `revokeIssuer` | 25,326 | |
| `issueCertificate` | 168,210 | ต่อ 1 ใบ |
| `issueBatch` (50 ใบ) | 7,136,602 | = 142,732 ต่อใบ (ถูกกว่าออกทีละใบ ~15%) |
| `revokeCertificate` | 54,840 | เหตุผลสั้น; ยาวขึ้นแพงขึ้นตามจำนวน slot |
| `verify` / `verifyByHash` | 0 | view — ไม่เสียค่าธรรมเนียม |

ข้อจำกัดของตัวเลข: test ใช้ CID สั้น (5–6 ตัวอักษร) แต่ CID จริงของ IPFS (CIDv1) ยาว ~59 ตัวอักษร ใช้ storage เพิ่ม 2 slot ต่อใบ ตัวเลขจริงจะสูงกว่านี้ — การทดลองใน Phase 9 วัดซ้ำด้วย CID จริงบน Sepolia
