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

  // The wallet is read again once the transfer has had time to be confirmed; not after the page is left.
  useEffect(() => {
    if (!hash) return
    const timer = window.setTimeout(onSent, 20_000)
    return () => window.clearTimeout(timer)
  }, [hash]) // eslint-disable-line react-hooks/exhaustive-deps -- once for each transfer; onSent is new on every render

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
