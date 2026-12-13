// Drawn icons in one stroke weight (craft floor: no emoji or unicode glyphs as icons). Decorative: always aria-hidden.
type P = { size?: number; className?: string }
const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true })

export const CheckIcon = ({ size = 20, className }: P) => <svg {...base(size)} className={className}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
export const CrossIcon = ({ size = 20, className }: P) => <svg {...base(size)} className={className}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
export const ClockIcon = ({ size = 20, className }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
export const ChevronRightIcon = ({ size = 20, className }: P) => <svg {...base(size)} className={className}><path d="M9.5 6l6 6-6 6" /></svg>
