# CertificateRegistry — สรุปสำหรับเล่ม (บทที่ 3–4)

โค้ด: `contracts/contracts/CertificateRegistry.sol` · test: `contracts/test/CertificateRegistry.test.ts` · การตัดสินใจ: D-019

## ฟังก์ชัน
| ฟังก์ชัน | ใครเรียก | ทำอะไร |
|---|---|---|
| `approveIssuer(address)` / `revokeIssuer(address)` | owner (system wallet) | ให้/ยกเลิกสิทธิ์การออกใบรับรองของสถาบัน |
| `issueCertificate(certUid, docHash, ipfsCid, issuer, studentIdHash)` | owner | บันทึกหลักฐานใบรับรอง 1 ใบ (ipfsCid ว่างไม่ได้) |
| `issueBatch(...)` | owner | บันทึกสูงสุด 50 ใบใน tx เดียว (ล้มทั้งก้อนถ้ามีใบซ้ำ) |
| `revokeCertificate(certUid)` | owner | เพิกถอน (เหตุผลเก็บใน DB เท่านั้น) |
| `transferOwnership(address)` / `acceptOwnership()` | owner → owner ใหม่ (two-step, Ownable2Step) | ย้ายสิทธิ์ owner ต้องให้ผู้รับยืนยันก่อนจึงมีผล |
| `renounceOwnership()` | — | ปิดการใช้งาน (revert `RenounceDisabled`) เพื่อไม่ให้ contract ไม่มี owner |
| `verify(certUid)` / `verifyByHash(docHash)` | ทุกคน (view) | 0 ไม่พบข้อมูล · 1 ตรวจสอบแล้ว · 2 ถูกเพิกถอน |

## ข้อมูลบนเชน
เก็บเฉพาะ sha256 ของไฟล์, CID, address สถาบัน, keccak256(uuid ผู้รับ), เวลา — ไม่มีชื่อ อีเมล หรือข้อความ

หมายเหตุ: `studentIdHash` เป็น keccak256 ของ uuid โดยไม่ใส่ salt (ดู D-019) — uuid สุ่มมีเอนโทรปีสูงจึงเดาย้อนยาก แต่ hash เดียวกันเชื่อมใบรับรองของผู้รับคนเดียวกันได้

## ผลทดสอบ
- test: 30 passing · coverage: Stmts 100% · Branch 97.92% · Funcs 100% · Lines 100%

## Gas (hardhat network, optimizer 200 runs)
| ฟังก์ชัน | gas เฉลี่ย |
|---|---|
| deploy | 978,091 |
| approveIssuer | 47,297 |
| revokeIssuer | 25,345 |
| issueCertificate | 145,609 |
| issueBatch (50 ใบ) | 8,279,458 → ต่อใบ 165,589 |
| revokeCertificate | 52,722 |
| transferOwnership | 47,813 |
| acceptOwnership | 28,322 |

## Deploy (Sepolia)
- address: (กรอกหลัง Task 7)
- Etherscan: (ลิงก์หลัง verify)
