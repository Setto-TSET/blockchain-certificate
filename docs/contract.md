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
- address: `0xFbcE5F3961356B84E637D0A84eCb5199181b25e2` (2026-10-21, รุ่นที่ไม่เก็บ CID ใน storage — D-033)
- รุ่นแรก (เลิกใช้): `0xCDb866AA00E43A1067c6a554849185DbAa989b80` — เก็บ CID ใน storage
- owner (system wallet): `0x1741bF9135C5Df4B7541C77cF0921A0388Bb1b13` — ใบเดียวกับ deployer (testnet)
- Etherscan: https://sepolia.etherscan.io/address/0xFbcE5F3961356B84E637D0A84eCb5199181b25e2 (ยังไม่ verify source — ต้องมี `ETHERSCAN_API_KEY`)

## ทดสอบบน Sepolia จริง — รุ่นแรก (เก็บ CID ใน storage, `demo:e2e`, 2026-10-21)
อนุมัติสถาบัน → ออกใบ → ตรวจ (verified ✅) → เพิกถอน → ตรวจ (revoked ❌) ผ่านครบในรอบเดียว ใช้ Supabase จริง + Pinata + Sepolia

| ขั้น | tx | gas ที่ใช้จริง | gas limit ที่ตั้ง (×1.2) | block |
|---|---|---|---|---|
| approveIssuer | [0x815d…ad16](https://sepolia.etherscan.io/tx/0x815d6a5a8e4f274051c08cf4bcbac9d61de45674819c5e9d2afe6d6ce54cad16) | 129,329 | 156,510 | 11963078 |
| issueCertificate | [0xa116…0b6f](https://sepolia.etherscan.io/tx/0xa116f1563d201bf7355e70f1df88b49ce471c31317c0b78d714a5ceca7d20b6f) | 800,668 | 969,828 | 11963079 |
| revokeCertificate | [0x4551…74cd](https://sepolia.etherscan.io/tx/0x4551c390f5610b59e889770baf9be72e4e3d7fd2afae693c70c47ad56b9074cd) | 141,942 | 171,705 | 11963080 |

- ใบที่ออก: cert_uid `0x9612b2f5…c526`, CID `QmfMwFieVT31FDQ5eSsP7iN5Zbir6y4HECDgnha8upnANB`
- ค่า gas บน Sepolia ช่วงนั้นต่ำมาก (ค่าธรรมเนียมรวม 3 tx < 0.000001 ETH); กระเป๋าระบบเหลือ 0.0432 ETH หลัง deploy + demo
- gas จริงสูงกว่า hardhat เพราะ **Sepolia คิดค่าเขียน storage slot ใหม่แพงกว่ามาก** (ดูหัวข้อถัดไป) ไม่ใช่เพราะ contract หรือข้อมูลผิด

## ทำไม gas บน Sepolia สูงกว่า hardhat (ตรวจ 2026-10-21)
**สรุป:** ต้นทุนการเขียน storage slot ใหม่ (0 → ค่าไม่ใช่ 0) บน Sepolia ≈ **110,946 gas ต่อ slot** เทียบกับ 22,100 บน hardhat (hardfork `osaka`, Hardhat 2.29.1) ส่วนต่างทั้งหมดมาจากจุดนี้

หลักฐาน
1. bytecode บนเชนตรงกับ artifact ทุกไบต์ และ calldata ของ tx จริงเป็นค่าปกติ (CID 46 ตัว) — contract/input ไม่ผิด
2. รันคำสั่งเดียวกัน (input เดียวกัน, contract ใหม่ = storage เย็นทั้งหมด) บน hardhat: approve 47,309 · issue 190,928 · revoke 52,722
3. วัดตรงด้วย `eth_estimateGas` + state override บน Sepolia (ได้เท่ากันทั้ง Alchemy และ publicnode):

| bytecode | gas | ส่วนต่าง |
|---|---|---|
| `STOP` (tx เปล่า) | 15,159 | — |
| `SSTORE` 1 slot ใหม่ | 126,105 | +110,946 |
| `SSTORE` 2 slot ใหม่ | 238,085 | +222,926 |

4. ค่าตัวต่อตัวเข้ากับจำนวน slot ใหม่ของแต่ละฟังก์ชัน: approve 1 slot (`approvedIssuers`), revoke 1 slot (`revokedAt`), issue 7 slot (`docHash`, `studentIdHash`, slot ที่แพ็ก issuer+issuedAt+revoked, ความยาว CID + ข้อมูล CID 2 slot, `hashToCertUid`) → 7 × 110,946 ≈ 777k + ค่าพื้นฐาน ≈ 800,668 ✔
5. tx เปล่าบน Sepolia ใช้ 15,159 ไม่ใช่ 21,000 และ header ของ block มี `blockAccessListHash` → Sepolia อยู่บน hardfork ที่ใหม่กว่า `osaka` ซึ่งปรับราคา gas ของการสร้าง state (Hardhat 2.29.1 ยังจำลอง fork นี้ไม่ได้) — **ต้องอ้างชื่อ hardfork/EIP จากประกาศของ Ethereum Foundation ก่อนเขียนในเล่ม**

ผลต่อระบบ
- การทำงานไม่กระทบ: API ตั้ง gas limit จาก `estimateGas` บนเชนจริง × 1.2 จึงพอเสมอ
- ตัวเลข gas ในตาราง hardhat ด้านบนใช้เปรียบเทียบ "ระหว่างฟังก์ชัน" ได้ แต่**ไม่ใช่ต้นทุนจริง** — เล่มบท 4 ควรรายงานตาราง Sepolia เป็นหลัก
- ผลทดลอง batch (ประหยัด 12–13%) วัดบน hardhat; บน Sepolia ต้นทุน storage ครองสัดส่วนมากขึ้น เปอร์เซ็นต์ที่ประหยัดจะลดลง — ถ้าจะใช้ในเล่มต้องวัดซ้ำบน Sepolia
- ถ้าต้องลด gas: ไม่เก็บ `ipfsCid` ใน storage (ให้อยู่ใน event `CertificateIssued` + DB) ลดได้ 3 slot ≈ 333k ต่อใบ (~40%) — เป็นการเปลี่ยนแบบ contract (D-019) ต้องตัดสินใจก่อน และต้อง deploy ใหม่

## รุ่นที่ 2: ไม่เก็บ CID ใน storage (D-033, 2026-10-21)
`ipfsCid` ยังเป็น argument ของ `issueCertificate` / `issueBatch` และถูก emit ใน `CertificateIssued` แต่ไม่อยู่ใน struct `Certificate` → issue เขียน slot ใหม่ 4 ช่องแทน 7

| ขั้น | รุ่นแรก (gas) | รุ่นที่ 2 (gas) | ลดลง | tx รุ่นที่ 2 |
|---|---|---|---|---|
| approveIssuer | 129,329 | 129,329 | — | [0x6454…9e25](https://sepolia.etherscan.io/tx/0x6454e86db891d3b12fc063dd29a986afbd12d4ee15088dce9cd3f3302fc39e25) |
| issueCertificate | 800,668 | **470,362** | −330,306 (−41%) | [0xf2de…f257](https://sepolia.etherscan.io/tx/0xf2de1223c9a0349354d529328a401145d4bbf9545dfe2f5517395dd35f53f257) |
| revokeCertificate | 141,942 | 141,942 | — | [0x3725…7e98](https://sepolia.etherscan.io/tx/0x372577c40cee8dc76b1b0aa1cccd0b915a7e1a18c2ebe869faec0d63552c7e98) |

- ส่วนต่าง 330,306 ≈ 3 × 110,946 (slot ความยาว CID + ข้อมูล CID 2 slot) ตรงกับที่คาด
- ความปลอดภัยเท่าเดิม: `docHash` (sha256 ของ PDF) ยังอยู่บนเชน — CID ใน DB ถูกแก้ให้ชี้ไฟล์อื่นได้ แต่ hash ของไฟล์นั้นจะไม่ตรงกับเชน; CID ต้นฉบับตรวจย้อนได้จาก event ของ tx ออกใบ
- ใน run นี้ API ตอบ revoke เป็น `503 chain_pending` (รอ receipt เกินเวลา) แม้ tx ขึ้นเชนแล้ว — `reconcile-txs` ปรับ DB เป็น revoked ให้ภายหลัง → **ต้องตั้ง pg_cron ก่อนเดโม** ไม่งั้นใบจะค้างสถานะเดิมจนกว่าจะมีคนเรียก reconcile
- `chain_txs.gas_used` ของ tx ที่ reconcile ยืนยันเป็น `null` (reconcile ตรวจผลบนเชน ไม่ได้อ่าน receipt) — ตัวเลข revoke ในตารางอ่านจาก receipt บนเชนโดยตรง

