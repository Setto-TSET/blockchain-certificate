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

## ทดสอบบน Sepolia จริง (`demo:e2e`, 2026-10-21)
อนุมัติสถาบัน → ออกใบ → ตรวจ (verified ✅) → เพิกถอน → ตรวจ (revoked ❌) ผ่านครบในรอบเดียว ใช้ Supabase จริง + Pinata + Sepolia

| ขั้น | tx | gas ที่ใช้จริง | gas limit ที่ตั้ง (×1.2) | block |
|---|---|---|---|---|
| approveIssuer | [0x815d…ad16](https://sepolia.etherscan.io/tx/0x815d6a5a8e4f274051c08cf4bcbac9d61de45674819c5e9d2afe6d6ce54cad16) | 129,329 | 156,510 | 11963078 |
| issueCertificate | [0xa116…0b6f](https://sepolia.etherscan.io/tx/0xa116f1563d201bf7355e70f1df88b49ce471c31317c0b78d714a5ceca7d20b6f) | 800,668 | 969,828 | 11963079 |
| revokeCertificate | [0x4551…74cd](https://sepolia.etherscan.io/tx/0x4551c390f5610b59e889770baf9be72e4e3d7fd2afae693c70c47ad56b9074cd) | 141,942 | 171,705 | 11963080 |

- ใบที่ออก: cert_uid `0x9612b2f5…c526`, CID `QmfMwFieVT31FDQ5eSsP7iN5Zbir6y4HECDgnha8upnANB`
- ค่า gas บน Sepolia ช่วงนั้นต่ำมาก (ค่าธรรมเนียมรวม 3 tx < 0.000001 ETH); กระเป๋าระบบเหลือ 0.0432 ETH หลัง deploy + demo
- ⚠️ gas จริงสูงกว่าผล hardhat มาก (issue 800k vs 146k, approve 129k vs 47k, revoke 142k vs 53k) — ต้องตรวจก่อนเขียนบท 4: ผล hardhat วัดกับ slot ที่เคยเขียนแล้ว/CID สั้น ส่วน tx จริงเขียน slot ใหม่ทั้งหมด + CID 46 ตัว แต่ส่วนต่างของ issue ยังใหญ่เกินที่อธิบายได้ด้วยเหตุนี้อย่างเดียว
