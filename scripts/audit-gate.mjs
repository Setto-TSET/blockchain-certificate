// Fails only on high/critical advisories reachable outside the contracts package.
// contracts (Hardhat 2 dev toolchain) is report-only, see docs/plan/DECISIONS.md D-011.
import { spawnSync } from 'node:child_process'

const r = spawnSync('pnpm', ['audit', '--json'], { encoding: 'utf8', shell: true, maxBuffer: 1 << 28 })
let advisories
try {
  advisories = Object.values(JSON.parse(r.stdout).advisories ?? {})
} catch {
  console.error('audit-gate: could not parse pnpm audit output\n', r.stdout, r.stderr)
  process.exit(1)
}
const bad = advisories.filter(
  (a) =>
    ['high', 'critical'].includes(a.severity) &&
    a.findings.some((f) => f.paths.some((p) => !p.startsWith('contracts>'))),
)
for (const a of bad) console.error(`${a.severity} ${a.module_name} ${a.vulnerable_versions} ${a.url}`)
if (bad.length) process.exit(1)
console.log('audit-gate: no high/critical advisories outside contracts')
