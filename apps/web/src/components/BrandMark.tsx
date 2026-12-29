/** CertChain mark (D-068): a mint "C" whose two ends are chain nodes, around a white tick, on a dark tile.
 * Chosen from four concepts drawn from a ui-ux-pro-max logo brief (hexagon/chain-node/seal symbols for web3 + education),
 * in the site palette. public/favicon.svg is a 16px cut of it in hex: thicker strokes and no end nodes, which blur that small.
 * index.html has a copy for the time before the app has started (loading.test.tsx compares them); `mark-draw` makes it draw itself.
 * Decorative: the "CertChain" text beside it names the link. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="7" fill="var(--deep)" stroke="var(--mint)" strokeOpacity=".35" />
      <path d="M22.5 9.5A9.2 9.2 0 1 0 22.5 22.5" pathLength="1" fill="none" stroke="var(--mint)" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="22.5" cy="9.5" r="2.6" fill="var(--mint)" stroke="var(--deep)" strokeWidth="1.2" />
      <circle cx="22.5" cy="22.5" r="2.6" fill="var(--mint)" stroke="var(--deep)" strokeWidth="1.2" />
      <path d="M12.6 16.2l2.4 2.4 4.4-4.8" pathLength="1" fill="none" stroke="var(--on-dark)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
