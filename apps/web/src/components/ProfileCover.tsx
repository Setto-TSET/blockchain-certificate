import { NavIcon } from '../app/navIcons'
import { Img } from './ui/Img'
// D-040 home and detail covers: the uploaded photo, or a generated Positivus poster (big initial or building).
// Quiet by default: a list of twenty people must not be twenty bright tiles (D-095). `dark` is for a cover on a teal band.
const TONE = { quiet: 'bg-surface-sunk text-ink', dark: 'bg-deep text-on-dark' } as const

/** First letter worth showing: Thai leading vowels (เ แ โ ใ ไ) are skipped so "เกียรติ" shows ก. */
export const initialOf = (name: string) => name.trim().replace(/^[เแโใไ]/, '').slice(0, 1) || '•'

/** `small`: a thumbnail in a compact list row (D-077): tighter padding, a smaller mark. */
export function ProfileCover({ name, image, tone = 'quiet', fit = 'cover', small = false }: { name: string; image?: string | null; tone?: keyof typeof TONE; fit?: 'cover' | 'contain'; small?: boolean }) {
  if (image) {
    return (
      <span className={`block h-full w-full ${fit === 'contain' ? 'bg-paper' : 'bg-surface-sunk'}`}>
        <Img src={image} alt="" width={400} height={500}
          className={`h-full w-full ${fit === 'contain' ? (small ? 'object-contain p-2' : 'object-contain p-8') : 'object-cover'}`} />
      </span>
    )
  }
  if (small) {
    return (
      <div aria-hidden="true" className={`@container grid h-full w-full place-items-center ${TONE[tone]}`}>
        {fit === 'contain' ? <NavIcon zone="me" path="institutions" className="size-9" /> : <span className="font-display text-[min(2.25rem,60cqw)] leading-none">{initialOf(name)}</span>}
      </div>
    )
  }
  return (
    <div aria-hidden="true" className={`relative flex h-full w-full overflow-hidden p-5 ${fit === 'contain' ? 'items-center justify-center' : ''} ${TONE[tone]}`}>
      {/* A logo slot (institution) shows a building, a person shows their initial, so the two kinds read apart at a glance. */}
      {fit === 'contain'
        ? <NavIcon zone="me" path="institutions" className="size-20" />
        : <span className="relative font-display text-[5.5rem] leading-none">{initialOf(name)}</span>}
    </div>
  )
}
