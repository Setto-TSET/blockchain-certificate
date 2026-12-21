/** Book fig 26 (D-042): which profile fields others see. Mirrors apps/api privacyOf and the 0014 column default. */
export type Privacy = { name: boolean; address: boolean; phone: boolean; email: boolean; education: boolean }
export const PRIVACY_FIELDS: { key: keyof Privacy; label: string }[] = [
  { key: 'name', label: 'ชื่อ-นามสกุล' },
  { key: 'address', label: 'ที่อยู่' },
  { key: 'phone', label: 'เบอร์โทรศัพท์' },
  { key: 'email', label: 'อีเมล' },
  { key: 'education', label: 'ประวัติการศึกษา' },
]
export function privacyOf(raw: unknown): Privacy {
  const o = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const flag = (k: keyof Privacy, d: boolean) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : d)
  return { name: flag('name', true), address: flag('address', false), phone: flag('phone', false), email: flag('email', false), education: flag('education', true) }
}
