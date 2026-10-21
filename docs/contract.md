# CertificateRegistry — สรุปสำหรับเล่ม (บทที่ 3–4)

โค้ด: `contracts/contracts/CertificateRegistry.sol` · test: `contracts/test/CertificateRegistry.test.ts` · การตัดสินใจ: D-019

## ฟังก์ชัน
| ฟังก์ชัน | ใครเรียก | ทำอะไร |
|---|---|---|
| `approveIssuer(address)` / `revokeIssuer(address)` | owner (system wallet) | ให้/ยกเลิกสิทธิ์การออกใบรับรองของสถาบัน |
| `issueCertificate(certUid, docHash, ipfsCid, issuer, studentIdHash)` | owner | บันทึกหลักฐานใบรับรอง 1 ใบ (ipfsCid ว่างไม่ได้) |
| `issueBatch(...)` | owner | บันทึกสูงสุด 50 ใบใน tx เดียว (ล้มทั้งก้อนถ้าว่าง เกิน 50 ใบ ความยาว array ไม่เท่ากัน หรือมีใบซ้ำ) |
| `revokeCertificate(certUid)` | owner | เพิกถอน (เหตุผลเก็บใน DB เท่านั้น) |
| `transferOwnership(address)` / `acceptOwnership()` | owner → owner ใหม่ (two-step, Ownable2Step) | ย้ายสิทธิ์ owner ต้องให้ผู้รับยืนยันก่อนจึงมีผล |
| `renounceOwnership()` | — | ปิดการใช้งาน (revert `RenounceDisabled`) เพื่อไม่ให้ contract ไม่มี owner |
| `verify(certUid)` / `verifyByHash(docHash)` | ทุกคน (view) | 0 ไม่พบข้อมูล · 1 ตรวจสอบแล้ว · 2 ถูกเพิกถอน (ใบถูกเพิกถอน หรือสถาบันถูกยกเลิกสิทธิ์การออกใบรับรอง) |

## ข้อมูลบนเชน
เก็บเฉพาะ sha256 ของไฟล์, CID, address สถาบัน, keccak256(uuid ผู้รับ), เวลา — ไม่มีชื่อ อีเมล หรือข้อความ

หมายเหตุ: `studentIdHash` เป็น keccak256 ของ uuid โดยไม่ใส่ salt (ดู D-019) — uuid สุ่มมีเอนโทรปีสูงจึงเดาย้อนยาก แต่ hash เดียวกันเชื่อมใบรับรองของผู้รับคนเดียวกันได้

## ผลทดสอบ
- test: 32 passing · coverage: Stmts 100% · Branch 98.08% · Funcs 100% · Lines 100%

## Gas (hardhat network, optimizer 200 runs)
| ฟังก์ชัน | gas เฉลี่ย |
|---|---|
| deploy | 988,455 |
| approveIssuer | 47,297 |
| revokeIssuer | 25,380 |
| issueCertificate | 145,634 |
| issueBatch (50 ใบ) | 8,280,708 → ต่อใบ 165,614 |
| revokeCertificate | 52,722 |
| transferOwnership | 47,813 |
| acceptOwnership | 28,322 |

## การทดลอง: ออกทีละใบ vs `issueBatch` (`pnpm -C contracts gas:batch`)
ออกใบรับรอง N ใบด้วย `issueCertificate` N ครั้ง เทียบกับ `issueBatch` ครั้งเดียว (hardhat network, CID จริงยาว 59 ตัวอักษร — gas ต่อใบจึงสูงกว่าค่าเฉลี่ยในตารางบนที่รวมกรณีทดสอบ CID สั้น)

| N | `issueCertificate` × N | `issueBatch(N)` | ประหยัด |
|---:|---:|---:|---:|
| 1 | 191,072 | 193,589 | −1.31% |
| 10 | 1,910,672 | 1,678,927 | 12.12% |
| 25 | 4,776,692 | 4,154,549 | 13.02% |
| 50 | 9,553,384 | 8,280,732 | 13.32% |

สรุป: ตั้งแต่ 10 ใบขึ้นไป `issueBatch` ประหยัด gas ราว 12–13% เพราะจ่ายค่าพื้นฐานของ tx (21,000) และค่าเรียกฟังก์ชันครั้งเดียว แต่ 1 ใบแพงกว่าเล็กน้อยจากการตรวจ array; ต้นทุนหลักต่อใบคือการเขียน storage ซึ่ง batch ลดไม่ได้ นอกจากนี้ batch ยังลดจำนวน tx ที่ต้องรอยืนยันและจำนวน nonce ที่ system wallet ต้องจัดการ

## Deploy (Sepolia)
- address: `0xCDb866AA00E43A1067c6a554849185DbAa989b80` (2026-10-21)
- owner (system wallet): `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` — ใบเดียวกับ deployer (testnet)
- Etherscan: https://sepolia.etherscan.io/address/0xCDb866AA00E43A1067c6a554849185DbAa989b80 (ยังไม่ verify source — ต้องมี `ETHERSCAN_API_KEY`)
