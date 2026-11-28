import { Img } from './ui/Img'
// D-040 home and detail covers: the uploaded photo, or a generated Positivus poster (big initial, lime/ink/grey fields).
export type CoverTone = 'brand' | 'dark' | 'grey'
const TONE: Record<CoverTone, string> = { brand: 'bg-brand text-ink', dark: 'bg-ink text-on-dark', grey: 'bg-surface text-ink' }
export const toneAt = (i: number): CoverTone => (['brand', 'dark', 'grey'] as const)[i % 3]!

/** First letter worth showing: Thai leading vowels (เ แ โ ใ ไ) are skipped so "เกียรติ" shows ก. */
export const initialOf = (name: string) => name.trim().replace(/^[เแโใไ]/, '').slice(0, 1) || '•'

export function ProfileCover({ name, image, tone = 'brand', fit = 'cover', label }: { name: string; image?: string | null; tone?: CoverTone; fit?: 'cover' | 'contain'; label?: string }) {
  if (image) {
    return (
      <span className={`block h-full w-full ${fit === 'contain' ? 'bg-paper' : 'bg-surface-sunk'}`}>
        <Img src={image} alt="" width={400} height={500}
          className={`h-full w-full ${fit === 'contain' ? 'object-contain p-8' : 'object-cover'}`} />
      </span>
    )
  }
  return (
    <div aria-hidden="true" className={`relative flex h-full w-full flex-col justify-between overflow-hidden p-5 ${TONE[tone]}`}>
      {/* Positivus line motif: concentric arcs behind the initial */}
      <svg className="absolute -right-10 -bottom-10 size-56 opacity-25" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="100" cy="100" r="40" /><circle cx="100" cy="100" r="65" /><circle cx="100" cy="100" r="90" />
      </svg>
      {label && <span className="relative w-fit rounded-sm border border-current px-2 text-sm font-medium">{label}</span>}
      <span className="relative font-display text-[5.5rem] leading-none">{initialOf(name)}</span>
    </div>
  )
}
