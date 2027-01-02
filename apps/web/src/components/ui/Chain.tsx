/** Beside words that say what is going on, for work that takes a while (D-092): three blocks being joined, one after the other.
 *  It does not say how far the work is; ProgressBar does where that is known. Decorative. */
export function Chain({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 72 20" width="72" height="20" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 ${className}`}>
      <path d="M18 10h10M44 10h10" />
      {[2, 28, 54].map((x) => <rect key={x} x={x} y="2" width="16" height="16" rx="4" className="chain-lit" stroke="none" />)}
      <path d="M6 2h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4zM32 2h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4zM58 2h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
    </svg>
  )
}

/** Something that could not be loaded or found: the chain has come apart. Decorative, the words stand beside it. */
export function BrokenChain({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 96 44" width="96" height="44" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={`shrink-0 ${className}`}>
      <rect x="2" y="4" width="24" height="24" rx="6" />
      <path d="M26 16h12" />
      <g className="chain-loose"><path d="M48 16h12" /><rect x="60" y="4" width="24" height="24" rx="6" /></g>
    </svg>
  )
}
