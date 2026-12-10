import { formatGasAmount } from '../../lib/wallet'
import { useUrlState } from '../../lib/useUrlState'
import { EmptyState } from '../../components/ui/EmptyState'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { RANGE_LABEL, RangeFilter, rangeSince, type Range } from '../../components/ui/RangeFilter'
import { StatCard } from '../../components/ui/StatCard'
import { downloadCsv, type CsvColumn } from '../../lib/csv'
import { shortValue } from '../../lib/format'
import { auditActionLabel, CERT_STATUS_LABEL } from '../../lib/labels'
import { listAllAudit } from '../../services/audit'
import { getSummary, getWalletHistory, listCertLog, listChainTxs, listLogins, recordExport, type ExportCategory } from '../../services/logs'
import { AuditTable } from '../institution/AuditPage'
import { SkeletonRows } from '../../components/ui/Skeleton'
import { DataTable } from '../../components/ui/DataTable'

const explorer = import.meta.env.VITE_CHAIN_EXPLORER ?? 'https://sepolia.etherscan.io'
type Tab = 'audit' | 'logins' | 'chain' | 'wallet' | 'certificates' | 'summary'
const TABS: { id: Tab; label: string }[] = [
  { id: 'audit', label: 'การกระทำในระบบ' },
  { id: 'logins', label: 'ประวัติการเข้าสู่ระบบ' },
  { id: 'chain', label: 'ธุรกรรมบล็อกเชน' },
  { id: 'wallet', label: 'เหรียญเข้า-ออก' },
  { id: 'certificates', label: 'การออกเกียรติบัตร' },
  { id: 'summary', label: 'สรุปภาพรวม' },
]
const TX_KIND: Record<string, string> = { issue: 'ออกเกียรติบัตร', revoke: 'เพิกถอนเกียรติบัตร', approve_issuer: 'อนุมัติสถาบัน', revoke_issuer: 'ระงับสถาบัน' }
const PURPOSE: Record<string, string> = { ...TX_KIND, deposit: 'เติมเหรียญ', deploy: 'ติดตั้งสัญญาบนบล็อกเชน', admin: 'ตั้งค่าเจ้าของสัญญา', transfer: 'โอนออก' }
const eth = (v: string, digits = 6) => Number(v).toLocaleString('th-TH', { maximumFractionDigits: digits })
const TX_STATUS = { pending: 'รอยืนยัน', confirmed: 'ยืนยันแล้ว', failed: 'ไม่สำเร็จ' } as const
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const matches = (q: string, ...fields: (string | number | null | undefined)[]) => !q || fields.some((f) => f !== null && f !== undefined && String(f).toLowerCase().includes(q))

function Table({ head, rows, minWidth = '44rem' }: { head: string[]; rows: ReactNode[][]; minWidth?: string }) {
  return (
    <DataTable compact caption={head.join(' · ')} minWidth={minWidth} rows={rows} rowKey={(_, i) => String(i)}
      columns={head.map((h, j) => ({ head: h, cell: (r: ReactNode[]) => r[j] }))} />
  )
}

/** /admin/logs — the log & report center (PROJECT_PLAN §12.14): one tab per source, shared filters, CSV export. */
export function LogsPage() {
  const [tab, setTab] = useUrlState<Tab>('tab', 'audit', TABS.map((t) => t.id))
  const [range, setRange] = useUrlState<Range>('range', '7d', Object.keys(RANGE_LABEL) as Range[])
  const [text, setText] = useState('')
  const since = rangeSince(range)
  const q = text.trim().toLowerCase()

  const audit = useQuery({ queryKey: ['logs', 'audit', range], queryFn: () => listAllAudit(since), enabled: tab === 'audit' })
  const logins = useQuery({ queryKey: ['logs', 'logins', range], queryFn: () => listLogins(since), enabled: tab === 'logins' })
  const chain = useQuery({ queryKey: ['logs', 'chain', range], queryFn: () => listChainTxs(since), enabled: tab === 'chain' })
  const certs = useQuery({ queryKey: ['logs', 'certs', range], queryFn: () => listCertLog(since), enabled: tab === 'certificates' })
  const summary = useQuery({ queryKey: ['logs', 'summary', range], queryFn: () => getSummary(since), enabled: tab === 'summary' })
  const wallet = useQuery({ queryKey: ['logs', 'wallet', range], queryFn: () => getWalletHistory(since ?? null), enabled: tab === 'wallet' })
  const [flow, setFlow] = useState<'' | 'in' | 'out'>('')

  const view = useMemo(() => ({
    audit: (audit.data ?? []).filter((r) => matches(q, r.actor_name, auditActionLabel(r.action), r.target_label)),
    logins: (logins.data ?? []).filter((r) => matches(q, r.email, r.ip)),
    chain: (chain.data ?? []).filter((r) => matches(q, r.tx_hash, TX_KIND[r.kind] ?? r.kind)),
    certs: (certs.data ?? []).filter((r) => matches(q, r.institution, r.issuer, r.activity_name)),
    wallet: (wallet.data?.entries ?? []).filter((r) => (!flow || r.direction === flow) && matches(q, r.hash, r.counterparty, r.purpose ? PURPOSE[r.purpose] : 'ไม่ทราบ')),
  }), [audit.data, logins.data, chain.data, certs.data, wallet.data, flow, q])

  const active = { audit, logins, chain, wallet, certificates: certs, summary }[tab]
  const exportable = tab === 'summary' ? Boolean(summary.data)
    : ({ audit: view.audit, logins: view.logins, chain: view.chain, wallet: view.wallet, certificates: view.certs }[tab]?.length ?? 0) > 0
  const onTabKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab)
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next]!.id)
    document.getElementById(`tab-${TABS[next]!.id}`)?.focus()
  }
  const exportCsv = <T,>(category: ExportCategory, rows: T[], columns: CsvColumn<T>[]) => {
    downloadCsv(`${category}-${range}-${new Date().toISOString().slice(0, 10)}.csv`, rows, columns)
    void recordExport(category, rows.length, range)
  }
  const doExport = () => {
    if (tab === 'audit') exportCsv('audit', view.audit, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'ผู้ทำรายการ', value: (r) => r.actor_name },
      { header: 'การทำรายการ', value: (r) => auditActionLabel(r.action) }, { header: 'รายการที่เกี่ยวข้อง', value: (r) => r.target_label },
    ])
    if (tab === 'logins') exportCsv('logins', view.logins, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'อีเมล', value: (r) => r.email },
      { header: 'ผล', value: (r) => (r.success ? 'สำเร็จ' : 'ไม่สำเร็จ') }, { header: 'IP', value: (r) => r.ip }, { header: 'อุปกรณ์', value: (r) => r.user_agent },
    ])
    if (tab === 'chain') exportCsv('chain', view.chain, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'ประเภท', value: (r) => TX_KIND[r.kind] ?? r.kind },
      { header: 'tx hash', value: (r) => r.tx_hash }, { header: 'สถานะ', value: (r) => TX_STATUS[r.status] },
      { header: 'gas', value: (r) => r.gas_used }, { header: 'จำนวนครั้งที่ลอง', value: (r) => r.attempts },
    ])
    if (tab === 'wallet') exportCsv('wallet', view.wallet, [
      { header: 'เวลา', value: (r) => r.at }, { header: 'ทิศทาง', value: (r) => (r.direction === 'in' ? 'เข้า' : 'ออก') },
      { header: 'รายการ', value: (r) => (r.purpose ? PURPOSE[r.purpose] ?? r.purpose : 'ไม่ทราบ') }, { header: 'คู่ธุรกรรม', value: (r) => r.counterparty },
      { header: 'จำนวน (ETH)', value: (r) => r.value_eth }, { header: 'ค่าแก๊ส (ETH)', value: (r) => r.fee_eth },
      { header: 'สำเร็จ', value: (r) => (r.ok ? 'ใช่' : 'ไม่') }, { header: 'tx hash', value: (r) => r.hash },
    ])
    if (tab === 'certificates') exportCsv('certificates', view.certs, [
      { header: 'เวลา', value: (r) => r.created_at }, { header: 'สถาบัน', value: (r) => r.institution },
      { header: 'ผู้ออกเกียรติบัตร', value: (r) => r.issuer }, { header: 'ชื่อกิจกรรม/หลักสูตร', value: (r) => r.activity_name },
      { header: 'สถานะ', value: (r) => CERT_STATUS_LABEL[r.status] },
    ])
    if (tab === 'summary' && summary.data) {
      const s = summary.data
      exportCsv('summary', [
        ['ผู้ใช้ใหม่', s.newUsers], ['สถาบันใหม่', s.newInstitutions], ['เกียรติบัตรที่ออก', s.issued], ['เกียรติบัตรที่เพิกถอน', s.revoked],
        ['ธุรกรรมบล็อกเชนสำเร็จ', s.txConfirmed], ['ธุรกรรมบล็อกเชนไม่สำเร็จ', s.txFailed], ['gas รวม', s.gasUsed],
      ] as [string, number][], [{ header: 'รายการ', value: (r) => r[0] }, { header: 'จำนวน', value: (r) => r[1] }])
    }
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ประวัติการทำรายการและรายงาน" lead="รวมบันทึกทุกหมวดของระบบไว้ที่เดียว กรองตามช่วงเวลาและส่งออกเป็น CSV ได้" actions={<Button variant="secondary" onClick={doExport} disabled={!exportable}>ส่งออก CSV</Button>} />

      <div role="tablist" aria-label="หมวดบันทึก" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="log-panel" tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)} onKeyDown={onTabKey}
            className="min-h-11 rounded-md border border-ink px-4 font-medium transition-colors duration-150 hover:bg-surface aria-selected:bg-ink aria-selected:text-on-dark">
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <RangeFilter value={range} onChange={setRange} />
        {tab !== 'summary' && (
          <label className="flex min-w-[16rem] flex-1 flex-col gap-1">
            <span className="font-medium">ค้นหาในตาราง</span>
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} className="min-h-12 rounded-md border border-ink bg-paper px-4 text-base" placeholder="ชื่อ อีเมล หรือคำในตาราง" />
          </label>
        )}
      </div>

      <div id="log-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="flex flex-col gap-4">
        {active.isPending && <SkeletonRows />}
        {active.isError && <FormError code="network_error" />}

        {tab === 'audit' && audit.data && (view.audit.length ? <AuditTable rows={view.audit} /> : <EmptyState title="ไม่มีรายการในช่วงเวลานี้" />)}
        {tab === 'logins' && logins.data && (view.logins.length ? (
          <Table head={['เวลา', 'อีเมล', 'ผล', 'IP', 'อุปกรณ์']} minWidth="52rem" rows={view.logins.map((r) => [
            <span className="whitespace-nowrap text-sm tabular">{when(r.created_at)}</span>, r.email ?? '—',
            r.success ? 'สำเร็จ' : <strong>ไม่สำเร็จ</strong>, <span className="font-mono text-sm">{r.ip ?? '—'}</span>,
            <span className="line-clamp-2 text-sm text-ink-soft">{r.user_agent ?? '—'}</span>,
          ])} />
        ) : <EmptyState title="ไม่มีรายการในช่วงเวลานี้" />)}
        {tab === 'chain' && chain.data && (view.chain.length ? (
          <Table head={['เวลา', 'ประเภท', 'tx hash', 'สถานะ', 'gas', 'ลอง']} rows={view.chain.map((r) => [
            <span className="whitespace-nowrap text-sm tabular">{when(r.created_at)}</span>, TX_KIND[r.kind] ?? r.kind,
            r.tx_hash ? <a href={`${explorer}/tx/${r.tx_hash}`} target="_blank" rel="noreferrer" className="font-mono text-sm underline">{shortValue(r.tx_hash, 10, 6)}</a> : '—',
            r.status === 'failed' ? <strong>{TX_STATUS[r.status]}</strong> : TX_STATUS[r.status],
            <span className="tabular">{r.gas_used?.toLocaleString('th-TH') ?? '—'}</span>, r.attempts ?? 0,
          ])} />
        ) : <EmptyState title="ไม่มีรายการในช่วงเวลานี้" />)}
        {tab === 'wallet' && wallet.data && (
          <>
            {!wallet.data.source_ok && <p role="alert" className="rounded-lg border-2 border-ink bg-paper p-4">ดึงประวัติจากบล็อกเชนไม่ได้ในตอนนี้ (บริการ explorer ไม่ตอบ) ยอดคงเหลือยังถูกต้อง ลองใหม่ภายหลัง</p>}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard tone="brand" label="ยอดคงเหลือ" value={wallet.data.balance_eth !== null ? `${eth(wallet.data.balance_eth, 4)} ETH` : '—'} note="กระเป๋าระบบ (Sepolia)" />
              <StatCard label="เหรียญเข้า" value={`+${eth(wallet.data.in_eth, 4)}`} note="เติมจาก faucet หรือโอนเข้า ในช่วงที่เลือก" />
              <StatCard label="เหรียญออก" value={`−${formatGasAmount(wallet.data.out_eth)}`} note={`ค่าแก๊สรวม ${formatGasAmount(wallet.data.fees_eth)} — ค่าแก๊สบน Sepolia ตอนนี้ต่ำมาก ยอดคงเหลือจึงแทบไม่เปลี่ยน`} />
              <StatCard tone="dark" label="จำนวนรายการ" value={wallet.data.entries.length} note={<a href={`${explorer}/address/${wallet.data.address}`} target="_blank" rel="noreferrer" className="underline">ดูกระเป๋าบน Etherscan</a>} />
            </div>
            <div role="group" aria-label="ทิศทาง" className="inline-flex gap-1 self-start rounded-md border border-ink bg-paper p-1">
              {([['', 'ทั้งหมด'], ['in', 'เข้า'], ['out', 'ออก']] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={flow === v} onClick={() => setFlow(v)}
                  className="min-h-10 rounded-[calc(var(--r-md)-4px)] px-4 font-medium transition-colors duration-150 hover:bg-surface aria-pressed:bg-ink aria-pressed:text-on-dark">{l}</button>
              ))}
            </div>
            {view.wallet.length ? (
              <Table head={['เวลา', 'รายการ', 'คู่ธุรกรรม', 'จำนวน (ETH)', 'ค่าแก๊ส', 'tx hash']} minWidth="56rem" rows={view.wallet.map((r) => [
                <span className="whitespace-nowrap text-sm tabular">{when(r.at)}</span>,
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full border border-ink ${r.direction === 'in' ? 'bg-brand' : 'bg-paper'}`}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      {r.direction === 'in' ? <path d="M12 5v14M6 13l6 6 6-6" /> : <path d="M12 19V5M6 11l6-6 6 6" />}
                    </svg>
                  </span>
                  <span>{r.direction === 'in' ? 'เข้า' : 'ออก'} · {r.purpose ? PURPOSE[r.purpose] ?? r.purpose : 'ไม่ทราบ'}{!r.ok && <strong> (ไม่สำเร็จ)</strong>}</span>
                </span>,
                <span className="font-mono text-sm">{shortValue(r.counterparty, 8, 6)}</span>,
                <span className={`tabular font-medium ${r.direction === 'in' ? 'text-seal' : ''}`}>{r.direction === 'in' ? '+' : '−'}{eth(r.value_eth)}</span>,
                <span className="tabular text-ink-soft">{r.direction === 'out' ? formatGasAmount(r.fee_eth) : '—'}</span>,
                <a href={`${explorer}/tx/${r.hash}`} target="_blank" rel="noreferrer" className="font-mono text-sm underline">{shortValue(r.hash, 10, 6)}</a>,
              ])} />
            ) : <EmptyState title="ไม่มีรายการในช่วงเวลานี้" action={range !== 'all' ? <Button variant="secondary" onClick={() => setRange('all')}>ดูทั้งหมด</Button> : undefined} />}
          </>
        )}
        {tab === 'certificates' && certs.data && (view.certs.length ? (
          <Table head={['เวลา', 'สถาบัน', 'ผู้ออกเกียรติบัตร', 'ชื่อกิจกรรม/หลักสูตร', 'สถานะ']} minWidth="52rem" rows={view.certs.map((r) => [
            <span className="whitespace-nowrap text-sm tabular">{when(r.created_at)}</span>, r.institution, r.issuer, r.activity_name, CERT_STATUS_LABEL[r.status],
          ])} />
        ) : <EmptyState title="ไม่มีรายการในช่วงเวลานี้" />)}
        {tab === 'summary' && summary.data && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard tone="brand" label="ผู้ใช้ใหม่" value={summary.data.newUsers} />
            <StatCard label="สถาบันใหม่" value={summary.data.newInstitutions} />
            <StatCard label="เกียรติบัตรที่ออก" value={summary.data.issued} note={`เพิกถอน ${summary.data.revoked.toLocaleString('th-TH')} ใบ`} />
            <StatCard tone="dark" label="ธุรกรรมบล็อกเชน" value={summary.data.txConfirmed} note={`ไม่สำเร็จ ${summary.data.txFailed} · gas รวม ${summary.data.gasUsed.toLocaleString('th-TH')}`} />
          </div>
        )}
      </div>
      <p className="text-ink-soft">แต่ละหมวดแสดงสูงสุด 1,000 รายการล่าสุดในช่วงเวลาที่เลือก การส่งออกทุกครั้งถูกบันทึกไว้ในประวัติการทำรายการ</p>
    </section>
  )
}
