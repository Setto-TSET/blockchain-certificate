import { useQueryClient } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { FormError } from '../../components/ui/FormError'
import { PageHeader } from '../../components/ui/PageHeader'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { TextField } from '../../components/ui/TextField'
import { MEMBER_ROLE_LABEL, USER_ROLE_LABEL } from '../../lib/labels'
import { notifyResult } from '../../lib/notify'
import { deleteMyAccount, downloadJson, exportMyData, setNotifyEmail, setTwoFactor } from '../../services/account'
import { signOut, signOutEverywhere } from '../auth/authService'
import { twoFactorForced, type Membership, type Profile } from '../auth/session'
import { useAuth } from '../auth/useAuth'
import { useReauth } from '../auth/useReauth'

const card = 'flex flex-col gap-4 rounded-lg bg-paper p-5 shadow-card md:p-6'

/** Accessible on/off switch: a real button with role="switch", visible focus from the global outline rule. */
function Switch({ checked, disabled, busy, label, describedBy, onToggle }: {
  checked: boolean; disabled?: boolean; busy?: boolean; label: string; describedBy?: string; onToggle: () => void
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={describedBy}
      aria-busy={busy || undefined} disabled={disabled || busy} onClick={onToggle}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-field after:absolute after:-inset-2 after:content-[""] transition-colors duration-150 disabled:opacity-60 ${checked ? 'bg-ink' : 'bg-paper'}`}>
      <span aria-hidden="true" className={`inline-block size-6 rounded-full border border-field transition-transform duration-150 motion-reduce:transition-none ${checked ? 'translate-x-7 bg-brand' : 'translate-x-0.5 bg-surface-sunk'}`} />
    </button>
  )
}

function Row({ title, children, control }: { title: string; children: ReactNode; control: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <SectionLabel as="h2" className="text-xl">{title}</SectionLabel>
        {children}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  )
}

/** Why the second step cannot be switched off for this account, in the user's own terms (GLOSSARY §3). */
function forcedReason(profile: Profile, memberships: Membership[]): string {
  if (profile.role === 'institution_admin' || profile.role === 'platform_admin' || profile.role === 'super_admin') {
    return `บัญชี${USER_ROLE_LABEL[profile.role]}ต้องใช้การยืนยัน 2 ขั้นตอนเสมอ จึงปิดไม่ได้`
  }
  const m = memberships.find((x) => x.member_role !== 'member')
  return m
    ? `คุณเป็น${MEMBER_ROLE_LABEL[m.member_role]}${m.institution_name ? `ของ ${m.institution_name}` : ''} ซึ่งออกเกียรติบัตรได้ จึงต้องใช้การยืนยัน 2 ขั้นตอนเสมอ`
    : ''
}

const today = () => new Date().toISOString().slice(0, 10)

/** /me/settings (PROJECT_PLAN §8): 2FA, email notices, sign out everywhere, export my data, delete account. */
export function SettingsPage() {
  const { profile, memberships, session, loading } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { ensure, dialog: reauthDialog } = useReauth()
  const ids = { tfa: useId(), tfaWhy: useId(), mail: useId() }
  const [busy, setBusy] = useState<'tfa' | 'mail' | 'export' | 'out' | 'delete' | null>(null)
  const [outOpen, setOutOpen] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [delError, setDelError] = useState<string | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['auth-bundle'] })

  if (loading) {
    return (
      <section className="flex flex-col gap-6" aria-busy="true" aria-label="กำลังโหลด">
        <PageHeader title="ตั้งค่า" />
        <div className="skeleton flex flex-col gap-4">
          {[0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="skel-block h-28 w-full rounded-lg" />)}
        </div>
      </section>
    )
  }
  if (!profile) {
    return (
      <section className="flex flex-col gap-6">
        <PageHeader title="ตั้งค่า" />
        <FormError code="profile_missing" />
        <div><Button variant="secondary" onClick={() => void refresh()}>ลองอีกครั้ง</Button></div>
      </section>
    )
  }

  const email = session?.user.email ?? profile.email
  const forced = twoFactorForced(profile, memberships)
  const tfaOn = forced || profile.two_factor_enabled

  const toggleTwoFactor = async () => {
    if (forced) return
    const next = !profile.two_factor_enabled
    if (!(await ensure())) return notifyResult({ ok: false, code: 'reauth_required' }, '')
    setBusy('tfa')
    const r = notifyResult(await setTwoFactor(next), next ? 'เปิดการยืนยัน 2 ขั้นตอนแล้ว' : 'ปิดการยืนยัน 2 ขั้นตอนแล้ว')
    setBusy(null)
    if (r.ok) await refresh()
  }

  const toggleMail = async () => {
    const next = !profile.notify_email
    setBusy('mail')
    const r = notifyResult(await setNotifyEmail(profile.id, next), next ? 'เปิดรับอีเมลแจ้งเตือนแล้ว' : 'ปิดรับอีเมลแจ้งเตือนแล้ว')
    setBusy(null)
    if (r.ok) await refresh()
  }

  const exportData = async () => {
    setBusy('export')
    const r = notifyResult(await exportMyData(profile.id), 'ดาวน์โหลดข้อมูลของฉันแล้ว')
    setBusy(null)
    if (r.ok) downloadJson(`certchain-my-data-${today()}.json`, r.data)
  }

  const signOutAll = async () => {
    setBusy('out')
    setOutOpen(false)
    // Leave the protected zone first so the route guard does not bounce to /login when the session ends (same as idle sign-out).
    navigate('/', { replace: true })
    notifyResult(await signOutEverywhere(), 'ออกจากระบบทุกอุปกรณ์แล้ว')
  }

  const emailMatches = typed.trim().toLowerCase() === email.trim().toLowerCase()
  const closeDelete = () => { setDelOpen(false); setTyped(''); setDelError(null) }

  const deleteAccount = async () => {
    if (!emailMatches) return setDelError('confirm_email_mismatch')
    setDelError(null)
    if (!(await ensure())) return setDelError('reauth_required')
    setBusy('delete')
    const r = await deleteMyAccount(typed.trim())
    setBusy(null)
    closeDelete()
    notifyResult(r, 'ลบบัญชีเรียบร้อย ระบบออกจากระบบให้แล้ว')
    if (!r.ok) return
    navigate('/', { replace: true })
    await signOut()
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="ตั้งค่า" lead="ความปลอดภัยของบัญชี การแจ้งเตือนทางอีเมล และข้อมูลของคุณ" />

      <div className={card}>
        <Row title="การยืนยัน 2 ขั้นตอน" control={
          <Switch checked={tfaOn} disabled={forced} busy={busy === 'tfa'} label="การยืนยัน 2 ขั้นตอน"
            describedBy={`${ids.tfa}${forced ? ` ${ids.tfaWhy}` : ''}`} onToggle={() => void toggleTwoFactor()} />
        }>
          <p id={ids.tfa} className="max-w-[60ch] text-ink-soft">
            เมื่อเปิดไว้ ทุกครั้งที่เข้าสู่ระบบ ระบบจะส่งรหัสยืนยัน 6 หลักไปที่อีเมลของคุณเพิ่มจากรหัสผ่าน
            การเปิดหรือปิดต้องยืนยันตัวตนอีกครั้ง
          </p>
          <p className="font-medium">{tfaOn ? 'เปิดอยู่' : 'ปิดอยู่'}</p>
          {forced && <p id={ids.tfaWhy} className="max-w-[60ch] rounded-md border border-field bg-paper p-3">{forcedReason(profile, memberships)}</p>}
        </Row>
      </div>

      <div className={card}>
        <Row title="การแจ้งเตือนทางอีเมล" control={
          <Switch checked={profile.notify_email} busy={busy === 'mail'} label="รับอีเมลแจ้งเตือน" describedBy={ids.mail} onToggle={() => void toggleMail()} />
        }>
          <div id={ids.mail} className="flex max-w-[60ch] flex-col gap-2 text-ink-soft">
            <p>รับอีเมลเมื่อมีเรื่องเกี่ยวกับบัญชีของคุณ เช่น ได้รับเกียรติบัตรใหม่ เกียรติบัตรถูกเพิกถอน หรือผลการพิจารณาสถาบัน ถ้าปิดไว้ยังเห็นการแจ้งเตือนได้ในระบบ</p>
            <p>อีเมลด้านความปลอดภัย เช่น การเข้าสู่ระบบจากอุปกรณ์ใหม่ ระบบส่งเสมอแม้ปิดตัวเลือกนี้</p>
          </div>
          <p className="font-medium">{profile.notify_email ? 'เปิดอยู่' : 'ปิดอยู่'}</p>
        </Row>
      </div>

      <div className={card}>
        <Row title="ออกจากระบบทุกอุปกรณ์" control={<Button variant="secondary" loading={busy === 'out'} onClick={() => setOutOpen(true)}>ออกจากระบบทุกอุปกรณ์</Button>}>
          <p className="max-w-[60ch] text-ink-soft">ใช้เมื่อลืมออกจากระบบบนเครื่องอื่น หรือสงสัยว่ามีคนอื่นใช้บัญชีของคุณ ทุกเครื่องรวมถึงเครื่องนี้ต้องเข้าสู่ระบบใหม่</p>
        </Row>
      </div>

      <div className={card}>
        <Row title="ส่งออกข้อมูลของฉัน" control={<Button variant="secondary" loading={busy === 'export'} onClick={() => void exportData()}>ดาวน์โหลดข้อมูลของฉัน</Button>}>
          <p className="max-w-[60ch] text-ink-soft">
            ไฟล์ JSON ที่มีข้อมูลส่วนตัว รายการผลงาน เกียรติบัตรที่ได้รับ สถาบันที่สังกัด และการแจ้งเตือนของคุณ
            ไม่รวมตัวไฟล์ผลงานและเกียรติบัตร
          </p>
        </Row>
      </div>

      <div className={card}>
        <Row title="ลบบัญชี" control={<Button variant="secondary" loading={busy === 'delete'} onClick={() => setDelOpen(true)}>ลบบัญชี</Button>}>
          <div className="flex max-w-[60ch] flex-col gap-2 text-ink-soft">
            <p>ระบบจะปิดบัญชีนี้ทันที และคุณจะเข้าสู่ระบบด้วยบัญชีนี้ไม่ได้อีก การลบบัญชีย้อนกลับเองไม่ได้</p>
            <p>เกียรติบัตรที่บันทึกบนบล็อกเชนแล้วยังตรวจสอบได้ตามปกติ ถ้าต้องการเก็บข้อมูลไว้ ให้ดาวน์โหลดข้อมูลของฉันก่อน</p>
          </div>
        </Row>
      </div>

      <Dialog open={outOpen} title="ต้องการออกจากระบบทุกอุปกรณ์หรือไม่" onClose={() => setOutOpen(false)}>
        <p>ทุกเครื่องที่เข้าสู่ระบบด้วยบัญชีนี้ รวมถึงเครื่องนี้ จะออกจากระบบทันที</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void signOutAll()}>ออกจากระบบทุกอุปกรณ์</Button>
          <Button variant="secondary" onClick={() => setOutOpen(false)}>ยกเลิก</Button>
        </div>
      </Dialog>

      <Dialog open={delOpen} title="ต้องการลบบัญชีหรือไม่" onClose={closeDelete}>
        <p>บัญชี <strong className="break-all">{email}</strong> จะถูกปิดและเข้าสู่ระบบไม่ได้อีก</p>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void deleteAccount() }}>
          <TextField label="พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน" type="email" autoComplete="off" spellCheck={false}
            value={typed} onChange={(e) => setTyped(e.target.value)} />
          <FormError code={delError} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy === 'delete'} disabled={!emailMatches}>ลบบัญชี</Button>
            <Button type="button" variant="secondary" onClick={closeDelete}>ยกเลิก</Button>
          </div>
        </form>
      </Dialog>
      {reauthDialog}
    </section>
  )
}
