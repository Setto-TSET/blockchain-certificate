import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { CheckIcon, ClockIcon, CrossIcon } from '../../components/ui/Icons'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import { loadCode, useLoadFailure } from '../../lib/useLoadFailure'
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
      <Tile name="ค่าแก๊ส" mark={s.balance_eth === null ? 'bad' : left === null || left < LOW_ISSUES ? 'low' : 'ok'} value={s.balance_eth === null ? '—' : Number(s.balance_eth).toFixed(4)} unit="ETH"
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
  const missing = useLoadFailure(q)
  const failure = missing ?? (q.isRefetchError ? loadCode(q.error) : null)
  const { hash } = useLocation()
  // The link in ภาพรวม comes here before there is anything to scroll to.
  const ready = s !== undefined
  useEffect(() => { if (ready && hash === '#gas') document.getElementById('gas')?.scrollIntoView?.() }, [ready, hash])
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ตั้งค่าระบบ" lead={s && `ตรวจล่าสุด ${new Date(s.checked_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`}
        actions={<Button variant="secondary" onClick={() => void q.refetch()} loading={q.isFetching}>ตรวจอีกครั้ง</Button>} />
      {failure && <LoadError code={failure} onRetry={q.refetch} />}
      {!s ? !failure && <div aria-busy="true" aria-label="กำลังโหลด" className="skeleton skel-block h-72 w-full rounded-lg" /> : (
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
