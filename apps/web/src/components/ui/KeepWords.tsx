import type { ReactNode } from 'react'

// Compound terms (GLOSSARY.md) that browsers happily split in two, e.g. แฟ้มสะสมผล|งาน, because Thai has no spaces.
const TERMS = /(แฟ้มสะสมผลงาน|เกียรติบัตร|ความเป็นส่วนตัว|แม่แบบ|การทำรายการ|ลงทะเบียน|ตรวจสอบ|อัปโหลด|คิวอาร์โค้ด|บล็อกเชน|เจ้าหน้าที่|ถูกเพิกถอน)/

/** For headings and lead texts: a line may break between these terms, never inside one. Anything that is not plain text passes through. */
export function KeepWords({ children }: { children: ReactNode }) {
  if (typeof children !== 'string') return children
  return children.split(TERMS).map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part))
}
