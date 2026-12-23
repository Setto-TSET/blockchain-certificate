import { useQuery } from '@tanstack/react-query'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'
import { getSystemStatus } from '../../services/logs'
import { GasTopUp } from './GasTopUp'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'

function Health({ label, ok, ms }: { label: string; ok: boolean; ms: number }) {
  return (
    <li className="flex items-center justify-between gap-4 border-t border-rule py-4 last:border-b">
      <span className="font-medium">{label}</span>
      <span className="inline-flex items-center gap-2">
        {/* Shape and word as well as colour: a filled lime dot with a tick vs. an empty ring with a cross. */}
        <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border border-field ${ok ? 'bg-brand' : 'bg-paper'}`}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {ok ? <path d="M2.5 6.5l2.2 2.2L9.5 3.5" /> : <path d="M3 3l6 6M9 3L3 9" />}
          </svg>
        </span>
        {ok ? `เชื่อมต่อได้ (${ms} ms)` : 'เชื่อมต่อไม่ได้'}
      </span>
    </li>
  )
}

/** /admin/system (super_admin, PROJECT_PLAN §8): contract, system wallet balance and a live connectivity test. */
export function SystemPage() {
  const q = useQuery({
    queryKey: ['system-status'],
    queryFn: async () => { const r = await getSystemStatus(); if (!r.ok) throw new Error(r.code); return r.data },
    staleTime: 30_000,
  })
  const s = q.data
  const low = s?.issues_left !== null && s?.issues_left !== undefined && s.issues_left < 20

  return (
    <section className="flex flex-col gap-8">
      <PageHeader
        title="ตั้งค่าระบบ"
        lead="สถานะการเชื่อมต่อบล็อกเชน Sepolia และที่จัดเก็บไฟล์ IPFS ของระบบ"
        actions={<Button onClick={() => void q.refetch()} loading={q.isFetching}>ทดสอบเชื่อมต่ออีกครั้ง</Button>}
      />
      {q.isPending && <p>กำลังทดสอบการเชื่อมต่อ…</p>}
      {q.isError && <FormError code={q.error.message === 'forbidden' ? 'forbidden' : 'network_error'} />}
      {s && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard tone={low ? 'dark' : 'brand'} label="ยอดคงเหลือในกระเป๋าระบบ" value={s.balance_eth !== null ? `${Number(s.balance_eth).toFixed(4)} ETH` : '—'}
              note={s.issues_left !== null ? `ออกเกียรติบัตรได้อีกประมาณ ${s.issues_left.toLocaleString('th-TH')} ใบที่ค่าแก๊สตอนนี้${low ? ' ควรเติมค่าแก๊สด้านล่าง' : ''}` : undefined} />
            <StatCard label="บล็อกล่าสุด" value={s.block ?? '—'} note="เครือข่าย Sepolia (ทดสอบ)" />
            <StatCard label="ตรวจล่าสุด" value={new Date(s.checked_at).toLocaleTimeString('th-TH', { timeStyle: 'short' })} />
          </div>
          <div id="gas"><GasTopUp address={s.wallet_address} onSent={() => void q.refetch()} /></div>
          <ul className="flex max-w-3xl flex-col">
            <Health label="บล็อกเชน (Sepolia ผ่าน RPC)" ok={s.chain.ok} ms={s.chain.ms} />
            <Health label="ที่จัดเก็บไฟล์แบบกระจาย (IPFS gateway)" ok={s.ipfs.ok} ms={s.ipfs.ms} />
          </ul>
          <dl className="grid max-w-3xl gap-4 rounded-lg bg-paper p-6 font-mono text-sm shadow-card md:p-8">
            <div><dt className="font-sans text-ink-soft">โปรแกรมบนบล็อกเชน (contract)</dt><dd><a href={`${explorer}/address/${s.contract_address}`} target="_blank" rel="noreferrer" className="break-all underline">{s.contract_address}</a></dd></div>
            <div><dt className="font-sans text-ink-soft">กระเป๋าระบบ (system wallet)</dt><dd><a href={`${explorer}/address/${s.wallet_address}`} target="_blank" rel="noreferrer" className="break-all underline">{s.wallet_address}</a></dd></div>
          </dl>
          <p className="max-w-3xl text-ink-soft">การตั้งค่าอีเมล (SMTP) และจำนวนครั้งที่จำกัดต่อชั่วโมง ตั้งที่หน้า Authentication ของ Supabase Dashboard โดยตรง</p>
        </>
      )}
    </section>
  )
}
